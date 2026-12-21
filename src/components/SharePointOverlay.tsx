import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DismissRegular, OpenRegular, FolderOpenRegular, ArrowClockwiseRegular, FolderRegular, DocumentRegular, DocumentPdfRegular,
  DocumentTextRegular, ImageRegular, TableRegular, SlideTextRegular, VideoRegular, FolderZipRegular, ChevronRightRegular, PersonKeyRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { appConfig } from '../config/appConfig';
import { getGraphToken } from '../lib/agentsSdk';
import { listChildren, resolveFolder, type DriveEntry } from '../lib/sharePointGraph';
import { Button, EmptyState, LinkButton, Notice, Spinner } from './ui';

const fileIcon = (name: string) => {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return <DocumentPdfRegular />;
  if (['doc', 'docx', 'txt', 'rtf', 'odt', 'msg', 'eml'].includes(ext)) return <DocumentTextRegular />;
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return <TableRegular />;
  if (['ppt', 'pptx', 'odp'].includes(ext)) return <SlideTextRegular />;
  if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'heic', 'webp', 'svg'].includes(ext)) return <ImageRegular />;
  if (['mp4', 'mov', 'avi', 'wmv'].includes(ext)) return <VideoRegular />;
  if (['zip', '7z', 'rar'].includes(ext)) return <FolderZipRegular />;
  return <DocumentRegular />;
};
const fmtSize = (b?: number) => (b == null ? '' : b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { dateStyle: 'medium' }) : '');

/** Demo-Inhalte, damit sich die Ansicht ohne Anmeldung ausprobieren lässt */
const demoTree: Record<string, DriveEntry[]> = {
  root: [
    { id: 'f1', driveId: 'd', name: 'Angebote', webUrl: '#', isFolder: true, childCount: 2 },
    { id: 'f2', driveId: 'd', name: 'Projekte', webUrl: '#', isFolder: true, childCount: 0 },
    { id: 'x1', driveId: 'd', name: 'Rahmenvertrag 2026.pdf', webUrl: '#', isFolder: false, size: 482000, modified: '2026-11-03T10:00:00Z', modifiedBy: 'Anna Innendienst' },
    { id: 'x2', driveId: 'd', name: 'Besuchsnotizen.docx', webUrl: '#', isFolder: false, size: 38000, modified: '2026-12-01T10:00:00Z', modifiedBy: 'Ich' },
  ],
  f1: [
    { id: 'x3', driveId: 'd', name: 'AN-2026_0112.pdf', webUrl: '#', isFolder: false, size: 210000, modified: '2026-10-12T10:00:00Z' },
    { id: 'x4', driveId: 'd', name: 'Kalkulation.xlsx', webUrl: '#', isFolder: false, size: 64000, modified: '2026-10-11T10:00:00Z' },
  ],
  f2: [],
};

/** SharePoint-Ablage der Firma als Overlay mit eigener Ordneransicht (Microsoft Graph, nur online). */
export function SharePointOverlay({ accountId, accountName, onClose }: { accountId: string; accountName: string; onClose: () => void }) {
  const { provider, agentClientIds } = useApp();
  const demo = provider.mode === 'demo';
  const auth = useMemo(() => {
    const a = appConfig.copilotAgents.find((x) => x.agentsSdk);
    const clientId = a?.agentsSdk?.clientId || (a ? agentClientIds[a.id] : '');
    return a?.agentsSdk && clientId ? { tenantId: a.agentsSdk.tenantId, clientId } : undefined;
  }, [agentClientIds]);

  const [rootUrl, setRootUrl] = useState<string>();
  const [path, setPath] = useState<DriveEntry[]>([]);
  const [items, setItems] = useState<DriveEntry[]>();
  const [error, setError] = useState<string>();
  const [needsLogin, setNeedsLogin] = useState(false);
  const [busy, setBusy] = useState(true);

  const load = useCallback(async (interactive: boolean, target?: DriveEntry[]) => {
    setBusy(true);
    setError(undefined);
    try {
      const url = rootUrl ?? (await provider.getSharePointUrl(accountId));
      setRootUrl(url);
      if (demo) {
        const trail = target ?? [{ id: 'root', driveId: 'd', name: accountName, webUrl: url, isFolder: true }];
        setPath(trail);
        setItems(demoTree[trail[trail.length - 1].id] ?? []);
        return;
      }
      if (!auth) throw new Error('Für die SharePoint-Ansicht fehlt die App-Registrierung (Umgebungsvariable modus_MoviClientId).');
      const token = await getGraphToken(auth, interactive);
      if (!token) { setNeedsLogin(true); return; }
      setNeedsLogin(false);
      const trail = target ?? [await resolveFolder(token, url)];
      setPath(trail);
      setItems(await listChildren(token, trail[trail.length - 1]));
    } catch (e) {
      const err = e as Error & { status?: number; errorCode?: string };
      setError(err.message);
      setItems(undefined);
    } finally {
      setBusy(false);
    }
  }, [accountId, accountName, auth, demo, provider, rootUrl]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(false));
    return () => window.clearTimeout(t);
    // nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const current = path[path.length - 1];
  const openUrl = current?.webUrl && current.webUrl !== '#' ? current.webUrl : rootUrl;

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
          {!needsLogin && <Button variant="ghost" size="sm" icon={<ArrowClockwiseRegular />} onClick={() => load(false, path.length ? path : undefined)} aria-label="Neu laden" disabled={busy} />}
          {openUrl && <LinkButton size="sm" href={openUrl} target="_blank" rel="noopener noreferrer" icon={<OpenRegular />}>In SharePoint öffnen</LinkButton>}
          <Button variant="ghost" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />
        </header>

        {path.length > 0 && (
          <nav className="sp-crumbs" aria-label="Ordnerpfad">
            {path.map((p, i) => (
              <span key={p.id} className="sp-crumb">
                {i > 0 && <ChevronRightRegular />}
                <button type="button" disabled={i === path.length - 1 || busy} onClick={() => load(false, path.slice(0, i + 1))}>{i === 0 ? accountName : p.name}</button>
              </span>
            ))}
          </nav>
        )}

        <div className="sp-body">
          {busy && <div className="sp-center"><Spinner label="Lade SharePoint…" /></div>}
          {!busy && needsLogin && (
            <div className="sp-center">
              <EmptyState icon={<PersonKeyRegular />} title="Bei SharePoint anmelden" action={<Button variant="primary" onClick={() => load(true)}>Anmelden</Button>}>
                Einmalig anmelden, damit die App die Ordner Ihrer Kunden lesen darf.
              </EmptyState>
            </div>
          )}
          {!busy && error && <div className="sp-center"><Notice tone="warning" title="SharePoint-Ordner nicht verfügbar" action={<Button size="sm" onClick={() => load(true, path.length ? path : undefined)}>Erneut versuchen</Button>}>{error}</Notice></div>}
          {!busy && !error && items && items.length === 0 && <div className="sp-center"><EmptyState icon={<FolderRegular />} title="Ordner ist leer" /></div>}
          {!busy && !error && items && items.length > 0 && (
            <div className="sp-list">
              {items.map((it) =>
                it.isFolder ? (
                  <button key={it.id} type="button" className="sp-item" onClick={() => load(false, [...path, it])}>
                    <span className="sp-item-icon folder"><FolderRegular /></span>
                    <span className="info"><strong>{it.name}</strong><small>{it.childCount != null ? `${it.childCount} Element${it.childCount === 1 ? '' : 'e'}` : 'Ordner'}</small></span>
                    <ChevronRightRegular />
                  </button>
                ) : (
                  <a key={it.id} className="sp-item" href={it.webUrl} target="_blank" rel="noopener noreferrer">
                    <span className="sp-item-icon">{fileIcon(it.name)}</span>
                    <span className="info"><strong>{it.name}</strong><small>{[fmtDate(it.modified), it.modifiedBy, fmtSize(it.size)].filter(Boolean).join(' · ')}</small></span>
                    <OpenRegular />
                  </a>
                ),
              )}
            </div>
          )}
        </div>
        <footer className="sp-foot">Dateien öffnen sich in einem neuen Tab (Office im Browser).</footer>
      </div>
    </div>
  );
}
