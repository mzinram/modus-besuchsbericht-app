import { useEffect, useMemo, useState } from 'react';
import { Button, Caption1, Card, Input, Slider, Subtitle2, ToggleButton, MessageBar, MessageBarBody, Badge } from '@fluentui/react-components';
import { LocationRegular, SearchRegular, DocumentAddRegular, CallRegular, DirectionsRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { AccountMap } from '../components/AccountMap';
import { NavigateButton } from '../components/NavigateButton';
import { appConfig } from '../config/appConfig';
import { distanceKm, formatAddress, formatDistance, multiStopRouteUrl, orderByNearestNeighbour } from '../lib/geo';
import type { Account } from '../domain/types';

interface Props {
  onOpenReport: (id: string) => void;
}

type Filter = 'alle' | 'kunde' | 'interessent';

const maxRadius = 300;

/** Karte mit Firmen in der Nähe – inkl. Navigation und spontanem Besuch. */
export function MapPage({ onOpenReport }: Props) {
  const { provider, position, positionError, locate, accounts, reports, createReport } = useApp();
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
  const suggestedRadius = nearestOutside.length
    ? Math.ceil(nearestOutside[Math.min(4, nearestOutside.length - 1)].d / 5) * 5
    : undefined;

  const startVisit = async (a: Account) => {
    const existing = reports.find((r) => r.accountId === a.id && r.status === 'entwurf');
    const r = existing ?? (await createReport(a, `Spontanbesuch ${a.name}`, { reason: 4, questionnaireName: 'Spontantermin' }));
    onOpenReport(r.id);
  };

  const route = () => {
    if (!position) return;
    const ordered = orderByNearestNeighbour(position, list.slice(0, 9));
    window.open(multiStopRouteUrl(ordered), '_blank', 'noopener');
  };

  return (
    <div className="page map-page">
      <div className="map-wrap">
        <AccountMap
          accounts={list}
          position={position}
          radiusKm={position ? radius : undefined}
          selectedId={selected?.id}
          onSelect={setSelected}
        />
        <div className="map-overlay-top">
          <Input contentBefore={<SearchRegular />} placeholder="Firma oder Ort suchen" value={search} onChange={(_, d) => setSearch(d.value)} />
          <Button icon={<LocationRegular />} onClick={() => locate()} aria-label="Mein Standort" />
        </div>
      </div>

      <div className="map-controls">
        {positionError && <MessageBar intent="warning"><MessageBarBody>{positionError} Es werden alle Firmen angezeigt.</MessageBarBody></MessageBar>}
        <div className="filter-row">
          {(['alle', 'kunde', 'interessent'] as Filter[]).map((f) => (
            <ToggleButton key={f} size="small" shape="circular" checked={filter === f} onClick={() => setFilter(f)}>
              {f === 'alle' ? 'Alle' : f === 'kunde' ? 'Kunden' : 'Interessenten'}
            </ToggleButton>
          ))}
          {position && list.length > 1 && (
            <Button size="small" icon={<DirectionsRegular />} onClick={route}>Route planen</Button>
          )}
        </div>
        {position && (
          <div className="radius">
            <Caption1>Umkreis: {radius} km</Caption1>
            <Slider min={1} max={Math.max(maxRadius, radius)} value={radius} onChange={(_, d) => setRadius(d.value)} />
          </div>
        )}
      </div>

      {selected && (
        <Card className="selected-card">
          <Subtitle2>{selected.name}</Subtitle2>
          <Caption1>{formatAddress(selected)}</Caption1>
          <div className="visit-actions">
            <NavigateButton account={selected} />
            <Button icon={<DocumentAddRegular />} onClick={() => startVisit(selected)}>Besuch starten</Button>
            {selected.phone && <Button as="a" href={`tel:${selected.phone}`} icon={<CallRegular />} appearance="subtle" aria-label="Anrufen" />}
          </div>
        </Card>
      )}

      <Subtitle2 className="section-title">
        {searching ? `${list.length} Treffer` : position ? `${list.length} Firmen im Umkreis von ${radius} km` : `${list.length} Firmen`}
      </Subtitle2>
      {nearestOutside.length > 0 && (
        <MessageBar intent="info" layout="multiline">
          <MessageBarBody>
            Im Umkreis von {radius} km liegt keine Firma. Die nächste ist {nearestOutside[0].a.name}
            {nearestOutside[0].a.city ? ` in ${nearestOutside[0].a.city}` : ''} ({formatDistance(nearestOutside[0].d)}).
          </MessageBarBody>
          {suggestedRadius && suggestedRadius > radius && (
            <Button size="small" onClick={() => setRadius(suggestedRadius)}>Umkreis auf {suggestedRadius} km erweitern</Button>
          )}
        </MessageBar>
      )}
      <div className="list">
        {list.map((a) => (
          <Card key={a.id} className={`account-row${selected?.id === a.id ? ' active' : ''}`} onClick={() => setSelected(a)}>
            <div className="account-row-main">
              <Subtitle2>{a.name}</Subtitle2>
              <Caption1 className="muted">{a.industry} · {a.city}</Caption1>
            </div>
            <Badge appearance="tint" color={a.kind === 'interessent' ? 'warning' : 'brand'}>{a.kind === 'interessent' ? 'Interessent' : 'Kunde'}</Badge>
            {a.distance != null && <Caption1 className="distance">{formatDistance(a.distance)}</Caption1>}
            <NavigateButton account={a} compact />
          </Card>
        ))}
      </div>
    </div>
  );
}
