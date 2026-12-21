import { useEffect, useMemo, useState } from 'react';
import { LocationRegular, SearchRegular, PersonWalkingRegular, CallRegular, DirectionsRegular, DismissRegular, DocumentEditRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { AccountMap } from '../components/AccountMap';
import { NavigateButton } from '../components/NavigateButton';
import { Avatar, Badge, Button, EmptyState, LinkButton, Notice, Segmented, TextInput, cx } from '../components/ui';
import { appConfig } from '../config/appConfig';
import { distanceKm, formatAddress, formatDistance, multiStopRouteUrl, orderByNearestNeighbour } from '../lib/geo';
import type { Account } from '../domain/types';

interface Props {
  onStart: (a: Account) => void;
  onOpenReport: (id: string) => void;
}

type Filter = 'alle' | 'kunde' | 'interessent';
const maxRadius = 300;

/** Karte mit Firmen in der Nähe – inkl. Navigation und spontanem Besuch. */
export function MapPage({ onStart, onOpenReport }: Props) {
  const { provider, position, positionError, locate, accounts, reports, mapKey } = useApp();
  const [radius, setRadius] = useState(appConfig.map.nearbyRadiusKm);
  const [nearby, setNearby] = useState<Account[]>([]);
  const [filter, setFilter] = useState<Filter>('alle');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Account>();

  useEffect(() => {
    if (!position) return;
    let cancelled = false;
    provider.getAccountsInArea(position.latitude, position.longitude, radius).then((list) => !cancelled && setNearby(list));
    return () => { cancelled = true; };
  }, [provider, position, radius]);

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

  const draft = selected && reports.find((r) => r.accountId === selected.id && r.status !== 'synchronisiert');
  const route = () => {
    if (!position) return;
    window.open(multiStopRouteUrl(orderByNearestNeighbour(position, list.slice(0, 9))), '_blank', 'noopener');
  };
  const counts = {
    alle: source.length,
    kunde: source.filter((a) => a.kind === 'kunde').length,
    interessent: source.filter((a) => a.kind === 'interessent').length,
  };

  return (
    <div className="map-layout">
      <div className="map-side">
        <div className="section-head">
          <div>
            <h2 style={{ fontSize: 22 }}>Firmen in der Nähe</h2>
            <p>{searching ? `${list.length} Treffer in allen Firmen` : position ? `${list.length} im Umkreis von ${radius} km` : `${list.length} Firmen`}</p>
          </div>
          {position && list.length > 1 && <Button size="sm" variant="secondary" icon={<DirectionsRegular />} onClick={route}>Route planen</Button>}
        </div>
        {!mapKey && provider.mode === 'dataverse' && (
          <Notice tone="warning" title="Kartenhintergrund fehlt">
            In MODUS Master ist noch kein Azure-Maps-Schlüssel hinterlegt (Umgebungsvariable „Azure Maps Schlüssel (Besuchsbericht)“). Firmen, Entfernungen und Navigation funktionieren trotzdem.
          </Notice>
        )}
        {positionError && <Notice tone="warning">{positionError} Es werden alle Firmen angezeigt.</Notice>}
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
              <div key={a.id} role="button" tabIndex={0} className={cx('acc-row', selected?.id === a.id && 'active')} onClick={() => setSelected(a)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(a))}>
                <Avatar name={a.name} size={36} tone={a.kind === 'interessent' ? 'orange' : undefined} />
                <span className="info">
                  <strong>{a.name}</strong>
                  <span>{[a.industry, a.city].filter(Boolean).join(' · ') || '–'}</span>
                </span>
                {a.distance != null && <span className="acc-dist">{formatDistance(a.distance)}</span>}
                <NavigateButton account={a} compact />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="map-wrap">
        <AccountMap accounts={list} position={position} radiusKm={position && !searching ? radius : undefined} selectedId={selected?.id} onSelect={setSelected} />
        <div className="map-float">
          <div className="input-icon">
            <SearchRegular />
            <TextInput type="search" placeholder="Firma oder Ort suchen" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button variant="secondary" icon={<LocationRegular />} onClick={() => locate()} aria-label="Mein Standort" />
        </div>
        {selected && (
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
                <Button variant="accent" icon={<PersonWalkingRegular />} onClick={() => onStart(selected)}>Spontanbesuch</Button>
              )}
              {selected.phone && <LinkButton href={`tel:${selected.phone}`} icon={<CallRegular />} aria-label="Anrufen" />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
