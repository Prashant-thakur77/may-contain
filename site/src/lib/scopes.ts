// The permissions the app asks for, read from manifest.yml at build time and explained in plain words.
// A scope with no explanation here stops the build, so the Get started page can never fall behind the
// manifest.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './numbers';

export interface ScopeGroup { h: string; why: string; scopes: string[] }

// Each group says what the app does with the scopes in it. Every scope in the manifest must be in one group.
const GROUPS: ScopeGroup[] = [
  {
    h: 'Jira work items',
    why: 'Read print jobs and supplier requests, put a print job on hold, assign it to the person who must answer, comment, create the Label update, and look up names for the panel. Reads that show you data run as you, so you only see what Jira already lets you see.',
    scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user'],
  },
  {
    h: 'Jira setup',
    why: 'Create the Supplier changes and Label print projects, their issue types, statuses and the print workflow with the Send to print guard. Remove demo uses the same scopes to delete only what the demo created.',
    scopes: ['manage:jira-configuration', 'manage:jira-project'],
  },
  {
    h: 'Jira Service Management',
    why: 'Find the Supplier changes service desk, add the Supplier change request type, read incoming requests, and reply to the supplier when an ingredient is rejected.',
    scopes: ['read:servicedesk-request', 'write:servicedesk-request', 'read:requesttype:jira-service-management', 'write:requesttype:jira-service-management', 'read:servicedesk:jira-service-management'],
  },
  {
    h: 'Assets (optional)',
    why: 'Only the demo uses these: it writes the fictional bakery’s suppliers, ingredients, recipes and labels to an Assets schema so you can browse them, and deletes the schema when you remove the demo. Your own data is not written to Assets.',
    scopes: ['read:cmdb-object:jira', 'write:cmdb-object:jira', 'delete:cmdb-object:jira', 'read:cmdb-schema:jira', 'write:cmdb-schema:jira', 'delete:cmdb-schema:jira', 'read:cmdb-type:jira', 'write:cmdb-type:jira', 'read:cmdb-attribute:jira', 'write:cmdb-attribute:jira', 'read:cmdb-config:jira'],
  },
  {
    h: 'Teamwork Graph',
    why: 'When a label has no named owner, find who last worked on it, and a teammate to escalate to. These reads run as a person, so they only see what that person can see.',
    scopes: ['read:graph:issue:jira', 'read:graph:project:jira', 'read:graph:user:atlassian'],
  },
  {
    h: 'App storage',
    why: 'Keep your ingredients, recipes, labels, holds, answers and the audit record in the app’s own storage on Atlassian’s cloud.',
    scopes: ['storage:app'],
  },
];

/** The scopes and the outside-network section of permissions in manifest.yml. */
export function manifestPermissions(text: string): { scopes: string[]; external: boolean } {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^permissions:\s*$/.test(l));
  if (start < 0) throw new Error('manifest.yml has no permissions section');
  const block: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (/^\S/.test(l)) break;
    block.push(l);
  }
  const scopes: string[] = [];
  let inScopes = false;
  for (const l of block) {
    if (/^ {2}\S/.test(l)) inScopes = /^ {2}scopes:/.test(l);
    else if (inScopes) {
      const m = l.match(/^ {4}([a-z][\w:-]*):/);
      if (m) scopes.push(m[1]);
    }
  }
  return { scopes, external: block.some((l) => /^ {2}external:/.test(l)) };
}

const perms = manifestPermissions(readFileSync(join(ROOT, 'manifest.yml'), 'utf8'));
const explained = new Set(GROUPS.flatMap((g) => g.scopes));
const missing = perms.scopes.filter((s) => !explained.has(s));
if (missing.length) throw new Error(`site/src/lib/scopes.ts: explain these manifest scopes before building: ${missing.join(', ')}`);

/** Only the groups and scopes the manifest really asks for, in manifest order within a group. */
export const SCOPE_GROUPS: ScopeGroup[] = GROUPS.map((g) => ({ ...g, scopes: perms.scopes.filter((s) => g.scopes.includes(s)) })).filter((g) => g.scopes.length);
export const SCOPE_COUNT = perms.scopes.length;
/** True when the manifest allows calls to outside servers. It does not today. */
export const EXTERNAL = perms.external;
