import { useEffect, useState } from 'react';
import { LocationCheckmarkRegular, DoorArrowRightRegular, ArrowUndoRegular, LocationRegular } from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { Account, VisitReport } from '../domain/types';
import { ON_SITE_M, clock, duration, formatMeters, makeCheckIn } from '../lib/checkIn';
import { Badge, Button, cx } from './ui';

interface Props {
  report: VisitReport;
  account?: Account;
  onChange: (patch: Partial<VisitReport>) => void;
}

/**
 * Vor-Ort-Leiste im Besuchsbericht: Check-in beim Kunden (Uhrzeit, GPS, Entfernung zur
 * Firmenadresse), Check-out und Besuchsdauer. Der Check-in setzt auch das Besuchsdatum.
 */
export function CheckInBar({ report, account, onChange }: Props) {
  const { locate, positionError } = useApp();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());
  const { checkIn, checkOut } = report;
  const running = !!checkIn && !checkOut;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(new Date().toISOString()), 30000);
    return () => window.clearInterval(t);
  }, [running]);

  const doCheckIn = async () => {
    setBusy(true);
    try {
      const p = await locate();
      if (!p) return;
      const c = makeCheckIn(p, account);
      setNow(c.at);
      onChange({ checkIn: c, checkOut: undefined, visitDate: c.at });
    } finally {
      setBusy(false);
    }
  };
  const doCheckOut = () => onChange({ checkOut: { at: new Date().toISOString() } });

  const place =
    checkIn?.distanceM == null ? (
      <Badge tone="neutral">Standort gespeichert</Badge>
    ) : checkIn.distanceM <= ON_SITE_M ? (
      <Badge tone="success" dot>Vor Ort · {formatMeters(checkIn.distanceM)}</Badge>
    ) : (
      <Badge tone="warning" dot>{formatMeters(checkIn.distanceM)} von der Firmenadresse</Badge>
    );

  return (
    <section className={cx('checkin-bar', running && 'running', checkOut && 'done')} aria-live="polite">
      <span className="checkin-icon">{checkIn ? <LocationCheckmarkRegular /> : <LocationRegular />}</span>
      <div className="checkin-info">
        {!checkIn && (
          <>
            <strong>Beim Kunden angekommen?</strong>
            <span>{positionError ?? 'Check-in speichert Uhrzeit und Standort für diesen Besuch.'}</span>
          </>
        )}
        {running && (
          <>
            <strong>Eingecheckt um {clock(checkIn.at)} · seit {duration(checkIn.at, now)}</strong>
            <span className="checkin-meta">{place}</span>
          </>
        )}
        {checkIn && checkOut && (
          <>
            <strong>Besuch {clock(checkIn.at)}–{clock(checkOut.at)} · {duration(checkIn.at, checkOut.at)}</strong>
            <span className="checkin-meta">{place}</span>
          </>
        )}
      </div>
      <div className="checkin-actions">
        {!checkIn && <Button variant="primary" icon={<LocationCheckmarkRegular />} busy={busy} onClick={doCheckIn}>Einchecken</Button>}
        {running && (
          <>
            <Button variant="ghost" size="sm" icon={<ArrowUndoRegular />} busy={busy} onClick={doCheckIn} aria-label="Neu einchecken" />
            <Button variant="accent" icon={<DoorArrowRightRegular />} onClick={doCheckOut}>Auschecken</Button>
          </>
        )}
        {checkOut && <Button variant="ghost" size="sm" onClick={() => onChange({ checkOut: undefined })}>Check-out zurücknehmen</Button>}
      </div>
    </section>
  );
}
