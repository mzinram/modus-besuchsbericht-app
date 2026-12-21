# Copilot Studio Agent „Vertriebsassistent“: Vorbereitung

Dieses Dokument beschreibt, wie der Agent in Copilot Studio (Umgebung **Modus Master**) angelegt und mit der Besuchsbericht-App verbunden wird. Nur die Endpunkte fehlen noch und werden nachgetragen.

## 1. Zwei Wege der Anbindung: Entscheidung nötig

Die App unterstützt beide Wege. Pro Agent kann einer oder beide konfiguriert werden.

| | **A: M365-Copilot-Seitenleiste** | **B: Chat direkt in der App (Direct Line)** |
|---|---|---|
| So sieht es aus | Microsoft 365 Copilot öffnet sich neben der App, mit dem Prompt und dem Berichtskontext | Eigener Chat in der App, mit „In Bericht übernehmen“ |
| Anmeldung | **Authenticate with Microsoft** (SSO). Der Agent sieht den angemeldeten Benutzer und darf Dataverse/CRM-Daten nutzen | Token-Endpoint funktioniert nur **ohne** „Require secured access“ |
| Sicherheit | ✅ empfohlen für interne CRM-Daten | ⚠️ Ohne gesicherten Zugriff kann jeder mit der Agent-ID chatten. Nur für Agents ohne vertrauliche Daten, **oder** mit Token-Dienst (siehe Abschnitt 5) |
| Konfiguration | `VITE_AGENT_VERTRIEB_M365_ID` | `VITE_AGENT_VERTRIEB_TOKEN_ENDPOINT` |

**Empfehlung:** Für den Vertriebsassistenten mit Kundendaten **Weg A** nehmen und Weg B erst mit einem Token-Dienst ergänzen.

## 2. Agent anlegen (Copilot Studio → Modus Master)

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
