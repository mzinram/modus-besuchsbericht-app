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
| **Copilot** | Copilot-Studio-Agent „Movi“ über den Copilot-Studio-Connector (Anmeldung des Benutzers, ohne eigene App-Registrierung), alternativ per Direct Line (Chat, Schnell-Prompts mit Berichtskontext, Antwort „in Bericht übernehmen“). Alternativ Übergabe an die Microsoft 365 Copilot-Seitenleiste über das Power Apps SDK. |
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
    dataverse/dataSourcesInfo.ts← verweist auf die von der CLI erzeugte Datei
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

## Datenmodell in Modus Master (moduspresales.crm4.dynamics.com)

Ausgelesen am 21.12.2026, die Abbildung steht in `src/config/appConfig.ts`.

| Tabelle | Zweck | Wichtige Spalten |
|---|---|---|
| `m365_visitreport` („M365-Visit Report“ / Besuchsbericht) | Kopf des Berichts | `m365_subject` (Thema, Pflicht), `m365_accountid` (Firma), `m365_contactid`, `m365_appointmentid` (Termin), `m365_visitdate`, `m365_gesprachsgrund` (1 Jahresgespräch, 2 Strategiegespräch, 3 Verhandlung, 4 Spontanbesuch), `m365_initialappointment` (Ersttermin), `mc_gesprachsnotizen`, `m365_nextsteps`, `m365_generalinformation` (Zusammenfassung), `modus_kizusammenfassung`, `m365_breite`/`m365_lange` (Check-in), `modus_fragebogenid` |
| `modus_fragebogen` | Fragebogen-Vorlage | `modus_name`, `modus_beschreibung`, `modus_kiinstruktion` (KI-Anweisung, geht an den Copilot) |
| `modus_fragebogenfrage` | Fragen | `modus_name` (Frage), `modus_fragetyp` (Freitext, Ja/Nein, Bewertung 1–5, Auswahl), `modus_auswahloptionen` (`;`-getrennt), `modus_erforderlich`, `modus_reihenfolge`, `modus_hilfetext` |
| `modus_besuchsantwort` | Antwort je Frage und Bericht | `modus_name` (Fragetext, Pflicht), `modus_antwort`, `modus_frageid`, `modus_visitreportid`, `modus_reihenfolge` |
| `annotation` | Fotos | als Notiz mit Anhang am Besuchsbericht |
| `appointment` | Tagesplanung | heutige Termine mit Bezug auf eine Firma |

Die Demo-Daten spiegeln die vier echten Fragebögen: Erstgespräch Neukunde, Jahresgespräch Bestandskunde, Spontantermin und Messekontakt.

## Nächste Schritte – gemeinsam mit Modus Master

Schritte 1–4 und 6 sind erledigt (21.12.2026). Die Datenquellen stehen in `power.config.json`, die generierten Services liegen unter `src/generated/`, und `dataMode` steht auf `'dataverse'`.

> Hinweis für Container und Proxys: Die CLI nutzt das in Node eingebaute `fetch`. Hinter einem HTTPS-Proxy muss sie mit `NODE_USE_ENV_PROXY=1` laufen (ab Node 22.21).

1. **CLI installieren und anmelden** ✅
   ```bash
   npm install --global @microsoft/power-apps-cli
   pa auth login
   ```
2. **Code App für Modus Master initialisieren** (veröffentlicht noch nichts) ✅
   ```bash
   pa app init --display-name "Besuchsbericht" --environment-id 66b5f2af-c71f-e8df-a92c-7efc82da8e46
   ```
3. ✅ **Tabellen-Mapping:** ist fertig und gegen die Metadaten von Modus Master abgeglichen (siehe oben).
4. **Datenquellen hinzufügen** ✅
   ```bash
   pa app add data-source --connector dataverse --table account
   pa app add data-source --connector dataverse --table annotation
   pa app add data-source --connector dataverse --table appointment
   pa app add data-source --connector dataverse --table m365_visitreport
   pa app add data-source --connector dataverse --table modus_fragebogen
   pa app add data-source --connector dataverse --table modus_fragebogenfrage
   pa app add data-source --connector dataverse --table modus_besuchsantwort
   ```
   `src/data/dataverse/dataSourcesInfo.ts` verweist auf die generierte Datei, und `dataMode` steht auf `'dataverse'`.
5. **Lokal gegen Modus Master testen:** `npm run dev` und `pa app run`, dann die URL **Local Play** öffnen.
6. ✅ **Copilot Studio Agent „MOVI. PLUS.“** (`cr8cf_movi._twjJ1l`) ist über den Copilot-Studio-Connector angebunden, mit einer vorhandenen Verbindung des Benutzers. Details stehen in [`docs/copilot-studio-agent.md`](docs/copilot-studio-agent.md).
7. ✅ **Content Security Policy** (am 21.12.2026 per Power Platform API gesetzt: `img-src` enthält `https://atlas.microsoft.com` und `https://eu.atlas.microsoft.com`) (Power Platform Admin Center → Modus Master → Einstellungen → Datenschutz + Sicherheit → Content Security Policy → App):
   - `img-src`: `https://atlas.microsoft.com` (Azure Maps) bzw. `https://eu.atlas.microsoft.com` bei `VITE_AZURE_MAPS_GEO=eu`; ohne Azure-Maps-Schlüssel `https://tile.openstreetmap.org`
   - `connect-src`: nur nötig, wenn statt des Connectors der Direct-Line-Fallback genutzt wird (Host des Token-Endpoints und der regionale Direct-Line-Host)
8. **Azure Maps als Karte:** Der Schlüssel liegt in MODUS Master in der Umgebungsvariablen **„Azure Maps Schlüssel (Besuchsbericht)“** (`modus_AzureMapsKey`). Die App liest ihn beim Start aus Dataverse. Eintragen oder ändern: make.powerapps.com → MODUS Master → Lösungen → Standardlösung → Umgebungsvariablen → „Azure Maps Schlüssel (Besuchsbericht)“ → **Aktueller Wert**. Ein neuer Build ist dafür nicht nötig. Ist die Variable leer, nimmt die App `VITE_AZURE_MAPS_KEY` aus `.env.local` und sonst OpenStreetMap. Hinweis: Wer die App nutzt und die Variable lesen darf, kann den Schlüssel technisch auslesen. Daher ein eigenes Azure-Maps-Konto mit Kostenbudget verwenden.
9. **Veröffentlichen (gemeinsam):** `npm run build` und danach `pa app push`

## Hinweise

- **Spracheingabe** nutzt die Web Speech API. Sie läuft in Edge und Chrome (Desktop und Android) sowie in Safari (iOS). Gibt es sie in einem Host nicht, zeigt die App einen Hinweis; dann hilft die Diktiertaste der Tastatur.
- **Kamera/GPS** brauchen die Freigabe des Geräts. In der Power Apps Mobile App laufen Code Apps ebenfalls ([Mobile support for code apps](https://learn.microsoft.com/power-apps/developer/code-apps/mobile-guide)).
- **Kartenkacheln:** OpenStreetMap ist für Entwicklung und geringe Last gedacht. Für den produktiven Einsatz empfiehlt sich Azure Maps; das wird in `appConfig.map.tileUrl` umgestellt.
