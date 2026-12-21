import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { AppStateProvider } from './AppState';
import { ErrorBoundary } from './components/ErrorBoundary';
import { finishAuthPopup, isAuthPopupResponse } from './lib/authPopup';

// Die Seite selbst darf nie scrollen (nur die Inhaltsbereiche). Sonst kann die App im
// Power-Apps-Player aus dem sichtbaren Bereich rutschen und es bleibt ein weißer Bildschirm.
const resetPageScroll = () => {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  for (const el of [document.documentElement, document.body]) if (el.scrollTop) el.scrollTop = 0;
};
window.addEventListener('scroll', resetPageScroll, { passive: true });
document.body.addEventListener('scroll', resetPageScroll, { passive: true });

if (isAuthPopupResponse()) {
  // Diese Seite ist die Antwort eines Anmelde-Popups (Agents SDK): Ergebnis weitergeben, App nicht starten
  document.getElementById('root')!.textContent = 'Anmeldung wird abgeschlossen…';
  void finishAuthPopup().catch((e) => { document.getElementById('root')!.textContent = `Anmeldung fehlgeschlagen: ${(e as Error).message}`; });
} else createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary title="Die App ist auf einen Fehler gestoßen">
      <AppStateProvider>
        <App />
      </AppStateProvider>
    </ErrorBoundary>
  </StrictMode>,
);
