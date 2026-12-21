import { getClient } from '@microsoft/power-apps/data';
import { appConfig } from '../config/appConfig';
import { dataSourcesInfo } from '../data/dataverse/dataSourcesInfo';

/**
 * Aufruf eines Copilot-Studio-Agents über den Copilot-Studio-Connector der Code App
 * (Aktion "Execute Agent and wait" = ExecuteCopilotAsyncV2). In Code Apps liefert diese
 * Aktion die Antwort synchron; die Notification-URL ist nur ein Pflicht-Platzhalter.
 *
 * Vorteile gegenüber Direct Line: Anmeldung des Benutzers über die Power-Apps-Verbindung,
 * keine eigene App-Registrierung, keine CSP-Freigaben, keine Secrets im Browser.
 *
 * Parameter wie im generierten src/generated/services/MicrosoftCopilotStudioService.ts:
 *   Copilot (Schema-Name des Agents, Pfad), body { message, notificationUrl, locale },
 *   x-ms-conversation-id (optional, setzt eine bestehende Unterhaltung fort).
 * Der generierte Service ist mit Rückgabetyp void erzeugt, obwohl die Antwort Daten enthält;
 * deshalb wird die Operation hier direkt mit passendem Antworttyp aufgerufen.
 */

export interface AgentReply {
  responses: string[];
  lastResponse?: string;
  conversationId?: string;
  completed: boolean;
}

type RawReply = Record<string, unknown> | string | null | undefined;

/**
 * Macht aus einem beliebigen Antwortteil lesbaren Text. Das Antwortformat der Aktion ist
 * nicht dokumentiert: je nach Agent kommen Strings, Activity-Objekte ({ text }, { message })
 * oder adaptive Karten. Ein Objekt darf nie ungeprüft gerendert werden.
 */
export function toText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join('\n\n');
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    for (const k of ['text', 'Text', 'message', 'Message', 'content', 'value', 'speak', 'summary']) {
      if (o[k] != null) {
        const t = toText(o[k]);
        if (t) return t;
      }
    }
    if (Array.isArray(o.attachments)) {
      const t = toText(o.attachments.map((a) => (a as Record<string, unknown>)?.content));
      if (t) return t;
    }
    if (Array.isArray(o.body)) return toText(o.body); // adaptive Karte: TextBlocks
    try { return JSON.stringify(v, null, 2); } catch { return String(v); }
  }
  return String(v);
}

const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) if (o[k] != null) return o[k];
  return undefined;
};

interface ExecuteParams {
  Copilot: string;
  body: Record<string, unknown>;
  'x-ms-conversation-id'?: string;
  environmentId?: string;
}

/** Ist der Connector als Datenquelle in der App registriert? */
export function connectorAvailable(): boolean {
  return appConfig.dataverse.copilotStudio.dataSource in dataSourcesInfo;
}

export async function askAgentViaConnector(
  agentSchemaName: string,
  message: string,
  conversationId?: string,
): Promise<AgentReply> {
  const { dataSource, operation } = appConfig.dataverse.copilotStudio;
  const parameters: ExecuteParams = {
    Copilot: agentSchemaName,
    body: {
      message,
      // Pflichtfeld der API, im synchronen Modus ungenutzt (laut Microsoft-Doku)
      notificationUrl: 'https://notificationurlplaceholder',
      locale: appConfig.speech.language,
    },
  };
  if (conversationId) parameters['x-ms-conversation-id'] = conversationId;

  const res = await getClient(dataSourcesInfo).executeAsync<ExecuteParams, RawReply>({
    connectorOperation: { tableName: dataSource, operationName: operation, parameters },
  });
  if (!res.success) {
    const e = res.error as { message?: string } | undefined;
    throw new Error(e?.message ?? 'Agent-Aufruf fehlgeschlagen');
  }
  let d: RawReply = res.data as RawReply;
  if (typeof d === 'string') {
    try { d = JSON.parse(d) as RawReply; } catch { return { responses: [d as string], lastResponse: d as string, completed: true }; }
  }
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  const rawResponses = pick(o, 'responses', 'Responses', 'activities');
  const responses = (Array.isArray(rawResponses) ? rawResponses : rawResponses != null ? [rawResponses] : [])
    .map(toText)
    .filter((t) => t.trim().length > 0);
  const last = toText(pick(o, 'lastResponse', 'LastResponse', 'message', 'text'));
  const conv = pick(o, 'conversationId', 'ConversationId', 'conversationID');
  return {
    responses,
    lastResponse: last || responses[responses.length - 1],
    conversationId: typeof conv === 'string' ? conv : undefined,
    completed: Boolean(pick(o, 'completed', 'Completed') ?? responses.length > 0),
  };
}
