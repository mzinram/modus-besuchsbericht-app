/**
 * Zentrale Konfiguration der Besuchsbericht-App.
 *
 * Zielumgebung: Modus Master (Dataverse).
 * Alles, was umgebungs- oder kundenspezifisch ist, steht hier – nicht im Code verstreut.
 * Tabellen- und Spaltennamen sind gegen die Metadaten von Modus Master abgeglichen.
 */

export type DataMode = 'demo' | 'dataverse';

export interface CopilotAgentConfig {
  /** Interne ID */
  id: string;
  /** Anzeigename in der App */
  name: string;
  /** Kurzbeschreibung, wofür der Agent gedacht ist */
  description: string;
  /**
   * Schema-Name des Agents (Copilot Studio → Kanäle → Web App → Verbindungszeichenfolge).
   * Bevorzugter Weg: Aufruf über den Copilot-Studio-Connector der Code App
   * (ExecuteCopilotAsyncV2) – läuft mit der Anmeldung des Benutzers, ohne eigene
   * App-Registrierung und ohne CSP-Freigaben.
   */
  connectorAgentName?: string;
  /**
   * Token-Endpoint des Copilot-Studio-Agents
   * (Copilot Studio → Einstellungen → Kanäle → Web App / Mobile App → "Token Endpoint").
   * Wird genutzt, um per Direct Line eine Unterhaltung direkt in der App zu führen.
   */
  tokenEndpoint?: string;
  /**
   * Agent-ID für die Übergabe an die Microsoft 365 Copilot-Seitenleiste
   * (Power Apps SDK: sendPromptToCopilot({ agentId })).
   */
  m365AgentId?: string;
  /**
   * Direkter Aufruf über das Microsoft 365 Agents SDK (nötig für Agents im „Microsoft Copilot harness“,
   * die der Connector nicht unterstützt). Anmeldung des Benutzers per MSAL (Popup) mit einer
   * Entra-App-Registrierung (SPA, delegierte Berechtigung Power Platform API → CopilotStudio.Copilots.Invoke).
   */
  agentsSdk?: {
    environmentId: string;
    schemaName: string;
    tenantId: string;
    /** Client-ID der App-Registrierung; leer = aus der Umgebungsvariable clientIdVariable lesen */
    clientId?: string;
    /** Umgebungsvariable in MODUS Master mit der Client-ID (kein Geheimnis) */
    clientIdVariable?: string;
  };
  /** Vorgefertigte Prompts, die mit dem Berichtskontext gefüllt werden */
  quickPrompts: { label: string; prompt: string }[];
}

export const appConfig = {
  appName: 'Besuchsbericht',
  targetEnvironment: {
    displayName: 'Modus Master',
    url: 'https://moduspresales.crm4.dynamics.com',
    environmentId: '66b5f2af-c71f-e8df-a92c-7efc82da8e46',
  },

  /**
   * 'demo'      → lokale Beispieldaten (Entwicklung/Präsentation, offline im Browser)
   * 'dataverse' → echte Daten aus Modus Master über das Power Apps SDK
   * Läuft die App außerhalb des Power-Apps-Hosts, wird automatisch auf 'demo' zurückgefallen.
   */
  dataMode: 'dataverse' as DataMode,

  /**
   * Abbildung auf die Dataverse-Tabellen in Modus Master (moduspresales.crm4.dynamics.com).
   * Aus den Metadaten der Umgebung ausgelesen am 21.12.2026.
   * dataSource = Name der Datenquelle nach `pa app add data-source` (Entity-Set-Name).
   * Lookups werden über ihre Navigation Property per @odata.bind gesetzt.
   */
  dataverse: {
    accounts: {
      dataSource: 'accounts',
      id: 'accountid',
      name: 'name',
      street: 'address1_line1',
      postalCode: 'address1_postalcode',
      city: 'address1_city',
      latitude: 'address1_latitude',
      longitude: 'address1_longitude',
      phone: 'telephone1',
      industry: 'industrycode',
    },
    /** Tabelle "M365-Visit Report" (Anzeigename "Besuchsbericht") */
    visitReport: {
      displayName: 'M365-Visit Report',
      logicalName: 'm365_visitreport',
      entitySet: 'm365_visitreports',
      dataSource: 'm365_visitreports',
      id: 'm365_visitreportid',
      subject: 'm365_subject', // Thema (Pflicht)
      accountNav: 'm365_accountid', // Lookup Firma
      accountEntitySet: 'accounts',
      appointmentNav: 'm365_appointmentid', // Lookup Termin
      appointmentEntitySet: 'appointments',
      questionnaireNav: 'modus_fragebogenid', // Lookup Fragebogen
      questionnaireEntitySet: 'modus_fragebogens',
      visitDate: 'm365_visitdate',
      notes: 'mc_gesprachsnotizen', // Gesprächsnotizen
      summary: 'm365_generalinformation', // Zusammenfassung
      nextSteps: 'm365_nextsteps', // Weitere Vorgehensweise
      reason: 'm365_gesprachsgrund', // Gesprächsgrund (Optionssatz)
      initialAppointment: 'm365_initialappointment', // Ersttermin
      aiSummary: 'modus_kizusammenfassung', // KI-Zusammenfassung
      location: 'm365_location', // Ort
      agreements: 'm365_agreements', // Vereinbarungen
      contactNav: 'm365_contactid', // Lookup Ansprechpartner
      contactEntitySet: 'contacts',
      latitude: 'm365_breite', // Text
      longitude: 'm365_lange', // Text
      checkIn: 'modus_checkin', // Datum/Uhrzeit, Lösung „Besuchsbericht“
      checkOut: 'modus_checkout', // Datum/Uhrzeit
      visitMinutes: 'modus_besuchsdauer', // Ganzzahl, Minuten
    },
    /** Optionssatz m365_gesprachsgrund */
    /** Gesprächsgrund (m365_gesprachsgrund) – Farben wie im CRM-Optionssatz hinterlegt */
    visitReasons: [
      { value: 1, label: 'Jahresgespräch', color: '#ff3030' },
      { value: 2, label: 'Strategiegespräch', color: '#173d69' },
      { value: 3, label: 'Verhandlung', color: '#10a1a1' },
      { value: 4, label: 'Spontanbesuch', color: '#d4ae04' },
    ],
    questionnaire: {
      dataSource: 'modus_fragebogens',
      id: 'modus_fragebogenid',
      name: 'modus_name',
      description: 'modus_beschreibung',
      aiInstruction: 'modus_kiinstruktion',
    },
    question: {
      dataSource: 'modus_fragebogenfrages',
      id: 'modus_fragebogenfrageid',
      text: 'modus_name',
      type: 'modus_fragetyp',
      options: 'modus_auswahloptionen', // durch ";" getrennt
      required: 'modus_erforderlich',
      order: 'modus_reihenfolge',
      helpText: 'modus_hilfetext',
      questionnaire: '_modus_fragebogenid_value',
    },
    /** Optionssatz modus_fragetyp → Fragetyp der App */
    questionTypes: {
      574660000: 'longtext', // Freitext
      574660001: 'yesno', // Ja / Nein
      574660002: 'rating', // Bewertung (1-5)
      574660003: 'choice', // Auswahl
    } as Record<number, import('../domain/types').QuestionType>,
    answer: {
      dataSource: 'modus_besuchsantworts',
      id: 'modus_besuchsantwortid',
      name: 'modus_name', // Pflicht: Fragetext
      value: 'modus_antwort',
      order: 'modus_reihenfolge',
      questionNav: 'modus_frageid',
      questionValue: '_modus_frageid_value',
      questionEntitySet: 'modus_fragebogenfrages',
      visitReportNav: 'modus_visitreportid',
      visitReportValue: '_modus_visitreportid_value',
      visitReportEntitySet: 'm365_visitreports',
    },
    appointments: { dataSource: 'appointments' },
    /** Copilot-Studio-Connector (pa app add data-source --connector shared_microsoftcopilotstudio) */
    copilotStudio: { dataSource: 'microsoftcopilotstudio', operation: 'ExecuteCopilotAsyncV2' },
    /** Fotos werden als Notizen (annotation) am Besuchsbericht abgelegt */
    notes: { dataSource: 'annotations' },
  },

  /**
   * Copilot Studio Agents.
   * Standard: Aufruf über den Copilot-Studio-Connector (connectorAgentName).
   * Optional: Direct-Line-Token-Endpoint bzw. M365-Agent-ID aus .env.local (siehe .env.example).
   * Einrichtung des Agents: docs/copilot-studio-agent.md
   */
  copilotAgents: [
    {
      id: 'movi',
      name: 'MOVI. PLUS.',
      description: 'Fasst Besuche zusammen, schlägt nächste Schritte vor, formuliert Follow-up-Mails und fragt fehlende Infos nach.',
      // Agent in MODUS Master (Umgebung 66b5f2af-c71f-e8df-a92c-7efc82da8e46)
      connectorAgentName: 'cr8cf_movi._twjJ1l',
      // MOVI läuft im „Microsoft Copilot harness“ → Aufruf über das Agents SDK
      agentsSdk: {
        environmentId: '66b5f2af-c71f-e8df-a92c-7efc82da8e46',
        schemaName: 'cr8cf_movi._twjJ1l',
        tenantId: 'a5de6c8e-a0cc-437c-84c8-df39d877a94b',
        clientId: import.meta.env.VITE_AGENT_MOVI_CLIENT_ID ?? '',
        clientIdVariable: 'modus_MoviClientId',
      },
      tokenEndpoint: import.meta.env.VITE_AGENT_MOVI_TOKEN_ENDPOINT ?? '',
      m365AgentId: import.meta.env.VITE_AGENT_MOVI_M365_ID ?? '',
      quickPrompts: [
        { label: 'Bericht zusammenfassen', prompt: 'Fasse den folgenden Besuchsbericht kurz und prägnant zusammen:' },
        { label: 'Nächste Schritte', prompt: 'Schlage auf Basis dieses Besuchsberichts konkrete nächste Schritte vor:' },
        { label: 'Follow-up-Mail', prompt: 'Formuliere eine freundliche Follow-up-E-Mail an den Kunden zu diesem Besuch:' },
        { label: 'Fehlende Infos', prompt: 'Welche wichtigen Informationen fehlen in diesem Besuchsbericht noch? Stelle mir gezielte Rückfragen:' },
        { label: 'Briefing vor dem Termin', prompt: 'Gib mir ein kurzes Briefing für meinen Termin bei diesem Kunden:' },
      ],
    },
  ] satisfies CopilotAgentConfig[],

  map: {
    /**
     * OpenStreetMap-Kacheln, genutzt solange kein Azure-Maps-Schlüssel gesetzt ist
     * (VITE_AZURE_MAPS_KEY, siehe src/lib/mapTiles.ts). Achtung: Die Domain muss in der CSP der Umgebung
     * (Power Platform Admin Center → Datenschutz + Sicherheit → Content Security Policy → App)
     * unter img-src freigegeben werden.
     */
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap-Mitwirkende',
    defaultCenter: [51.1657, 10.4515] as [number, number],
    defaultZoom: 6,
    nearbyRadiusKm: 15,
    /**
     * Umgebungsvariable in MODUS Master mit dem Azure-Maps-Schlüssel. Die App liest sie beim Start;
     * VITE_AZURE_MAPS_KEY (.env.local) wird nur genutzt, wenn sie leer ist.
     */
    azureMapsKeyVariable: 'modus_AzureMapsKey',
  },

  speech: { language: 'de-DE' },

  photos: { maxDimension: 1600, jpegQuality: 0.8 },
};
