"""What keeps the print gate true, checked on the development site (the demo must be built).

    python3 eval/live_gate.py

A job nobody checked cannot be sent to print, is picked up by itself, and waits for its product. A changed
property is put back. Word and Excel files are read; a file that cannot be read leaves the request waiting.
Files come from python-docx and openpyxl, not from our own test fixtures. Exit code 1 if any step fails.
"""
import base64
import io
import sys
import time

from demo_path import dev, rest, results, step, wait

from docx import Document
from openpyxl import Workbook

m = dev('manifest')
LP, SUP = m['lp'], m['sup']
HOLD = 'maycontain.hold'


def transitions(key):
    return {t['name']: t['id'] for t in rest('GET', f'/rest/api/3/issue/{key}/transitions')['body'].get('transitions', [])}


def move(key, name):
    return rest('POST', f'/rest/api/3/issue/{key}/transitions', {'transition': {'id': transitions(key)[name]}})


def prop(key):
    return (rest('GET', f'/rest/api/3/issue/{key}/properties/{HOLD}').get('body') or {}).get('value')


def adf(text):
    return {'type': 'doc', 'version': 1, 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': text}]}]}


def request(summary, text, files=()):
    key = rest('POST', '/rest/servicedeskapi/request', {'serviceDeskId': SUP['serviceDeskId'], 'requestTypeId': SUP['requestTypeId'], 'requestFieldValues': {'summary': summary}})['body']['issueKey']
    if text:
        rest('PUT', f'/rest/api/3/issue/{key}', {'fields': {'description': adf(text)}})
    for name, mime, data in files:
        assert dev('attach', key=key, name=name, type=mime, base64=base64.b64encode(data).decode())['status'] == 200
    dev('intake', key=key)
    return key


def settled(key):
    return wait(lambda: (lambda p: p if p.get('status') in ('held', 'passed', 'needs_input', 'error') else None)(dev('change', key=key)), 120) or dev('change', key=key)


def docx(paragraphs, rows):
    d = Document()
    for p in paragraphs:
        d.add_paragraph(p)
    t = d.add_table(rows=0, cols=2)
    for r in rows:
        cells = t.add_row().cells
        cells[0].text, cells[1].text = r
    out = io.BytesIO()
    d.save(out)
    return out.getvalue()


def xlsx(rows):
    w = Workbook()
    for r in rows:
        w.active.append(r)
    out = io.BytesIO()
    w.save(out)
    return out.getvalue()


stamp = time.strftime('%H%M%S')
WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
SHEET = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

# 1 A job somebody made by hand
t0 = time.time()
job = rest('POST', '/rest/api/3/issue', {'fields': {'project': {'id': LP['projectId']}, 'issuetype': {'id': LP['printJobTypeId']}, 'summary': f'Hand-made run {stamp}'}})['body']['key']
move(job, 'Mark ready')
r = move(job, 'Send to print')
step('1 A job nobody checked cannot go to print', r['status'] == 400 and 'not checked' in str(r['body']), f"{job}: HTTP {r['status']} {str(r['body'])[:120]}", t0)
t0 = time.time()
dev('checkGate')
p = wait(lambda: prop(job), 60) or {}
step('2 It is picked up and waits for its product', p.get('unlinked') is True and p.get('open') == 1, str(p)[:200], t0)

# 3 Somebody with Edit Issues empties the property of a held job
held = next((h['issueKey'] for h in dev('holds')['holds'] if h['state'] in ('open', 'escalated')), None)
if held:
    t0 = time.time()
    before = prop(held)
    rest('PUT', f'/rest/api/3/issue/{held}/properties/{HOLD}', {'open': 0})
    got = dev('checkGate')
    after = prop(held) or {}
    step('3 A changed property is put back', held in got['restored'] and after.get('open') == before.get('open'), f"{held}: {before.get('open')} -> 0 -> {after.get('open')}", t0)
    r = move(held, 'Send to print')
    step('4 and the job is still blocked', r['status'] == 400, str(r['body'])[:120], t0)

# 5 The change is in the Word table, not in the message
t0 = time.time()
k = request(f'Specification update {stamp}', 'Please see the attached specification.', [('Spec update.docx', WORD, docx(['Calder Ingredients. Specification change notice.', 'Item CAL-441 honey nut granola clusters, effective 1 March 2027.'], [('Previous', 'roasted soy nuts'), ('New', 'roasted peanuts'), ('Reference', stamp)]))])
c = settled(k)
added = [a['allergen'] for a in c['diff']['added']]
step('5 A Word specification is read', c['status'] == 'held' and 'peanut' in added, f"{k}: {c['status']}, new allergens {added}; {[f['value'] for f in c['fields']]}", t0)

# 6 Excel
t0 = time.time()
k = request(f'Ingredient sheet {stamp}', 'Updated ingredient sheet attached.', [('sheet.xlsx', SHEET, xlsx([['Supplier', 'Calder Ingredients'], ['Item code', 'CAL-441'], ['Change', 'Roasted soy nuts replaced with roasted peanuts'], ['Ref', int(stamp)]]))])
c = settled(k)
added = [a['allergen'] for a in c['diff']['added']]
step('6 An Excel sheet is read', c['status'] == 'held' and 'peanut' in added, f"{k}: {c['status']}, new allergens {added}", t0)

# 7 A file nobody can read: the rest of the request is harmless, and it still must not pass
t0 = time.time()
k = request(f'Sugar supply {stamp}', f'From 1 February 2027 your cane sugar (item HAL-200) will be supplied by our partner Wenlow Sugars as item WEN-200 cane sugar. Ref {stamp}.', [('specification.pages', 'application/octet-stream', b'\x00\x01binary' * 40)])
c = settled(k)
step('7 An unreadable file keeps the request waiting', c['status'] == 'needs_input' and 'specification.pages' in str(c.get('gaps')), f"{k}: {c['status']}; {[g['text'] for g in c.get('gaps') or []]}", t0)

print(f"\n{sum(results)} of {len(results)} steps passed")
sys.exit(0 if all(results) else 1)
