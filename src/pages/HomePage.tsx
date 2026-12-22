import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { LocationCheckmarkRegular,
  ClipboardTaskListLtrRegular, PersonWalkingRegular, ArrowRightRegular, SearchRegular, ArrowClockwiseRegular,
  CalendarLtrRegular, PersonRegular, LocationRegular, ChevronRightRegular, DocumentEditRegular, CallRegular,
  DocumentAddRegular, MapRegular, CloudArrowUpRegular, ErrorCircleRegular, BuildingRegular, DirectionsRegular, DismissRegular,
} from '@fluentui/react-icons';
import { useApp, type NewReportOptions } from '../AppState';
import { NavigateButton } from '../components/NavigateButton';
import { TourList } from '../components/TourList';
import { ReasonBadge } from '../components/ReasonBadge';
import { Badge, Button, EmptyState, LinkButton, Notice, Segmented, Spinner, TextInput, cx } from '../components/ui';
import { distanceKm, formatAddress, formatDistance, multiStopRouteUrl } from '../lib/geo';
import type { Account, RemoteReportSummary, VisitMode, VisitReport } from '../domain/types';

interface Props {
  onOpenReport: (id: string) => void;
  onStart: (mode: VisitMode, account?: Account, subject?: string, opts?: NewReportOptions) => void;
  onMap: () => void;
  onOpenTour: (id: string) => void;
  onNewTour: () => void;
  onWeek: () => void;
  tourRefresh: number;
}

type Tab = 'alle' | 'mit' | 'ohne';
type Panel = 'weiter' | 'touren' | 'termine' | 'naehe';

const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return { day: d.getDate(), month: d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '') };
};
const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function HomePage({ onOpenReport, onStart, onMap, onOpenTour, onNewTour, onWeek, tourRefresh }: Props) {
  const { loading, plannedVisits, accounts, accountById, position, host, reports, questionnaires, provider, openRemoteReport, online } = useApp();

  // ---------- Berichte aus Dataverse ----------
  const [tab, setTab] = useState<Tab>('alle');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<RemoteReportSummary[]>([]);
  const [next, setNext] = useState<string>();
  const [listBusy, setListBusy] = useState(false);
  const [listError, setListError] = useState<string>();
  const [opening, setOpening] = useState<string>();

  useEffect(() => {
    const t = setTimeout(() => setQuery(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    async (append?: string) => {
      setListBusy(true);
      setListError(undefined);
      try {
        const page = await provider.listReports(query, append);
        setItems((prev) => (append ? [...prev, ...page.items] : page.items));
        setNext(page.next);
      } catch (e) {
        setListError((e as Error).message);
      } finally {
        setListBusy(false);
      }
    },
    [provider, query],
  );

  useEffect(() => {
    if (loading || !online) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, loading, online]);

  const filtered = items.filter((r) => (tab === 'alle' ? true : tab === 'mit' ? !!r.questionnaireId : !r.questionnaireId));
  const counts = { alle: items.length, mit: items.filter((r) => r.questionnaireId).length, ohne: items.filter((r) => !r.questionnaireId).length };

  const open = async (r: RemoteReportSummary) => {
    setOpening(r.remoteId);
    try {
      const local = await openRemoteReport(r.remoteId);
      onOpenReport(local.id);
    } catch (e) {
      setListError(`Bericht konnte nicht geöffnet werden: ${(e as Error).message}`);
    } finally {
      setOpening(undefined);
    }
  };

  // ---------- Termine & Entwürfe ----------
  const [now] = useState(() => Date.now());
  const visits = useMemo(
    () =>
      plannedVisits
        .map((v) => ({ ...v, account: accountById(v.accountId) }))
        .filter((v): v is typeof v & { account: Account } => !!v.account && new Date(v.start).getTime() > now - 12 * 3600e3)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [plannedVisits, accountById, now],
  );
  const todayKey = new Date().toDateString();
  const today = visits.filter((v) => new Date(v.start).toDateString() === todayKey);
  const open_ = reports.filter((r) => r.status !== 'synchronisiert');
  const nearby = useMemo(
    () =>
      position
        ? accounts
            .filter((a) => a.latitude != null && a.longitude != null)
            .map((a) => ({ a, d: distanceKm(position.latitude, position.longitude, a.latitude!, a.longitude!) }))
            .sort((x, y) => x.d - y.d)
            .slice(0, 10)
        : [],
    [accounts, position],
  );

  const startFromAppointment = (account: Account, subject: string, appointmentId: string, checkIn = false) => {
    const existing = reports.find((r) => r.appointmentId === appointmentId && r.status !== 'synchronisiert');
    if (existing) onOpenReport(existing.id);
    else onStart('questionnaire', account, subject, { appointmentId, checkIn });
  };

  const progress = (r: VisitReport) => {
    const q = questionnaires.find((x) => x.id === r.questionnaireId);
    if (!q?.questions.length) return r.notes ? 100 : 0;
    const done = q.questions.filter((x) => { const v = r.answers[x.id]; return v != null && v !== '' && !(Array.isArray(v) && !v.length); }).length;
    return Math.round((done / q.questions.length) * 100);
  };

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const firstName = host.userName?.split(' ')[0];

  // ---------- Funktionspanel ----------
  const [panel, setPanel] = useState<Panel>();
  useEffect(() => {
    if (!panel) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setPanel(undefined);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [panel]);
  const nextVisit = visits[0];
  const panels: { id: Panel; label: string; hint: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'weiter', label: 'Weiterarbeiten', icon: <DocumentEditRegular />, count: open_.length,
      hint: open_.length ? `${open_.length} offene${open_.length === 1 ? 'r' : ''} Entw${open_.length === 1 ? 'urf' : 'ürfe'}` : 'Keine offenen Entwürfe' },
    { id: 'touren', label: 'Touren', icon: <DirectionsRegular />, hint: 'Planen, Woche, gespeicherte Routen' },
    { id: 'termine', label: 'Termine', icon: <CalendarLtrRegular />, count: today.length,
      hint: nextVisit ? `Nächster: ${new Date(nextVisit.start).toDateString() === todayKey ? time(nextVisit.start) : dayMonth(nextVisit.start).day + '. ' + dayMonth(nextVisit.start).month} · ${nextVisit.account.name}` : 'Keine Termine in 14 Tagen' },
    { id: 'naehe', label: 'In der Nähe', icon: <LocationRegular />,
      hint: nearby[0] ? `${nearby[0].a.name} · ${formatDistance(nearby[0].d)}` : position ? 'Keine Firma mit Koordinaten' : 'Standort nicht freigegeben' },
  ];

  if (loading) return <div className="page-loading"><Spinner size="lg" label="Lade Daten aus MODUS Master…" /></div>;

  return (
    <>
      <section className="hero">
        <div>
          <span className="date-pill"><CalendarLtrRegular /> {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <div className="eyebrow">Nah am Kunden</div>
          <h1>{greeting}{firstName ? `, ${firstName}` : ''}.<span>Gute Gespräche – klar dokumentiert.</span></h1>
          <p>Termine vorbereiten, Fragebogen im Gespräch ausfüllen, Notizen diktieren und den Bericht direkt ins CRM senden.</p>
        </div>
        <div className="hero-stats">
          <div className="stat"><strong>{today.length}</strong><span>Termine heute</span></div>
          <div className="stat"><strong>{open_.length}</strong><span>Offene Entwürfe</span></div>
          <div className="stat"><strong>{counts.alle}{next ? '+' : ''}</strong><span>Berichte im CRM</span></div>
        </div>
      </section>

      <div className="start-grid">
        <button className="start-card primary" onClick={() => onStart('questionnaire')}>
          <span className="start-icon"><ClipboardTaskListLtrRegular /></span>
          <div><h3>Besuch mit Fragebogen</h3><p>Geplantes Gespräch Schritt für Schritt begleiten</p></div>
          <ArrowRightRegular className="start-arrow" />
        </button>
        <button className="start-card secondary" onClick={() => onStart('spontaneous')}>
          <span className="start-icon"><PersonWalkingRegular /></span>
          <div><h3>Spontanbesuch starten</h3><p>Kurz vorbeigeschaut? In einer Minute festgehalten</p></div>
          <ArrowRightRegular className="start-arrow" />
        </button>
      </div>

      <div className="func-bar" role="toolbar" aria-label="Funktionen">
        {panels.map((x) => (
          <button key={x.id} type="button" className={cx('func-tile', `ft-${x.id}`, panel === x.id && 'on')} onClick={() => setPanel(x.id)} aria-haspopup="dialog">
            <span className="func-icon">{x.icon}{x.count != null && x.count > 0 && <b>{x.count}</b>}</span>
            <span className="func-text"><strong>{x.label}</strong><small>{x.hint}</small></span>
            <ChevronRightRegular className="chev" />
          </button>
        ))}
      </div>

      <div className="home-grid">
        <section className="card">
          <div className="panel-head">
            <div className="section-head">
              <div>
                <h2>Besuchsberichte</h2>
                <p>Aus MODUS Master · zum Bearbeiten antippen</p>
              </div>
              <Button size="sm" variant="ghost" icon={<ArrowClockwiseRegular />} busy={listBusy} disabled={!online} onClick={() => load()}>Aktualisieren</Button>
            </div>
            <div className="toolbar">
              <Segmented
                label="Filter"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'alle', label: 'Alle', count: counts.alle },
                  { value: 'mit', label: 'Mit Fragebogen', count: counts.mit },
                  { value: 'ohne', label: 'Ohne', count: counts.ohne },
                ]}
              />
              <div className="input-icon">
                <SearchRegular />
                <TextInput type="search" placeholder="Thema suchen…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
          </div>
          {listError && <div style={{ padding: 16 }}><Notice tone="danger">{listError}</Notice></div>}
          {!online && <div style={{ padding: 16 }}><Notice tone="warning">Offline – die Berichtsliste wird geladen, sobald wieder Netz da ist.</Notice></div>}
          {listBusy && items.length === 0 ? (
            <div className="page-loading" style={{ padding: 40 }}><Spinner label="Lade Berichte…" /></div>
          ) : filtered.length === 0 ? (
            <EmptyState icon={<DocumentEditRegular />} title={query ? 'Keine Treffer' : 'Noch keine Berichte'}>
              {query ? `Kein Bericht mit „${query}“ im Thema.` : 'Starten Sie oben einen Besuch – der Bericht erscheint hier nach dem Senden.'}
            </EmptyState>
          ) : (
            <div>
              {filtered.map((r) => {
                const dm = dayMonth(r.visitDate || r.modifiedOn || new Date().toISOString());
                const local = reports.find((x) => x.remoteId === r.remoteId && x.status !== 'synchronisiert');
                const q = questionnaires.find((x) => x.id === r.questionnaireId);
                return (
                  <button key={r.remoteId} className="visit-row" onClick={() => open(r)} disabled={!!opening}>
                    <span className="date-tile"><strong>{dm.day}</strong><span>{dm.month}</span></span>
                    <span className="visit-main">
                      <strong>{r.subject || 'Ohne Thema'}</strong>
                      <span className="visit-meta">
                        <span><BuildingRegular />{r.accountName || '–'}</span>
                        {r.contactName && <span><PersonRegular />{r.contactName}</span>}
                        {r.location && <span><LocationRegular />{r.location}</span>}
                      </span>
                    </span>
                    <span className="visit-side">
                      {opening === r.remoteId ? <Spinner size="sm" /> : (
                        <span className="badge-row">
                          {q ? <Badge tone="brand">{q.name}</Badge> : r.questionnaireId ? <Badge tone="brand">Fragebogen</Badge> : r.reason !== 4 && <Badge tone="warning">Spontan</Badge>}
                          <ReasonBadge reason={r.reason} />
                        </span>
                      )}
                      {local && <Badge tone="info" dot>Lokal geändert</Badge>}
                    </span>
                    <ChevronRightRegular className="chev" />
                  </button>
                );
              })}
              {next && (
                <div className="list-foot">
                  <Button variant="secondary" busy={listBusy} onClick={() => load(next)}>Weitere laden</Button>
                </div>
              )}
            </div>
          )}
        </section>

      </div>

      {panel && (
        <div className="func-sheet-root" role="dialog" aria-modal="true" aria-label={panels.find((x) => x.id === panel)?.label}>
          <div className="func-backdrop" onClick={() => setPanel(undefined)} />
          <aside className="func-sheet">
            <nav className="func-tabs">
              <div className="func-tab-scroll">
              {panels.map((x) => (
                <button key={x.id} type="button" className={cx(panel === x.id && 'on')} onClick={() => setPanel(x.id)}>
                  {x.icon}<span>{x.label}</span>{x.count != null && x.count > 0 && <b>{x.count}</b>}
                </button>
              ))}
              </div>
              <Button variant="ghost" icon={<DismissRegular />} onClick={() => setPanel(undefined)} aria-label="Schließen" className="func-close" />
            </nav>
            <div className="func-body">
              {panel === 'weiter' && (
            <section className="card">
              <div className="panel-head"><div className="section-head"><h2>Weiterarbeiten</h2><Badge tone="warning">{open_.length}</Badge></div></div>
              {open_.length === 0 && <EmptyState icon={<DocumentEditRegular />} title="Alles erledigt">Keine offenen Entwürfe – neue Besuche erscheinen hier, bis sie im CRM sind.</EmptyState>}
              {open_.map((r) => {
                const p = progress(r);
                return (
                  <button key={r.id} className="draft" onClick={() => onOpenReport(r.id)}>
                    {r.status === 'fehler' ? (
                      <span className="empty-icon" style={{ width: 38, height: 38, borderRadius: 12, fontSize: 20, margin: 0, color: 'var(--red)', background: 'var(--red-soft)' }}><ErrorCircleRegular /></span>
                    ) : r.status === 'bereit' ? (
                      <span className="empty-icon" style={{ width: 38, height: 38, borderRadius: 12, fontSize: 20, margin: 0 }}><CloudArrowUpRegular /></span>
                    ) : (
                      <span className="progress-ring" style={{ ['--p' as string]: p }} data-label={`${p}%`} />
                    )}
                    <span className="visit-main">
                      <strong style={{ fontSize: 14 }}>{r.accountName || 'Kunde noch offen'} <ReasonBadge reason={r.reason} size="sm" /></strong>
                      <span className="visit-meta">
                        {r.status === 'fehler' ? 'Senden fehlgeschlagen' : r.status === 'bereit' ? 'Wartet auf Netz' : `${r.mode === 'spontaneous' ? 'Spontan' : 'Fragebogen'} · ${new Date(r.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`}
                      </span>
                    </span>
                    <ChevronRightRegular className="chev" />
                  </button>
                );
              })}
            </section>
              )}
              {panel === 'touren' && <TourList refresh={tourRefresh} onOpen={onOpenTour} onNew={onNewTour} onWeek={onWeek} limit={50} />}
              {panel === 'termine' && (
            <section className="card">
            <div className="panel-head">
              <div className="section-head">
                <div><h2>Termine</h2><p>Heute und die nächsten 14 Tage</p></div>
                {today.length > 1 && (
                  <Button size="sm" variant="secondary" icon={<MapRegular />} onClick={() => window.open(multiStopRouteUrl(today.map((v) => v.account)), '_blank', 'noopener')}>Tagesroute</Button>
                )}
              </div>
            </div>
            {visits.length === 0 ? (
              <EmptyState icon={<CalendarLtrRegular />} title="Keine Termine geplant">Termine mit Firmenbezug aus dem CRM erscheinen hier.</EmptyState>
            ) : (
              visits.map((v) => {
                const isToday = new Date(v.start).toDateString() === todayKey;
                const dm = dayMonth(v.start);
                return (
                  <div key={v.id} className="appt">
                    <span className={`time-tile${isToday ? ' today' : ''}`}><strong>{time(v.start)}</strong><span>{isToday ? 'heute' : `${dm.day}. ${dm.month}`}</span></span>
                    <span className="appt-main">
                      <strong>{v.account.name}</strong>
                      <span>{v.subject}</span>
                    </span>
                    <span className="appt-actions">
                      <NavigateButton account={v.account} compact />
                      {isToday && <Button size="sm" variant="accent" icon={<LocationCheckmarkRegular />} aria-label="Einchecken und Bericht beginnen" title="Einchecken" onClick={() => startFromAppointment(v.account, v.subject, v.id, true)} />}
                      <Button size="sm" variant="primary" icon={<DocumentAddRegular />} aria-label="Bericht beginnen" onClick={() => startFromAppointment(v.account, v.subject, v.id)} />
                    </span>
                  </div>
                );
              })
            )}
          </section>
              )}
              {panel === 'naehe' && (
            <section className="card">
              <div className="panel-head">
                <div className="section-head">
                  <div><h2>In Ihrer Nähe</h2><p>Für einen spontanen Besuch</p></div>
                  <Button size="sm" variant="ghost" icon={<MapRegular />} onClick={onMap}>Karte</Button>
                </div>
              </div>
              {!position && <EmptyState icon={<LocationRegular />} title="Standort unbekannt">Bitte die Standortfreigabe erlauben, dann erscheinen hier die nächsten Firmen.</EmptyState>}
              {nearby.map(({ a, d }) => (
                <div key={a.id} className="appt">
                  <span className="time-tile"><strong style={{ fontSize: 14 }}>{formatDistance(d)}</strong><span>entfernt</span></span>
                  <span className="appt-main"><strong>{a.name}</strong><span>{formatAddress(a)}</span></span>
                  <span className="appt-actions">
                    {a.phone && <LinkButton href={`tel:${a.phone}`} variant="ghost" icon={<CallRegular />} aria-label="Anrufen" className="btn-sm" />}
                    <NavigateButton account={a} compact />
                    <Button size="sm" variant="accent" icon={<LocationCheckmarkRegular />} aria-label="Einchecken und Spontanbesuch beginnen" title="Einchecken" onClick={() => onStart('spontaneous', a, `Spontanbesuch ${a.name}`, { checkIn: true })} />
                  </span>
                </div>
              ))}
            </section>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
