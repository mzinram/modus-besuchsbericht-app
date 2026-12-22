/**
 * Touren speichern und laden – Tabellen modus_tour (Kopf) und modus_tourstopp (Stopps, Lookup auf Firma
 * und Besuchsbericht). Die Tabellen sind so angelegt, dass sie später auch für Servicetouren (Field Service) taugen.
 */
import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import { dataSourcesInfo } from './dataSourcesInfo';
import type { Tour, TourStatus, TourStop, TourStopStatus, TourSummary } from '../../domain/types';

type Row = Record<string, unknown>;
const client = () => getClient(dataSourcesInfo);
const str = (v: unknown) => (v == null || v === '' ? undefined : String(v));
const num = (v: unknown) => (typeof v === 'number' ? v : v == null || v === '' ? undefined : Number(v));

/** Optionswerte (Präfix des Herausgebers modus: 42567) */
const P = 425670000;
const tourStatus: TourStatus[] = ['geplant', 'unterwegs', 'abgeschlossen', 'abgebrochen'];
const stopStatus: TourStopStatus[] = ['offen', 'besucht', 'übersprungen'];
const TOUR_ART_VERTRIEB = P;

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const r = await p;
  if (!r.success) throw new Error((r.error as { message?: string } | undefined)?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  return r.data;
}
const clean = (o: Row) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const dateOnly = (v: unknown) => (str(v) ?? '').slice(0, 10);

const summarySelect = ['modus_tourid', 'modus_name', 'modus_datum', 'modus_status', 'modus_anzahlstopps', 'modus_distanzkm', 'modus_fahrzeitmin'];
const toSummary = (r: Row): TourSummary => ({
  id: String(r.modus_tourid),
  name: str(r.modus_name) ?? 'Tour',
  date: dateOnly(r.modus_datum),
  status: tourStatus[(num(r.modus_status) ?? P) - P] ?? 'geplant',
  stopCount: num(r.modus_anzahlstopps),
  distanceKm: num(r.modus_distanzkm),
  durationMinutes: num(r.modus_fahrzeitmin),
});

/** Eigene Touren, neueste Tourtage zuerst */
export async function listTours(range?: { from: string; to: string }): Promise<TourSummary[]> {
  const rows = await unwrap(client().retrieveMultipleRecordsAsync<Row>('modus_tours', {
    select: summarySelect,
    filter: `statecode eq 0${range ? ` and modus_datum ge ${range.from} and modus_datum le ${range.to}` : ''}`,
    orderBy: ['modus_datum desc', 'createdon desc'],
    top: 50,
  }));
  return rows.map(toSummary);
}

export async function loadTour(id: string): Promise<Tour> {
  const r = await unwrap(client().retrieveRecordAsync<Row>('modus_tours', id, {
    select: [...summarySelect, 'modus_startadresse', 'modus_startbreite', 'modus_startlaenge', 'modus_optimiert', 'modus_navigationsurl', 'modus_beschreibung'],
  }));
  const stops = await unwrap(client().retrieveMultipleRecordsAsync<Row>('modus_tourstopps', {
    select: ['modus_tourstoppid', 'modus_name', 'modus_reihenfolge', 'modus_status', '_modus_firmaid_value', '_modus_besuchsberichtid_value', 'modus_adresse', 'modus_breite', 'modus_laenge', 'modus_fahrzeitmin', 'modus_distanzkm'],
    filter: `_modus_tourid_value eq ${id} and statecode eq 0`,
    orderBy: ['modus_reihenfolge asc'],
  }));
  const s = toSummary(r);
  return {
    id: s.id, name: s.name, date: s.date, status: s.status,
    startLabel: str(r.modus_startadresse), startLat: num(r.modus_startbreite), startLon: num(r.modus_startlaenge),
    optimized: r.modus_optimiert === true, distanceKm: s.distanceKm, durationMinutes: s.durationMinutes,
    navigationUrl: str(r.modus_navigationsurl), description: str(r.modus_beschreibung),
    stops: stops.map((x): TourStop => ({
      id: String(x.modus_tourstoppid), order: num(x.modus_reihenfolge) ?? 0, name: str(x.modus_name) ?? '',
      accountId: str(x._modus_firmaid_value), visitReportId: str(x._modus_besuchsberichtid_value),
      address: str(x.modus_adresse), lat: num(x.modus_breite), lon: num(x.modus_laenge),
      legMinutes: num(x.modus_fahrzeitmin), legKm: num(x.modus_distanzkm),
      status: stopStatus[(num(x.modus_status) ?? P) - P] ?? 'offen',
    })),
  };
}

const round = (n: number | undefined, d: number) => (n == null ? undefined : Math.round(n * 10 ** d) / 10 ** d);

/** Legt die Tour an bzw. aktualisiert sie; die Stopps werden komplett neu geschrieben. Liefert die ID. */
export async function saveTour(t: Tour): Promise<string> {
  const head = clean({
    modus_name: t.name.slice(0, 200),
    modus_datum: t.date,
    modus_status: P + Math.max(0, tourStatus.indexOf(t.status)),
    modus_startadresse: t.startLabel?.slice(0, 300) ?? null,
    modus_startbreite: t.startLat ?? null,
    modus_startlaenge: t.startLon ?? null,
    modus_optimiert: t.optimized,
    modus_distanzkm: round(t.distanceKm, 1) ?? null,
    modus_fahrzeitmin: t.durationMinutes != null ? Math.round(t.durationMinutes) : null,
    modus_anzahlstopps: t.stops.length,
    modus_navigationsurl: t.navigationUrl?.slice(0, 2000) ?? null,
    modus_beschreibung: t.description ?? null,
    ...(t.id ? {} : { modus_tourart: TOUR_ART_VERTRIEB }),
  });
  let id = t.id;
  if (id) {
    await unwrap(client().updateRecordAsync<Row, Row>('modus_tours', id, head));
    const old = await unwrap(client().retrieveMultipleRecordsAsync<Row>('modus_tourstopps', { select: ['modus_tourstoppid'], filter: `_modus_tourid_value eq ${id}` }));
    for (const o of old) await unwrap(client().deleteRecordAsync('modus_tourstopps', String(o.modus_tourstoppid)));
  } else {
    const created = await unwrap(client().createRecordAsync<Row, Row>('modus_tours', head));
    id = String(created.modus_tourid);
  }
  for (const s of t.stops) {
    await unwrap(client().createRecordAsync<Row, Row>('modus_tourstopps', clean({
      modus_name: s.name.slice(0, 200),
      modus_reihenfolge: s.order,
      modus_status: P + Math.max(0, stopStatus.indexOf(s.status)),
      modus_adresse: s.address?.slice(0, 300),
      modus_breite: s.lat,
      modus_laenge: s.lon,
      modus_fahrzeitmin: s.legMinutes != null ? Math.round(s.legMinutes) : undefined,
      modus_distanzkm: round(s.legKm, 1),
      'modus_TourId@odata.bind': `/modus_tours(${id})`,
      ...(s.accountId ? { 'modus_FirmaId@odata.bind': `/accounts(${s.accountId})` } : {}),
      ...(s.visitReportId ? { 'modus_BesuchsberichtId@odata.bind': `/m365_visitreports(${s.visitReportId})` } : {}),
    })));
  }
  return id;
}

export async function deleteTour(id: string): Promise<void> {
  await unwrap(client().deleteRecordAsync('modus_tours', id));
}
