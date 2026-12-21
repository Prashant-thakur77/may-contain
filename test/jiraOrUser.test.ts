// On a new site Jira refuses the app inside the service project it created; the person who clicked leads that
// project, so the same call is made again as them. Nothing else is retried as the user.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  app: 403,
  user: 200 as number | 'none',
  seen: [] as string[],
}));
const reply = (status: number) => ({
  ok: status < 300,
  status,
  headers: { get: () => null },
  text: async () => JSON.stringify({ status }),
});

vi.mock('@forge/api', () => ({
  default: {
    asApp: () => ({
      requestJira: async () => (st.seen.push('app'), reply(st.app)),
    }),
    asUser: () => {
      if (st.user === 'none')
        throw new Error('asUser outside a user invocation');
      const status = st.user;
      return { requestJira: async () => (st.seen.push('user'), reply(status)) };
    },
  },
  assumeTrustedRoute: (p: string) => p,
}));

const { jiraOrUser, JiraError } = await import('../src/jira/client');

beforeEach(() => Object.assign(st, { app: 403, user: 200, seen: [] }));

describe('jiraOrUser', () => {
  it('uses the app when Jira allows it', async () => {
    st.app = 200;
    expect(
      await jiraOrUser('GET', '/rest/servicedeskapi/servicedesk/1/requesttype'),
    ).toEqual({ status: 200 });
    expect(st.seen).toEqual(['app']);
  });

  it('asks again as the person who clicked when the app gets 403', async () => {
    expect(
      await jiraOrUser('GET', '/rest/servicedeskapi/servicedesk/1/requesttype'),
    ).toEqual({ status: 200 });
    expect(st.seen).toEqual(['app', 'user']);
  });

  it("throws the app's 403 when there is no person (a background job)", async () => {
    st.user = 'none';
    const e = await jiraOrUser('GET', '/x').catch((x) => x);
    expect(e).toBeInstanceOf(JiraError);
    expect(e.status).toBe(403);
  });

  it("throws the person's own refusal when they cannot either", async () => {
    st.user = 404;
    const e = await jiraOrUser('GET', '/x').catch((x) => x);
    expect(e.status).toBe(404);
  });

  it('never retries other errors as the user', async () => {
    st.app = 400;
    const e = await jiraOrUser('POST', '/x', {}).catch((x) => x);
    expect(e.status).toBe(400);
    expect(st.seen).toEqual(['app']);
  });
});
