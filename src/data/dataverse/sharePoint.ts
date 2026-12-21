/**
 * SharePoint-Ablage eines Kunden – gleiche Logik wie das Formular in MODUS Master
 * (Webressource m365_IFrameLoader): URL-Vorlage aus bsw_configuration, Platzhalter
 * {feld} bzw. {lookup.feld} werden mit Werten der Firma gefüllt.
 */
import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import { dataSourcesInfo } from './dataSourcesInfo';

type Row = Record<string, unknown>;
const client = () => getClient(dataSourcesInfo);
export const SHAREPOINT_CONFIG = 'MODUSShareflex_Account';

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const r = await p;
  if (!r.success) throw new Error((r.error as { message?: string } | undefined)?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  return r.data;
}

let template: Promise<string> | undefined;
function getTemplate(): Promise<string> {
  template ??= unwrap(
    client().retrieveMultipleRecordsAsync<Row>('bsw_configurations', { select: ['bsw_value'], filter: `bsw_name eq '${SHAREPOINT_CONFIG}'`, top: 1 }),
  ).then((rows) => {
    const v = rows[0]?.bsw_value;
    if (!v) throw new Error(`Konfiguration „${SHAREPOINT_CONFIG}“ nicht gefunden.`);
    return String(v);
  });
  template.catch(() => (template = undefined));
  return template;
}

/** Liefert die SharePoint-URL der Firma; Platzhalter nur mit einfachen Feldern der Firma. */
export async function getSharePointUrl(accountId: string): Promise<string> {
  const url = await getTemplate();
  const vars = [...new Set([...url.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]))];
  if (vars.some((v) => v.includes('.'))) throw new Error('Die SharePoint-Vorlage nutzt verknüpfte Felder – das unterstützt die App noch nicht.');
  if (!vars.length) return url;
  const row = await unwrap(client().retrieveRecordAsync<Row>('accounts', accountId, { select: vars }));
  const missing = vars.filter((v) => row[v] == null || row[v] === '');
  if (missing.length) throw new Error(`Für diese Firma ist kein Wert für ${missing.join(', ')} hinterlegt – daher gibt es keine SharePoint-Ablage.`);
  return vars.reduce((u, v) => u.split(`{${v}}`).join(encodeURIComponent(String(row[v]))), url);
}
