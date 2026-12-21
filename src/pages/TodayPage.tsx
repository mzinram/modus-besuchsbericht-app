import { Badge, Button, Card, Spinner, Subtitle2, Title2, Body1, Caption1 } from '@fluentui/react-components';
import { DocumentAddRegular, MapRegular, CallRegular, ClockRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import { NavigateButton } from '../components/NavigateButton';
import { distanceKm, formatAddress, formatDistance, multiStopRouteUrl } from '../lib/geo';
import type { Account } from '../domain/types';

interface Props {
  onOpenReport: (id: string) => void;
}

export function TodayPage({ onOpenReport }: Props) {
  const { loading, plannedVisits, accountById, position, host, reports, createReport } = useApp();
  const drafts = reports.filter((r) => r.status === 'entwurf');
  const visits = plannedVisits
    .map((v) => ({ ...v, account: accountById(v.accountId) }))
    .filter((v): v is typeof v & { account: Account } => !!v.account)
    .sort((a, b) => a.start.localeCompare(b.start));

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const firstName = host.userName?.split(' ')[0];

  const start = async (account: Account, subject: string, appointmentId?: string) => {
    const existing = reports.find((r) => r.accountId === account.id && r.status === 'entwurf');
    const r = existing ?? (await createReport(account, subject, { appointmentId }));
    onOpenReport(r.id);
  };

  if (loading) return <div className="center"><Spinner label="Lade Daten…" /></div>;

  return (
    <div className="page">
      <header className="hero">
        <Caption1>{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</Caption1>
        <Title2>{greeting}{firstName ? `, ${firstName}` : ''}</Title2>
        <Body1>
          {visits.length} Termine heute · {drafts.length} offene Entwürfe
        </Body1>
        {visits.length > 1 && (
          <Button icon={<MapRegular />} appearance="secondary" onClick={() => window.open(multiStopRouteUrl(visits.map((v) => v.account)), '_blank', 'noopener')}>
            Tagesroute starten
          </Button>
        )}
      </header>

      <Subtitle2 className="section-title">Heutige Besuche</Subtitle2>
      {visits.length === 0 && <Body1 className="muted">Keine geplanten Besuche für heute.</Body1>}
      <div className="list">
        {visits.map((v) => {
          const a = v.account;
          const dist = position && a.latitude != null ? distanceKm(position.latitude, position.longitude, a.latitude, a.longitude!) : undefined;
          const time = new Date(v.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
          const done = reports.some((r) => r.accountId === a.id && r.status === 'synchronisiert');
          return (
            <Card key={v.id} className="visit-card">
              <div className="visit-time"><ClockRegular /> {time}</div>
              <div className="visit-main">
                <Subtitle2>{a.name}</Subtitle2>
                <Caption1>{v.subject}</Caption1>
                <Caption1 className="muted">{formatAddress(a)}{dist != null ? ` · ${formatDistance(dist)}` : ''}</Caption1>
                {done && <Badge color="success" appearance="tint">Bericht gesendet</Badge>}
              </div>
              <div className="visit-actions">
                <NavigateButton account={a} />
                <Button icon={<DocumentAddRegular />} onClick={() => start(a, v.subject, v.id)}>Bericht</Button>
                {a.phone && <Button as="a" href={`tel:${a.phone}`} appearance="subtle" icon={<CallRegular />} aria-label="Anrufen" />}
              </div>
            </Card>
          );
        })}
      </div>

      {drafts.length > 0 && (
        <>
          <Subtitle2 className="section-title">Weiterarbeiten</Subtitle2>
          <div className="list">
            {drafts.slice(0, 3).map((r) => (
              <Card key={r.id} className="draft-card" onClick={() => onOpenReport(r.id)}>
                <Subtitle2>{r.accountName}</Subtitle2>
                <Caption1 className="muted">{r.subject} · zuletzt {new Date(r.updatedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</Caption1>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
