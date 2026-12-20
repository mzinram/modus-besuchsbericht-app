# Besuchsbericht-App (Power Apps Code App)

Eine mobile Besuchsbericht-App für den Außendienst. Sie ist als **Power Apps Code App** gebaut (React + TypeScript + Vite + Power Apps SDK) und für **Dataverse** gedacht.

**Zielumgebung:** Modus Master
**Status:** in Entwicklung, **nicht veröffentlicht**. Die App wird gemeinsam veröffentlicht (`pa app push`).

## Funktionen

| Bereich | Was die App kann |
|---|---|
| **Heute** | Termine des Tages mit Uhrzeit, Adresse und Entfernung. „Tagesroute starten“ öffnet alle Stopps als eine Route. Offene Entwürfe zum Weiterarbeiten. |
| **Besuchsbericht** | Fragebögen werden dynamisch gerendert (Text, Langtext, Zahl, Ja/Nein, Auswahl, Mehrfachauswahl, Sterne, Datum). Pflichtfelder werden geprüft. Check-in per GPS. Der Bericht wird alle 1,5 s automatisch gespeichert. |
| **Sprache** | Diktieren per Mikrofon (de-DE, Web Speech API) in Notizen, Textfragen und den Copilot-Chat. Zwischenergebnisse werden live angezeigt. |
| **Fotos** | Direkt mit der Kamera aufnehmen oder aus der Galerie wählen. Fotos werden auf dem Gerät komprimiert, bekommen Bildunterschrift und GPS-Position und werden als Notiz (annotation) am Bericht abgelegt. |
| **Copilot** | Copilot Studio Agents per Direct Line direkt in der App (Chat, Schnell-Prompts mit Berichtskontext, Antwort „in Bericht übernehmen“). Alternativ Übergabe an die Microsoft 365 Copilot-Seitenleiste über das Power Apps SDK. |
| **Navigation** | Wie in Field Service: „Navigieren“ startet die Standard-Navigation des Geräts. Wahlweise Google Maps, Apple Karten, Waze oder Bing; die Wahl wird gemerkt. |
| **Karte / Firmen in der Nähe** | Karte mit eigenem Standort und Umkreis (1–100 km). Kunden und Interessenten sind farbig markiert, mit Filter und Suche. Die Liste ist nach Entfernung sortiert. „Besuch starten“ legt einen Spontanbesuch an, „Route planen“ verbindet die nächsten Firmen der Reihe nach. |
| **Offline** | Berichte liegen in IndexedDB auf dem Gerät. Ohne Netz wird „abgeschlossen“ vorgemerkt und automatisch synchronisiert, sobald wieder Netz da ist. |

## Projektstruktur

```
src/
  config/appConfig.ts           ← zentrale Konfiguration (Umgebung, Tabellen-Mapping, Agents, Karte)
  domain/types.ts               ← Datenmodell (Account, Fragebogen, Bericht, Foto …)
  vite-env.d.ts                 ← Typen der Umgebungsvariablen (Agent-Endpunkte)
  data/
    provider.ts                 ← Daten-Interface (UI kennt nur dieses)
    demoProvider.ts, demoData.ts← Beispieldaten für Entwicklung/Präsentation
    dataverse/dataverseProvider.ts ← Dataverse-Anbindung über @microsoft/power-apps/data
    dataverse/dataSourcesInfo.ts← wird nach `pa app add data-source` ersetzt
    reportStore.ts              ← lokaler Offline-Speicher (IndexedDB)
  lib/
    geo.ts                      ← Entfernung, Umkreis, Navigations-Links, Routenreihenfolge
    photos.ts                   ← Foto-Komprimierung
    directLine.ts               ← Copilot Studio Direct-Line-Client
  hooks/useSpeechRecognition.ts ← Diktierfunktion
  components/                   ← NavigateButton, DictationButton, QuestionField, PhotoCapture, AccountMap, CopilotPanel
  pages/                        ← Heute, Karte, Berichte, Bericht-Editor
```

## Lokal starten (Demo-Modus)

```bash
npm install
npm run dev
```

Außerhalb des Power-Apps-Hosts läuft die App automatisch mit Beispieldaten (Demo-Modus).

## Nächste Schritte – gemeinsam mit Modus Master

1. **CLI installieren und anmelden**
   ```bash
   npm install --global @microsoft/power-apps-cli
   pa auth login
   ```
2. **Code App für Modus Master initialisieren** (veröffentlicht noch nichts)
   ```bash
   pa app init --display-name "Besuchsbericht" --environment-id <Modus-Master-Environment-ID>
   ```
3. **Tabellen-Mapping abgleichen:** Die Besuchsbericht-Tabelle heißt in Modus Master **„M365-Visit Report“** (logischer Name `m365_visitreport`, ist eingetragen). Die mit „prüfen“ markierten Spaltennamen gegen das generierte Modell abgleichen und in `src/config/appConfig.ts` die übrigen `TODO_…`-Werte durch die logischen Namen der Besuchsbericht-, Fragebogen-, Fragen- und Antworttabellen aus Modus Master ersetzen.
4. **Datenquellen hinzufügen**
   ```bash
   pa app add data-source --connector dataverse --table account
   pa app add data-source --connector dataverse --table annotation
   pa app add data-source --connector dataverse --table m365_visitreport
   pa app add data-source --connector dataverse --table <fragebogen>
   pa app add data-source --connector dataverse --table <frage>
   pa app add data-source --connector dataverse --table <antwort>
   ```
   Danach `src/data/dataverse/dataSourcesInfo.ts` auf die generierte Datei umstellen (Anleitung steht in der Datei) und in `appConfig.ts` `dataMode: 'dataverse'` setzen.
5. **Lokal gegen Modus Master testen:** `npm run dev` und `pa app run`, dann die URL **Local Play** öffnen.
6. **Copilot Studio Agent:** Einrichtung und Agent-Anweisungen stehen in [`docs/copilot-studio-agent.md`](docs/copilot-studio-agent.md). Die Endpunkte kommen in `.env.local` (Vorlage: `.env.example`).
7. **Content Security Policy** (Power Platform Admin Center → Modus Master → Einstellungen → Datenschutz + Sicherheit → Content Security Policy → App):
   - `img-src`: `https://tile.openstreetmap.org` (oder der Kachel-Server, z. B. Azure Maps)
   - `connect-src`: Host des Copilot-Studio-Token-Endpoints und `https://*.directline.botframework.com` bzw. der regionale Direct-Line-Host
8. **Veröffentlichen (gemeinsam):** `npm run build` und danach `pa app push`

## Hinweise

- **Spracheingabe** nutzt die Web Speech API. Sie läuft in Edge und Chrome (Desktop und Android) sowie in Safari (iOS). Gibt es sie in einem Host nicht, zeigt die App einen Hinweis; dann hilft die Diktiertaste der Tastatur.
- **Kamera/GPS** brauchen die Freigabe des Geräts. In der Power Apps Mobile App laufen Code Apps ebenfalls ([Mobile support for code apps](https://learn.microsoft.com/power-apps/developer/code-apps/mobile-guide)).
- **Kartenkacheln:** OpenStreetMap ist für Entwicklung und geringe Last gedacht. Für den produktiven Einsatz empfiehlt sich Azure Maps; das wird in `appConfig.map.tileUrl` umgestellt.
