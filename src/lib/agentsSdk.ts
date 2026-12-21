import { PublicClientApplication, InteractionRequiredAuthError, type AccountInfo } from '@azure/msal-browser';
import { CopilotStudioClient, ConnectionSettings } from '@microsoft/agents-copilotstudio-client';
import type { Activity } from '@microsoft/agents-activity';
import { toText } from './copilotConnector';
import { redirectUri } from './authPopup';

export { redirectUri };

/**
 * Copilot-Studio-Agent über das Microsoft 365 Agents SDK (delegiert, im Namen des Benutzers).
 * Funktioniert auch für Agents im „Microsoft Copilot harness“, die der Copilot-Studio-Connector ablehnt.
 *
 * Anmeldung: MSAL mit Popup. Die Antwortseite des Popups ist die App selbst (Redirect-URI =
 * redirectUri()); main.tsx erkennt sie und reicht das Ergebnis an das Hauptfenster weiter.
 */

export interface SdkAgentSettings {
  environmentId: string;
  schemaName: string;
  tenantId: string;
  clientId: string;
}

let msal: { key: string; app: PublicClientApplication; ready: Promise<void> } | undefined;

function getMsal(s: SdkAgentSettings) {
  const key = `${s.tenantId}|${s.clientId}`;
  if (!msal || msal.key !== key) {
    const app = new PublicClientApplication({
      auth: {
        clientId: s.clientId,
        authority: `https://login.microsoftonline.com/${s.tenantId}`,
        redirectUri: redirectUri(),
      },
      cache: { cacheLocation: 'localStorage' },
      // Antwort per Polling aus dem Popup lesen: Der BroadcastChannel-Weg erreicht den
      // eingebetteten (partitionierten) Frame im Power-Apps-Player nicht.
      system: { enableLegacyPolling: true },
    });
    msal = { key, app, ready: app.initialize() };
  }
  return msal;
}

const settingsFor = (s: SdkAgentSettings) =>
  new ConnectionSettings({
    environmentId: s.environmentId,
    schemaName: s.schemaName,
    agentIdentifier: s.schemaName,
    tenantId: s.tenantId,
    appClientId: s.clientId,
  });

/** Zugriffstoken für Copilot Studio – still aus dem Cache, sonst Anmeldung im Popup */
export async function getAgentToken(s: SdkAgentSettings, interactive: boolean): Promise<string | undefined> {
  const { app, ready } = getMsal(s);
  await ready;
  const scopes = [CopilotStudioClient.scopeFromSettings(settingsFor(s))];
  const account: AccountInfo | undefined = app.getActiveAccount() ?? app.getAllAccounts()[0];
  if (account) {
    try {
      const r = await app.acquireTokenSilent({ scopes, account });
      return r.accessToken;
    } catch (e) {
      if (!(e instanceof InteractionRequiredAuthError) && !interactive) throw e;
    }
  }
  if (!interactive) return undefined;
  const r = await app.acquireTokenPopup({ scopes, prompt: account ? undefined : 'select_account' });
  app.setActiveAccount(r.account);
  return r.accessToken;
}

/** Text einer Agent-Antwort (Nachrichten, Karten); Ereignisse wie typing werden übersprungen */
const messageText = (a: Activity) => (a.type === 'message' ? toText(a.text) || toText(a.attachments?.map((x) => x.content)) : '');

/** Eine Unterhaltung mit dem Agent; startet bei der ersten Frage */
export class AgentsSdkConversation {
  private client?: CopilotStudioClient;
  private conversationId?: string;
  private readonly settings: SdkAgentSettings;

  constructor(settings: SdkAgentSettings) {
    this.settings = settings;
  }

  /** Stellt eine Frage; liefert die Antworttexte und Vorschläge des Agents */
  async ask(question: string): Promise<{ texts: string[]; suggestions: string[] }> {
    if (!this.client) {
      const token = await getAgentToken(this.settings, true);
      if (!token) throw new Error('Anmeldung abgebrochen');
      this.client = new CopilotStudioClient(settingsFor(this.settings), token);
      const start = await this.client.startConversationAsync(true);
      this.conversationId = start.find((a) => a.conversation?.id)?.conversation?.id;
    }
    const replies = await this.client.askQuestionAsync(question, this.conversationId);
    const texts = replies.map(messageText).filter((t) => t.trim().length > 0);
    const suggestions = replies.flatMap((a) => a.suggestedActions?.actions?.map((x) => toText(x.title ?? x.value)) ?? []).filter(Boolean);
    return { texts, suggestions };
  }
}
