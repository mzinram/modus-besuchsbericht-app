/**
 * Kundenübersicht für das Overlay im Besuchsbericht: Stammdaten, Verkaufschancen, Tickets, letzte Besuche.
 * Kontakte und Aktivitäten kommen über getContacts/getActivities.
 */
import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import { dataSourcesInfo } from './dataSourcesInfo';
import { appConfig } from '../../config/appConfig';
import type { CrmOpportunity, CrmTicket, CustomerOverview, CustomerProfile, CustomerVisit } from '../../domain/types';

type Row = Record<string, unknown>;
const client = () => getClient(dataSourcesInfo);
const F = '@OData.Community.Display.V1.FormattedValue';
const str = (v: unknown) => (v == null || v === '' ? undefined : String(v));
const num = (v: unknown) => (typeof v === 'number' ? v : undefined);

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const r = await p;
  if (!r.success) throw new Error((r.error as { message?: string } | undefined)?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  return r.data;
}

async function profile(accountId: string): Promise<CustomerProfile> {
  const r = await unwrap(client().retrieveRecordAsync<Row>('accounts', accountId, {
    select: ['accountnumber', 'address1_composite', 'telephone1', 'emailaddress1', 'websiteurl', 'industrycode', 'customertypecode',
      'accountcategorycode', 'revenue', 'numberofemployees', '_ownerid_value', '_primarycontactid_value', '_parentaccountid_value', 'description'],
  }));
  return {
    accountNumber: str(r.accountnumber),
    address: str(r.address1_composite)?.replace(/\r?\n/g, ', '),
    phone: str(r.telephone1),
    email: str(r.emailaddress1),
    website: str(r.websiteurl),
    industry: str(r[`industrycode${F}`]),
    customerType: str(r[`customertypecode${F}`]),
    category: str(r[`accountcategorycode${F}`]),
    revenue: str(r[`revenue${F}`]),
    employees: num(r.numberofemployees),
    owner: str(r[`_ownerid_value${F}`]),
    primaryContact: str(r[`_primarycontactid_value${F}`]),
    parent: str(r[`_parentaccountid_value${F}`]),
    description: str(r.description),
  };
}

async function opportunities(accountId: string): Promise<CrmOpportunity[]> {
  const rows = await unwrap(client().retrieveMultipleRecordsAsync<Row>('opportunities', {
    select: ['opportunityid', 'name', 'statecode', 'statuscode', 'estimatedvalue', 'actualvalue', 'estimatedclosedate', 'actualclosedate', 'closeprobability', 'stepname', '_ownerid_value'],
    filter: `_parentaccountid_value eq ${accountId} or _customerid_value eq ${accountId}`,
    orderBy: ['createdon desc'],
    top: 25,
  }));
  return rows.map((r) => {
    const state = r.statecode === 1 ? 'gewonnen' : r.statecode === 2 ? 'verloren' : 'offen';
    const won = state === 'gewonnen';
    return {
      id: String(r.opportunityid),
      name: str(r.name) ?? '(ohne Thema)',
      state,
      status: str(r[`statuscode${F}`]),
      value: num(won ? r.actualvalue ?? r.estimatedvalue : r.estimatedvalue),
      valueLabel: str(won ? r[`actualvalue${F}`] ?? r[`estimatedvalue${F}`] : r[`estimatedvalue${F}`]),
      closeDate: str(state === 'offen' ? r.estimatedclosedate : r.actualclosedate ?? r.estimatedclosedate),
      probability: num(r.closeprobability),
      stage: str(r.stepname),
      owner: str(r[`_ownerid_value${F}`]),
    } satisfies CrmOpportunity;
  });
}

async function tickets(accountId: string): Promise<CrmTicket[]> {
  const rows = await unwrap(client().retrieveMultipleRecordsAsync<Row>('incidents', {
    select: ['incidentid', 'title', 'ticketnumber', 'statecode', 'statuscode', 'prioritycode', 'createdon', '_ownerid_value'],
    filter: `_customerid_value eq ${accountId}`,
    orderBy: ['createdon desc'],
    top: 15,
  }));
  return rows.map((r) => ({
    id: String(r.incidentid),
    title: str(r.title) ?? '(ohne Titel)',
    number: str(r.ticketnumber),
    state: r.statecode === 1 ? 'gelöst' : r.statecode === 2 ? 'abgebrochen' : 'aktiv',
    status: str(r[`statuscode${F}`]),
    priority: str(r[`prioritycode${F}`]),
    createdOn: str(r.createdon),
    owner: str(r[`_ownerid_value${F}`]),
  }));
}

async function visits(accountId: string): Promise<CustomerVisit[]> {
  const v = appConfig.dataverse.visitReport;
  const rows = await unwrap(client().retrieveMultipleRecordsAsync<Row>(v.dataSource, {
    select: [v.id, v.subject, v.visitDate, `_${v.contactNav}_value`, v.reason],
    filter: `_${v.accountNav}_value eq ${accountId}`,
    orderBy: [`${v.visitDate} desc`],
    top: 5,
  }));
  return rows.map((r) => ({
    id: String(r[v.id]),
    subject: str(r[v.subject]) ?? '(ohne Thema)',
    date: str(r[v.visitDate]),
    reason: typeof r[v.reason] === 'number' ? (r[v.reason] as number) : undefined,
    contactName: str(r[`_${v.contactNav}_value${F}`]),
  }));
}

/** Lädt alle Teile parallel; ein fehlender Teil (z. B. keine Rechte auf Tickets) blockiert nicht den Rest */
export async function getCustomerOverview(accountId: string): Promise<CustomerOverview> {
  const errors: string[] = [];
  const safe = async <T,>(label: string, p: Promise<T>, fallback: T) => {
    try { return await p; } catch (e) { errors.push(`${label}: ${(e as Error).message}`); return fallback; }
  };
  const [p, o, t, v] = await Promise.all([
    safe('Stammdaten', profile(accountId), {} as CustomerProfile),
    safe('Verkaufschancen', opportunities(accountId), []),
    safe('Tickets', tickets(accountId), []),
    safe('Besuche', visits(accountId), []),
  ]);
  return { profile: p, opportunities: o, tickets: t, visits: v, errors };
}
