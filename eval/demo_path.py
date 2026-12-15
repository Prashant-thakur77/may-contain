"""The judge's two-minute path (docs/PLAN.md), run against the development site through the dev trigger.

    python3 eval/demo_path.py --account <accountId>            # demo already built
    python3 eval/demo_path.py --account <accountId> --build    # remove the demo, then build it from nothing

Each step prints PASS or FAIL with what it saw and how long it took. Exit code 1 if any step fails.
Uses scripts/dev.sh, which reads the trigger URL and key from .forge/ (never printed).
"""
import argparse
import json
import subprocess
import sys
import time

ROOT = __file__.rsplit('/eval/', 1)[0]
results = []


def dev(op, _top=None, **args):
    body = {'op': op, **(_top or {})}
    if args:
        body['args'] = args
    payload = json.dumps(body)
    for attempt in range(3):
        p = subprocess.run(['bash', 'scripts/dev.sh', payload], cwd=ROOT, capture_output=True, text=True, timeout=120)
        if p.returncode == 0 and p.stdout.strip():
            try:
                return json.loads(p.stdout)
            except json.JSONDecodeError:
                pass
        time.sleep(3)
    raise RuntimeError(f'dev op {op} failed')


def rest(method, path, body=None):
    # The dev trigger's rest op takes its fields at the top level, not under args.
    return dev('rest', _top={'method': method, 'path': path, **({'body': body} if body is not None else {})})


def step(name, ok, seen, t0):
    results.append(ok)
    print(f"{'PASS' if ok else 'FAIL'}  {name}  ({time.time() - t0:.1f} s)  {seen}", flush=True)


def wait(fn, timeout, every=3):
    end = time.time() + timeout
    while True:
        v = fn()
        if v or time.time() > end:
            return v
        time.sleep(every)


def holds_list():
    return dev('holds').get('holds', [])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--account', required=True)
    ap.add_argument('--build', action='store_true')
    a = ap.parse_args()
    if a.build:
        # Start from nothing: an old demo still holds the sample note, and a second copy is not checked twice.
        t0 = time.time()
        dev('remove')
        time.sleep(5)
        st = wait(lambda: (lambda s: s if (s or {}).get('status') in ('none', 'error', 'ready') else None)(dev('demoState')), 400, 5) or {}
        step('0 Remove the old demo', st.get('status') == 'none', f"status {st.get('status')}; left: {st.get('leftovers') or 'nothing'}", t0)
        t0 = time.time()
        dev('build', accountId=a.account)
        time.sleep(5)
        st = wait(lambda: (lambda s: s if s.get('status') in ('ready', 'error') else None)(dev('demoState')), 240)
        st = st or {}
        step('1 Build the demo', st.get('status') == 'ready', f"status {st.get('status')}; " + '; '.join(f"{s['id']}={s['state']}" for s in st.get('steps', []) if s['state'] != 'done'), t0)

    # 2 Send the peanut note: two print jobs go on hold with one owner
    t0 = time.time()
    sent = dev('send', accountId=a.account, sampleId='peanut')
    req = sent.get('requestKey')

    def peanut_holds():
        hs = [h for h in holds_list() if h.get('allergen') == 'peanut' and h.get('requestKey', req) == req]
        return hs if len({h['issueKey'] for h in hs}) >= 2 else None

    hs = wait(peanut_holds, 90) or []
    jobs = sorted({h['issueKey'] for h in hs})
    owners = {(h.get('owner') or {}).get('accountId') for h in hs}
    step('2 Peanut note holds two print jobs', len(jobs) == 2 and owners == {a.account}, f"request {req}; held {jobs}; owners {len(owners)}", t0)
    if not jobs:
        return
    job = jobs[0]

    # 3 Send to print is blocked with the reason
    t0 = time.time()
    tr = rest('GET', f'/rest/api/3/issue/{job}/transitions')
    send = next((t for t in tr.get('body', {}).get('transitions', []) if t['name'].lower().startswith('send to print')), None)
    if send:
        r = rest('POST', f'/rest/api/3/issue/{job}/transitions', {'transition': {'id': send['id']}})
        msg = json.dumps(r.get('body'))
        step('3 Send to print is blocked', r.get('status') == 400 and 'May Contain' in msg, f"HTTP {r.get('status')}: {msg[:160]}", t0)
    else:
        step('3 Send to print is blocked', False, 'no Send to print transition offered', t0)

    # 4 "May contain" alone is refused; the proposed Contains line opens a Label update
    t0 = time.time()
    hold = next(h for h in hs if h['issueKey'] == job)
    hid = hold['id']
    refused = dev('answer', accountId=a.account, holdId=hid, choice='change_label', containsLine='Contains: Wheat, Milk, Soy', precautionary='May contain peanuts')
    r = refused.get('refused') or {}
    step('4a Precautionary wording alone is refused', bool(r), (r.get('reason') or json.dumps(refused))[:160], t0)
    t0 = time.time()
    done = dev('answer', accountId=a.account, holdId=hid, choice='change_label')
    lu = ((done.get('hold') or {}).get('labelUpdate') or {}).get('issueKey')
    still = [h for h in dev('holdsFor', key=job) if h['state'] in ('open', 'escalated', 'awaiting_label')]
    step('4b Change the label opens a Label update and keeps the job held', bool(lu) and bool(still), f"label update {lu}; open rows on {job}: {len(still)}", t0)

    # 4c Finishing the Label update releases the job
    if lu:
        t0 = time.time()
        tr = rest('GET', f'/rest/api/3/issue/{lu}/transitions').get('body', {}).get('transitions', [])
        fin = next((t for t in tr if (t.get('to', {}).get('statusCategory', {}) or {}).get('key') == 'done'), None)
        if fin:
            rest('POST', f'/rest/api/3/issue/{lu}/transitions', {'transition': {'id': fin['id']}})
        # The app made this transition, so the issue trigger ignores it (ignoreSelf); the panel's
        # "Label update is done" action runs the same release code.
        dev('complete', accountId=a.account, holdId=hid)
        released = wait(lambda: not [h for h in dev('holdsFor', key=job) if h['state'] in ('open', 'escalated', 'awaiting_label')], 60)
        prop = rest('GET', f'/rest/api/3/issue/{job}/properties/maycontain.hold').get('body', {}).get('value', {})
        step('4c Finishing the Label update releases the job', bool(released) and prop.get('open') == 0, f"{lu} -> {fin['name'] if fin else 'no done transition'}; property open={prop.get('open')}", t0)

    # 6 The harmless note passes, with a reason
    t0 = time.time()
    h = dev('send', accountId=a.account, sampleId='harmless')
    panel = wait(lambda: (lambda p: p if p.get('status') in ('passed', 'held', 'needs_input', 'error') else None)(dev('change', key=h.get('requestKey'))), 90) or {}
    step('6 Harmless note passes with a reason', panel.get('status') == 'passed' and bool(panel.get('passReason')), f"{h.get('requestKey')}: {panel.get('status')}; {str(panel.get('passReason'))[:120]}", t0)

    # 7 Rovo: what's on hold and why, for this person only
    t0 = time.time()
    mine = dev('rovo', action='list', payload={}, accountId=a.account)
    anon = dev('rovo', action='list', payload={})
    text = json.dumps(mine)
    step('7 Rovo lists holds for the caller only', jobs[1] in text and jobs[1] not in json.dumps(anon), f"with the user: {'mentions ' + jobs[1] if jobs[1] in text else 'missing'}; without a user: {'nothing' if jobs[1] not in json.dumps(anon) else 'leaks'}", t0)

    print(f"\n{sum(results)} of {len(results)} steps passed")
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
