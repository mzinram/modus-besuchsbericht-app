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

interface RawReply {
  responses?: string[];
  Responses?: string[];
  lastResponse?: string;
  LastResponse?: string;
  conversationId?: string;
  ConversationId?: string;
  conversationID?: string;
  completed?: boolean;
  Completed?: boolean;
}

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
  const d = res.data ?? {};
  const responses = d.responses ?? d.Responses ?? [];
  return {
    responses,
    lastResponse: d.lastResponse ?? d.LastResponse ?? responses[responses.length - 1],
    conversationId: d.conversationId ?? d.ConversationId ?? d.conversationID,
    completed: d.completed ?? d.Completed ?? responses.length > 0,
  };
}
