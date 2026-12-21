/** Kleine Helfer für die Popup-Anmeldung – bewusst ohne MSAL/SDK, damit der Start-Bundle klein bleibt. */

/**
 * Redirect-URI, die in der App-Registrierung (Plattform „Single-Page-Anwendung“) eingetragen sein muss.
 * Nur der Ursprung: Entra erlaubt höchstens 256 Zeichen, der Pfad der Code App ist länger. Die Antwort
 * liest MSAL per Polling direkt aus dem Popup (gleicher Ursprung), die Seite dort muss nichts tun.
 */
export const redirectUri = () => `${window.location.origin}/`;

/** true, wenn diese Seite gerade als Antwortseite eines Anmelde-Popups geladen wurde */
export function isAuthPopupResponse(): boolean {
  const raw = `${window.location.hash}${window.location.search}`;
  return /[#?&](code|error)=/.test(raw) && /[#?&]state=/.test(raw);
}

/** Im Anmelde-Popup: Ergebnis an das Hauptfenster weitergeben und Popup schließen */
export async function finishAuthPopup() {
  const { broadcastResponseToMainFrame } = await import('@azure/msal-browser/redirect-bridge');
  await broadcastResponseToMainFrame();
}

