import { useEffect, useState } from 'react';
import { DismissRegular, OpenRegular, FolderOpenRegular, ArrowClockwiseRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { Button, LinkButton, Notice, Spinner } from './ui';

/** SharePoint-Ablage der Firma als großes Overlay – wie das iFrame auf dem CRM-Formular (nur online). */
export function SharePointOverlay({ accountId, accountName, onClose }: { accountId: string; accountName: string; onClose: () => void }) {
  const { provider } = useApp();
  const [result, setResult] = useState<{ url?: string; error?: string }>();
  const [frameKey, setFrameKey] = useState(0);
  const [blocked, setBlocked] = useState<string>();

  // Sperrt die Sicherheitsrichtlinie (CSP) das iFrame, meldet der Browser die blockierte Adresse
  useEffect(() => {
    const onViolation = (e: SecurityPolicyViolationEvent) => {
      if (/frame-src|child-src|default-src/.test(e.effectiveDirective)) setBlocked(e.blockedURI || 'unbekannt');
    };
    document.addEventListener('securitypolicyviolation', onViolation);
    return () => document.removeEventListener('securitypolicyviolation', onViolation);
  }, []);

  useEffect(() => {
    let cancelled = false;
    provider
      .getSharePointUrl(accountId)
      .then((url) => !cancelled && setResult({ url }))
      .catch((e: Error) => !cancelled && setResult({ error: e.message }));
    return () => { cancelled = true; };
  }, [provider, accountId]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div className="sp-root" role="dialog" aria-modal="true" aria-label={`SharePoint-Ablage ${accountName}`}>
      <div className="sp-backdrop" onClick={onClose} />
      <div className="sp-window">
        <header className="sp-head">
          <span className="sp-icon"><FolderOpenRegular /></span>
          <div className="grow">
            <h2>Dokumente</h2>
            <p>SharePoint-Ablage · {accountName}</p>
          </div>
          {result?.url && <Button variant="ghost" size="sm" icon={<ArrowClockwiseRegular />} onClick={() => { setBlocked(undefined); setFrameKey((k) => k + 1); }} aria-label="Neu laden" />}
          {result?.url && <LinkButton size="sm" href={result.url} target="_blank" rel="noopener noreferrer" icon={<OpenRegular />}>In SharePoint öffnen</LinkButton>}
          <Button variant="ghost" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />
        </header>
        <div className="sp-body">
          {!result && <div className="sp-center"><Spinner label="Ermittle SharePoint-Ordner…" /></div>}
          {result?.error && <div className="sp-center"><Notice tone="warning" title="Keine SharePoint-Ablage">{result.error}</Notice></div>}
          {result?.url && <iframe key={frameKey} className="sp-frame" src={result.url} title={`SharePoint ${accountName}`} />}
        </div>
        {blocked ? (
          <footer className="sp-foot sp-blocked">Die Einbettung wurde von der Sicherheitsrichtlinie blockiert (Adresse: {blocked}). „In SharePoint öffnen“ funktioniert trotzdem.</footer>
        ) : result?.url && <footer className="sp-foot">Bleibt die Ansicht leer oder fragt nach einer Anmeldung? Dann „In SharePoint öffnen“ nutzen.</footer>}
      </div>
    </div>
  );
}
