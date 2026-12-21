/**
 * SharePoint-Ordner über Microsoft Graph lesen. Ein Einbetten der SharePoint-Seite (iFrame)
 * verweigert SharePoint im Power-Apps-Player, daher eine eigene Ordneransicht.
 */
export interface DriveEntry {
  id: string;
  driveId: string;
  name: string;
  webUrl: string;
  isFolder: boolean;
  childCount?: number;
  size?: number;
  modified?: string;
  modifiedBy?: string;
}

const GRAPH = 'https://graph.microsoft.com/v1.0';

/** URL → Freigabe-ID für /shares (u!base64url) */
const shareId = (url: string) => 'u!' + btoa(unescape(encodeURIComponent(url))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');

async function graph<T>(token: string, path: string): Promise<T> {
  const r = await fetch(`${GRAPH}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try { msg = (await r.json())?.error?.message ?? msg; } catch { /* leer */ }
    if (r.status === 404) throw new Error('Der SharePoint-Ordner für diese Firma existiert (noch) nicht.');
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`Kein Zugriff auf SharePoint: ${msg}`), { status: r.status });
    throw new Error(msg);
  }
  return r.json() as Promise<T>;
}

interface GraphItem {
  id: string; name: string; webUrl: string; size?: number; lastModifiedDateTime?: string;
  folder?: { childCount: number }; file?: object;
  lastModifiedBy?: { user?: { displayName?: string } };
  parentReference?: { driveId: string };
}

const toEntry = (i: GraphItem, driveId: string): DriveEntry => ({
  id: i.id, driveId: i.parentReference?.driveId ?? driveId, name: i.name, webUrl: i.webUrl, isFolder: !!i.folder,
  childCount: i.folder?.childCount, size: i.size, modified: i.lastModifiedDateTime, modifiedBy: i.lastModifiedBy?.user?.displayName,
});

/** Ordner zur SharePoint-URL auflösen */
export async function resolveFolder(token: string, url: string): Promise<DriveEntry> {
  const i = await graph<GraphItem>(token, `/shares/${shareId(url)}/driveItem`);
  return toEntry(i, i.parentReference?.driveId ?? '');
}

/** Inhalt eines Ordners: Ordner zuerst, dann Dateien, jeweils nach Name */
export async function listChildren(token: string, folder: DriveEntry): Promise<DriveEntry[]> {
  const r = await graph<{ value: GraphItem[] }>(token, `/drives/${folder.driveId}/items/${folder.id}/children?$top=500&$select=id,name,webUrl,size,lastModifiedDateTime,folder,file,lastModifiedBy,parentReference`);
  return r.value.map((i) => toEntry(i, folder.driveId)).sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name, 'de'));
}
