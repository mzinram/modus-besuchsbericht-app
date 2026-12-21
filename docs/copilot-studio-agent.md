# Copilot Studio Agent „Movi“: Anbindung

## 0. Stand und gewählter Weg

- **Agent:** Movi, Schema-Name `cr8cf_movi._twjJ1l`, in der Umgebung MODUS Master (`66b5f2af-c71f-e8df-a92c-7efc82da8e46`), Mandant `a5de6c8e-a0cc-437c-84c8-df39d877a94b`
- **Weg:** **Copilot-Studio-Connector der Code App** (Aktion *Execute Agent and wait* / `ExecuteCopilotAsyncV2`)
  - Der Agent läuft mit der Anmeldung des Benutzers über die Power-Apps-Verbindung.
  - Es ist **keine eigene Entra-App-Registrierung** nötig. Der Wert `COPILOTSTUDIOAGENT__AGENTAPPID` aus der Verbindungsvorlage wird daher nicht gebraucht.
  - Es sind **keine CSP-Freigaben** und keine Secrets im Browser nötig.
- **Umsetzung:** `src/lib/copilotConnector.ts`, Konfiguration in `appConfig.copilotAgents` (`connectorAgentName`)

### Einrichtung (erledigt am 21.12.2026)

```bash
pa connection list
# Verbindung mit API-ID /providers/Microsoft.PowerApps/apis/shared_microsoftcopilotstudio suchen.
# Falls keine vorhanden: pa connection create (Connector shared_microsoftcopilotstudio)
pa app add data-source --connector "shared_microsoftcopilotstudio" --connection-id <connectionId>
```

Ergebnis: Es wurde eine vorhandene Copilot-Studio-Verbindung des Benutzers verwendet. Die Datenquelle heißt `microsoftcopilotstudio`, der generierte Service ist `src/generated/services/MicrosoftCopilotStudioService.ts`.

Die Parameter von `ExecuteCopilotAsyncV2` laut generiertem Schema (sie weichen vom Beispiel in der Microsoft-Doku ab):

| Parameter | Ort | Inhalt |
|---|---|---|
| `Copilot` | Pfad | Schema-Name des Agents, `cr8cf_movi._twjJ1l` |
| `body.message` | Body | Frage plus Berichtskontext |
| `body.notificationUrl` | Body | Pflicht-Platzhalter `https://notificationurlplaceholder` |
| `body.locale` | Body | `de-DE` |
| `x-ms-conversation-id` | Header | ID aus der vorigen Antwort, damit Rückfragen im selben Gespräch bleiben |

Der generierte Service gibt `void` zurück. `src/lib/copilotConnector.ts` ruft die Operation deshalb direkt mit passendem Antworttyp auf (`responses`, `lastResponse`, `conversationId`, `completed`, Groß-/Kleinschreibung tolerant).

**Stand in MODUS Master (geprüft am 21.12.2026):** Der Agent heißt „MOVI. PLUS.“, ist aktiv, wurde am 21.12.2026 veröffentlicht, nutzt die integrierte Microsoft-Authentifizierung, und der Zugriff läuft über **Gruppenmitgliedschaft**. Alle Vertriebsmitarbeiter, die die App nutzen, müssen daher Mitglied dieser Gruppe sein.

**Hinweis:** Die App setzt das Gespräch über `x-ms-conversation-id` fort und schickt den aktuellen Berichtskontext trotzdem bei jeder Nachricht mit, inklusive der KI-Anweisung des Fragebogens, weil sich der Bericht zwischendurch ändern kann.

### Alternativen (bleiben in der App verfügbar)
- **Microsoft 365 Copilot-Seitenleiste:** `VITE_AGENT_MOVI_M365_ID` in `.env.local`
- **Direct Line:** `VITE_AGENT_MOVI_TOKEN_ENDPOINT`, nur für Agents ohne gesicherten Zugriff (siehe unten)

---

## 1. Weitere Anbindungswege (Referenz)

Die App unterstützt beide Wege. Pro Agent kann einer oder beide konfiguriert werden.

| | **A: M365-Copilot-Seitenleiste** | **B: Chat direkt in der App (Direct Line)** |
|---|---|---|
| So sieht es aus | Microsoft 365 Copilot öffnet sich neben der App, mit dem Prompt und dem Berichtskontext | Eigener Chat in der App, mit „In Bericht übernehmen“ |
| Anmeldung | **Authenticate with Microsoft** (SSO). Der Agent sieht den angemeldeten Benutzer und darf Dataverse/CRM-Daten nutzen | Token-Endpoint funktioniert nur **ohne** „Require secured access“ |
| Sicherheit | ✅ empfohlen für interne CRM-Daten | ⚠️ Ohne gesicherten Zugriff kann jeder mit der Agent-ID chatten. Nur für Agents ohne vertrauliche Daten, **oder** mit Token-Dienst (siehe Abschnitt 5) |
| Konfiguration | `VITE_AGENT_VERTRIEB_M365_ID` | `VITE_AGENT_VERTRIEB_TOKEN_ENDPOINT` |

**Empfehlung:** Für den Vertriebsassistenten mit Kundendaten **Weg A** nehmen und Weg B erst mit einem Token-Dienst ergänzen.

## 2. Agent einrichten (Copilot Studio → Modus Master), falls Movi angepasst werden soll

1. Copilot Studio öffnen und rechts oben die Umgebung **Modus Master** wählen.
2. **Erstellen** → **Neuer Agent**
   - Name: `Vertriebsassistent`
   - Sprache: **Deutsch**
   - Beschreibung: *Unterstützt Außendienstmitarbeiter bei Besuchsberichten: Zusammenfassungen, nächste Schritte, Follow-up-Mails, Rückfragen zu fehlenden Informationen.*
3. **Anweisungen** (Instructions): siehe Abschnitt 3.
4. **Wissen**: Dataverse-Tabellen `Firma (account)`, `M365-Visit Report (m365_visitreport)`, `Besuchsantwort (modus_besuchsantwort)` und ggf. Produktkatalog/Preislisten hinzufügen.
   Jeder Fragebogen hat eine eigene **KI-Anweisung** (`modus_kiinstruktion`, z. B. BANT-Bewertung beim Erstgespräch). Die App gibt sie im Kontext als `aiInstruction` bzw. „Hinweis für die Auswertung“ mit.
5. **Einstellungen → Sicherheit → Authentifizierung**: *Authenticate with Microsoft* für Weg A.
6. **Kanäle**:
   - Weg A: **Microsoft 365 Copilot / Teams** veröffentlichen und die Agent-ID notieren.
   - Weg B: **Web App** (bzw. **Mobile App**) → **Token Endpoint** kopieren.
7. **Veröffentlichen**

## 3. Anweisungen für den Agent (Vorlage)

```
Du bist der Vertriebsassistent für Außendienstmitarbeiter. Du unterstützt beim
Erfassen und Auswerten von Kundenbesuchen (Tabelle "M365-Visit Report").

Kontext:
- Die App sendet zu Beginn der Unterhaltung ein Ereignis "besuchsbericht.kontext"
  mit dem aktuellen Bericht (Kunde, Betreff, Datum, Antworten aus dem Fragebogen, Notizen).
- Prompts aus der App enthalten den Bericht zusätzlich als Text unter dem Prompt.

Aufgaben:
- Besuchsberichte sachlich und knapp zusammenfassen (max. 5 Stichpunkte).
- Konkrete nächste Schritte mit Verantwortlichem und Termin vorschlagen.
- Follow-up-E-Mails an Kunden formulieren: freundlich, professionell, Sie-Form.
- Auf fehlende Pflichtinformationen hinweisen (Gesprächspartner, Bedarf,
  Potenzial, nächster Termin) und gezielt nachfragen.

Regeln:
- Antworte immer auf Deutsch.
- Erfinde keine Fakten, Preise oder Zusagen. Kennzeichne Annahmen.
- Halte Antworten kurz. Der Nutzer ist unterwegs und liest auf dem Handy.
```

## 4. Thema für den Berichtskontext (nur Weg B)

Die App sendet beim Start des Chats und bei jedem Öffnen des Copilot-Panels:

```json
{
  "type": "event",
  "name": "besuchsbericht.kontext",
  "value": {
    "accountId": "…", "accountName": "…", "subject": "…",
    "answers": { "<frageId>": "…" }, "notes": "…"
  }
}
```

Jede Chat-Nachricht trägt dieselben Daten außerdem unter `channelData.besuchsbericht`.

In Copilot Studio:
1. **Themen** → **Neues Thema** → Trigger **Ereignis empfangen** (Event received), Name: `besuchsbericht.kontext`
2. Knoten **Variable festlegen**: globale Variable `Global.Besuchsbericht` = `System.Activity.Value`
3. Thema beenden, ohne Nachricht zu senden.

Damit kann der Agent in allen Themen und in generativen Antworten auf `Global.Besuchsbericht` zugreifen.

## 5. Weg B absichern (später)

Wird für den In-App-Chat **„Require secured access“** aktiviert, darf das Direct-Line-Secret **nie** in der App landen. Stattdessen tauscht ein serverseitiger Dienst das Secret gegen ein Token, z. B.:
- ein **Power Automate Flow** (über `pa app add flow` in die Code App eingebunden), das Secret liegt als Umgebungsvariable vom Typ Geheimnis / Azure Key Vault, oder
- eine **Azure Function**.

Die App ruft dann diesen Dienst statt des Token-Endpoints auf. Das wird eingebaut, sobald feststeht, welcher Weg genutzt wird.

## 6. Endpunkte eintragen (morgen)

```bash
cp .env.example .env.local
# Werte eintragen:
# VITE_AGENT_VERTRIEB_TOKEN_ENDPOINT=https://…/powervirtualagents/botsbyschema/…/directline/token?api-version=2022-03-01-preview
# VITE_AGENT_VERTRIEB_M365_ID=…
npm run dev
```

**Content Security Policy** (Admin Center → Modus Master → Datenschutz + Sicherheit → CSP → App) unter `connect-src`:
- Host des Token-Endpoints (`*.environment.api.powerplatform.com`)
- `https://directline.botframework.com` bzw. der regionale Direct-Line-Host (z. B. `https://europe.directline.botframework.com`)
