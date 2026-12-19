import { Badge, Button, Caption1, Card, Subtitle2, Title3, Body1 } from '@fluentui/react-components';
import { ArrowSyncRegular, ImageMultipleRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { ReportStatus } from '../domain/types';

const statusBadge: Record<ReportStatus, { label: string; color: 'informative' | 'warning' | 'success' | 'danger' }> = {
  entwurf: { label: 'Entwurf', color: 'informative' },
  bereit: { label: 'Wartet auf Sync', color: 'warning' },
  synchronisiert: { label: 'Übertragen', color: 'success' },
  fehler: { label: 'Fehler', color: 'danger' },
};

export function ReportsPage({ onOpenReport }: { onOpenReport: (id: string) => void }) {
  const { reports, syncAll, online, provider } = useApp();
  const pending = reports.filter((r) => r.status === 'bereit' || r.status === 'fehler').length;

  return (
    <div className="page">
      <div className="page-header">
        <Title3>Besuchsberichte</Title3>
        <Button icon={<ArrowSyncRegular />} disabled={!online || pending === 0} onClick={() => syncAll()}>
          Synchronisieren{pending ? ` (${pending})` : ''}
        </Button>
      </div>
      <Caption1 className="muted">
        Datenquelle: {provider.mode === 'dataverse' ? 'Dataverse (Modus Master)' : 'Demo-Daten'} · Berichte werden lokal auf dem Gerät gesichert.
      </Caption1>
      {reports.length === 0 && <Body1 className="muted">Noch keine Berichte erfasst.</Body1>}
      <div className="list">
        {reports.map((r) => (
          <Card key={r.id} className="report-row" onClick={() => onOpenReport(r.id)}>
            <div className="account-row-main">
              <Subtitle2>{r.accountName}</Subtitle2>
              <Caption1 className="muted">
                {r.subject} · {new Date(r.visitDate).toLocaleDateString('de-DE')}
                {r.photos.length > 0 && <> · <ImageMultipleRegular /> {r.photos.length}</>}
              </Caption1>
              {r.syncError && <Caption1 className="error-text">{r.syncError}</Caption1>}
            </div>
            <Badge appearance="tint" color={statusBadge[r.status].color}>{statusBadge[r.status].label}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}
