import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DismissRegular, BuildingRegular, SparkleRegular, ArrowTrendingLinesRegular, WrenchRegular, PeopleRegular, TaskListSquareLtrRegular,
  CalendarLtrRegular, InfoRegular, CallRegular, MailRegular, GlobeRegular, FolderOpenRegular, LocationRegular, ArrowClockwiseRegular,
} from '@fluentui/react-icons';
import { useApp } from '../AppState';
import type { Contact, CrmActivity, CustomerOverview } from '../domain/types';
import { Badge, Button, Notice, Spinner, cx, type Tone } from './ui';
import { ReasonBadge } from './ReasonBadge';
import { SharePointOverlay } from './SharePointOverlay';

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { dateStyle: 'medium' }) : '');
const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const plain = (html?: string, max = 300) => {
  if (!html) return '';
  const t = /<[a-z]/i.test(html) ? new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '' : html;
  const c = t.replace(/\s+/g, ' ').trim();
  return c.length > max ? `${c.slice(0, max)}…` : c;
};

interface CustomerData {
  overview?: CustomerOverview;
  contacts?: Contact[];
  activities?: CrmActivity[];
}

/** Kundenübersicht als Text – Kontext für MOVI */
function customerContextText(name: string, d: CustomerData): string {
  const o = d.overview;
  const p = o?.profile ?? {};
  const lines: (string | false | undefined)[] = [
    `Kundenübersicht ${name}`,
    p.accountNumber && `Kundennummer: ${p.accountNumber}`,
    p.address && `Adresse: ${p.address}`,
    p.industry && `Branche: ${p.industry}`,
    (p.customerType || p.category) && `Beziehung: ${[p.customerType, p.category].filter(Boolean).join(', ')}`,
    p.revenue && `Umsatz: ${p.revenue}`,
    p.employees != null && `Mitarbeiter: ${p.employees}`,
    p.owner && `Betreuer im CRM: ${p.owner}`,
    p.primaryContact && `Hauptansprechpartner: ${p.primaryContact}`,
    p.description && `Beschreibung: ${plain(p.description, 600)}`,
  ];
  if (d.contacts?.length) lines.push('Ansprechpartner:', ...d.contacts.slice(0, 15).map((c) => `- ${c.name}${c.jobTitle ? ` (${c.jobTitle})` : ''}`));
  if (o?.opportunities.length) lines.push('Verkaufschancen:', ...o.opportunities.map((x) => `- ${x.name} | ${x.state}${x.status ? ` (${x.status})` : ''} | ${x.valueLabel ?? '–'} | ${x.state === 'offen' ? 'Abschluss geplant' : 'abgeschlossen'} ${fmtDate(x.closeDate) || '–'}${x.probability != null ? ` | ${x.probability} %` : ''}${x.stage ? ` | Phase ${x.stage}` : ''}`));
  if (o?.tickets.length) lines.push('Service-Tickets:', ...o.tickets.map((t) => `- ${t.number ?? ''} ${t.title} | ${t.state}${t.status ? ` (${t.status})` : ''} | Priorität ${t.priority ?? '–'} | erstellt ${fmtDate(t.createdOn)}`));
  if (o?.visits.length) lines.push('Letzte Besuche:', ...o.visits.map((v) => `- ${fmtDate(v.date)} ${v.subject}${v.contactName ? ` mit ${v.contactName}` : ''}`));
  if (d.activities?.length) lines.push(`Letzte Aktivitäten (${Math.min(25, d.activities.length)} von ${d.activities.length}):`, ...d.activities.slice(0, 25).map((a) => `- ${a.typeLabel} | ${fmtDate(a.date)} | ${a.state} | ${a.owner ?? '–'} | ${a.subject}${a.description ? ` – ${plain(a.description, 200)}` : ''}`));
  return lines.filter(Boolean).join('\n');
}

const oppTone: Record<string, Tone> = { offen: 'info', gewonnen: 'success', verloren: 'neutral' };
const ticketTone: Record<string, Tone> = { aktiv: 'warning', gelöst: 'success', abgebrochen: 'neutral' };

function Card({ icon, title, count, children, className }: { icon: ReactNode; title: string; count?: number; children: ReactNode; className?: string }) {
  return (
    <section className={cx('co-card', className)}>
      <header><span className="co-card-icon">{icon}</span><h3>{title}</h3>{count != null && <span className="co-count">{count}</span>}</header>
      <div className="co-card-body">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="co-empty">{children}</p>;

/** Kunde im Überblick: Stammdaten, Kennzahlen, Ansprechpartner, Verkaufschancen, Tickets, Aktivitäten, Besuche – plus MOVI */
export function CustomerOverlay({ accountId, accountName, onClose, onAskMovi }: {
  accountId: string; accountName: string; onClose: () => void;
  /** MOVI mit der Kundenübersicht als Kontext fragen */
  onAskMovi: (context: string) => void;
}) {
  const { provider, online } = useApp();
  const [data, setData] = useState<CustomerData & { key: number }>();
  const [reload, setReload] = useState(0);
  const [showDocs, setShowDocs] = useState(false);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    const key = reload;
    Promise.all([
      provider.getCustomerOverview(accountId),
      provider.getContacts(accountId).catch(() => [] as Contact[]),
      provider.getActivities(accountId).catch(() => [] as CrmActivity[]),
    ])
      .then(([overview, contacts, activities]) => !cancelled && setData({ key, overview, contacts, activities }))
      .catch((e: Error) => !cancelled && setData({ key, overview: { profile: {}, opportunities: [], tickets: [], visits: [], errors: [e.message] } }));
    return () => { cancelled = true; };
  }, [provider, accountId, online, reload]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !showDocs && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, showDocs]);

  const loading = online && data?.key !== reload;
  const o = loading ? undefined : data?.overview;
  const p = o?.profile ?? {};
  const contacts = loading ? undefined : data?.contacts;
  const activities = loading ? undefined : data?.activities;

  const kpi = useMemo(() => {
    const open = o?.opportunities.filter((x) => x.state === 'offen') ?? [];
    return {
      openOpps: open.length,
      pipeline: open.reduce((s, x) => s + (x.value ?? 0), 0),
      activeTickets: o?.tickets.filter((t) => t.state === 'aktiv').length ?? 0,
      openActs: activities?.filter((a) => a.state === 'offen').length ?? 0,
      lastVisit: o?.visits[0]?.date,
    };
  }, [o, activities]);

  return (
    <div className="co-root" role="dialog" aria-modal="true" aria-label={`Kundenübersicht ${accountName}`}>
      <div className="co-backdrop" onClick={onClose} />
      <div className="co-window">
        <header className="co-head">
          <span className="co-logo"><BuildingRegular /></span>
          <div className="grow">
            <span className="eyebrow">Kunde im Überblick</span>
            <h2>{accountName}</h2>
            <p>{[p.accountNumber, p.industry, p.address].filter(Boolean).join(' · ')}</p>
          </div>
          <Button variant="ghost" size="sm" icon={<ArrowClockwiseRegular />} onClick={() => setReload((r) => r + 1)} disabled={!online || loading} aria-label="Aktualisieren" />
          <Button variant="ghost" icon={<DismissRegular />} onClick={onClose} aria-label="Schließen" />
        </header>

        <div className="co-actions">
          <button type="button" className="co-movi" disabled={!online || loading} onClick={() => onAskMovi(customerContextText(accountName, data ?? {}))}>
            <SparkleRegular />
            <span><strong>Kunde mit MOVI zusammenfassen</strong><small>Gesamtbild, Chancen, Risiken und Gesprächsaufhänger</small></span>
          </button>
          <Button icon={<FolderOpenRegular />} onClick={() => setShowDocs(true)} disabled={!online}>Dokumente</Button>
          {p.phone && <a className="btn btn-secondary btn-md" href={`tel:${p.phone}`}><CallRegular /> Anrufen</a>}
          {p.website && <a className="btn btn-secondary btn-md" href={/^https?:/i.test(p.website) ? p.website : `https://${p.website}`} target="_blank" rel="noopener noreferrer"><GlobeRegular /> Website</a>}
        </div>

        <div className="co-body">
          {!online && <Notice tone="info">Die Kundenübersicht ist nur online verfügbar.</Notice>}
          {loading && <div className="co-loading"><Spinner label="Lade Kundendaten aus dem CRM…" /></div>}
          {o && (
            <>
              {o.errors.length > 0 && <Notice tone="warning" title="Nicht alles konnte geladen werden">{o.errors.join(' · ')}</Notice>}
              <div className="co-kpis">
                <div className="co-kpi"><span>Offene Verkaufschancen</span><strong>{kpi.openOpps}</strong><small>{kpi.pipeline ? eur(kpi.pipeline) : '–'}</small></div>
                <div className={cx('co-kpi', kpi.activeTickets > 0 && 'warn')}><span>Aktive Tickets</span><strong>{kpi.activeTickets}</strong><small>von {o.tickets.length} zuletzt</small></div>
                <div className="co-kpi"><span>Offene Aktivitäten</span><strong>{kpi.openActs}</strong><small>von {activities?.length ?? 0}</small></div>
                <div className="co-kpi"><span>Letzter Besuch</span><strong className="co-kpi-date">{kpi.lastVisit ? fmtDate(kpi.lastVisit) : '–'}</strong><small>{o.visits[0]?.subject ?? 'noch keiner erfasst'}</small></div>
              </div>

              <div className="co-grid">
                <Card icon={<InfoRegular />} title="Stammdaten">
                  <dl className="co-dl">
                    {([
                      ['Kundennummer', p.accountNumber], ['Beziehung', [p.customerType, p.category].filter(Boolean).join(', ')], ['Branche', p.industry],
                      ['Umsatz', p.revenue], ['Mitarbeiter', p.employees?.toLocaleString('de-DE')], ['Betreuer', p.owner],
                      ['Hauptkontakt', p.primaryContact], ['Muttergesellschaft', p.parent],
                    ] as [string, string | undefined][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                    {p.address && <div><dt>Adresse</dt><dd><LocationRegular /> {p.address}</dd></div>}
                    {p.email && <div><dt>E-Mail</dt><dd><a href={`mailto:${p.email}`}><MailRegular /> {p.email}</a></dd></div>}
                  </dl>
                  {p.description && <p className="co-desc">{plain(p.description, 500)}</p>}
                </Card>

                <Card icon={<PeopleRegular />} title="Ansprechpartner" count={contacts?.length}>
                  {!contacts?.length ? <Empty>Keine Ansprechpartner hinterlegt.</Empty> : (
                    <ul className="co-list">
                      {contacts.slice(0, 8).map((c) => (
                        <li key={c.id}>
                          <div className="info"><strong>{c.name}</strong><small>{c.jobTitle || '–'}</small></div>
                          <div className="co-links">
                            {c.phone && <a href={`tel:${c.phone}`} aria-label={`${c.name} anrufen`}><CallRegular /></a>}
                            {c.email && <a href={`mailto:${c.email}`} aria-label={`E-Mail an ${c.name}`}><MailRegular /></a>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card icon={<ArrowTrendingLinesRegular />} title="Verkaufschancen" count={o.opportunities.length} className="tone-orange">
                  {!o.opportunities.length ? <Empty>Keine Verkaufschancen.</Empty> : (
                    <ul className="co-list">
                      {o.opportunities.slice(0, 8).map((x) => (
                        <li key={x.id}>
                          <div className="info">
                            <strong>{x.name}</strong>
                            <small>{[x.valueLabel, x.closeDate && `${x.state === 'offen' ? 'bis' : 'am'} ${fmtDate(x.closeDate)}`, x.probability != null && x.state === 'offen' && `${x.probability} %`, x.stage].filter(Boolean).join(' · ')}</small>
                          </div>
                          <Badge tone={oppTone[x.state]}>{x.state === 'offen' ? 'Offen' : x.state === 'gewonnen' ? 'Gewonnen' : 'Verloren'}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card icon={<WrenchRegular />} title="Service-Tickets" count={o.tickets.length}>
                  {!o.tickets.length ? <Empty>Keine Tickets.</Empty> : (
                    <ul className="co-list">
                      {o.tickets.slice(0, 8).map((t) => (
                        <li key={t.id}>
                          <div className="info">
                            <strong>{t.title}</strong>
                            <small>{[t.number, fmtDate(t.createdOn), t.priority && `Priorität ${t.priority}`, t.owner].filter(Boolean).join(' · ')}</small>
                          </div>
                          <Badge tone={ticketTone[t.state]}>{t.status ?? t.state}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card icon={<TaskListSquareLtrRegular />} title="Letzte Aktivitäten" count={activities?.length}>
                  {!activities?.length ? <Empty>Keine Aktivitäten.</Empty> : (
                    <ul className="co-list">
                      {activities.slice(0, 8).map((a) => (
                        <li key={a.id}>
                          <div className="info"><strong>{a.subject}</strong><small>{[a.typeLabel, fmtDate(a.date), a.owner].filter(Boolean).join(' · ')}</small></div>
                          <Badge tone={a.state === 'offen' ? 'warning' : a.state === 'erledigt' ? 'success' : 'neutral'}>{a.state === 'offen' ? 'Offen' : a.state === 'erledigt' ? 'Erledigt' : 'Abgebrochen'}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card icon={<CalendarLtrRegular />} title="Letzte Besuche" count={o.visits.length}>
                  {!o.visits.length ? <Empty>Noch keine Besuchsberichte.</Empty> : (
                    <ul className="co-list">
                      {o.visits.map((v) => (
                        <li key={v.id}><div className="info"><strong>{v.subject}</strong><small>{[fmtDate(v.date), v.contactName].filter(Boolean).join(' · ')}</small><ReasonBadge reason={v.reason} size="sm" /></div></li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
      {showDocs && <SharePointOverlay accountId={accountId} accountName={accountName} onClose={() => setShowDocs(false)} />}
    </div>
  );
}
