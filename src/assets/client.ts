// Jira Assets (CMDB) REST through requestJira. The app's own schema is usable as the app without a
// role grant (docs/spikes.md, S2); any failure makes the caller fall back to SQL-only master data.
import { perSite } from '../env';
import { jira, jiraStatus, enc } from '../jira/client';

export async function workspaceId(): Promise<string | null> {
  const r = await jiraStatus('GET', '/rest/servicedeskapi/assets/workspace');
  if (r.status !== 200) return null;
  return r.body?.values?.[0]?.workspaceId ?? null;
}

const base = (wid: string) => `/jsm/assets/workspace/${enc(wid)}/v1`;

export async function findSchema(wid: string, key: string): Promise<string | null> {
  const r = await jira('GET', `${base(wid)}/objectschema/list?maxResults=200`);
  const hit = (r.values ?? []).find((s: any) => s.objectSchemaKey === key);
  return hit ? String(hit.id) : null;
}

export async function createSchema(wid: string, name: string, key: string): Promise<string> {
  const r = await jira('POST', `${base(wid)}/objectschema/create`, { name, objectSchemaKey: key, description: 'Hartwell Bakehouse master data (May Contain demo)' });
  return String(r.id);
}

export async function deleteSchema(wid: string, id: string): Promise<boolean> {
  const r = await jiraStatus('DELETE', `${base(wid)}/objectschema/${enc(id)}`);
  return r.status < 300;
}

export async function typeIds(wid: string, schemaId: string): Promise<Record<string, string>> {
  const r = await jira<any[]>('GET', `${base(wid)}/objectschema/${enc(schemaId)}/objecttypes/flat`);
  return Object.fromEntries((r ?? []).map((t) => [t.name, String(t.id)]));
}

export async function createType(wid: string, schemaId: string, name: string, description: string): Promise<string> {
  const r = await jira('POST', `${base(wid)}/objecttype/create`, { name, description, iconId: '1', objectSchemaId: schemaId });
  return String(r.id);
}

const refTypeCache = perSite<string>();
/** The workspace's "Reference" link type (ids differ per workspace). */
export async function referenceTypeId(wid: string): Promise<string> {
  const known = refTypeCache.get();
  if (known) return known;
  const list = await jira<any[]>('GET', `${base(wid)}/config/referencetype`);
  const hit = list.find((r) => /^reference$/i.test(r.name)) ?? list.find((r) => /link|depend/i.test(r.name)) ?? list[0];
  refTypeCache.set(String(hit.id));
  return String(hit.id);
}

/** Attribute types: 0 default (defaultTypeId 0 text, 1 integer, 7 url, 9 textarea), 1 object reference. */
export async function createAttribute(wid: string, typeId: string, attr: { name: string; text?: 'text' | 'int' | 'url' | 'textarea'; refTypeId?: string }): Promise<string> {
  const body = attr.refTypeId
    ? { name: attr.name, type: 1, typeValue: attr.refTypeId, additionalValue: await referenceTypeId(wid) }
    : { name: attr.name, type: 0, defaultTypeId: { text: 0, int: 1, url: 7, textarea: 9 }[attr.text ?? 'text'] };
  const r = await jira('POST', `${base(wid)}/objecttypeattribute/${enc(typeId)}`, body);
  return String(r.id);
}

export async function attributeIds(wid: string, typeId: string): Promise<Record<string, string>> {
  const r = await jira<any[]>('GET', `${base(wid)}/objecttype/${enc(typeId)}/attributes`);
  return Object.fromEntries(r.map((a) => [a.name, String(a.id)]));
}

export async function createObject(wid: string, typeId: string, values: Record<string, string | undefined>, attrs: Record<string, string>): Promise<{ id: string; key: string }> {
  const attributes = Object.entries(values)
    .filter(([k, v]) => v !== undefined && v !== '' && attrs[k])
    .map(([k, v]) => ({ objectTypeAttributeId: attrs[k], objectAttributeValues: [{ value: String(v) }] }));
  const r = await jira('POST', `${base(wid)}/object/create`, { objectTypeId: typeId, attributes });
  return { id: String(r.id), key: String(r.objectKey) };
}

export async function aql(wid: string, qlQuery: string, maxResults = 100): Promise<any[]> {
  const r = await jira('POST', `${base(wid)}/object/aql?maxResults=${maxResults}&includeAttributes=true`, { qlQuery });
  return r.values ?? [];
}

export function objectUrl(siteUrl: string, schemaId: string, objectId: string) {
  return `${siteUrl}/jira/assets/object-schema/${schemaId}?typeId=&objectId=${objectId}`;
}
