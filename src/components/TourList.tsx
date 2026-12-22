import { useEffect, useState } from 'react';
import { DirectionsRegular, AddRegular, CalendarLtrRegular, ChevronRightRegular, VehicleCarRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { TourSummary } from '../domain/types';
import { Badge, Button, Spinner, cx, type Tone } from './ui';

const statusInfo: Record<TourSummary['status'], { label: string; tone: Tone }> = {
  geplant: { label: 'Geplant', tone: 'info' },
  unterwegs: { label: 'Unterwegs', tone: 'warning' },
  abgeschlossen: { label: 'Abgeschlossen', tone: 'success' },
  abgebrochen: { label: 'Abgebrochen', tone: 'neutral' },
};
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayLabel = (iso: string) => {
  const t = todayIso();
  if (iso === t) return 'Heute';
  const d = new Date(`${iso}T12:00:00`);
  const diff = Math.round((d.getTime() - new Date(`${t}T12:00:00`).getTime()) / 86400000);
  if (diff === 1) return 'Morgen';
  if (diff === -1) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
};
const hm = (min?: number) => (min == null ? '' : min < 60 ? `${Math.round(min)} Min.` : `${Math.floor(min / 60)} Std. ${Math.round(min % 60)} Min.`);

/** Gespeicherte Touren auf der Startseite: anstehende zuerst, danach die letzten vergangenen */
export function TourList({ refresh, onOpen, onNew, onWeek, limit = 4 }: { refresh: number; onOpen: (id: string) => void; onNew: () => void; onWeek: () => void; limit?: number }) {
  const { provider, online } = useApp();
  const [state, setState] = useState<{ key: number; tours?: TourSummary[]; error?: string }>();
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    provider.listTours()
      .then((tours) => !cancelled && setState({ key: refresh, tours }))
      .catch((e: Error) => !cancelled && setState({ key: refresh, error: e.message }));
    return () => { cancelled = true; };
  }, [provider, online, refresh]);

  const t = todayIso();
  const all = state?.tours ?? [];
  const upcoming = all.filter((x) => x.date >= t).sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter((x) => x.date < t);
  const list = [...upcoming, ...past];
  const shown = showAll ? list : list.slice(0, limit);

  return (
    <section className="card">
      <div className="panel-head">
        <div className="section-head">
          <div><h2>Touren</h2><p>{upcoming.length ? `${upcoming.length} anstehend` : 'Gespeicherte Routen'}</p></div>
          <div className="tour-actions">
            <Button size="sm" variant="secondary" icon={<CalendarLtrRegular />} onClick={onWeek}>Woche</Button>
            <Button size="sm" variant="secondary" icon={<AddRegular />} onClick={onNew} aria-label="Neue Tour" />
          </div>
        </div>
      </div>
      {!online && <p className="muted tour-empty">Touren sind nur online verfügbar.</p>}
      {online && !state && <Spinner size="sm" label="Lade Touren …" />}
      {state?.error && <p className="muted tour-empty">Touren konnten nicht geladen werden: {state.error}</p>}
      {state?.tours && !list.length && (
        <button type="button" className="tour-empty-cta" onClick={onNew}>
          <DirectionsRegular />
          <span><strong>Noch keine Tour gespeichert</strong><small>Auf der Karte Firmen antippen, Route berechnen und speichern.</small></span>
        </button>
      )}
      {shown.map((x) => (
        <button key={x.id} type="button" className={cx('tour-row', x.date === t && 'today', x.date < t && 'past')} onClick={() => onOpen(x.id)}>
          <span className="tour-day">{dayLabel(x.date)}</span>
          <span className="visit-main">
            <strong>{x.name}</strong>
            <span className="visit-meta">
              {[x.stopCount != null && `${x.stopCount} Stopp${x.stopCount === 1 ? '' : 's'}`, x.distanceKm != null && `${x.distanceKm.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`, hm(x.durationMinutes)].filter(Boolean).join(' · ')}
            </span>
          </span>
          {x.status !== 'geplant' ? <Badge tone={statusInfo[x.status].tone}>{statusInfo[x.status].label}</Badge> : x.date === t ? <VehicleCarRegular className="tour-car" /> : null}
          <ChevronRightRegular className="chev" />
        </button>
      ))}
      {list.length > limit && <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Weniger anzeigen' : `Alle ${list.length} Touren`}</Button>}
    </section>
  );
}
