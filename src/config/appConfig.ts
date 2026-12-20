/**
 * Zentrale Konfiguration der Besuchsbericht-App.
 *
 * Zielumgebung: Modus Master (Dataverse).
 * Alles, was umgebungs- oder kundenspezifisch ist, steht hier – nicht im Code verstreut.
 * Werte mit "TODO" werden beim gemeinsamen Setup gegen Modus Master abgeglichen.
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
  /** Vorgefertigte Prompts, die mit dem Berichtskontext gefüllt werden */
  quickPrompts: { label: string; prompt: string }[];
}

export const appConfig = {
  appName: 'Besuchsbericht',
  targetEnvironment: {
    displayName: 'Modus Master',
    /** TODO: Environment-ID von Modus Master (make.powerapps.com → Einstellungen → Sitzungsdetails) */
    environmentId: '',
  },

  /**
   * 'demo'      → lokale Beispieldaten (Entwicklung/Präsentation, offline im Browser)
   * 'dataverse' → echte Daten aus Modus Master über das Power Apps SDK
   * Läuft die App außerhalb des Power-Apps-Hosts, wird automatisch auf 'demo' zurückgefallen.
   */
  dataMode: 'demo' as DataMode,

  /**
   * Abbildung auf die Dataverse-Tabellen in Modus Master.
   * Die Datenquellennamen entsprechen den Namen, die `pa app add data-source` erzeugt.
   * TODO: Logische Namen der Besuchsbericht-/Fragebogen-Tabellen aus Modus Master eintragen.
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
    visitReport: {
      /** Anzeigename in Modus Master: "M365-Visit Report" – logischen Namen (z. B. <präfix>_m365visitreport) noch bestätigen */
      displayName: 'M365-Visit Report',
      dataSource: 'TODO_besuchsberichte',
      id: 'TODO_besuchsberichtid',
      subject: 'TODO_name',
      account: 'TODO_accountid', // Lookup-Spalte (Navigation Property für @odata.bind)
      accountEntitySet: 'accounts',
      visitDate: 'TODO_besuchsdatum',
      summary: 'TODO_zusammenfassung',
      questionnaire: 'TODO_fragebogenid',
      status: 'statuscode',
    },
    questionnaire: {
      dataSource: 'TODO_frageboegen',
      id: 'TODO_fragebogenid',
      name: 'TODO_name',
    },
    question: {
      dataSource: 'TODO_fragen',
      id: 'TODO_frageid',
      text: 'TODO_name',
      type: 'TODO_fragetyp',
      options: 'TODO_antwortoptionen',
      required: 'TODO_pflichtfeld',
      order: 'TODO_reihenfolge',
      questionnaire: '_TODO_fragebogenid_value',
    },
    answer: {
      dataSource: 'TODO_antworten',
      question: 'TODO_frageid',
      questionEntitySet: 'TODO_fragen',
      visitReport: 'TODO_besuchsberichtid',
      visitReportEntitySet: 'TODO_besuchsberichte',
      value: 'TODO_antwort',
    },
    /** Fotos werden als Notizen (annotation) am Besuchsbericht abgelegt */
    notes: { dataSource: 'annotations' },
  },

  /**
   * Copilot Studio Agents.
   * Endpunkte kommen aus Umgebungsvariablen (.env.local, siehe .env.example), damit sie
   * nicht im Code stehen und je Umgebung (Dev/Test/Prod) unterschiedlich sein können.
   * Einrichtung des Agents: docs/copilot-studio-agent.md
   */
  copilotAgents: [
    {
      id: 'vertriebsassistent',
      name: 'Vertriebsassistent',
      description: 'Fasst Besuche zusammen, schlägt nächste Schritte vor und formuliert Follow-up-Mails.',
      tokenEndpoint: import.meta.env.VITE_AGENT_VERTRIEB_TOKEN_ENDPOINT ?? '',
      m365AgentId: import.meta.env.VITE_AGENT_VERTRIEB_M365_ID ?? '',
      quickPrompts: [
        { label: 'Bericht zusammenfassen', prompt: 'Fasse den folgenden Besuchsbericht kurz und prägnant zusammen:' },
        { label: 'Nächste Schritte', prompt: 'Schlage auf Basis dieses Besuchsberichts konkrete nächste Schritte vor:' },
        { label: 'Follow-up-Mail', prompt: 'Formuliere eine freundliche Follow-up-E-Mail an den Kunden zu diesem Besuch:' },
        { label: 'Fehlende Infos', prompt: 'Welche wichtigen Informationen fehlen in diesem Besuchsbericht noch? Stelle mir gezielte Rückfragen:' },
      ],
    },
    {
      id: 'kundenwissen',
      name: 'Kundenwissen',
      description: 'Beantwortet Fragen zur Kundenhistorie, offenen Angeboten und Verträgen.',
      tokenEndpoint: import.meta.env.VITE_AGENT_KUNDENWISSEN_TOKEN_ENDPOINT ?? '',
      m365AgentId: import.meta.env.VITE_AGENT_KUNDENWISSEN_M365_ID ?? '',
      quickPrompts: [
        { label: 'Briefing vor dem Termin', prompt: 'Gib mir ein kurzes Briefing für meinen Termin bei diesem Kunden:' },
      ],
    },
  ] satisfies CopilotAgentConfig[],

  map: {
    /**
     * Kachel-Server der Karte. Achtung: Die Domain muss in der CSP der Umgebung
     * (Power Platform Admin Center → Datenschutz + Sicherheit → Content Security Policy → App)
     * unter img-src freigegeben werden.
     */
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap-Mitwirkende',
    defaultCenter: [51.1657, 10.4515] as [number, number],
    defaultZoom: 6,
    nearbyRadiusKm: 15,
  },

  speech: { language: 'de-DE' },

  photos: { maxDimension: 1600, jpegQuality: 0.8 },
};
