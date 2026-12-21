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
export async function getAgentToken(s: SdkAgentSettings, interactive: boolean, forceConsent = false): Promise<string | undefined> {
  const { app, ready } = getMsal(s);
  await ready;
  // Ausdrücklich die benötigte Berechtigung anfordern (nicht „.default“): Ein Token aus der Zeit
  // vor der Freigabe in Entra passt dann nicht mehr, und Entra fragt die Zustimmung nach.
  const resource = new URL(CopilotStudioClient.scopeFromSettings(settingsFor(s))).origin;
  const scopes = [`${resource}/CopilotStudio.Copilots.Invoke`];
  if (forceConsent) {
    await app.clearCache();
    const r = await app.acquireTokenPopup({ scopes, prompt: 'consent' });
    app.setActiveAccount(r.account);
    return r.accessToken;
  }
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

/**
 * Liest die Rohdaten der Antwortströme mit. Grund: Copilot Studio gibt den Header
 * x-ms-conversationid im Browser nicht frei (CORS), und Aktivitäten, die das SDK nicht
 * validieren kann, verwirft es still. Aus dem Rohstrom holen wir Gesprächs-ID und Texte.
 */
async function tapStreams<T>(run: () => Promise<T>): Promise<{ result: T; raw: string }> {
  const orig = globalThis.fetch;
  const bodies: Promise<string>[] = [];
  let failure: Promise<string> | undefined;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await orig(input, init);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!res.ok && !failure) {
      const step = /conversation-endpoints/.test(url) ? 'Endpunkt-Abfrage' : /\/conversations?\/[^/?]+/.test(url) ? 'Frage' : 'Gesprächsstart';
      failure = res
        .clone()
        .text()
        .then((t) => `${step}: HTTP ${res.status} – ${serverReason(t)}`)
        .catch(() => `${step}: HTTP ${res.status}`);
    }
    if (res.ok && /copilotstudio/i.test(url) && res.body) {
      const reader = res.clone().body!.getReader();
      const dec = new TextDecoder();
      bodies.push(
        (async () => {
          let text = '';
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              text += dec.decode(value, { stream: true });
            }
          } catch {
            /* Strom vom SDK geschlossen – Gelesenes behalten */
          }
          return text;
        })(),
      );
    }
    return res;
  };
  try {
    let result: T;
    try {
      result = await run();
    } catch (e) {
      if (failure) throw new Error(`MOVI lehnt ab (${await failure})`, { cause: e });
      throw e;
    }
    const raw = (await Promise.all(bodies.map((b) => Promise.race([b, new Promise<string>((r) => setTimeout(() => r(''), 3000))])))).join('\n');
    return { result, raw };
  } finally {
    globalThis.fetch = orig;
  }
}

/** Begründung aus einer Fehlerantwort der Power Platform API */
function serverReason(body: string): string {
  try {
    const j = JSON.parse(body);
    const parts = [j?.innererror?.code, j?.innererror?.message ?? j?.error?.message ?? j?.message, j?.code ?? j?.error?.code].filter(Boolean);
    if (parts.length) return [...new Set(parts)].join(' – ').slice(0, 400);
  } catch {
    /* kein JSON */
  }
  return body.trim().replace(/\s+/g, ' ').slice(0, 300) || 'keine Begründung';
}

interface RawActivity {
  type?: string;
  text?: string;
  attachments?: { content?: unknown }[];
  conversation?: { id?: string };
  suggestedActions?: { actions?: { title?: string; value?: unknown }[] };
}

/** Aktivitäten aus einem SSE-Rohstrom („event: activity“ / „data: {...}“) */
function parseRaw(raw: string): RawActivity[] {
  const out: RawActivity[] = [];
  for (const block of raw.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .join('\n');
    if (!data) continue;
    try {
      const v = JSON.parse(data);
      if (v && typeof v === 'object') out.push(v as RawActivity);
    } catch {
      /* kein JSON */
    }
  }
  return out;
}

const rawConversationId = (raw: string) =>
  parseRaw(raw).find((a) => a.conversation?.id?.trim())?.conversation?.id ??
  /"conversation"\s*:\s*\{[^{}]*?"id"\s*:\s*"([^"]+)"/.exec(raw)?.[1];

const rawText = (a: RawActivity) => (a.type === 'message' ? toText(a.text) || toText(a.attachments?.map((x) => x.content)) : '');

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
    try {
      return await this.askOnce(question, false);
    } catch (e) {
      // Token ohne CopilotStudio.Copilots.Invoke: einmal neu anmelden und zustimmen lassen
      if (!/InsufficientDelegatedPermissions/.test((e as Error).message)) throw e;
      this.client = undefined;
      this.conversationId = undefined;
      return await this.askOnce(question, true);
    }
  }

  private async askOnce(question: string, forceConsent: boolean): Promise<{ texts: string[]; suggestions: string[] }> {
    if (!this.client || !this.conversationId) {
      const token = await getAgentToken(this.settings, true, forceConsent);
      if (!token) throw new Error('Anmeldung abgebrochen');
      this.client = new CopilotStudioClient(settingsFor(this.settings), token);
      const { result: start, raw } = await tapStreams(() => this.client!.startConversationWithResponse(true));
      this.conversationId = start.conversationId?.trim() || rawConversationId(raw) || undefined;
      if (!this.conversationId) {
        const hint = raw.trim() ? raw.trim().replace(/\s+/g, ' ').slice(0, 400) : 'leere Antwort';
        throw new Error(`MOVI hat beim Start keine Gesprächs-ID geliefert (${hint}).`);
      }
    }
    const conversationId = this.conversationId;
    const { result: replies, raw } = await tapStreams(() => this.client!.askQuestionAsync(question, conversationId));
    let texts = replies.map(messageText).filter((t) => t.trim().length > 0);
    let suggestions = replies.flatMap((a) => a.suggestedActions?.actions?.map((x) => toText(x.title ?? x.value)) ?? []).filter(Boolean);
    if (texts.length === 0) {
      // Fallback: Aktivitäten, die das SDK nicht validieren konnte, direkt aus dem Rohstrom
      const acts = parseRaw(raw);
      texts = acts.map(rawText).filter((t) => t.trim().length > 0);
      suggestions = acts.flatMap((a) => a.suggestedActions?.actions?.map((x) => toText(x.title ?? x.value)) ?? []).filter(Boolean);
    }
    return { texts, suggestions };
  }
}

/**
 * Token für Microsoft Graph (SharePoint-Dateien lesen) – gleiche App-Registrierung und Anmeldung wie MOVI.
 * Voraussetzung: delegierte Graph-Berechtigung Files.Read.All in der App-Registrierung.
 */
export async function getGraphToken(s: Pick<SdkAgentSettings, 'tenantId' | 'clientId'>, interactive: boolean): Promise<string | undefined> {
  const { app, ready } = getMsal({ ...s, environmentId: '', schemaName: '' });
  await ready;
  const scopes = ['https://graph.microsoft.com/Files.Read.All'];
  const account: AccountInfo | undefined = app.getActiveAccount() ?? app.getAllAccounts()[0];
  if (account) {
    try {
      return (await app.acquireTokenSilent({ scopes, account })).accessToken;
    } catch (e) {
      if (!(e instanceof InteractionRequiredAuthError) && !interactive) throw e;
    }
  }
  if (!interactive) return undefined;
  const r = await app.acquireTokenPopup({ scopes, prompt: account ? undefined : 'select_account' });
  app.setActiveAccount(r.account);
  return r.accessToken;
}
