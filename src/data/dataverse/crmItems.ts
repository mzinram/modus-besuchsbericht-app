/**
 * Aktivitäten (activitypointer) lesen und neue CRM-Datensätze aus dem Besuch anlegen:
 * Aufgabe, Telefonat, Termin, Verkaufschance, Lead, Kontakt.
 * Datenquellen der Code App: activitypointers, tasks, phonecalls, appointments, opportunities,
 * leads, contacts, systemusers.
 */
import { getClient, type IOperationResult } from '@microsoft/power-apps/data';
import { dataSourcesInfo } from './dataSourcesInfo';
import type { CreatedCrmItem, CrmActivity, CrmUser, EmailHeader, NewCrmItem } from '../../domain/types';

type Row = Record<string, unknown>;
const client = () => getClient(dataSourcesInfo);
const FORMATTED = '@OData.Community.Display.V1.FormattedValue';
const str = (v: unknown) => (v == null || v === '' ? undefined : String(v));
const bind = (set: string, id: string) => `/${set}(${id})`;

async function unwrap<T>(p: Promise<IOperationResult<T>>): Promise<T> {
  const r = await p;
  if (!r.success) throw new Error((r.error as { message?: string } | undefined)?.message ?? 'Dataverse-Aufruf fehlgeschlagen');
  return r.data;
}

const stateOf = (code: unknown): CrmActivity['state'] => (code === 1 ? 'erledigt' : code === 2 ? 'abgebrochen' : 'offen');

export async function getActivities(accountId: string): Promise<CrmActivity[]> {
  const rows = await unwrap(
    client().retrieveMultipleRecordsAsync<Row>('activitypointers', {
      select: ['activityid', 'activitytypecode', 'subject', 'scheduledstart', 'scheduledend', 'actualend', 'createdon', 'statecode', '_ownerid_value', 'description'],
      filter: `_regardingobjectid_value eq ${accountId}`,
      orderBy: ['createdon desc'],
      top: 100,
    }),
  );
  return rows.map((r) => ({
    id: String(r.activityid),
    type: String(r.activitytypecode ?? ''),
    typeLabel: str(r[`activitytypecode${FORMATTED}`]) ?? String(r.activitytypecode ?? 'Aktivität'),
    subject: str(r.subject) ?? '(ohne Betreff)',
    date: str(r.scheduledstart) ?? str(r.scheduledend) ?? str(r.actualend) ?? str(r.createdon),
    owner: str(r[`_ownerid_value${FORMATTED}`]),
    state: stateOf(r.statecode),
    description: str(r.description),
  }));
}

export async function getEmailHeader(emailId: string): Promise<EmailHeader> {
  const r = await unwrap(
    client().retrieveRecordAsync<Row>('emails', emailId, {
      select: ['sender', 'torecipients', 'senton', 'actualend', 'createdon', 'directioncode', 'attachmentcount', '_emailsender_value'],
    }),
  );
  const fromName = str(r[`_emailsender_value${FORMATTED}`]);
  const fromAddress = str(r.sender);
  return {
    from: fromName ?? fromAddress,
    fromAddress: fromName && fromAddress && fromName !== fromAddress ? fromAddress : undefined,
    to: str(r.torecipients)?.split(';').map((x) => x.trim()).filter((x, i, a) => x && a.indexOf(x) === i).join('; '),
    sentAt: str(r.senton) ?? str(r.actualend) ?? str(r.createdon),
    direction: r.directioncode === true ? 'ausgehend' : r.directioncode === false ? 'eingehend' : undefined,
    attachments: typeof r.attachmentcount === 'number' ? r.attachmentcount : undefined,
  };
}

export async function searchUsers(query: string): Promise<CrmUser[]> {
  const q = query.trim().replace(/'/g, "''");
  const rows = await unwrap(
    client().retrieveMultipleRecordsAsync<Row>('systemusers', {
      select: ['systemuserid', 'fullname', 'title', 'internalemailaddress'],
      filter: `isdisabled eq false and accessmode eq 0${q ? ` and contains(fullname,'${q}')` : ''}`,
      orderBy: ['fullname asc'],
      top: 20,
    }),
  );
  return rows.map((r) => ({ id: String(r.systemuserid), name: str(r.fullname) ?? '–', title: str(r.title), email: str(r.internalemailaddress) }));
}

const dateOnly = (iso?: string) => (iso ? iso.slice(0, 10) : undefined);

export async function createCrmItem(i: NewCrmItem): Promise<CreatedCrmItem> {
  const owner = i.ownerId ? { 'ownerid@odata.bind': bind('systemusers', i.ownerId) } : {};
  const account = bind('accounts', i.accountId);
  let set: string;
  let key: string;
  let rec: Row;
  let title: string;
  switch (i.kind) {
    case 'task':
      set = 'tasks'; key = 'activityid'; title = i.subject ?? 'Aufgabe';
      rec = { subject: title, description: i.description, scheduledend: i.start, 'regardingobjectid_account_task@odata.bind': account, ...owner };
      break;
    case 'phonecall':
      set = 'phonecalls'; key = 'activityid'; title = i.subject ?? 'Telefonat';
      rec = { subject: title, description: i.description, scheduledend: i.start, phonenumber: i.phone, directioncode: true, 'regardingobjectid_account_phonecall@odata.bind': account, ...owner };
      break;
    case 'appointment':
      set = 'appointments'; key = 'activityid'; title = i.subject ?? 'Termin';
      rec = { subject: title, description: i.description, scheduledstart: i.start, scheduledend: i.end, location: i.location, 'regardingobjectid_account_appointment@odata.bind': account, ...owner };
      break;
    case 'opportunity':
      set = 'opportunities'; key = 'opportunityid'; title = i.subject ?? 'Verkaufschance';
      rec = {
        name: title, description: i.description, estimatedvalue: i.estimatedValue, estimatedclosedate: dateOnly(i.closeDate),
        'customerid_account@odata.bind': account, 'parentaccountid@odata.bind': account, ...owner,
      };
      break;
    case 'lead':
      set = 'leads'; key = 'leadid'; title = i.subject ?? 'Lead';
      rec = {
        subject: title, firstname: i.firstName, lastname: i.lastName || i.accountName, companyname: i.accountName, jobtitle: i.jobTitle,
        emailaddress1: i.email, telephone1: i.phone, description: i.description, 'parentaccountid@odata.bind': account, ...owner,
      };
      break;
    case 'contact':
      set = 'contacts'; key = 'contactid'; title = [i.firstName, i.lastName].filter(Boolean).join(' ') || 'Kontakt';
      rec = { firstname: i.firstName, lastname: i.lastName, jobtitle: i.jobTitle, emailaddress1: i.email, telephone1: i.phone, 'parentcustomerid_account@odata.bind': account };
      break;
  }
  // Leere Felder nicht senden
  const clean = Object.fromEntries(Object.entries(rec).filter(([, v]) => v !== undefined && v !== ''));
  const created = await unwrap(client().createRecordAsync<Row, Row>(set, clean));
  return { kind: i.kind, id: String(created[key] ?? ''), title, ownerName: i.ownerName, date: i.start ?? i.closeDate, createdAt: new Date().toISOString() };
}
