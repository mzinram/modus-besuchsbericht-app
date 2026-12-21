import { getClient } from '@microsoft/power-apps/data';
import { appConfig } from '../config/appConfig';
import { dataSourcesInfo } from '../data/dataverse/dataSourcesInfo';

/**
 * Aufruf eines Copilot-Studio-Agents über den Copilot-Studio-Connector der Code App
 * (Aktion "Execute Agent and wait" = ExecuteCopilotAsyncV2).
 *
 * Vorteile gegenüber Direct Line: Anmeldung des Benutzers über die Power-Apps-Verbindung,
 * keine eigene App-Registrierung, keine CSP-Freigaben, keine Secrets im Browser.
 *
 * Voraussetzung (einmalig, gemeinsam):
 *   pa connection list   → Verbindung mit /apis/shared_microsoftcopilotstudio suchen (oder anlegen)
 *   pa app add data-source --connector "shared_microsoftcopilotstudio" --connection-id <id>
 * Danach erzeugt die CLI src/generated/services/MicrosoftCopilotStudioService.ts.
 * Dieser Adapter ruft dieselbe Operation generisch auf. Falls der generierte Service
 * andere Parameternamen erwartet, hier anpassen oder direkt den generierten Service nutzen.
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

/** Ist der Connector als Datenquelle in der App registriert? */
export function connectorAvailable(): boolean {
  return appConfig.dataverse.copilotStudio.dataSource in dataSourcesInfo;
}

export async function askAgentViaConnector(agentName: string, message: string): Promise<AgentReply> {
  const { dataSource, operation } = appConfig.dataverse.copilotStudio;
  const res = await getClient(dataSourcesInfo).executeAsync<Record<string, unknown>, RawReply>({
    connectorOperation: {
      tableName: dataSource,
      operationName: operation,
      parameters: {
        message,
        // Pflichtparameter der API, wird im synchronen Modus nicht verwendet (laut Microsoft-Doku)
        notificationUrl: 'https://notificationurlplaceholder',
        agentName,
      },
    },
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
