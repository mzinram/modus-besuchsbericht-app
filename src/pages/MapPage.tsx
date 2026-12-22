import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LocationRegular, SearchRegular, PersonWalkingRegular, CallRegular, DirectionsRegular, DismissRegular, DocumentEditRegular,
  ArrowUpRegular, ArrowDownRegular, LocationCheckmarkRegular, AddRegular, CheckmarkRegular, VehicleCarRegular, SaveRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { AccountMap } from '../components/AccountMap';
import { NavigateButton } from '../components/NavigateButton';
import { Avatar, Badge, Button, Dialog, EmptyState, Field, LinkButton, Notice, Segmented, Spinner, TextInput, cx } from '../components/ui';
import { appConfig } from '../config/appConfig';
import { distanceKm, formatAddress, formatDistance, orderByNearestNeighbour } from '../lib/geo';
import { drive, driveTime, formatKm, tourNavigationUrl, type DriveRoute, type Stop } from '../lib/routing';
import type { Account, Tour } from '../domain/types';

interface Props {
  onStart: (a: Account, checkIn?: boolean) => void;
  onOpenReport: (id: string) => void;
  /** Gespeicherte Tour öffnen (aus der Tourliste der Startseite) */
  initialTourId?: string;
  /** Direkt im Planungsmodus starten (z. B. „Neue Tour“) */
  startInPlanning?: boolean;
  /** Tourdatum für eine neue Tour (aus dem Wochenplan) */
  initialDate?: string;
  /** Firmen, mit denen eine neue Tour startet (z. B. Termine eines Tages) */
  initialAccountIds?: string[];
  /** Nach dem Speichern einer Tour (Liste auf der Startseite aktualisieren) */
  onTourSaved?: () => void;
}

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDay = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : '');

type Filter = 'alle' | 'kunde' | 'interessent';
const maxRadius = 300;
/** Google Maps nimmt Start, 9 Zwischenstopps und Ziel */
const maxTourStops = 10;

interface RouteState { route?: DriveRoute; error?: string; busy: boolean }

/** Karte mit Firmen in der Nähe – inkl. Navigation und spontanem Besuch. */
export function MapPage({ onStart, onOpenReport, initialTourId, startInPlanning, initialDate, initialAccountIds, onTourSaved }: Props) {
  const { provider, position, positionError, locate, accounts, reports, mapKey, online } = useApp();
  const [radius, setRadius] = useState(appConfig.map.nearbyRadiusKm);
  const [filter, setFilter] = useState<Filter>('alle');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Account>();
  const [planning, setPlanning] = useState(!!startInPlanning || !!initialTourId);
  /** Gespeicherte Tour (Kopf) – leer = neue, noch nicht gespeicherte Tour */
  const [tourMeta, setTourMeta] = useState<{ id?: string; name: string; date: string; status: Tour['status']; stopStatus: Record<string, Tour['stops'][number]> }>();
  const [tourLoad, setTourLoad] = useState<{ busy: boolean; error?: string }>({ busy: !!initialTourId });
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveForm, setSaveForm] = useState({ name: '', date: todayIso() });
  const [saving, setSaving] = useState<{ busy: boolean; error?: string; done?: string }>({ busy: false });
  const [tour, setTour] = useState<string[]>(() => (initialAccountIds ?? []).slice(0, 10));
  const [fromMe, setFromMe] = useState(true);
  const [optimize, setOptimize] = useState(false);
  const [routeState, setRouteState] = useState<RouteState>({ busy: false });

  // Gespeicherte Tour laden
  useEffect(() => {
    if (!initialTourId) return;
    let cancelled = false;
    provider.loadTour(initialTourId)
      .then((t) => {
        if (cancelled) return;
        setTour(t.stops.map((x) => x.accountId).filter((x): x is string => !!x));
        setFromMe(t.startLat != null);
        setOptimize(false);
        setTourMeta({ id: t.id, name: t.name, date: t.date, status: t.status, stopStatus: Object.fromEntries(t.stops.filter((x) => x.accountId).map((x) => [x.accountId!, x])) });
        setTourLoad({ busy: false });
      })
      .catch((e: Error) => !cancelled && setTourLoad({ busy: false, error: e.message }));
    return () => { cancelled = true; };
  }, [provider, initialTourId]);

  // Umkreis: aus den bereits geladenen Firmen berechnen (zuverlässig, sofort) und um die
  // Dataverse-Abfrage ergänzen, falls dort weitere Firmen liegen. Fehler der Abfrage stören nicht.
  const [remoteNearby, setRemoteNearby] = useState<Account[]>([]);
  useEffect(() => {
    if (!position) return;
    let cancelled = false;
    provider
      .getAccountsInArea(position.latitude, position.longitude, radius)
      .then((list) => !cancelled && setRemoteNearby(list))
      .catch(() => !cancelled && setRemoteNearby([]));
    return () => { cancelled = true; };
  }, [provider, position, radius]);
  const nearby = useMemo(() => {
    if (!position) return [];
    const local = accounts.filter(
      (a) => a.latitude != null && a.longitude != null && distanceKm(position.latitude, position.longitude, a.latitude, a.longitude) <= radius,
    );
    const ids = new Set(local.map((a) => a.id));
    return [...local, ...remoteNearby.filter((a) => !ids.has(a.id))];
  }, [accounts, remoteNearby, position, radius]);

  // Ohne Standort oder bei einer Suche: alle Firmen; sonst die Firmen im Umkreis
  const searching = search.trim().length > 0;
  const source = position && !searching ? nearby : accounts;

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return source
      .filter((a) => filter === 'alle' || a.kind === filter)
      .filter((a) => !s || a.name.toLowerCase().includes(s) || a.city?.toLowerCase().includes(s))
      .map((a) => ({
        ...a,
        distance: position && a.latitude != null ? distanceKm(position.latitude, position.longitude, a.latitude, a.longitude!) : undefined,
      }))
      .filter((a) => searching || a.distance == null || a.distance <= radius)
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
  }, [source, filter, search, searching, position, radius]);

  /** Nächste Firmen außerhalb des Umkreises, wenn darin keine liegt */
  const nearestOutside = useMemo(() => {
    if (!position || list.length > 0 || searching) return [];
    return accounts
      .filter((a) => a.latitude != null && a.longitude != null)
      .map((a) => ({ a, d: distanceKm(position.latitude, position.longitude, a.latitude!, a.longitude!) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 5);
  }, [accounts, position, list.length, searching]);
  const suggestedRadius = nearestOutside.length ? Math.ceil(nearestOutside[Math.min(4, nearestOutside.length - 1)].d / 5) * 5 : undefined;

  /** Pins: alle Firmen (Filter und Suche gelten), nicht nur die im Umkreis – so bleiben beim Zoomen alle sichtbar */
  const pins = useMemo(() => {
    const s = search.trim().toLowerCase();
    return accounts
      .filter((a) => filter === 'alle' || a.kind === filter)
      .filter((a) => !s || a.name.toLowerCase().includes(s) || a.city?.toLowerCase().includes(s));
  }, [accounts, filter, search]);
  const listIds = useMemo(() => list.map((a) => a.id), [list]);
  const highlight = useMemo(() => new Set(listIds), [listIds]);

  // ---------- Tour ----------
  const byId = useMemo(() => new Map([...accounts, ...nearby].map((a) => [a.id, a])), [accounts, nearby]);
  const tourAccounts = tour.map((id) => byId.get(id)).filter((a): a is Account => !!a && a.latitude != null && a.longitude != null);
  const origin: Stop[] = fromMe && position ? [{ lat: position.latitude, lon: position.longitude }] : [];
  const stops: Stop[] = [...origin, ...tourAccounts.map((a) => ({ lat: a.latitude!, lon: a.longitude! }))];
  const stopsKey = stops.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(';');
  const latest = useRef({ stops, tourIds: tourAccounts.map((a) => a.id), offset: origin.length });
  useEffect(() => { latest.current = { stops, tourIds: tourAccounts.map((a) => a.id), offset: origin.length }; });

  useEffect(() => {
    const { stops: current } = latest.current;
    if (!planning || !mapKey || current.length < 2) { setRouteState({ busy: false }); return; }
    const ctl = new AbortController();
    setRouteState((r) => ({ ...r, busy: true, error: undefined }));
    const timer = window.setTimeout(() => {
      drive(mapKey, current, optimize, ctl.signal)
        .then((route) => {
          setRouteState({ route, busy: false });
          const { tourIds, offset } = latest.current;
          if (optimize && route.order.some((v, i) => v !== i)) {
            const reordered = route.order.filter((i) => i >= offset).map((i) => tourIds[i - offset]);
            if (reordered.length === tourIds.length) setTour(reordered);
          }
        })
        .catch((e: Error) => e.name !== 'AbortError' && setRouteState({ busy: false, error: e.message }));
    }, 400);
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [planning, mapKey, stopsKey, optimize]);

  const toggleTour = (a: Account) => {
    if (a.latitude == null || a.longitude == null) return;
    setTour((t) => (t.includes(a.id) ? t.filter((x) => x !== a.id) : t.length >= maxTourStops ? t : [...t, a.id]));
  };
  const move = (id: string, by: number) => {
    setTour((t) => {
      const i = t.indexOf(id), j = i + by;
      if (i < 0 || j < 0 || j >= t.length) return t;
      const c = [...t]; [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
    setOptimize(false);
  };
  const startPlanning = () => {
    setPlanning(true);
    setSelected(undefined);
    if (!position) void locate();
  };
  const suggestNearest = () => {
    const candidates = list.filter((a) => a.latitude != null && !tour.includes(a.id));
    const ordered = position ? orderByNearestNeighbour(position, candidates) : candidates;
    setTour((t) => [...t, ...ordered.map((a) => a.id)].slice(0, maxTourStops));
  };
  const route = routeState.route;
  const legs = route?.legs ?? [];

  const openSave = () => {
    setSaving({ busy: false });
    setSaveForm({
      name: tourMeta?.name ?? `Tour ${tourAccounts[0]?.city ?? tourAccounts[0]?.name ?? ''}`.trim(),
      date: tourMeta?.date ?? initialDate ?? todayIso(),
    });
    setSaveOpen(true);
  };
  const saveTour = async () => {
    if (!saveForm.name.trim()) { setSaving({ busy: false, error: 'Bitte einen Namen angeben.' }); return; }
    setSaving({ busy: true });
    const t: Tour = {
      id: tourMeta?.id,
      name: saveForm.name.trim(),
      date: saveForm.date || todayIso(),
      status: tourMeta?.status ?? 'geplant',
      startLabel: fromMe && position ? 'Mein Standort' : undefined,
      startLat: fromMe && position ? position.latitude : undefined,
      startLon: fromMe && position ? position.longitude : undefined,
      optimized: optimize,
      distanceKm: route ? route.distance / 1000 : undefined,
      durationMinutes: route ? route.duration / 60 : undefined,
      navigationUrl: stops.length >= 2 ? tourNavigationUrl(stops) : undefined,
      stops: tourAccounts.map((a, i) => {
        const leg = legs[i + origin.length - 1];
        const prev = tourMeta?.stopStatus[a.id];
        return {
          order: i + 1, accountId: a.id, name: a.name, address: formatAddress(a) || undefined, lat: a.latitude, lon: a.longitude,
          legMinutes: leg ? leg.duration / 60 : undefined, legKm: leg ? leg.distance / 1000 : undefined,
          status: prev?.status ?? 'offen', visitReportId: prev?.visitReportId,
        };
      }),
    };
    try {
      const id = await provider.saveTour(t);
      setTourMeta({ id, name: t.name, date: t.date, status: t.status, stopStatus: Object.fromEntries(t.stops.map((x) => [x.accountId!, x])) });
      setSaving({ busy: false, done: tourMeta?.id ? 'Tour aktualisiert' : 'Tour gespeichert' });
      setSaveOpen(false);
      onTourSaved?.();
    } catch (e) {
      setSaving({ busy: false, error: (e as Error).message });
    }
  };
  const newTour = () => { setTour([]); setTourMeta(undefined); setSaving({ busy: false }); setOptimize(false); };

  const draft = selected && reports.find((r) => r.accountId === selected.id && r.status !== 'synchronisiert');
  const counts = {
    alle: source.length,
    kunde: source.filter((a) => a.kind === 'kunde').length,
    interessent: source.filter((a) => a.kind === 'interessent').length,
  };

  return (
    <div className="map-layout">
      <div className={cx('map-side', planning && 'planning')}>
        <div className="section-head">
          <div>
            <h2 style={{ fontSize: 22 }}>Firmen in der Nähe</h2>
            <p>{searching ? `${list.length} Treffer in allen Firmen` : position ? `${list.length} im Umkreis von ${radius} km` : `${list.length} Firmen`}</p>
          </div>
        </div>
        {!mapKey && provider.mode === 'dataverse' && (
          <Notice tone="warning" title="Kartenhintergrund fehlt">
            In MODUS Master ist noch kein Azure-Maps-Schlüssel hinterlegt (Umgebungsvariable „Azure Maps Schlüssel (Besuchsbericht)“). Firmen, Entfernungen und Navigation funktionieren trotzdem.
          </Notice>
        )}
        {planning && (
          <div className="card route-panel">
            <div className="route-head">
              <div>
                <strong>{tourMeta ? tourMeta.name : 'Meine Tour'}</strong>
                {tourMeta ? <small className="tour-meta-line">{fmtDay(tourMeta.date)} · gespeichert</small> : initialDate && <small className="tour-meta-line">für {fmtDay(initialDate)}</small>}
                <small>
                  {routeState.busy ? 'Route wird berechnet …'
                    : route ? `${formatKm(route.distance)} · ${driveTime(route.duration)} Fahrzeit`
                    : stops.length < 2 ? 'Firmen auf der Karte oder in der Liste antippen'
                    : mapKey ? '' : 'Fahrzeit nur mit Azure-Maps-Schlüssel'}
                </small>
              </div>
              {stops.length >= 2 && (
                <LinkButton href={tourNavigationUrl(stops)} target="_blank" rel="noopener noreferrer" variant="primary" size="sm" icon={<VehicleCarRegular />}>Navigation</LinkButton>
              )}
            </div>
            <div className="route-options">
              <label className="check"><input type="checkbox" checked={fromMe} onChange={(e) => { setFromMe(e.target.checked); if (e.target.checked && !position) void locate(); }} />Start an meinem Standort</label>
              {mapKey && <label className="check"><input type="checkbox" checked={optimize} disabled={stops.length < 4} onChange={(e) => setOptimize(e.target.checked)} />Reihenfolge optimieren</label>}
            </div>
            {tourLoad.busy && <Spinner size="sm" label="Tour wird geladen …" />}
            {tourLoad.error && <Notice tone="danger" title="Tour konnte nicht geladen werden">{tourLoad.error}</Notice>}
            {saving.done && <Notice tone="success">{saving.done}</Notice>}
            {routeState.error && <Notice tone="warning">{routeState.error}</Notice>}
            <ol className="route-stops">
              {fromMe && (
                <li className="route-stop origin">
                  <span className="route-index"><LocationRegular /></span>
                  <span className="info"><strong>Mein Standort</strong><small>{position ? 'Startpunkt' : positionError ?? 'Wird bestimmt …'}</small></span>
                </li>
              )}
              {tourAccounts.map((a, i) => {
                const leg = legs[i + origin.length - 1];
                return (
                  <li key={a.id} className="route-stop">
                    <span className="route-index">{i + 1}</span>
                    <span className="info">
                      <strong>{a.name}{tourMeta?.stopStatus[a.id]?.status === 'besucht' && <Badge tone="success">besucht</Badge>}</strong>
                      <small>{[leg && `Anfahrt ${driveTime(leg.duration)} (${formatKm(leg.distance)})`, a.city].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="route-actions">
                      <Button size="sm" variant="ghost" icon={<ArrowUpRegular />} disabled={i === 0} onClick={() => move(a.id, -1)} aria-label="Nach oben" />
                      <Button size="sm" variant="ghost" icon={<ArrowDownRegular />} disabled={i === tourAccounts.length - 1} onClick={() => move(a.id, 1)} aria-label="Nach unten" />
                      <Button size="sm" variant="ghost" icon={<DismissRegular />} onClick={() => toggleTour(a)} aria-label="Aus der Tour entfernen" />
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="route-foot">
              <Button size="sm" variant="secondary" icon={<AddRegular />} disabled={tour.length >= maxTourStops || !list.length} onClick={suggestNearest}>Nächste aus der Liste</Button>
              {tour.length > 0 && <Button size="sm" variant="ghost" onClick={() => setTour([])}>Leeren</Button>}
              <span className="grow" />
              {tourMeta && <Button size="sm" variant="ghost" icon={<AddRegular />} onClick={newTour}>Neue Tour</Button>}
              <Button size="sm" variant="primary" icon={<SaveRegular />} disabled={!tourAccounts.length || !online || routeState.busy} onClick={openSave}>
                {tourMeta?.id ? 'Speichern' : 'Tour speichern'}
              </Button>
            </div>
            {!online && <small className="muted">Speichern ist nur online möglich.</small>}
            {tour.length >= maxTourStops && <small className="muted">Höchstens {maxTourStops} Firmen pro Tour.</small>}
          </div>
        )}
        {positionError && !planning && <Notice tone="warning">{positionError} Es werden alle Firmen angezeigt.</Notice>}
        <Segmented
          label="Filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'alle', label: 'Alle', count: counts.alle },
            { value: 'kunde', label: 'Kunden', count: counts.kunde },
            { value: 'interessent', label: 'Interessenten', count: counts.interessent },
          ]}
        />
        {position && (
          <div className="range">
            <div className="range-head"><span>Umkreis</span><span>{radius} km</span></div>
            <input type="range" min={1} max={Math.max(maxRadius, radius)} value={radius} onChange={(e) => setRadius(Number(e.target.value))} aria-label="Umkreis in Kilometern" />
          </div>
        )}
        {nearestOutside.length > 0 && (
          <Notice
            tone="info"
            action={suggestedRadius && suggestedRadius > radius ? <Button size="sm" variant="primary" onClick={() => setRadius(suggestedRadius)}>Auf {suggestedRadius} km</Button> : undefined}
          >
            Im Umkreis liegt keine Firma. Die nächste ist {nearestOutside[0].a.name}{nearestOutside[0].a.city ? ` in ${nearestOutside[0].a.city}` : ''} ({formatDistance(nearestOutside[0].d)}).
          </Notice>
        )}
        <div className="card" style={{ flex: 1 }}>
          <div className="map-list">
            {list.length === 0 && !nearestOutside.length && <EmptyState icon={<SearchRegular />} title="Keine Firma gefunden">Suche oder Filter anpassen.</EmptyState>}
            {list.map((a) => (
              <div key={a.id} role="button" tabIndex={0} className={cx('acc-row', (planning ? tour.includes(a.id) : selected?.id === a.id) && 'active')} onClick={() => (planning ? toggleTour(a) : setSelected(a))} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), planning ? toggleTour(a) : setSelected(a))}>
                <Avatar name={a.name} size={36} tone={a.kind === 'interessent' ? 'orange' : undefined} />
                <span className="info">
                  <strong>{a.name}</strong>
                  <span>{[a.industry, a.city].filter(Boolean).join(' · ') || '–'}</span>
                </span>
                {a.distance != null && <span className="acc-dist">{formatDistance(a.distance)}</span>}
                {planning ? (
                  <span className={cx('tour-mark', tour.includes(a.id) && 'on')} aria-hidden="true">
                    {tour.includes(a.id) ? tour.indexOf(a.id) + 1 : a.latitude == null ? '–' : <AddRegular />}
                  </span>
                ) : (
                  <NavigateButton account={a} compact />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="map-wrap">
        <AccountMap
          accounts={pins}
          focusIds={listIds}
          highlightIds={position && !searching ? highlight : undefined}
          position={position}
          radiusKm={position && !searching ? radius : undefined}
          selectedId={planning ? undefined : selected?.id}
          onSelect={planning ? toggleTour : setSelected}
          tourIds={planning ? tourAccounts.map((a) => a.id) : undefined}
          route={planning ? route?.path : null}
        />
        <div className="map-float">
          <div className="input-icon">
            <SearchRegular />
            <TextInput type="search" placeholder="Firma oder Ort suchen" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button variant="secondary" icon={<LocationRegular />} onClick={() => locate()} aria-label="Mein Standort" />
          <Button variant={planning ? 'primary' : 'secondary'} icon={planning ? <CheckmarkRegular /> : <DirectionsRegular />} onClick={() => (planning ? setPlanning(false) : startPlanning())} aria-pressed={planning} aria-label={planning ? 'Tour fertig' : 'Tour planen'}>
            {planning ? 'Tour fertig' : 'Tour planen'}
          </Button>
        </div>
        {selected && !planning && (
          <div className="selected-card">
            <div className="top">
              <Avatar name={selected.name} size={44} tone={selected.kind === 'interessent' ? 'orange' : 'navy'} />
              <div className="info">
                <strong>{selected.name}</strong>
                <span>{formatAddress(selected) || '–'}</span>
              </div>
              <Badge tone={selected.kind === 'interessent' ? 'warning' : 'brand'}>{selected.kind === 'interessent' ? 'Interessent' : 'Kunde'}</Badge>
              <Button size="sm" variant="ghost" icon={<DismissRegular />} onClick={() => setSelected(undefined)} aria-label="Schließen" />
            </div>
            <div className="actions">
              <NavigateButton account={selected} />
              {draft ? (
                <Button variant="accent" icon={<DocumentEditRegular />} onClick={() => onOpenReport(draft.id)}>Entwurf öffnen</Button>
              ) : (
                <>
                  <Button variant="accent" icon={<LocationCheckmarkRegular />} onClick={() => onStart(selected, true)}>Einchecken</Button>
                  <Button variant="secondary" icon={<PersonWalkingRegular />} onClick={() => onStart(selected)} aria-label="Spontanbesuch ohne Check-in" />
                </>
              )}
              {selected.phone && <LinkButton href={`tel:${selected.phone}`} icon={<CallRegular />} aria-label="Anrufen" />}
            </div>
          </div>
        )}
      </div>
      <Dialog
        open={saveOpen}
        title={tourMeta?.id ? 'Tour aktualisieren' : 'Tour speichern'}
        onClose={() => setSaveOpen(false)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>Abbrechen</Button>
            <Button variant="primary" icon={<SaveRegular />} busy={saving.busy} onClick={saveTour}>Speichern</Button>
          </>
        }
      >
        <div className="tour-save">
          <Field label="Name der Tour" required>{(id) => <TextInput id={id} value={saveForm.name} onChange={(e) => setSaveForm((f) => ({ ...f, name: e.target.value }))} autoFocus />}</Field>
          <Field label="Tourdatum">{(id) => <TextInput id={id} type="date" value={saveForm.date} onChange={(e) => setSaveForm((f) => ({ ...f, date: e.target.value }))} />}</Field>
          <p className="muted">{tourAccounts.length} Stopp{tourAccounts.length === 1 ? '' : 's'}{route ? ` · ${formatKm(route.distance)} · ${driveTime(route.duration)}` : ''} – gespeichert in Dataverse (Tabelle „Tour“).</p>
          {saving.error && <Notice tone="danger">{saving.error}</Notice>}
        </div>
      </Dialog>
    </div>
  );
}
