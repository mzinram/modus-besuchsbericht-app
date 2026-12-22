import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeftRegular, ChevronRightRegular, DismissRegular, AddRegular, CalendarLtrRegular, DirectionsRegular, VehicleCarRegular,
  ArrowClockwiseRegular, CalendarArrowRightRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { PlannedVisit, TourSummary } from '../domain/types';
import { Badge, Button, Spinner, cx } from './ui';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** Montag der Woche */
const mondayOf = (d: Date) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
/** ISO-Kalenderwoche */
const isoWeek = (d: Date) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
};
const hm = (min?: number) => (min == null ? '' : min < 60 ? `${Math.round(min)} Min.` : `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')} Std.`);
const time = (s: string) => new Date(s).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Wochenplan Montag–Freitag: je Tag die gespeicherten Touren und die CRM-Termine, Tour pro Tag planen. */
export function WeekPlanner({ refresh, onClose, onOpenTour, onPlanDay }: {
  refresh: number;
  onClose: () => void;
  onOpenTour: (id: string) => void;
  /** Neue Tour für einen Tag planen; optional mit den Firmen der Termine dieses Tages */
  onPlanDay: (date: string, accountIds?: string[]) => void;
}) {
  const { provider, online, accountById } = useApp();
  const [monday, setMonday] = useState(() => {
    const now = new Date();
    // Ab Freitagnachmittag und am Wochenende gleich die nächste Woche zeigen
    return mondayOf(now.getDay() === 6 || now.getDay() === 0 || (now.getDay() === 5 && now.getHours() >= 14) ? addDays(now, 3) : now);
  });
  const [reload, setReload] = useState(0);
  const days = useMemo(() => [0, 1, 2, 3, 4].map((i) => addDays(monday, i)), [monday]);
  const from = iso(days[0]);
  const to = iso(days[4]);
  const key = `${from}|${refresh}|${reload}`;
  const [data, setData] = useState<{ key: string; tours: TourSummary[]; visits: PlannedVisit[]; error?: string }>();

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    Promise.all([
      provider.listTours({ from, to }),
      provider.getPlannedVisits({ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) }).catch(() => [] as PlannedVisit[]),
    ])
      .then(([tours, visits]) => !cancelled && setData({ key, tours, visits }))
      .catch((e: Error) => !cancelled && setData({ key, tours: [], visits: [], error: e.message }));
    return () => { cancelled = true; };
  }, [provider, online, from, to, key]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const loading = online && data?.key !== key;
  const today = iso(new Date());
  const week = isoWeek(days[0]);
  const totals = useMemo(() => {
    const t = loading ? [] : data?.tours ?? [];
    return { tours: t.length, stops: t.reduce((s, x) => s + (x.stopCount ?? 0), 0), km: t.reduce((s, x) => s + (x.distanceKm ?? 0), 0), min: t.reduce((s, x) => s + (x.durationMinutes ?? 0), 0) };
  }, [data, loading]);

  return (
    <div className="wk-root" role="dialog" aria-modal="true" aria-label={`Wochenplan KW ${week}`}>
      <div className="wk-backdrop" onClick={onClose} />
      <div className="wk-window">
        <header className="wk-head">
          <span className="wk-icon"><CalendarLtrRegular /></span>
          <div className="grow">
            <span className="eyebrow">Wochenplan</span>
            <h2>KW {week} · {days[0].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} – {days[4].toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}</h2>
            <p>{totals.tours ? [`${totals.tours} Tour${totals.tours === 1 ? '' : 'en'}`, `${totals.stops} Stopps`, totals.km > 0 && `${totals.km.toLocaleString('de-DE', { maximumFractionDigits: 0 })} km`, totals.min > 0 && `${hm(totals.min)} Fahrzeit`].filter(Boolean).join(' · ') : 'Noch keine Touren in dieser Woche'}</p>
          </div>
          <div className="wk-nav">
            <Button variant="ghost" icon={<ChevronLeftRegular />} onClick={() => setMonday((m) => addDays(m, -7))} aria-label="Vorherige Woche" />
            <Button variant="ghost" size="sm" onClick={() => setMonday(mondayOf(new Date()))}>Diese Woche</Button>
            <Button variant="ghost" icon={<ChevronRightRegular />} onClick={() => setMonday((m) => addDays(m, 7))} aria-label="Nächste Woche" />
            <Button variant="ghost" icon={<ArrowClockwiseRegular />} onClick={() => setReload((r) => r + 1)} aria-label="Aktualisieren" disabled={loading} />
            <Button variant="ghost" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />
          </div>
        </header>

        <div className="wk-body">
          {!online && <p className="muted">Der Wochenplan ist nur online verfügbar.</p>}
          {data?.error && !loading && <p className="muted">Touren konnten nicht geladen werden: {data.error}</p>}
          <div className="wk-grid">
            {days.map((d) => {
              const day = iso(d);
              const tours = loading ? [] : (data?.tours ?? []).filter((t) => t.date === day);
              const visits = loading ? [] : (data?.visits ?? []).filter((v) => iso(new Date(v.start)) === day);
              const visitAccounts = [...new Set(visits.map((v) => v.accountId).filter((id) => accountById(id)?.latitude != null))];
              const past = day < today;
              return (
                <section key={day} className={cx('wk-day', day === today && 'today', past && 'past')}>
                  <header>
                    <strong>{d.toLocaleDateString('de-DE', { weekday: 'long' })}</strong>
                    <span>{d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}</span>
                    {day === today && <Badge tone="warning">Heute</Badge>}
                  </header>
                  <div className="wk-day-body">
                    {loading && <Spinner size="sm" />}
                    {tours.map((t) => (
                      <button key={t.id} type="button" className={cx('wk-tour', `st-${t.status}`)} onClick={() => onOpenTour(t.id)}>
                        <span className="wk-tour-top"><DirectionsRegular /><strong>{t.name}</strong></span>
                        <small>{[t.stopCount != null && `${t.stopCount} Stopps`, t.distanceKm != null && `${t.distanceKm.toLocaleString('de-DE', { maximumFractionDigits: 0 })} km`, hm(t.durationMinutes)].filter(Boolean).join(' · ')}</small>
                        {t.status !== 'geplant' && <Badge tone={t.status === 'abgeschlossen' ? 'success' : t.status === 'unterwegs' ? 'warning' : 'neutral'}>{t.status === 'abgeschlossen' ? 'Abgeschlossen' : t.status === 'unterwegs' ? 'Unterwegs' : 'Abgebrochen'}</Badge>}
                      </button>
                    ))}
                    {visits.length > 0 && (
                      <div className="wk-visits">
                        <span className="wk-label">Termine im CRM</span>
                        {visits.slice(0, 5).map((v) => (
                          <div key={v.id} className="wk-visit"><span>{time(v.start)}</span><span className="name">{accountById(v.accountId)?.name ?? v.subject}</span></div>
                        ))}
                        {visits.length > 5 && <small className="muted">+ {visits.length - 5} weitere</small>}
                        {visitAccounts.length > 0 && !tours.length && (
                          <button type="button" className="wk-from-visits" onClick={() => onPlanDay(day, visitAccounts)} disabled={!online}>
                            <CalendarArrowRightRegular /> Termine als Tour übernehmen
                          </button>
                        )}
                      </div>
                    )}
                    {!loading && !tours.length && !visits.length && <p className="wk-free">Noch nichts geplant</p>}
                  </div>
                  <button type="button" className="wk-add" onClick={() => onPlanDay(day)} disabled={!online || past}>
                    {tours.length ? <AddRegular /> : <VehicleCarRegular />} {tours.length ? 'Weitere Tour' : 'Tour planen'}
                  </button>
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
