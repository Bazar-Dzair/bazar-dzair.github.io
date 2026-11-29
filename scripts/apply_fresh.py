#!/usr/bin/env python3
"""يطبّق تغييرات المنتجات القادمة من لوحة التحكم على fresh.json (ملف ثابت صغير تقرؤه الصفحة الرئيسية
فوق catalog.json) بلا أي قراءة من Firestore.

الاستعمال:
  FRESH_INPUT='{"ops":[...]}' python3 scripts/apply_fresh.py   # دمج التغييرات
  python3 scripts/apply_fresh.py --clear                        # تفريغ الملف بعد نجاح توليد الكتالوج

أمان: المدخل بيانات فقط (لا يُنفَّذ). كل حقل يُمرَّر عبر قائمة بيضاء ويُقصّ طوله، والصور https فقط."""
import json, os, re, sys, hashlib, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRESH = ROOT / 'fresh.json'
CATALOG = ROOT / 'catalog.json'
BASE = 'projects/bazar-dzair-33816/databases/(default)/documents/products/'
ID_RE = re.compile(r'^[A-Za-z0-9]{8,40}$')
STR_FIELDS = ['sku', 'name', 'name_fr', 'description', 'description_fr', 'category',
              'shippingHome', 'shippingOffice', 'deliveryMethod', 'image', 'slug']
NUM_FIELDS = ['price', 'oldPrice', 'stock']
BOOL_FIELDS = ['featured', 'published', 'showReviews']
MAX_STR = 8000
MAX_ITEMS = 60
EMPTY = {'v': 1, 'items': [], 'removed': []}


def now_iso():
    t = datetime.datetime.now(datetime.timezone.utc)
    return t.strftime('%Y-%m-%dT%H:%M:%S.') + '%03dZ' % (t.microsecond // 1000)


def save(obj):
    FRESH.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def load_fresh():
    try:
        j = json.loads(FRESH.read_text(encoding='utf-8'))
        if isinstance(j, dict):
            return {'v': 1, 'items': list(j.get('items') or []), 'removed': list(j.get('removed') or [])}
    except Exception:
        pass
    return json.loads(json.dumps(EMPTY))


def safe_url(u):
    u = str(u or '').strip()
    return u if (u.startswith('https://') or u.startswith('/') or u.startswith('./')) and len(u) <= 2000 else ''


def build_fields(f):
    out = {}
    for k in STR_FIELDS:
        if k in f and f[k] is not None:
            v = str(f[k])[:MAX_STR]
            if k == 'image':
                v = safe_url(v)
            out[k] = {'stringValue': v}
    for k in NUM_FIELDS:
        v = f.get(k)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v:
            continue
        out[k] = {'integerValue': str(int(v))} if float(v).is_integer() else {'doubleValue': float(v)}
    for k in BOOL_FIELDS:
        if isinstance(f.get(k), bool):
            out[k] = {'booleanValue': f[k]}
    imgs = f.get('images')
    if isinstance(imgs, list):
        vals = [safe_url(x) for x in imgs[:10]]
        out['images'] = {'arrayValue': {'values': [{'stringValue': x} for x in vals if x]}}
    return out


def main():
    if '--clear' in sys.argv:
        save(EMPTY)
        print('fresh.json cleared')
        return
    raw = os.environ.get('FRESH_INPUT', '').strip()
    if not raw:
        print('no input')
        return
    try:
        ops = json.loads(raw).get('ops', [])
        assert isinstance(ops, list)
    except Exception as e:
        print('invalid input:', e)
        return
    fresh = load_fresh()
    items = {i['name']: i for i in fresh['items'] if isinstance(i, dict) and i.get('name')}
    removed = {r['name']: r for r in fresh['removed'] if isinstance(r, dict) and r.get('name')}
    cat = {}
    try:
        for d in json.loads(CATALOG.read_text(encoding='utf-8')).get('products', []):
            cat[d.get('name')] = d.get('fields', {})
    except Exception:
        pass
    now = now_iso()
    changed = 0
    for op in ops[:30]:
        if not isinstance(op, dict):
            continue
        pid = str(op.get('id') or '')
        if not ID_RE.match(pid):
            continue
        name = BASE + pid
        if op.get('op') == 'upsert' and isinstance(op.get('f'), dict):
            fields = build_fields(op['f'])
            if not fields.get('name', {}).get('stringValue'):
                continue
            prev = items.get(name)
            created = (cat.get(name, {}).get('createdAt', {}) or {}).get('timestampValue') \
                or ((prev or {}).get('fields', {}).get('createdAt', {}) or {}).get('timestampValue') or now
            fields['createdAt'] = {'timestampValue': created}
            sig = hashlib.sha1(json.dumps(fields, sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()
            if prev and prev.get('sig') == sig and name not in removed:
                continue
            items[name] = {'name': name, 'fields': fields, 'ts': now, 'sig': sig}
            removed.pop(name, None)
            changed += 1
        elif op.get('op') == 'remove':
            if name in removed:
                continue
            removed[name] = {'name': name, 'ts': now}
            items.pop(name, None)
            changed += 1
    newest = lambda d: sorted(d.values(), key=lambda x: x.get('ts', ''), reverse=True)[:MAX_ITEMS]
    save({'v': 1, 'items': newest(items), 'removed': newest(removed)})
    print('fresh.json updated, changes:', changed)


main()
