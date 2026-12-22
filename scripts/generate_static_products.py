#!/usr/bin/env python3
import json, re, html, unicodedata, time, random, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from datetime import datetime, timezone, timedelta

PROJECT='bazar-dzair-33816'
BASE=f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
SITE='https://bazar-dzair.github.io/'
# priceValidUntil لكل عروض JSON-LD: تاريخ مستقبلي يُحسب في كل تشغيل للسكربت (كل 6 ساعات عبر
# GitHub Action الحالي)، فيبقى دائمًا في المستقبل تلقائيًا دون أي تدخل يدوي أو تعديل للـ workflow.
PRICE_VALID_UNTIL=(datetime.now(timezone.utc)+timedelta(days=90)).strftime('%Y-%m-%d')
# سياسة الإرجاع كما كتبها المتجر في policies.html (48 ساعة من الاستلام): تُضاف إلى offers في JSON-LD لصفحات المنتج.
# تُعرَّف هنا في أعلى الملف (قبل حلقة المنتجات) — تعريفها لاحقًا يسبّب NameError. لا returnFees عمدًا: النص لا يطابق FreeReturn.
RETURN_POLICY_LD={'@type':'MerchantReturnPolicy','applicableCountry':'DZ',
    'returnPolicyCategory':'https://schema.org/MerchantReturnFiniteReturnWindow','merchantReturnDays':2,
    'merchantReturnLink':SITE+'policies.html#returns'}
# شحن: من policies.html — التوصيل لكل الولايات الجزائرية، المدة المعتادة 2–4 أيام عمل. لا shippingRate عمدًا:
# التكلفة تختلف حسب الولاية وطريقة الاستلام ولا يوجد سعر ثابت نصرّح به. ولا handlingTime لأنه غير مذكور في السياسة.
SHIPPING_LD={'@type':'OfferShippingDetails',
    'shippingDestination':{'@type':'DefinedRegion','addressCountry':'DZ'},
    'deliveryTime':{'@type':'ShippingDeliveryTime',
        'transitTime':{'@type':'QuantitativeValue','minValue':2,'maxValue':4,'unitCode':'DAY'}}}


# ---- جلب موثوق من Firestore (إعادة المحاولة عند 429 / أخطاء الخادم / انقطاع الشبكة) ----
# سبب الإضافة: HTTP 429 "Too Many Requests" من Firestore REST كان يُسقط الـ workflow بالكامل لأن
# عناوين IP لمشغّلات GitHub مشتركة بين آلاف المستودعات، فيُحجب الطلب أحيانًا لثوانٍ ثم يعود طبيعيًا.
# الحل المهني: backoff أُسّي مع jitter، واحترام ترويسة Retry-After إن وُجدت، بدل الفشل من أول محاولة.
RETRY_STATUS={408,429,500,502,503,504}
MAX_ATTEMPTS=6
BASE_DELAY=3      # ثوانٍ: 3، 6، 12، 24، 48 (+ jitter) ⇒ نحو دقيقتين كحد أقصى قبل الاستسلام
MAX_DELAY=60


def _http_reason(e):
    """سبب Firestore الحقيقي من جسم استجابة الخطأ (مثل RESOURCE_EXHAUSTED + نص الحصة) لتشخيص 429 بدقة."""
    try:
        j=json.loads(e.read().decode('utf-8','replace'))
        err=(j[0] if isinstance(j,list) and j else j).get('error',{})
        return (str(err.get('status',''))+': '+str(err.get('message',''))).strip(': ')[:240]
    except Exception:
        return ''


def fetch_json(req, what='request'):
    """urlopen + json.load مع إعادة المحاولة للأخطاء العابرة فقط (429/5xx/مهلة/شبكة).
    أخطاء العميل الأخرى (404، 403، 400...) تُرفع فورًا دون إعادة لأن تكرارها لا يفيد
    (get_document يعتمد على 404 كحالة سليمة). بعد استنفاد المحاولات يُرفع آخر خطأ."""
    last=None
    for attempt in range(1, MAX_ATTEMPTS+1):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in RETRY_STATUS: raise
            last=e
            ra=e.headers.get('Retry-After') if e.headers else None
            try: wait=float(ra) if ra else None
            except (TypeError, ValueError): wait=None
            reason=f'HTTP {e.code}'
            detail=_http_reason(e)
            if detail: reason+=' - '+detail
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            last=e; wait=None; reason=type(e).__name__
        if attempt==MAX_ATTEMPTS: break
        if wait is None: wait=min(MAX_DELAY, BASE_DELAY*(2**(attempt-1)))
        wait=min(MAX_DELAY, wait)+random.uniform(0, 1.5)
        print(f'Warning: {what} failed ({reason}), retry {attempt}/{MAX_ATTEMPTS-1} in {wait:.1f}s', file=sys.stderr, flush=True)
        time.sleep(wait)
    raise last


def w3c_date(v):
    """يحوّل طابع Firestore (timestampValue بصيغة ISO) إلى صيغة W3C 'YYYY-MM-DDTHH:MM:SSZ'، أو None إن لم يكن صالحًا."""
    m=re.match(r'^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})', str(v or ''))
    return f'{m.group(1)}T{m.group(2)}Z' if m else None


def product_lastmod(p):
    """آخر تعديل حقيقي للمنتج (updatedAt ثم createdAt). None إن لم يوجد أي تاريخ:
    نحذف وسم lastmod حينها بدل وضع تاريخ اليوم (تاريخ غير صحيح يجعل Google يتجاهل الإشارة كلها)."""
    a=w3c_date(p.get('updatedAt')); b=w3c_date(p.get('createdAt'))
    return max([x for x in (a,b) if x], default=None)


def value(v):
    if not v: return None
    if 'stringValue' in v: return v['stringValue']
    if 'integerValue' in v: return int(v['integerValue'])
    if 'doubleValue' in v: return float(v['doubleValue'])
    if 'booleanValue' in v: return v['booleanValue']
    if 'timestampValue' in v: return v['timestampValue']
    if 'arrayValue' in v: return [value(x) for x in v.get('arrayValue',{}).get('values',[])]
    if 'mapValue' in v: return {k:value(x) for k,x in v.get('mapValue',{}).get('fields',{}).items()}
    return next(iter(v.values()), None)


def ld_dumps(obj):
    """JSON آمن للتضمين داخل <script>: نص المنتج (اسم/وصف يكتبه الأدمن) قد يحوي "</script>" أو "<!--"،
    وهذا كان يُغلق وسم السكربت مبكرًا ويكسر الصفحة. "<\\/" و"<\\u0021--" تعنيان نفس الحرف في JSON فلا يتغير المعنى."""
    return json.dumps(obj,ensure_ascii=False).replace('</','<\\/').replace('<!--','<\\u0021--')


RAW_DOCS={}  # الوثائق الخام (صيغة Firestore REST) لكل مجموعة، تُستعمل لبناء catalog.json دون قراءة إضافية


def collection(name):
    out=[]; token=None; RAW_DOCS[name]=[]
    while True:
        q={'pageSize':'1000'}
        if token: q['pageToken']=token
        req=urllib.request.Request(BASE+'/'+name+'?'+urllib.parse.urlencode(q),headers={'Accept':'application/json'})
        data=fetch_json(req,'GET '+name)
        for doc in data.get('documents',[]):
            RAW_DOCS[name].append(doc)
            fields=doc.get('fields',{})
            out.append({k:value(v) for k,v in fields.items()}|{'_id':doc['name'].rsplit('/',1)[-1]})
        token=data.get('nextPageToken')
        if not token: return out


def get_document(path):
    """يجلب وثيقة Firestore مفردة (مثل settings/site).

    القيمة المُعادة:
      - dict بالحقول        → الوثيقة موجودة.
      - {}                  → الوثيقة غير موجودة فعلًا (HTTP 404) — حالة سليمة (لم يُحفظ شيء بعد).
      - None                → تعذّر الجلب (شبكة/خطأ خادم/مهلة). لا نعتبره «لا يوجد بانر»؛ يجب على
                              المستدعي الإبقاء على القيمة الحالية بدل الكتابة فوقها بقيمة احتياطية.
    لا نرفع استثناءً حتى لا يفشل توليد كامل الموقع بسبب وثيقة اختيارية."""
    try:
        req=urllib.request.Request(BASE+'/'+path,headers={'Accept':'application/json'})
        data=fetch_json(req,'GET '+path)
        return {k:value(v) for k,v in data.get('fields',{}).items()}
    except urllib.error.HTTPError as e:
        if e.code==404: return {}
        print(f'Warning: could not fetch {path}: HTTP {e.code}')
        return None
    except Exception as e:
        print(f'Warning: could not fetch {path}: {e}')
        return None


def collection_where_eq(name, field, val):
    """يجلب وثائق مجموعة عبر Firestore structuredQuery (POST .../:runQuery) مع شرط
    where(field == val)، بدل التعداد الكامل (collection()) المستخدم لـ products/categories.

    هذا ليس اختيارًا أسلوبيًا بل ضرورة تفرضها firestore.rules: قاعدة القراءة على
    reviews هي `allow read: if resource.data.approved == true || isAdmin()` (قاعدة
    شرطية لكل وثيقة)، وليست `allow read: if true` مثل products/categories. طلب سرد
    كامل المجموعة (بلا فلتر) على قاعدة كهذه يُرفض من محرك القواعد لأنه غير قادر على
    إثبات أن كل وثيقة محتملة في النتيجة تحقق الشرط. أما استعلام يحمل نفس الفلتر
    (approved == true) داخل الطلب نفسه فيثبت الشرط مسبقًا فيُقبل — تمامًا كما يفعل
    العميل (JS) في product.html عبر query(collection(db,"reviews"),where("approved","==",true)).
    نعيد [] بصمت عند أي خطأ (شبكة، صلاحيات، إلخ) حتى لا يفشل توليد الموقع كاملاً
    بسبب ميزة التقييمات الاختيارية هذه؛ ببساطة لن تُضاف aggregateRating لأي منتج."""
    if isinstance(val, bool):
        fvalue={'booleanValue': val}
    elif isinstance(val, (int, float)):
        fvalue={'integerValue': str(int(val))}
    else:
        fvalue={'stringValue': str(val)}
    out=[]; offset=0; page=1000
    try:
        while True:
            body={'structuredQuery':{
                'from':[{'collectionId':name}],
                'where':{'fieldFilter':{'field':{'fieldPath':field},'op':'EQUAL','value':fvalue}},
                'limit':page,
                'offset':offset,
            }}
            req=urllib.request.Request(
                BASE+':runQuery',
                data=json.dumps(body).encode('utf-8'),
                headers={'Content-Type':'application/json','Accept':'application/json'},
            )
            data=fetch_json(req,'runQuery '+name)
            got=0
            for item in data:
                doc=item.get('document')
                if not doc: continue
                fields=doc.get('fields',{})
                out.append({k:value(v) for k,v in fields.items()}|{'_id':doc['name'].rsplit('/',1)[-1]})
                got+=1
            if got<page: return out
            offset+=page
    except Exception as e:
        print(f'Warning: could not fetch {name} where {field}=={val}: {e}')
        return out


def replace_tag_attr(text, elem_id, attr_name, new_value):
    """يستبدل قيمة خاصية (مثل content أو src) داخل أول وسم يحمل id=elem_id، بغضّ النظر
    عن ترتيب الخصائص داخل الوسم. يرفع خطأ إن لم يُعثر على id أو على الخاصية، حتى لا يمرّ
    أي خلل في بنية index.html دون أن يُلاحَظ."""
    tag_pattern=re.compile(r'<[^>]*\bid="'+re.escape(elem_id)+r'"[^>]*>')
    m=tag_pattern.search(text)
    if not m:
        raise RuntimeError(f'replace_tag_attr: id not found in index.html: {elem_id}')
    tag=m.group(0)
    attr_pattern=re.compile(r'(\b'+re.escape(attr_name)+r'=")[^"]*(")')
    new_tag,n=attr_pattern.subn(lambda mm: mm.group(1)+html.escape(new_value,quote=True)+mm.group(2), tag, count=1)
    if n==0:
        raise RuntimeError(f'replace_tag_attr: attribute "{attr_name}" not found in tag with id "{elem_id}"')
    return text[:m.start()]+new_tag+text[m.end():]


def slugify(x, fallback='item'):
    s=unicodedata.normalize('NFKD',str(x or ''))
    s=''.join(c for c in s if not unicodedata.combining(c)).lower().strip()
    s=re.sub(r'[^\w\u0600-\u06ff]+','-',s,flags=re.UNICODE)
    s=re.sub(r'-+','-',s).strip('-')
    return s or fallback


def truncate_utf8_slug(s, max_bytes=120):
    """يقصّ السلاغ بحيث لا يتجاوز اسم المجلد الناتج max_bytes بترميز UTF-8، بدون قطع حرف
    متعدد البايتات من المنتصف (الأحرف العربية تأخذ بايتين لكل حرف في UTF-8). ضروري لأن أغلب
    أنظمة الملفات (بما فيها Linux التي تعمل عليها GitHub Actions runners) تفرض حد 255 بايت
    لكل عنصر مسار واحد — واسم منتج عربي طويل قد ينتج سلاغ يتجاوز هذا الحد فيفشل git checkout
    لهذا المجلد بالذات (وأحياناً يوقف النشر كله)."""
    b=s.encode('utf-8')
    if len(b)<=max_bytes: return s
    b=b[:max_bytes]
    while b:
        try: return b.decode('utf-8').rstrip('-')
        except UnicodeDecodeError: b=b[:-1]
    return ''


def fr_slug(x):
    """slug لاتيني (a-z0-9 و "-" فقط). نفس منطق frSlug في index.html/product.html/admin.html حرفيًا."""
    s=str(x or '').lower().replace('œ','oe').replace('æ','ae').replace('ß','ss')
    s=unicodedata.normalize('NFKD',s)
    s=''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')


def product_slug_base(p):
    """المنتج: name_fr، وإلا name إن كان بلا حروف عربية، وإلا produit-<6 أحرف من المعرّف>."""
    s=fr_slug(p.get('name_fr'))
    nm=str(p.get('name') or p.get('product') or '')
    if not s and not re.search(r'[\u0600-\u06ff]',nm): s=fr_slug(nm)
    return s or ('produit-'+fr_slug(p.get('_id'))[:6]).rstrip('-')


def category_slug_base(c):
    """التصنيف: رابط واحد ثابت لكل فئة مهما كانت لغة العرض.
    الأولوية: حقل slug المحفوظ في Firestore (تُثبّته لوحة التحكم مرة واحدة ولا يتغيّر بتعديل الاسم)،
    وإلا (فئات قديمة بلا slug) نفس الاشتقاق القديم تمامًا: name_fr، ثم المعرّف (key) اللاتيني، ثم categorie.
    بهذا لا يتغيّر أي رابط موجود حاليًا، ولا يتبدّل الرابط لاحقًا عند تعديل الاسم الفرنسي."""
    return fr_slug(c.get('slug')) or fr_slug(c.get('name_fr')) or fr_slug(c.get('_id')) or 'categorie'


def redirect_stub_html(target):
    """صفحة تحويل خفيفة توضع في مسار الرابط العربي القديم (GitHub Pages لا يدعم 301): canonical + meta refresh + JS.
    كل فئة/منتج له سلاغ واحد حقيقي فقط (الفرنسي)؛ هذه الصفحة ليست نسخة ثانية من
    المحتوى، بل مجرد جسر تحويل للروابط القديمة المفهرسة/المشارَكة سابقًا. لذلك:
    - noindex صريح: تمنع نهائيًا أي احتمال فهرسة Google لهذا المسار كصفحة مستقلة،
      حتى قبل أن ينفّذ الزاحف التحويل (canonical وحده لا يضمن ذلك دائمًا).
    - غير مُدرجة في أي sitemap (انظر أدناه) وغير مرتبطة من أي مكان في الموقع —
      لا يصل إليها أحد إلا عبر رابط قديم مباشر.
    النتيجة: سلاغ واحد فعلي لكل فئة/منتج (/product-category/outils/ مثلاً)، بلا أي ازدواجية SEO حقيقية."""
    t=html.escape(target,quote=True)
    rel=target[len(SITE)-1:] if target.startswith(SITE) else target  # مسار نسبي للجذر: يعمل على أي دومين
    r=html.escape(rel,quote=True)
    return ('<!doctype html><html lang="fr"><head><meta charset="utf-8">'
            f'<title>Redirection | Bazar Dzair</title><link rel="canonical" href="{t}">'
            '<meta name="robots" content="noindex,follow">'
            f'<meta http-equiv="refresh" content="0;url={r}">'
            f'<script>location.replace({json.dumps(rel)}+location.hash);</script></head>'
            f'<body><p><a href="{r}">Bazar Dzair</a></p></body></html>')


def money(x):
    # فاصل الآلاف هنا مسافة عادية (لا فاصل الآلاف العربي U+066C) حتى لا يلتبس على محركات
    # البحث عند تحليل السعر الظاهر نصيًا؛ القيمة الحقيقية والعملة تبقى دائمًا من JSON-LD.
    # \u2066 … \u2069 (عزل LTR) كما في BazarI18n.formatMoney: بدونه يعرض المتصفح "7 200 دج" داخل صفحة RTL
    # بالمقلوب ("200 7 دج") لأن المسافة العادية تفصل الرقم إلى مقطعين، ثم يصحّحه JS لاحقًا فيظهر الوميض.
    try: return '\u2066' + f'{int(float(x or 0)):,} دج'.replace(',', ' ') + '\u2069'
    except: return 'السعر عند الطلب'


def money_fr(x):
    try: return '\u2066' + f'{int(float(x or 0)):,} DA'.replace(',', ' ') + '\u2069'
    except: return 'Prix sur demande'


def price_number(x):
    # يُخرج السعر كرقم JSON صريح (13500 وليس "13500.0" كنص) حتى يكون price في JSON-LD
    # إشارة رقمية واضحة للسعر، منفصلة تمامًا عن أي نص عرض يحتوي "دج"/"DA".
    v=float(x or 0)
    return int(v) if v == int(v) else v


# جودة صور بطاقات الصفحة الرئيسية (PageSpeed «Améliorer l'affichage des images»، 28/09/2026):
# بعد ضبط العرض عبر srcset بقي التقرير يوصي بضغط أعلى (~75 كيلوبايت)، لأن صور المنتجات مكتظة بالتفاصيل
# والنصوص فتخرج بحجم كبير حتى مع q_auto:eco. صور البطاقات مصغّرة (≤ ~190px CSS) فيصعب ملاحظة الفرق بين
# eco و low. قيمة واحدة هنا؛ يجب أن تبقى مطابقة لـ CARD_Q في index.html كي لا تتغير الصورة عند استبدال
# JS للبطاقات الثابتة. للرجوع للجودة السابقة يكفي إعادتها إلى 'q_auto:eco' في الملفين.
CARD_QUALITY = 'q_auto:low'


def cld_opt(u, width=None):
    # يضيف f_auto,q_auto (صيغة وجودة تلقائيتان حسب الجهاز/المتصفح، عادة WebP/AVIF
    # مضغوطة دون فرق يُلاحظ بالعين) لروابط Cloudinary فقط — لا يمس أي رابط آخر
    # (مثل /logo.svg)، ولا يكرر الإضافة لو كانت موجودة أصلاً في الرابط.
    # إصلاح أداء (28/09/2026): معامل width اختياري يضيف w_<width>,c_limit (لا يكبّر الصور الأصغر).
    # بلا dpr_auto: لا يعمل دون Client Hints على github.io؛ الكثافة تُعالَج عبر srcset (انظر img_src_attrs).
    # لا يُستعمل حاليًا إلا لبطاقات الصفحة الرئيسية (انظر homepage_product_card)؛ صفحة
    # المنتج والبيانات المنظّمة (JSON-LD) تبقى بدون تحديد عرض كما كانت، بلا أي تغيير سلوك.
    if not isinstance(u,str) or 'res.cloudinary.com' not in u:
        return u
    # بطاقات بعرض محدد (صغيرة): CARD_QUALITY (توفير كبير في الحجم دون فرق ملحوظ)؛ بلا عرض (صفحة المنتج/JSON-LD): q_auto كما هو.
    transform=(f'f_auto,{CARD_QUALITY},w_{width},c_limit' if width else 'f_auto,q_auto')
    return re.sub(r'/image/upload/(?!f_auto)', f'/image/upload/{transform}/', u, count=1)


def raw_image_of(p):
    imgs=p.get('images') if isinstance(p.get('images'),list) else []
    return next((str(x) for x in imgs if x), str(p.get('image') or p.get('imageUrl') or p.get('photo') or SITE+'logo.svg'))


def schema_availability(p_or_data, available=True):
    """InStock/OutOfStock حسب المخزون الحقيقي (نفس منطق home_is_available): مخزون رقمي <= 0 أو غير منشور = OutOfStock."""
    stock = (p_or_data or {}).get('stock') if isinstance(p_or_data, dict) else None
    try:
        stock_num = float(stock) if stock not in (None, '') else None
    except (TypeError, ValueError):
        stock_num = None
    ok = bool(available) and not (stock_num is not None and stock_num <= 0)
    return 'https://schema.org/InStock' if ok else 'https://schema.org/OutOfStock'


MAIN_WIDTHS = (480, 640, 800, 1000)
MAIN_SIZES = '(max-width:900px) calc(100vw - 28px), 560px'


def cld_w(u, w):
    """نفس رابط Cloudinary لكن بعرض محدد (w_<w>,c_limit) — فقط للروابط بالشكل المعروف، وإلا يُعاد الرابط كما هو."""
    if not isinstance(u, str) or not re.search(r'res\.cloudinary\.com/.+?/image/upload/(?:f_auto,q_auto/)?v\d+/', u):
        return u
    return re.sub(r'/image/upload/(?:f_auto,q_auto/)?', f'/image/upload/f_auto,q_auto,w_{w},c_limit/', u, count=1)


def main_img_attrs(u):
    """src/srcset/sizes/width/height لصورة المنتج الرئيسية (عنصر LCP): بدل الصورة الأصلية كاملة الدقة."""
    src = cld_w(u, 800)
    if src == u:
        return f'src="{html.escape(u, quote=True)}"'
    srcset = ', '.join(f'{cld_w(u, w)} {w}w' for w in MAIN_WIDTHS)
    return (f'src="{html.escape(src, quote=True)}" srcset="{html.escape(srcset, quote=True)}" '
            f'sizes="{html.escape(MAIN_SIZES, quote=True)}" width="800" height="800"')


def image_of(p, width=None):
    return cld_opt(raw_image_of(p), width=width)


# صور متجاوبة لبطاقات الصفحة الرئيسية (إصلاح PageSpeed «Améliorer l'affichage des images»، 28/09/2026):
# بدل صورة واحدة بعرض ثابت (كانت أكبر من اللازم: 360px تُعرض في ~130px)، نُعطي المتصفح قائمة عروض
# srcset + sizes فيختار الأنسب لعرض البطاقة وكثافة الشاشة (DPR). يجب أن تبقى قيم SIZES_* مطابقة
# لعرض الصورة الفعلي في index-style.css (تكبيرها يعني تنزيل صور أكبر من اللازم، وتصغيرها صورًا ضبابية).
HOME_IMG_WIDTHS = (160, 230, 330, 400, 480)
# شبكة .products: عمودان حتى 900px (padding 14px ×2 + فجوة 10px)، ثم 4 أعمدة داخل main ≤ 960px
HOME_SIZES_GRID = '(max-width:900px) calc((100vw - 38px) / 2), 228px'
# بطاقات .lp-card: صورة 130px عند ≤600px، و158px فوق ذلك
HOME_SIZES_LATEST = '(max-width:600px) 130px, 158px'


def img_src_attrs(p, sizes, fallback_width):
    raw = raw_image_of(p)
    src = cld_opt(raw, width=fallback_width)
    candidates = [(cld_opt(raw, width=w), w) for w in HOME_IMG_WIDTHS]
    # رابط غير Cloudinary (مثل logo.svg) أو رابط جاهز التحويلات: لا معنى لـ srcset، نكتفي بـ src
    if len({u for u, _ in candidates}) < 2:
        return f'src="{html.escape(src, quote=True)}"'
    srcset = ', '.join(f'{u} {w}w' for u, w in candidates)
    return (f'src="{html.escape(src, quote=True)}" srcset="{html.escape(srcset, quote=True)}" '
            f'sizes="{html.escape(sizes, quote=True)}"')


HERO_WIDTHS = (480, 576, 672, 768, 960, 1200)
HERO_SIZES = '(max-width:800px) calc(100vw - 28px), (max-width:960px) 100vw, 960px'


def apply_hero_responsive(text, url):
    """يضع src/srcset/sizes النهائية للصورة الرئيسية في HTML الثابت (تطابق preload وJS)
    كي لا تُحمَّل الصورة مرتين ولا ينتظر الـ LCP تنفيذ JavaScript."""
    if not re.match(r'^https://res\.cloudinary\.com/', url):
        return text
    base = re.sub(r'(/image/upload/)w_\d+,c_limit(?:,f_auto)?(?:,q_auto(?::\w+)?)?/', r'\1', url)
    def at(w):
        return re.sub(r'/image/upload/(f_auto,q_auto(?::\w+)?/)?',
                      f'/image/upload/w_{w},c_limit,f_auto,q_auto:eco/', base, count=1)
    srcset = ', '.join(f'{at(w)} {w}w' for w in HERO_WIDTHS)
    text = replace_tag_attr(text, 'heroImg', 'src', at(960))
    tag_pattern = re.compile(r'<[^>]*\bid="heroImg"[^>]*>')
    m = tag_pattern.search(text)
    tag = m.group(0)
    tag = re.sub(r'\s(srcset|sizes)="[^"]*"', '', tag)
    tag = tag[:-1].rstrip() + f' srcset="{html.escape(srcset, quote=True)}" sizes="{html.escape(HERO_SIZES, quote=True)}">'
    return text[:m.start()] + tag + text[m.end():]


def is_published(p):
    return p.get('published') is not False


def write_page(path, title, description, canonical, body, jsonld, robots='index,follow,max-image-preview:large'):
    # هذه الدالة تُستخدم حالياً فقط لصفحات التصنيفات (product-category). هي صفحة SEO
    # ثابتة بسيطة بدون Firebase وبدون أي علاقة بنظام الطلبات؛ التصفح الفعلي للزبون
    # بين التصنيفات يتم داخل index.html (SPA). لذلك إضافة الفرنسية هنا لا تلمس
    # الطلبات أو Telegram أو Firestore إطلاقًا — فقط نص العرض في هذه الصفحة الثابتة.
    #
    # اللغة الافتراضية عند التحميل الأول تبقى العربية (مهم لمحركات البحث)، ثم سكربت
    # صغير في أسفل الصفحة يقرأ تفضيل اللغة المحفوظ (bazarLang في localStorage عبر
    # BazarI18n) ويُبدّل النصوص القابلة للترجمة فوريًا دون إعادة تحميل الصفحة.
    path.parent.mkdir(parents=True,exist_ok=True)
    doc=f'''<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"><script>(function(){{try{{var ua=navigator.userAgent||"";if(/bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|twitterbot|linkedin|pinterest|embedly|preview/i.test(ua))return;var m=location.pathname.match(/\\/product-category\\/([^\\/]+)\\/?$/);if(m)location.replace("/?category="+m[1]);}}catch(e){{}}}})();</script><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title><meta name="description" content="{html.escape(description, quote=True)}"><meta name="robots" content="{html.escape(robots, quote=True)}"><link rel="canonical" href="{html.escape(canonical,quote=True)}"><meta property="og:type" content="website"><meta property="og:title" content="{html.escape(title,quote=True)}"><meta property="og:description" content="{html.escape(description,quote=True)}"><meta property="og:url" content="{html.escape(canonical,quote=True)}"><link rel="icon" href="/logo.svg"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#061e3d"><script src="/i18n.js" defer></script><script src="/pwa-install.js" defer></script><style>body{{font-family:Arial,Tahoma,sans-serif;max-width:1000px;margin:auto;padding:24px;line-height:1.8;color:#172033}}a{{color:#e65c00;text-decoration:none}}.card{{border:1px solid #e5e7eb;border-radius:18px;padding:18px;margin:14px 0;background:#fff}}img{{max-width:100%;height:auto;object-fit:contain;max-height:420px}}.price{{font-size:24px;font-weight:800;color:#e65c00}}.btn{{display:inline-block;background:#16a34a;color:#fff;padding:12px 18px;border-radius:10px;font-weight:800}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}}body{{background:#f7f8fb}}.top-bar{{display:flex;justify-content:flex-end;margin-bottom:10px}}#langToggleBtn{{border:1px solid #d8dee8;background:#fff;color:#172033;padding:6px 16px;border-radius:20px;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit}}#langToggleBtn:hover{{background:#f1f4f9}}</style><script type="application/ld+json">{ld_dumps(jsonld)}</script></head><body><div class="top-bar"><button id="langToggleBtn" type="button" onclick="BazarI18n.toggleLang()" aria-label="Français / العربية">FR</button></div>{body}<script>
(function(){{
  // نصوص خاصة بهذه الصفحة فقط (غير موجودة في قاموس i18n.js المشترك)، بنفس أسلوب
  // PAGE_DICT المُستخدم في product.html حتى لا نحتاج لتعديل i18n.js من هذا الملف.
  var PAGE_DICT={{
    view_product:{{ar:"مشاهدة المنتج",fr:"Voir le produit"}},
    category_empty:{{ar:"لا توجد منتجات منشورة في هذا التصنيف حالياً.",fr:"Aucun produit publié dans cette catégorie pour le moment."}}
  }};
  function lang(){{return (window.BazarI18n&&BazarI18n.getLang)?BazarI18n.getLang():"ar";}}
  function pt(key){{
    var e=PAGE_DICT[key];
    if(e) return e[lang()]||e.ar;
    return (window.BazarI18n&&BazarI18n.t)?BazarI18n.t(key):key;
  }}
  function applyPage(){{
    var l=lang();
    document.querySelectorAll("[data-i18n]").forEach(function(el){{
      var k=el.getAttribute("data-i18n");
      if(k) el.textContent=pt(k);
    }});
    if(l==="fr"){{
      document.querySelectorAll(".card,.cat-head").forEach(function(el){{
        var nf=el.getAttribute("data-name-fr");
        var nameEl=el.querySelector("h1,h2");
        if(nameEl&&nf) nameEl.textContent=nf;
        var pf=el.getAttribute("data-price-fr");
        var priceEl=el.querySelector(".price");
        if(priceEl&&pf) priceEl.textContent=pf;
        var df=el.getAttribute("data-desc-fr");
        var descEl=el.querySelector(".cat-desc");
        if(descEl&&df) descEl.textContent=df;
      }});
    }}
    var btn=document.getElementById("langToggleBtn");
    if(btn) btn.textContent=l==="ar"?"FR":"AR";
    document.documentElement.setAttribute("lang",l==="fr"?"fr":"ar");
    document.documentElement.setAttribute("dir",l==="fr"?"ltr":"rtl");
  }}
  if(window.BazarI18n){{applyPage();}}else{{document.addEventListener("DOMContentLoaded",applyPage);}}
}})();
</script></body></html>'''
    path.write_text(doc,encoding='utf-8')


def static_product_html(name, desc, price, images, available=True, badge=None, old_price=None):
    # Server-rendered fallback so Google (and any user before JS/Firestore loads)
    # sees the REAL product content immediately in the raw HTML — not a spinner.
    # The client JS still overwrites #product's innerHTML once Firestore data
    # arrives (for full interactivity: gallery clicks, buy button, live stock).
    #
    # IMPORTANT: this markup intentionally reuses the *exact same CSS classes*
    # as the JS-rendered version in product.html's render() function (photo-wrap,
    # price-row, trust-grid, action-row, btn-cart/btn-buy, etc.) — since both are
    # served inside the same product.html <style> block. This way, when the JS
    # takes over a second or two later, the layout/size/styling stays visually
    # identical and there is no jarring flash/resize as the page "snaps" from the
    # plain SEO fallback card into the full interactive one.
    #
    # It deliberately does NOT reuse the ids #photoWrap/#infoCol/#infoContent —
    # those are what ensureSkeleton() in product.html checks for to decide whether
    # it needs to (re)build the skeleton and move #checkout into place. Keeping
    # those ids out of this static markup means that logic runs exactly as it
    # always has, untouched.
    imgs = [i for i in images if i] or ['/logo.svg']
    thumbs = ''.join(
        f'<button class="thumb{" active" if i==0 else ""}"><img src="{html.escape(cld_w(im,160),quote=True)}" width="76" height="76" alt="{html.escape(name,quote=True)} {i+1}" loading="lazy" decoding="async"></button>'
        for i, im in enumerate(imgs)
    )
    photo_wrap = (
        f'<div class="photo-wrap"><div class="main-photo-box">'
        f'<img class="photo" {main_img_attrs(imgs[0])} fetchpriority="high" decoding="async" alt="{html.escape(name,quote=True)}">'
        f'<span class="gallery-count">1 / {len(imgs)}</span></div>'
        f'<div class="thumbs">{thumbs}</div></div>'
    )

    if not available:
        badge_html = '<span class="badge-featured unavailable">غير متوفر حاليًا</span>'
    else:
        badge_html = ''

    has_discount = False
    try:
        op = float(old_price) if old_price not in (None, '') else None
        if op is not None and op > float(price or 0):
            has_discount = True
            discount_pct = round((op - float(price or 0)) / op * 100)
    except Exception:
        op = None
    price_row = f'<div class="price-row"><span class="price-current">{html.escape(money(price))}</span>'
    if has_discount:
        price_row += f'<span class="price-old">{html.escape(money(op))}</span><span class="discount-badge">-{discount_pct}%</span>'
    price_row += '</div>'

    delivery_strip = '<div class="delivery-strip"><span aria-hidden="true">🚚</span> <span>توصيل سريع لجميع الولايات</span></div>'
    trust_grid = (
        '<div class="trust-grid">'
        '<div class="trust-card"><span class="ic">🛡️</span><span>منتوج أصلي ومضمون</span></div>'
        '<div class="trust-card"><span class="ic">🚚</span><span>توصيل سريع لجميع الولايات</span></div>'
        '<div class="trust-card"><span class="ic">🎧</span><span>خدمة ما بعد البيع</span></div>'
        '<div class="trust-card"><span class="ic">💵</span><span>دفع عند الاستلام</span></div>'
        '</div>'
        '<p class="trust-return-note">↩️ إرجاع خلال 48 ساعة عند وجود عيب أو اختلاف '
        '<a href="/policies.html#returns">سياسة الإرجاع</a></p>'
    )

    if available:
        action_row = (
            '<div class="action-row">'
            '<button type="button" class="btn-cart">🛒 إضافة إلى السلة</button>'
            '<button type="button" class="btn-buy">⚡ اطلب الآن</button>'
            '</div>'
        )
    else:
        action_row = (
            '<div class="action-row">'
            '<button type="button" class="btn-cart" disabled>غير متوفر حاليًا</button>'
            '<button type="button" class="btn-buy" disabled>غير متوفر حاليًا</button>'
            '</div>'
        )
    purchase_controls = (
        '<div class="purchase-controls"><div class="qty"><button disabled>−</button>'
        f'<span>1</span><button disabled>+</button></div>{action_row}</div>'
    )

    info = (
        f'<div class="info">{badge_html}<h1 class="title">{html.escape(name)}</h1>'
        f'{price_row}{delivery_strip}{trust_grid}{purchase_controls}</div>'
    )
    return photo_wrap + info


def make_meta_description(desc, limit=155):
    """يبني وصف Meta نظيف: يفكّك القوائم النقطية إلى سطر واحد (بدون أسطر جديدة خام)،
    ولا يقطع الكلمة أو الإيموجي الأخير في المنتصف — يوقف عند آخر مسافة قبل الحد."""
    flat = ' '.join((desc or '').split())  # يجمع كل الأسطر/المسافات المتكررة في سطر واحد نظيف
    if len(flat) <= limit:
        return flat
    cut = flat[:limit]
    last_space = cut.rfind(' ')
    if last_space > 0:
        cut = cut[:last_space]
    return cut.rstrip(' ,-–—') + '…'


def make_product_meta_description(name, desc, price, available=True, lang='ar', limit=158):
    """وصف Meta لصفحة منتج مبني ليُنقَر عليه في Google: اسم المنتج + السعر + «الدفع عند الاستلام
    والتوصيل» (من نص المتجر نفسه) ثم مقتطف نظيف من المواصفات يملأ ما تبقّى من الحد.
    كان الوصف السابق نص المواصفات الخام فقط (بلا اسم ولا سعر). لا يغيّر أي بيانات منتج ولا JSON-LD
    (الوصف الكامل desc يبقى كما هو هناك)؛ يُستعمل لـ meta description و og:description فقط."""
    name = ' '.join(str(name or '').split())
    flat = ' '.join(str(desc or '').split())
    # أيقونات/رموز الإيموجي تشوّش مقتطف البحث: نزيلها من المقتطف فقط
    flat = re.sub(r'[\u2600-\u27BF\u2B00-\u2BFF\U0001F000-\U0001FAFF\uFE0F\u200d]+', ' ', flat)
    flat = ' '.join(flat.split()).lstrip('-–—•:|،, ')
    if name and flat.startswith(name):            # لا نكرر الاسم إن بدأ الوصف به
        flat = flat[len(name):].lstrip(' -–—:|،,.')
    try:
        pv = float(price)
        ptxt = f"{int(round(pv)):,}".replace(',', ' ') if pv > 0 else ''
    except (TypeError, ValueError):
        ptxt = ''
    if lang == 'fr':
        if available:
            heads = [f"{name} à {ptxt} DA — paiement à la livraison, livraison dans toutes les wilayas." if ptxt else f"{name} — paiement à la livraison, livraison dans toutes les wilayas.",
                     f"{name} à {ptxt} DA — paiement à la livraison." if ptxt else f"{name} — paiement à la livraison."]
        else:
            heads = [f"{name} — actuellement indisponible."]
    else:
        if available:
            heads = [f"{name} بسعر {ptxt} دج، الدفع عند الاستلام وتوصيل لمختلف الولايات." if ptxt else f"{name}، الدفع عند الاستلام وتوصيل لمختلف الولايات.",
                     f"{name} بسعر {ptxt} دج، الدفع عند الاستلام." if ptxt else f"{name}، الدفع عند الاستلام."]
        else:
            heads = [f"{name} — غير متوفر حاليًا."]
    head = next((h for h in heads if len(h) <= limit - 20), heads[-1])
    if len(head) > limit:                         # اسم طويل جدًا: نقتطعه عند حدّ كلمة
        return make_meta_description(head, limit)
    room = limit - len(head) - 1
    if room >= 25 and flat:
        return head + ' ' + make_meta_description(flat, room)
    return head


def make_product_title(name, suffix=' | Bazar Dzair', limit=60):
    """عنوان <title> لا يتجاوز ~60 حرفًا حتى لا يقتطعه Google. الاسم الكامل يبقى في <h1> و og:title و JSON-LD.
    إن كان الاسم طويلًا: نقطع عند أول فاصل (– — - |) إذا بقي جزء مفيد، وإلا عند آخر حدّ كلمة."""
    name=' '.join(str(name or '').split())
    room=limit-len(suffix)
    if len(name)<=room:
        return name+suffix
    head=re.split(r'\s[–—\-|]\s',name,1)[0].strip()
    if 12<=len(head)<=room:
        return head+suffix
    cut=name[:room]
    sp=cut.rfind(' ')
    if sp>=12:
        cut=cut[:sp]
    return cut.rstrip(' ,-–—|:')+suffix


_FAQ_STATIC={
 'ar':('وصف المنتج','أسئلة شائعة',[
   ('كيف أطلب هذا المنتج؟','اضغط على «اطلب الآن» ثم أدخل اسمك ورقم هاتفك والولاية وعنوان التوصيل.'),
   ('كيف يتم الدفع؟','الدفع عند الاستلام نقدًا عند وصول الطلب، بدون بطاقة بنكية ولا دفع مسبق.'),
   ('كم تستغرق مدة التوصيل؟','عادة بين 2 و4 أيام عمل حسب الولاية، عبر Noest وDHD إلى المنزل أو المكتب. تظهر تكلفة التوصيل عند تأكيد الطلب.'),
   ('هل يمكنني إرجاع المنتج؟','نعم، عند الاستلام أو خلال 48 ساعة إذا كان المنتج تالفًا أو مختلفًا عمّا طلبته. التفاصيل في سياسة الإرجاع.')]),
 'fr':('Description du produit','Questions fréquentes',[
   ('Comment commander ce produit ?','Cliquez sur « Commander maintenant », puis renseignez votre nom, votre téléphone, votre wilaya et votre adresse de livraison.'),
   ('Comment se fait le paiement ?','Le paiement se fait en espèces à la livraison, sans carte bancaire ni paiement à l’avance.'),
   ('Quel est le délai de livraison ?','En général entre 2 et 4 jours ouvrables selon la wilaya, via Noest et DHD, à domicile ou au bureau. Le coût de livraison est affiché à la confirmation de la commande.'),
   ('Puis-je retourner le produit ?','Oui, à la réception ou sous 48 h si le produit est endommagé ou différent de celui commandé. Voir la politique de retour.')]),
}


def static_desc_card(desc, lang='ar'):
    """يملأ #descCard بنص حقيقي في HTML الخام (الوصف + أسئلة شائعة مأخوذة من policies.html).
    قبل هذا كان #descCard فارغًا في الصفحة الثابتة والوصف يظهر فقط بعد تنفيذ JS؛ الآن يراه Google فورًا.
    JS (product-app.js) يستبدل innerHTML لاحقًا بالنسخة التفاعلية كما كان، فلا يتغير سلوك الصفحة."""
    h_desc,h_faq,faq=_FAQ_STATIC['fr' if lang=='fr' else 'ar']
    lines=[' '.join(l.split()) for l in str(desc or '').splitlines()]
    lines=[l for l in lines if l]
    parts=['<div id="descCard" class="desc-card"><div class="card-body">']
    if lines:
        parts.append(f'<h2>{html.escape(h_desc)}</h2><ul class="desc-text-list">'+''.join(f'<li>{html.escape(l)}</li>' for l in lines)+'</ul>')
    parts.append(f'<h2>{html.escape(h_faq)}</h2>'+''.join(f'<h3>{html.escape(q)}</h3><p>{html.escape(a)}</p>' for q,a in faq))
    parts.append('</div></div>')
    return ''.join(parts)


# صورة المعاينة عند المشاركة (فيسبوك/واتساب): مقاس 1200x628 بلا قص + زر "اطلب الآن" مرسوم
SOCIAL_TRANSFORM = ('c_pad,w_1200,h_500,b_white/c_pad,g_north,w_1200,h_628,b_white/'
                    'l_text:Cairo_48_bold:%20%20%D8%A7%D8%B7%D9%84%D8%A8%20%D8%A7%D9%84%D8%A2%D9%86%20%20,co_white,b_rgb:ea580c,bo_12px_solid_rgb:ea580c/'
                    'fl_layer_apply,g_south,y_14/f_jpg,q_auto')


def social_image(url):
    u=str(url or '')
    if not u.startswith('https://res.cloudinary.com/'):
        return u
    return re.sub(r'/image/upload/(?:[^/]*/)*?(v\d+/)', lambda m: '/image/upload/'+SOCIAL_TRANSFORM+'/'+m.group(1), u, count=1)


def inject_social_meta(out, title, description, image):
    """وسوم twitter:* و og:type في HTML الخام. قالب product.html يحمل قيمًا عامة (اسم المتجر + شعار) ويستبدلها JS
    لاحقًا؛ لكن زواحف المشاركة (فيسبوك، واتساب، تيك توك، تويتر) لا تنفّذ JS فكانت معاينة الرابط تُظهر الشعار ونصًا عامًا.
    هنا نضع اسم المنتج ووصفه وصورته الحقيقية مباشرة. لا يغيّر أي وسم آخر."""
    q=lambda v: html.escape(str(v or ''),quote=True)
    out=out.replace('<meta id="twitterTitle" name="twitter:title" content="Bazar Dzair">',
        f'<meta id="twitterTitle" name="twitter:title" content="{q(title)}">',1)
    out=out.replace('<meta id="twitterDescription" name="twitter:description" content="منتج من متجر Bazar Dzair">',
        f'<meta id="twitterDescription" name="twitter:description" content="{q(description)}">',1)
    out=out.replace('<meta id="twitterImage" name="twitter:image" content="https://bazar-dzair.github.io/logo.svg">',
        f'<meta id="twitterImage" name="twitter:image" content="{q(image)}">',1)
    if 'property="og:type"' not in out:
        out=out.replace('<meta name="twitter:card"','<meta property="og:type" content="product"><meta name="twitter:card"',1)
    return out


def hreflang_tags(url_ar, url_fr):
    """يبني وسوم <link rel="alternate" hreflang="..."> المتبادلة بين النسخة العربية
    والفرنسية لنفس المنتج (URLs كاملة، x-default = النسخة العربية، وهي اللغة
    الافتراضية للموقع). تُستخدم في كلتا الصفحتين (العربية والفرنسية) بنفس القيمتين
    بالضبط، فتكون الإشارات متبادلة تلقائيًا. لا تُستدعى إلا حين يكون رابط النسخة
    الفرنسية موجودًا فعليًا (أي حين تتوفر name_fr/description_fr لهذا المنتج) حتى لا
    نُشير إلى صفحة فرنسية غير موجودة أصلاً لمنتج بلا ترجمة.
    """
    a=html.escape(url_ar,quote=True); f=html.escape(url_fr,quote=True)
    return (
        f'<link rel="alternate" hreflang="ar" href="{a}">'
        f'<link rel="alternate" hreflang="fr" href="{f}">'
        f'<link rel="alternate" hreflang="x-default" href="{a}">'
    )


def lang_alt_link_tag(target_url, label):
    """رابط <a href> حقيقي وقابل للزحف يشير إلى النسخة الأخرى من نفس صفحة المنتج
    (عربي↔فرنسي)، يُضاف بجانب زر تبديل اللغة الحالي (langToggleBtn) دون المساس بسلوكه
    (onclick=BazarI18n.toggleLang يبقى كما هو). هذا الرابط مخفي بصريًا (نفس أسلوب
    sr-only الشائع: لا يُغيّر أي تصميم ظاهر) لكنه موجود فعليًا في HTML الخام، لذا يمكن
    لأي زاحف (Googlebot) اكتشاف صفحة اللغة الأخرى واتباع الرابط إليها — بخلاف الزر
    الحالي الذي يعتمد فقط على localStorage+reload وغير قابل للزحف إطلاقًا."""
    return (
        f'<a href="{html.escape(target_url,quote=True)}" class="lang-alt-link" '
        'style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;'
        'clip:rect(0,0,0,0);white-space:nowrap;border:0" tabindex="-1">'
        f'{html.escape(label)}</a>'
    )


def inject_product_seo(template, name, desc, url, price, img, images=None, available=True, badge=None, old_price=None, static_product_data=None, aggregate_rating=None, price_valid_until=None, hreflang_fr_url=None):
    d155=make_product_meta_description(name, desc, price, available, 'ar')
    title_tag=f'<title>{html.escape(make_product_title(name))}</title>'
    desc_tag=f'<meta id="metaDescription" name="description" content="{html.escape(d155,quote=True)}">'
    canonical_tag=f'<link id="canonical" rel="canonical" href="{html.escape(url,quote=True)}">'
    if hreflang_fr_url:
        # canonical العربي يبقى كما هو تمامًا؛ نضيف فقط وسوم hreflang بعده مباشرة.
        canonical_tag+=hreflang_tags(url, hreflang_fr_url)
    ld={'@context':'https://schema.org','@type':'Product','name':name,'image':list(dict.fromkeys([img]+[i for i in (images or []) if i]))[:6],'description':(desc or '')[:500],'url':url,'offers':{'@type':'Offer','url':url,'priceCurrency':'DZD','price':price_number(price),'availability':schema_availability(static_product_data, available),'seller':{'@type':'Organization','name':'Bazar Dzair'}}}
    ld['offers']['hasMerchantReturnPolicy']=dict(RETURN_POLICY_LD)
    ld['offers']['shippingDetails']=json.loads(json.dumps(SHIPPING_LD))
    if price_valid_until:
        ld['offers']['priceValidUntil']=price_valid_until
    # aggregateRating فقط عند وجود تقييمات زبائن حقيقية منشورة فعلاً لهذا المنتج (rating_index)؛
    # لا نضيف رقمًا مختلَقًا أبدًا، ونفس القيم التي سيعيد JS حسابها لاحقًا من مجموعة reviews.
    if aggregate_rating:
        ld['aggregateRating']={
            '@type':'AggregateRating',
            'ratingValue':aggregate_rating['ratingValue'],
            'reviewCount':aggregate_rating['reviewCount'],
        }
    bc={'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'الرئيسية','item':SITE},{'@type':'ListItem','position':2,'name':name,'item':url}]}
    extra=(
        f'<meta id="ogTitle" property="og:title" content="{html.escape(name,quote=True)}">'
        f'<meta id="ogDescription" property="og:description" content="{html.escape(d155,quote=True)}">'
        f'<meta id="ogUrl" property="og:url" content="{html.escape(url,quote=True)}">'
        f'<meta id="ogImage" property="og:image" content="{html.escape(social_image(img),quote=True)}">'
        f'<meta id="ogPriceAmount" property="product:price:amount" content="{price_number(price)}">'
        f'<meta id="ogPriceCurrency" property="product:price:currency" content="DZD">'
        f'<script type="application/ld+json" id="bazar_product_jsonld">{ld_dumps(ld)}</script>'
        f'<script type="application/ld+json" id="bazar_breadcrumb_jsonld">{ld_dumps(bc)}</script>'
    )
    if static_product_data is not None:
        # ===== إصلاح "الطبقتين" =====
        # قبل هذا التعديل كانت هذه الصفحة الثابتة (SSG) تحتوي فقط على HTML جامد
        # للعرض/الفهرسة، بينما بيانات المنتج الحقيقية التي يحتاجها JS (render(),
        # إضافة للسلة، إرسال الطلب...) تُطلب من جديد بالكامل من Firestore بعد
        # تحميل الصفحة — إما عبر استعلام where("slug","==",...) أو، في أسوأ
        # الحالات (عندما لا يملك المنتج حقل slug بعد)، بتحميل كل مجموعة products.
        # أي زيارة = طلب Firestore إضافي حتى لو كانت كل البيانات متوفرة أصلاً هنا
        # وقت البناء.
        #
        # الحل: نُضمّن بيانات المنتج الحقيقية (كما أتت من Firestore وقت البناء،
        # + firestoreId) كـ JSON خام داخل الصفحة نفسها. هكذا تصبح الصفحة الثابتة
        # هي المصدر الفوري لعرض المنتج بالكامل (render() يعمل عليها مباشرة، بدون
        # أي شبكة) — و JS يستخدم Firestore بعد ذلك فقط لتحديث اختياري وخفيف
        # (وثيقة واحدة بالمعرّف المباشر، لا استعلام ولا مسح للمجموعة كاملة) في
        # حال تغيّر السعر/المخزون بعد توليد الصفحة. انظر التعديل المقابل في
        # product.html (دالة load()).
        data_json=json.dumps(static_product_data,ensure_ascii=False).replace('</','<\\/')
        extra+=f'<script type="application/json" id="bazar-static-product">{data_json}</script>'
    out=template.replace('<title>المنتج | Bazar Dzair</title>',title_tag,1)
    out=out.replace('<meta name="robots" content="noindex, follow">','<meta name="robots" content="index, follow, max-image-preview:large">',1)  # product.html قالب noindex؛ الصفحات المولَّدة الحقيقية يجب أن تُفهرس
    out=out.replace('<meta id="metaDescription" name="description" content="منتج من متجر Bazar Dzair">',desc_tag,1)
    out=out.replace('<link id="canonical" rel="canonical">',canonical_tag+extra,1)
    if hreflang_fr_url:
        # رابط حقيقي قابل للزحف نحو النسخة الفرنسية لهذا المنتج (انظر lang_alt_link_tag) —
        # فقط حين تكون هذه النسخة موجودة فعلاً (نفس شرط hreflang_fr_url أعلاه).
        out=out.replace(
            '<button id="langToggleBtn" type="button" onclick="BazarI18n.toggleLang()" aria-label="Français / العربية">FR</button>',
            '<button id="langToggleBtn" type="button" onclick="BazarI18n.toggleLang()" aria-label="Français / العربية">FR</button>'
            + lang_alt_link_tag(hreflang_fr_url, 'Voir en français'),
            1,
        )
    static_body=static_product_html(name, desc, price, images or [img], available, badge=badge, old_price=old_price)
    # ملاحظة: product.html أصبح يحتوي على data-i18n="product_loading" على هذا العنصر
    # (بعد إضافة دعم اللغة الفرنسية للواجهة)، لذلك يجب مطابقة النص الجديد بالضبط هنا
    # وإلا سيفشل الاستبدال بصمت ولن تُحقن صفحات SEO الثابتة بالمحتوى الحقيقي للمنتج.
    out=out.replace('<div class="loading" data-i18n="product_loading">⏳ جاري تحميل المنتج...</div>',static_body,1)
    out=out.replace('<div id="descCard" class="desc-card"></div>',static_desc_card(desc,'ar'),1)
    out=inject_social_meta(out,name,d155,social_image(img))
    return out


def static_product_html_fr(name_fr, desc_fr, price, images, available=True, badge=None, old_price=None):
    # نفس static_product_html بالضبط (نفس أصناف CSS، نفس البنية) لكن بنصوص فرنسية حقيقية
    # ثابتة في HTML الخام. هذه الدالة تُستخدم فقط لصفحات /fr/product/<slug>/ — لا تمسّ
    # أي شيء في product.html أو في صفحة المنتج العربية الحالية.
    imgs = [i for i in images if i] or ['/logo.svg']
    thumbs = ''.join(
        f'<button class="thumb{" active" if i==0 else ""}"><img src="{html.escape(cld_w(im,160),quote=True)}" width="76" height="76" alt="{html.escape(name_fr,quote=True)} {i+1}" loading="lazy" decoding="async"></button>'
        for i, im in enumerate(imgs)
    )
    photo_wrap = (
        f'<div class="photo-wrap"><div class="main-photo-box">'
        f'<img class="photo" {main_img_attrs(imgs[0])} fetchpriority="high" decoding="async" alt="{html.escape(name_fr,quote=True)}">'
        f'<span class="gallery-count">1 / {len(imgs)}</span></div>'
        f'<div class="thumbs">{thumbs}</div></div>'
    )

    if not available:
        badge_html = '<span class="badge-featured unavailable">Actuellement indisponible</span>'
    else:
        badge_html = ''

    has_discount = False
    try:
        op = float(old_price) if old_price not in (None, '') else None
        if op is not None and op > float(price or 0):
            has_discount = True
            discount_pct = round((op - float(price or 0)) / op * 100)
    except Exception:
        op = None
    price_row = f'<div class="price-row"><span class="price-current">{html.escape(money_fr(price))}</span>'
    if has_discount:
        price_row += f'<span class="price-old">{html.escape(money_fr(op))}</span><span class="discount-badge">-{discount_pct}%</span>'
    price_row += '</div>'

    delivery_strip = '<div class="delivery-strip"><span aria-hidden="true">🚚</span> <span>Livraison rapide vers toutes les wilayas</span></div>'
    trust_grid = (
        '<div class="trust-grid">'
        '<div class="trust-card"><span class="ic">🛡️</span><span>Produit original garanti</span></div>'
        '<div class="trust-card"><span class="ic">🚚</span><span>Livraison rapide vers toutes les wilayas</span></div>'
        '<div class="trust-card"><span class="ic">🎧</span><span>Service après-vente</span></div>'
        '<div class="trust-card"><span class="ic">💵</span><span>Paiement à la livraison</span></div>'
        '</div>'
        '<p class="trust-return-note">↩️ Retour sous 48 h en cas de défaut ou de produit différent '
        '<a href="/policies.html#returns">Politique de retour</a></p>'
    )

    if available:
        action_row = (
            '<div class="action-row">'
            '<button type="button" class="btn-cart">🛒 Ajouter au panier</button>'
            '<button type="button" class="btn-buy">⚡ Commander maintenant</button>'
            '</div>'
        )
    else:
        action_row = (
            '<div class="action-row">'
            '<button type="button" class="btn-cart" disabled>Actuellement indisponible</button>'
            '<button type="button" class="btn-buy" disabled>Actuellement indisponible</button>'
            '</div>'
        )
    purchase_controls = (
        '<div class="purchase-controls"><div class="qty"><button disabled>−</button>'
        f'<span>1</span><button disabled>+</button></div>{action_row}</div>'
    )

    info = (
        f'<div class="info">{badge_html}<h1 class="title">{html.escape(name_fr)}</h1>'
        f'{price_row}{delivery_strip}{trust_grid}{purchase_controls}</div>'
    )
    return photo_wrap + info


def inject_product_seo_fr(template, name_fr, desc_fr, url_fr, price, img, images=None, available=True, badge=None, old_price=None, static_product_data=None, aggregate_rating=None, price_valid_until=None, hreflang_ar_url=None):
    """مطابقة لـ inject_product_seo تمامًا في المنطق، لكن كل نص عرض/SEO مبني من
    name_fr/desc_fr (وليس name/desc)، والوجهة صفحة فرنسية مستقلة (url_fr) لها
    canonical خاص بها. لا تُغيَّر بيانات المنتج نفسها (السعر، المخزون...) إطلاقًا —
    فقط طبقة العرض/الميتاداتا لهذه الصفحة الثابتة تحديدًا."""
    d155=make_product_meta_description(name_fr, desc_fr, price, available, 'fr')
    title_tag=f'<title>{html.escape(make_product_title(name_fr))}</title>'
    desc_tag=f'<meta id="metaDescription" name="description" content="{html.escape(d155,quote=True)}">'
    canonical_tag=f'<link id="canonical" rel="canonical" href="{html.escape(url_fr,quote=True)}">'
    if hreflang_ar_url:
        # canonical الفرنسي يبقى يشير لنفس الصفحة الفرنسية؛ نضيف فقط hreflang بعده.
        # x-default هنا يبقى النسخة العربية (نفس منطق الصفحة العربية) حتى تكون
        # الإشارة متبادلة ومتطابقة تمامًا في الصفحتين.
        canonical_tag+=hreflang_tags(hreflang_ar_url, url_fr)
    ld={'@context':'https://schema.org','@type':'Product','name':name_fr,'image':list(dict.fromkeys([img]+[i for i in (images or []) if i]))[:6],'description':(desc_fr or '')[:500],'url':url_fr,'offers':{'@type':'Offer','url':url_fr,'priceCurrency':'DZD','price':price_number(price),'availability':schema_availability(static_product_data, available),'seller':{'@type':'Organization','name':'Bazar Dzair'}}}
    ld['offers']['hasMerchantReturnPolicy']=dict(RETURN_POLICY_LD)
    ld['offers']['shippingDetails']=json.loads(json.dumps(SHIPPING_LD))
    if price_valid_until:
        ld['offers']['priceValidUntil']=price_valid_until
    if aggregate_rating:
        ld['aggregateRating']={
            '@type':'AggregateRating',
            'ratingValue':aggregate_rating['ratingValue'],
            'reviewCount':aggregate_rating['reviewCount'],
        }
    bc={'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'Accueil','item':SITE},{'@type':'ListItem','position':2,'name':name_fr,'item':url_fr}]}
    extra=(
        f'<meta id="ogTitle" property="og:title" content="{html.escape(name_fr,quote=True)}">'
        f'<meta id="ogDescription" property="og:description" content="{html.escape(d155,quote=True)}">'
        f'<meta id="ogUrl" property="og:url" content="{html.escape(url_fr,quote=True)}">'
        f'<meta id="ogImage" property="og:image" content="{html.escape(social_image(img),quote=True)}">'
        f'<meta id="ogPriceAmount" property="product:price:amount" content="{price_number(price)}">'
        f'<meta id="ogPriceCurrency" property="product:price:currency" content="DZD">'
        f'<script type="application/ld+json" id="bazar_product_jsonld">{ld_dumps(ld)}</script>'
        f'<script type="application/ld+json" id="bazar_breadcrumb_jsonld">{ld_dumps(bc)}</script>'
    )
    if static_product_data is not None:
        data_json=json.dumps(static_product_data,ensure_ascii=False).replace('</','<\\/')
        extra+=f'<script type="application/json" id="bazar-static-product">{data_json}</script>'
    out=template.replace('<html lang="ar" dir="rtl">','<html lang="fr" dir="ltr">',1)
    # og:locale ثابت في القالب الأصلي على ar_DZ (صحيح للصفحة العربية) — يجب أن يصبح
    # fr_DZ في الصفحة الفرنسية لأنه بيان حقيقي عن لغة محتوى *هذه* الصفحة تحديدًا.
    out=out.replace('<meta property="og:locale" content="ar_DZ">','<meta property="og:locale" content="fr_DZ">',1)
    out=out.replace('<title>المنتج | Bazar Dzair</title>',title_tag,1)
    out=out.replace('<meta name="robots" content="noindex, follow">','<meta name="robots" content="index, follow, max-image-preview:large">',1)  # product.html قالب noindex؛ الصفحات المولَّدة الحقيقية يجب أن تُفهرس
    out=out.replace('<meta id="metaDescription" name="description" content="منتج من متجر Bazar Dzair">',desc_tag,1)
    out=out.replace('<link id="canonical" rel="canonical">',canonical_tag+extra,1)
    if hreflang_ar_url:
        # رابط حقيقي قابل للزحف نحو النسخة العربية (الأصلية) لهذا المنتج — تُبنى صفحة
        # /fr/product/ هذه أصلاً فقط حين تُمرَّر hreflang_ar_url (انظر موقع الاستدعاء).
        out=out.replace(
            '<button id="langToggleBtn" type="button" onclick="BazarI18n.toggleLang()" aria-label="Français / العربية">FR</button>',
            '<button id="langToggleBtn" type="button" onclick="BazarI18n.toggleLang()" aria-label="Français / العربية">FR</button>'
            + lang_alt_link_tag(hreflang_ar_url, 'عرض بالعربية'),
            1,
        )
    static_body=static_product_html_fr(name_fr, desc_fr, price, images or [img], available, badge=badge, old_price=old_price)
    out=out.replace('<div class="loading" data-i18n="product_loading">⏳ جاري تحميل المنتج...</div>',static_body,1)
    out=out.replace('<div id="descCard" class="desc-card"></div>',static_desc_card(desc_fr,'fr'),1)
    out=inject_social_meta(out,name_fr,d155,social_image(img))
    return out


def build_rating_index(reviews):
    """يبني {productId: {ratingValue, reviewCount}} من قائمة تقييمات approved==true،
    بنفس حسابات bazarRealRating() في product.html بالضبط (نفس شرط قبول ratingValue
    بين 1 و5، ونفس التقريب لمنزلة عشرية واحدة)، حتى يتطابق aggregateRating المُحقن هنا
    في الـHTML الثابت تمامًا مع ما يعيد JS حسابه لاحقًا في المتصفح — بلا أي اختلاف قد
    يُربك محركات البحث أو يبدو كتضارب بيانات."""
    by_product={}
    for rv in reviews:
        pid=str(rv.get('productId') or '').strip()
        if not pid: continue
        try: rating=float(rv.get('ratingValue'))
        except (TypeError, ValueError): continue
        if not (1 <= rating <= 5): continue
        by_product.setdefault(pid, []).append(rating)
    index={}
    for pid, values in by_product.items():
        index[pid]={'ratingValue': round((sum(values)/len(values))*10)/10, 'reviewCount': len(values)}
    return index


root=Path(__file__).resolve().parents[1]
QUOTA_EXIT_CODE=75  # EX_TEMPFAIL: حصة/حدّ Firestore مستنفد مؤقتًا. الـ workflow يعامله كتحذير لا كفشل (انظر generate-seo-pages.yml)
try:
    products=[p for p in collection('products') if is_published(p) and (p.get('name') or p.get('product'))]
    categories=[c for c in collection('categories') if c.get('name')]
except urllib.error.HTTPError as _e:
    if _e.code==429:
        print('::warning title=Firestore quota::Firestore returned 429 after all retries; keeping the last published pages unchanged. Check Firebase Console > Usage (daily read quota) or upgrade to Blaze.')
        raise SystemExit(QUOTA_EXIT_CODE)
    raise

# ---- catalog.json: كتالوج ثابت تقرأه الصفحة الرئيسية بدل Firestore (صفر قراءات لكل زائر) ----
# يُبنى من نفس الوثائق التي قرأناها للتو (لا قراءات إضافية). لا طوابع زمنية داخله عمدًا: المحتوى الحتمي
# يعني أن الـ workflow لا يُنشئ commit جديدًا إلا عند تغيّر الكتالوج فعلًا. الحقول المنشورة محصورة في
# القائمة العامة نفسها التي كانت الصفحة تطلبها عبر REST (لا حقول داخلية أخرى).
CATALOG_PRODUCT_FIELDS=['sku','SKU','reference','ref','code','name','product','name_fr','price','oldPrice','old_price',
    'compareAtPrice','compare_at_price','image','imageUrl','photo','images','description','desc','description_fr','category',
    'shippingHome','shippingOffice','deliveryMethod','featured','published','stock','showReviews','createdAt','updatedAt']
def _catalog_docs(name, allowed=None):
    docs=[]
    for d in sorted(RAW_DOCS.get(name,[]), key=lambda x:x.get('name','')):
        f=d.get('fields',{})
        if allowed is not None: f={k:v for k,v in f.items() if k in allowed}
        docs.append({'name':d.get('name',''),'fields':f})
    return docs
_catalog={'v':1,'products':_catalog_docs('products',set(CATALOG_PRODUCT_FIELDS)),'categories':_catalog_docs('categories')}
# أسعار التوصيل (home/office/special لكل ولاية): يستعملها Worker الطلبات كاحتياط عندما ترفض Firestore القراءة (429).
# قراءة واحدة فقط كل تشغيل. إن تعذّر الجلب نُبقي القيمة الموجودة في catalog.json بدل حذفها.
_ship_doc=None
def _ship_for_catalog():
    global _ship_doc
    _doc=get_document('settings/shipping')
    _ship_doc=_doc
    if isinstance(_doc,dict) and isinstance(_doc.get('rates'),dict):
        _out={}
        for _code,_r in _doc['rates'].items():
            if isinstance(_r,dict):
                _out[_code]={k:_r.get(k) for k in ('home','office','special','officeSpecial') if k in _r}
        return _out
    try:
        _old=json.loads((Path(__file__).resolve().parents[1]/'catalog.json').read_text(encoding='utf-8'))
        return _old.get('shipping')
    except Exception:
        return None
_ship=_ship_for_catalog()
if _ship: _catalog['shipping']=_ship
# البانرات والشعار (settings/site): تُكتب في catalog.json كي تقرأها الصفحة الرئيسية من ملف ثابت عندما ترفض Firestore
# القراءة (429) فيستمر سلايدر البانر في العمل. قراءة واحدة فقط كل تشغيل، وتُعاد استعمالها لبانر index.html أدناه.
def _site_branding_for_catalog(doc):
    if not isinstance(doc,dict): return None
    def _ok(u): return isinstance(u,str) and u.strip().startswith('https://')
    urls=[]
    raw=doc.get('bannerUrls')
    for u in (raw if isinstance(raw,list) else []):
        if _ok(u) and u.strip() not in urls: urls.append(u.strip())
    if not urls and _ok(doc.get('bannerUrl')): urls=[doc['bannerUrl'].strip()]
    out={}
    if urls:
        out['bannerUrl']=urls[0]
        out['bannerUrls']=urls
    if _ok(doc.get('logoUrl')): out['logoUrl']=doc['logoUrl'].strip()
    return out or None
_site_doc=get_document('settings/site')
_site=_site_branding_for_catalog(_site_doc)
if not _site:
    # تعذّر الجلب أو لا بانر صالح: نُبقي القيمة الموجودة في catalog.json بدل حذفها.
    try:
        _site=json.loads((Path(__file__).resolve().parents[1]/'catalog.json').read_text(encoding='utf-8')).get('site')
    except Exception:
        _site=None
if _site: _catalog['site']=_site
# وثائق الإعدادات الكاملة (site/shipping/footer): تقرؤها الصفحة الرئيسية من هذا الملف الثابت بدل 3 قراءات Firestore عند كل زيارة
# (وهي أكبر مستهلك لحصة Spark مع قراءة الفئات). الأدمن يشغّل هذا التوليد بعد كل حفظ إعدادات. إن تعذّر جلب وثيقة نُبقي نسختها السابقة.
_footer_doc=get_document('settings/footer')
try:
    _old_docs=json.loads((Path(__file__).resolve().parents[1]/'catalog.json').read_text(encoding='utf-8')).get('settingsDocs') or {}
except Exception:
    _old_docs={}
_docs={}
for _k,_d in (('site',_site_doc),('shipping',_ship_doc),('footer',_footer_doc)):
    if isinstance(_d,dict) and _d: _docs[_k]=_d
    elif isinstance(_old_docs.get(_k),dict) and _old_docs[_k]: _docs[_k]=_old_docs[_k]
if _docs: _catalog['settingsDocs']=_docs
if _catalog['products']:
    (Path(__file__).resolve().parents[1]/'catalog.json').write_text(json.dumps(_catalog,ensure_ascii=False,sort_keys=True,separators=(',',':')),encoding='utf-8')
# تقييمات الزبائن الحقيقية المنشورة فقط (approved==true)، لإضافة aggregateRating صحيح
# داخل HTML الثابت من البداية بدل انتظار JS بعد التحميل (نفس مصدر الحقيقة الذي
# يستعمله product.html، مجموعة reviews في Firestore — لا أرقام يدوية أبدًا).
rating_index=build_rating_index(collection_where_eq('reviews', 'approved', True))

# حارس أمان: المجلدات أدناه تُحذف بالكامل ثم تُعاد كتابتها ثم يدفعها الـ workflow إلى main. لو أعاد
# Firestore نتيجة فارغة بنجاح ظاهر (HTTP 200 بلا وثائق: خلل عابر أو تغيير قواعد/مشروع) فكانت كل
# صفحات /product/ و/fr/ والفئات تُحذف وتُنشر محذوفة. نوقف التشغيل بخطأ صريح قبل أي حذف.
if not products:
    raise SystemExit('ERROR: no published products fetched from Firestore; aborting before deleting generated pages.')

# Reset only generated SEO folders; never touch the live store files.
# fr/product/ هو مجلد مولَّد بالكامل من هذا السكربت (مرحلة 2: نسخة فرنسية ثابتة من
# صفحات المنتجات) — نفس منطق إعادة الضبط المطبَّق أصلاً على product/ و product-category/.
for folder in (root/'product',root/'product-category',root/'fr'):
    if folder.exists():
        import shutil; shutil.rmtree(folder)


# ===== «قد يعجبك أيضًا» ثابتة داخل HTML (بدل انتظار Firebase) =====
# كان القسم يظهر متأخرًا جدًا على الشبكات الضعيفة لأنه يحتاج تحميل مكتبة Firebase ثم استعلامًا. الآن تُكتب
# البطاقات (نفس فئة المنتج) في الصفحة نفسها وقت التوليد؛ product-app.js يتركها كما هي (data-ssg="1").
SIM_PLACEHOLDER = '<section id="similarCard" class="similar-card" aria-labelledby="similarTitle" hidden></section>'
SIM_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
            'stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/>'
            '<rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>'
            '<rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>')

def _sim_available(p):
    try: st = float(p.get('stock')) if p.get('stock') not in (None, '') else None
    except (TypeError, ValueError): st = None
    return p.get('published') is not False and not (st is not None and st <= 0)

def _sim_words(p):
    txt = f"{p.get('name') or p.get('product') or ''} {p.get('name_fr') or ''}"
    txt = unicodedata.normalize('NFKD', txt)
    txt = ''.join(ch for ch in txt if not unicodedata.combining(ch)).lower()
    return {w for w in re.split(r'[^\w]+', txt) if len(w) >= 3 and not any(c.isdigit() for c in w)}

def similar_html(cur, fr, slug_of, pool):
    """4 منتجات من نفس الفئة (المتوفر أولًا، ثم الأقرب اسمًا وسعرًا). نص فارغ إن لا فئة أو لا منتجات مشابهة."""
    cat = str(cur.get('category') or '').strip()
    if not cat or cat == 'all': return ''
    cur_words = _sim_words(cur)
    try: cur_price = float(cur.get('price') or 0)
    except (TypeError, ValueError): cur_price = 0
    ranked = []
    for x in pool:
        if x is cur or x.get('_id') == cur.get('_id') or str(x.get('category') or '').strip() != cat: continue
        if not (x.get('name') or x.get('product')) or x.get('_id') not in slug_of: continue
        try: px = float(x.get('price') or 0)
        except (TypeError, ValueError): px = 0
        near = (1 - min(1, abs(px - cur_price) / cur_price)) if cur_price > 0 and px > 0 else 0
        score = len(cur_words & _sim_words(x)) * 2 + (3 if _sim_available(x) else 0) + near * 2
        ranked.append((score, x))
    ranked.sort(key=lambda t: -t[0])  # فرز مستقر: عند التعادل يبقى ترتيب Firestore
    items = [x for _, x in ranked[:4]]
    if not items: return ''
    mny = money_fr if fr else money
    prefix = SITE + ('fr/product/' if fr else 'product/')
    cards = []
    for x in items:
        nm = str((x.get('name_fr') if fr and x.get('name_fr') else x.get('name') or x.get('product')) or '')
        ok = _sim_available(x)
        try:
            price = float(x.get('price') or 0)
            oldp = float(x.get('oldPrice') or x.get('old_price') or x.get('compareAtPrice') or x.get('compare_at_price') or 0)
        except (TypeError, ValueError):
            price, oldp = 0, 0
        disc = round((oldp - price) / oldp * 100) if oldp > price > 0 else 0
        if not ok: badge = f'<span class="sim-badge gray">{"Indisponible" if fr else "غير متوفر حاليًا"}</span>'
        elif disc: badge = f'<span class="sim-badge">-{disc}%</span>'
        else: badge = ''
        href = prefix + urllib.parse.quote(slug_of[x['_id']], safe='-._~') + '/'
        img = html.escape(cld_w(raw_image_of(x), 360), quote=True)
        old_html = f'<span class="sim-old">{html.escape(mny(oldp))}</span>' if disc else ''
        cards.append(
            f'<a class="sim-card{"" if ok else " sim-off"}" draggable="false" href="{html.escape(href, quote=True)}">'
            f'<div class="sim-media"><img src="{img}" alt="{html.escape(nm, quote=True)}" loading="lazy" decoding="async" draggable="false">{badge}</div>'
            f'<div class="sim-body"><h3 class="sim-name">{html.escape(nm)}</h3>'
            f'<div class="sim-price"><span class="sim-now">{html.escape(mny(price))}</span>{old_html}</div></div></a>')
    t_title, t_sub, t_all = (('Vous pourriez aussi aimer', 'Produits de la même catégorie', 'Voir tout') if fr
                             else ('قد يعجبك أيضًا', 'منتجات من نفس الفئة', 'عرض الكل'))
    all_link = f'<a class="sim-all" href="/?category={urllib.parse.quote(cat, safe="")}">{t_all}</a>'
    return (f'<section id="similarCard" class="similar-card" aria-labelledby="similarTitle" data-ssg="1">'
            f'<div class="sim-head"><div><h2 class="sim-title" id="similarTitle">{SIM_ICON}{t_title}</h2>'
            f'<p class="sim-sub">{t_sub}</p></div>{all_link}</div><div class="sim-track" id="simTrack">{"".join(cards)}</div></section>')

def inject_similar(template, cur, fr, slug_of, pool):
    block = similar_html(cur, fr, slug_of, pool)
    return template.replace(SIM_PLACEHOLDER, block, 1) if block and SIM_PLACEHOLDER in template else template

_sim_slug_of = {}; _sim_seen = {}
for _sp in products:  # نفس منطق إنشاء slug أدناه تمامًا (نفس الترتيب ونفس عدّاد التكرار)
    _sb = product_slug_base(_sp); _sn = _sim_seen.get(_sb, 0); _sim_seen[_sb] = _sn + 1
    _sim_slug_of[_sp['_id']] = _sb if _sn == 0 else f'{_sb}-{_sn+1}'

seen={}; product_urls=[]
fr_generated=0; fr_skipped=[]; fr_urls=[]
for p in products:
    name=str(p.get('name') or p.get('product'))
    # الرابط الأساسي /product/<slug>/ يجب أن يطابق الروابط الحالية التي يبنيها
    # index.html وproduct.html: name_fr ثم fallback للاسم اللاتيني ثم produit-<id>.
    # هذا يحافظ على الروابط المنشورة حاليًا (مثل boloneuse-...) ولا يحولها إلى slugs عربية.
    base=product_slug_base(p)
    n=seen.get(base,0); seen[base]=n+1
    slug=base if n==0 else f'{base}-{n+1}'
    # النسخة الفرنسية تستخدم نفس slug للمنتج نفسه تحت /fr/ حتى تكون العلاقة 1:1
    # ويظل /product/<slug>/ هو الرابط العربي/الحالي و /fr/product/<slug>/ هو النسخة الفرنسية.
    slug_fr=slug
    url=SITE+'product/'+urllib.parse.quote(slug,safe='-._~')+'/'
    desc=str(p.get('description') or p.get('desc') or f'شراء {name} من متجر Bazar Dzair.')
    price=float(p.get('price') or 0)
    img=image_of(p)
    cat_id=str(p.get('category') or '')
    ld={'@context':'https://schema.org','@type':'Product','name':name,'image':[img],'description':desc[:500],'url':url,'offers':{'@type':'Offer','url':url,'priceCurrency':'DZD','price':price_number(price),'availability':schema_availability(p)}}
    # Each pretty URL is a real static directory containing the functional product app.
    # SEO tags (title/description/canonical/OG/JSON-LD) are injected server-side here so every
    # product page has genuinely unique raw HTML — this is required so Google doesn't merge
    # different products into one "duplicate" canonical before JS ever runs.
    imgs_list=p.get('images') if isinstance(p.get('images'),list) else []
    imgs_list=[cld_opt(str(x)) for x in imgs_list if x] or [img]
    available=p.get('published') is not False
    badge=p.get('productBadge') or p.get('badge') or None
    old_price=p.get('oldPrice') or p.get('old_price') or p.get('compareAtPrice') or p.get('compare_at_price') or None
    template=(root/'product.html').read_text(encoding='utf-8')
    # نفس الوثيقة الحقيقية القادمة من Firestore (كل الحقول: stock, category,
    # specifications, deliveryMethod, shippingHome/Office...) + firestoreId،
    # بنفس الشكل الذي يبنيه product.html عادةً من {...snap.data(), firestoreId: snap.id}.
    # هذا ما يُضمَّن في الصفحة (انظر static_product_data في inject_product_seo).
    static_product_data={**p, 'firestoreId': p['_id']}
    static_product_data.pop('_id', None)
    # لا نُضمّن في الصفحة الثابتة أي تقييم يدوي قديم (reviewRating/reviewCount/reviews...): التقييمات الحقيقية تُجلب من مجموعة reviews فقط.
    for _k in ('reviewRating','reviewCount','aggregateRating','rating','ratingValue','ratingCount','reviews'):
        static_product_data.pop(_k, None)
    # نفس التقييم المُجمَّع (rating_index) الذي سيحسبه JS من مجموعة reviews — إن وُجد نضيفه هنا
    # مباشرة في JSON-LD الثابت (raw HTML)، وإلا نتركه غائبًا تمامًا (بدون aggregateRating).
    agg=rating_index.get(str(p['_id']))

    # ===== المرحلة 3: hreflang =====
    # نحدّد مسبقًا (قبل توليد الصفحة العربية) هل ستُنشأ نسخة فرنسية لهذا المنتج —
    # نفس شرط المرحلة 2 بالضبط (name_fr/description_fr موجودان) — حتى نمرّر رابط
    # الصفحة الفرنسية (hreflang_fr_url) إلى inject_product_seo فتُضاف وسوم hreflang
    # المتبادلة في نفس الوقت الذي تُبنى فيه الصفحة العربية. إن كانت النسخة الفرنسية
    # غير موجودة لهذا المنتج، لا نضيف hreflang إطلاقًا (لتفادي الإشارة إلى صفحة غير
    # موجودة أصلاً) — تمامًا كما لا نُنشئ /fr/product/<slug>/ في هذه الحالة.
    name_fr_p=str(p.get('name_fr') or '').strip()
    desc_fr_p=str(p.get('description_fr') or p.get('desc_fr') or '').strip()
    has_fr=bool(name_fr_p and desc_fr_p)
    url_fr=SITE+'fr/product/'+urllib.parse.quote(slug_fr,safe='-._~')+'/' if has_fr else None

    template=inject_product_seo(template,name,desc,url,price,img,imgs_list,available,badge=badge,old_price=old_price,static_product_data=static_product_data,aggregate_rating=agg,price_valid_until=PRICE_VALID_UNTIL,hreflang_fr_url=url_fr)
    template=inject_similar(template,p,False,_sim_slug_of,products)
    (root/'product'/slug).mkdir(parents=True,exist_ok=True)
    (root/'product'/slug/'index.html').write_text(template,encoding='utf-8')
    product_urls.append((url,name,p,slug))

    # ===== المرحلة 2: نسخة فرنسية حقيقية وثابتة من صفحة المنتج (/fr/product/<slug>/) =====
    # الرابط (slug_fr) مبني من name_fr عبر product_slug_base وتحت بادئة /fr/ فقط،
    # حتى يكون رابطًا مستقلًا فعليًا له HTML
    # خام فرنسي كامل (lang, title, meta description, JSON-LD) — لا نلمس رابط أو محتوى
    # الصفحة العربية الحالية إطلاقًا. نستخدم name_fr/description_fr فقط، وليس
    # name/description؛ إن كان أحدهما غائبًا لهذا المنتج نتخطّى إنشاء نسخته الفرنسية
    # بدل تخمين ترجمة (نفس فلسفة translateProduct في i18n.js: لا ترجمة آلية أبدًا).
    if has_fr:
        template_fr=(root/'product.html').read_text(encoding='utf-8')
        static_product_data_fr=dict(static_product_data)  # نفس بيانات المنتج الحقيقية بالضبط (لا تعديل على السعر/المخزون/إلخ)
        template_fr=inject_product_seo_fr(template_fr,name_fr_p,desc_fr_p,url_fr,price,img,imgs_list,available,badge=badge,old_price=old_price,static_product_data=static_product_data_fr,aggregate_rating=agg,price_valid_until=PRICE_VALID_UNTIL,hreflang_ar_url=url)
        template_fr=inject_similar(template_fr,p,True,_sim_slug_of,products)
        (root/'fr'/'product'/slug_fr).mkdir(parents=True,exist_ok=True)
        (root/'fr'/'product'/slug_fr/'index.html').write_text(template_fr,encoding='utf-8')
        fr_generated+=1
        fr_urls.append(url_fr)
    else:
        fr_skipped.append(slug)

# Category pages: match products by category document id first, then by category name.
# ملاحظة الفرنسية: لا نُخمّن أي ترجمة. نستخدم name_fr/description_fr فقط إن كانت
# موجودة فعلاً في مستند الفئة أو المنتج في Firestore، وإلا يبقى النص عربيًا كما هو —
# نفس فلسفة translateProduct في i18n.js تمامًا.
cat_seen={}; cat_legacy_seen={}; cat_urls=[]; cat_url_map={}; legacy_category_redirects=[]; cat_lastmod={}
for c in categories:
    name=str(c['name']); base=category_slug_base(c); n=cat_seen.get(base,0); cat_seen[base]=n+1
    slug=base if n==0 else f'{base}-{n+1}'
    lbase=slugify(name,'category'); ln=cat_legacy_seen.get(lbase,0); cat_legacy_seen[lbase]=ln+1
    legacy_category_redirects.append((lbase if ln==0 else f'{lbase}-{ln+1}',slug))
    cid=str(c['_id'])
    name_fr=str(c.get('name_fr') or '').strip()
    desc_fr=str(c.get('description_fr') or '').strip()
    matched=[x for x in product_urls if str(x[2].get('category') or '')==cid or str(x[2].get('category') or '').strip().lower()==name.strip().lower()]
    url=SITE+'product-category/'+urllib.parse.quote(slug,safe='-._~')+'/'
    # وصف SEO مخصص لكل فئة (يُكتب من لوحة التحكم، حقل description في مستند الفئة) — إن كان
    # فارغًا نستعمل الجملة العامة كما كانت سابقًا (نفس منطق p.get('description') أعلاه للمنتجات).
    cat_topic=name.strip()
    if cat_topic.startswith('منتجات'): cat_topic=cat_topic[len('منتجات'):].strip() or cat_topic
    n_matched=len(matched)
    cnt_word=('منتج واحد' if n_matched==1 else 'منتجان' if n_matched==2 else f'{n_matched} منتجات' if 3<=n_matched<=10 else f'{n_matched} منتجاً')
    desc=str(c.get('description') or '').strip() or (
        f'تسوّق منتجات {cat_topic} أونلاين في الجزائر من Bazar Dzair: {cnt_word} بأسعار مناسبة، توصيل لجميع الولايات والدفع عند الاستلام.'
        if n_matched else f'تصفح منتجات {cat_topic} في متجر Bazar Dzair.')
    cards=[]
    for pu,pn,p,pslug in matched:
        pn_fr=str(p.get('name_fr') or '').strip()
        name_fr_attr=f' data-name-fr="{html.escape(pn_fr,quote=True)}"' if pn_fr else ''
        price_fr_attr=f' data-price-fr="{html.escape(money_fr(p.get("price")),quote=True)}"'
        cards.append(
            f'<article class="card"{name_fr_attr}{price_fr_attr}>'
            f'<img src="{html.escape(image_of(p, width=400),quote=True)}" width="400" height="400" alt="{html.escape(pn,quote=True)}" loading="lazy" decoding="async">'
            f'<h2>{html.escape(pn)}</h2>'
            f'<p class="price">{html.escape(money(p.get("price")))}</p>'
            f'<a class="btn" href="{html.escape(pu,quote=True)}" data-i18n="view_product">مشاهدة المنتج</a>'
            f'</article>'
        )
    cat_head_attrs=''
    if name_fr: cat_head_attrs+=f' data-name-fr="{html.escape(name_fr,quote=True)}"'
    if desc_fr: cat_head_attrs+=f' data-desc-fr="{html.escape(desc_fr,quote=True)}"'
    body=(
        f'<nav aria-label="breadcrumb" class="breadcrumb"><a href="/">Bazar Dzair</a> / <span aria-current="page">{html.escape(name)}</span></nav>'
        f'<div class="cat-head"{cat_head_attrs}><h1>{html.escape(name)}</h1><p class="cat-desc">{html.escape(desc)}</p></div>'
        f'<section class="grid">'
        + (''.join(cards) or '<div class="card" data-i18n="category_empty">لا توجد منتجات منشورة في هذا التصنيف حالياً.</div>')
        + '</section>'
    )
    ld={'@context':'https://schema.org','@type':'CollectionPage','name':name,'description':desc,'url':url,'mainEntity':{'@type':'ItemList','itemListElement':[{'@type':'ListItem','position':i+1,'url':pu,'name':pn} for i,(pu,pn,_,_) in enumerate(matched)]},'breadcrumb':{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'الرئيسية','item':SITE},{'@type':'ListItem','position':2,'name':name,'item':url}]}}
    # فئة بلا منتجات = صفحة رقيقة: noindex,follow وتُستثنى من sitemap (تبقى الصفحة موجودة فلا 404).
    cat_robots='index,follow,max-image-preview:large' if matched else 'noindex,follow'
    write_page(root/'product-category'/slug/'index.html',name+' – تسوق أونلاين في الجزائر | Bazar Dzair',desc,url,body,ld,robots=cat_robots)
    if matched:
        cat_urls.append((url,name))
        cat_lastmod[url]=max([product_lastmod(x[2]) for x in matched if product_lastmod(x[2])], default=None)
    cat_url_map[cid]=url

# ===== صفحات التحويل (redirect stubs) =====
# صفحات المنتجات العربية /product/<slug>/ صفحات حقيقية مستقلة، ولا تُنشأ لها أي صفحة تحويل.
# الدالة أدناه تبقى فقط لمسار التصنيفات (معطَّل افتراضيًا عبر KEEP_LEGACY_CATEGORY_STUBS).
def write_redirect_stubs(folder, redirects, pretty_prefix):
    new_slugs={new for _,new in redirects}; done=0
    for old,new in redirects:
        if old==new or old in new_slugs: continue
        d=root/folder/old
        if (d/'index.html').exists(): continue
        d.mkdir(parents=True,exist_ok=True)
        (d/'index.html').write_text(redirect_stub_html(SITE+pretty_prefix+urllib.parse.quote(new,safe='-._~')+'/'),encoding='utf-8')
        done+=1
    return done
# التصنيفات: مجلد واحد فقط لكل فئة (السلاغ اللاتيني). لا نُنشئ مجلدات عربية مكررة داخل product-category/.
# الروابط العربية القديمة تبقى تعمل للزائر: 404.html يفكّ ترميزها ويفتح /?category=<الاسم>، و index.html
# (findCategory) يطابقها مع الفئة الصحيحة ثم يصحّح الرابط إلى /product-category/<slug>/ تلقائيًا.
# للعودة إلى صفحات التحويل الثابتة (مفيدة فقط لو كانت روابط عربية مفهرسة في Google وتريد نقل إشاراتها) غيّر القيمة إلى True.
KEEP_LEGACY_CATEGORY_STUBS=False
n_cs=write_redirect_stubs('product-category',legacy_category_redirects,'product-category/') if KEEP_LEGACY_CATEGORY_STUBS else 0
print(f'Wrote {n_cs} category redirect stubs for legacy Arabic URLs (no product redirect stubs).')

# Sitemap index-like single sitemap with all public SEO URLs.
# صفحات /fr/product/ مُدرَجة الآن أيضًا (fr_urls) بنفس أولوية الصفحات العربية تقريبًا،
# حتى تكون sitemap.xml مصدر اكتشاف/فهرسة فعلي لها بدل الاعتماد فقط على وسم hreflang
# (الذي هو إشارة ربط بين نسختين وليس أداة اكتشاف قوية بمفرده).
today=datetime.now(timezone.utc).date().isoformat()
now_w3c=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
# lastmod حقيقي لكل رابط (بدل تاريخ اليوم للجميع): هكذا يعرف Google أي المنتجات جديد أو معدَّل فيعيد زحفه أولًا.
lm_by_url={u:product_lastmod(p) for u,_,p,_ in product_urls}
def _lm(u):
    return lm_by_url.get(u) or lm_by_url.get(u.replace('/fr/product/','/product/',1))
_all_lm=[v for v in lm_by_url.values() if v]
home_lm=max(_all_lm, default=None)
# صفحة /latest/ (أحدث المنتجات كروابط HTML ثابتة) — تُولَّد أدناه ويُدرج رابطها هنا.
LATEST_URL=SITE+'latest/'
# صفحة السياسات الثابتة (policies.html في جذر المستودع، تُكتب يدويًا لا بالتوليد): تُدرج في sitemap فقط إن وُجد الملف.
# بلا lastmod عمدًا — تاريخ الملف بعد checkout في GitHub Actions ليس تاريخ تعديل حقيقيًا.
POLICIES_URL=SITE+'policies.html'
def _lm_tag(v): return f'<lastmod>{v}</lastmod>' if v else ''
urls=[(SITE,'daily','1.0',home_lm),(LATEST_URL,'daily','0.9',home_lm)]+[(u,'weekly','0.9',_lm(u)) for u,_,_,_ in product_urls]+[(u,'weekly','0.85',_lm(u)) for u in fr_urls]+[(u,'weekly','0.8',cat_lastmod.get(u)) for u,_ in cat_urls]+([(POLICIES_URL,'monthly','0.5',None)] if (root/'policies.html').exists() else [])
xml=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for u,freq,priority,lm in urls:
    xml.append(f'<url><loc>{html.escape(u)}</loc>{_lm_tag(lm)}<changefreq>{freq}</changefreq><priority>{priority}</priority></url>')
xml.append('</urlset>')
(root/'sitemap.xml').write_text('\n'.join(xml)+'\n',encoding='utf-8')
# نسخة مطابقة باسم جديد: Search Console علق على sitemap.xml بحالة «Impossible de récupérer»؛ إرسال الملف باسم جديد يتجاوز حالة الفشل المخزّنة.
(root/'sitemap-bazar.xml').write_text('\n'.join(xml)+'\n',encoding='utf-8')
(root/'sitemap-products.xml').write_text('\n'.join(['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']+[f'<url><loc>{html.escape(u)}</loc>{_lm_tag(_lm(u))}</url>' for u,_,_,_ in product_urls]+[f'<url><loc>{html.escape(u)}</loc>{_lm_tag(_lm(u))}</url>' for u in fr_urls]+['</urlset>'])+'\n',encoding='utf-8')
(root/'sitemap-categories.xml').write_text('\n'.join(['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']+[f'<url><loc>{html.escape(u)}</loc>{_lm_tag(cat_lastmod.get(u))}</url>' for u,_ in cat_urls]+['</urlset>'])+'\n',encoding='utf-8')

# ===== Atom feed لأحدث المنتجات (feed.xml) + صفحة ثابتة /latest/ =====
# Search Console يقبل Atom/RSS كـ sitemap؛ Google يعيد قراءة الـ feeds بوتيرة أعلى من ملفات sitemap العادية.
LATEST_LIMIT=50
latest_entries=sorted(product_urls, key=lambda e: str(e[2].get('createdAt') or ''), reverse=True)[:LATEST_LIMIT]
feed=['<?xml version="1.0" encoding="UTF-8"?>','<feed xmlns="http://www.w3.org/2005/Atom">',
      '<title>Bazar Dzair – أحدث المنتجات</title>',
      f'<link href="{html.escape(SITE+"feed.xml")}" rel="self" type="application/atom+xml"/>',
      f'<link href="{html.escape(LATEST_URL)}" rel="alternate" type="text/html"/>',
      f'<id>{html.escape(SITE)}</id>',
      f'<updated>{home_lm or now_w3c}</updated>']
for u,pn,p,_s in latest_entries:
    _upd=product_lastmod(p) or now_w3c
    _pub=w3c_date(p.get('createdAt')) or _upd
    _d=str(p.get('description') or p.get('desc') or '')[:300]
    feed.append('<entry>'
                f'<title>{html.escape(pn)}</title>'
                f'<link href="{html.escape(u)}" rel="alternate" type="text/html"/>'
                f'<id>{html.escape(u)}</id>'
                f'<published>{_pub}</published><updated>{_upd}</updated>'
                f'<summary>{html.escape(_d)}</summary>'
                '</entry>')
feed.append('</feed>')
(root/'feed.xml').write_text('\n'.join(feed)+'\n',encoding='utf-8')

_lat_cards=[]
for u,pn,p,_s in latest_entries:
    pn_fr=str(p.get('name_fr') or '').strip()
    _nf=f' data-name-fr="{html.escape(pn_fr,quote=True)}"' if pn_fr else ''
    _pf=f' data-price-fr="{html.escape(money_fr(p.get("price")),quote=True)}"'
    _lat_cards.append(
        f'<article class="card"{_nf}{_pf}>'
        f'<img src="{html.escape(image_of(p, width=400),quote=True)}" width="400" height="400" alt="{html.escape(pn,quote=True)}" loading="lazy" decoding="async">'
        f'<h2>{html.escape(pn)}</h2>'
        f'<p class="price">{html.escape(money(p.get("price")))}</p>'
        f'<a class="btn" href="{html.escape(u,quote=True)}" data-i18n="view_product">مشاهدة المنتج</a>'
        '</article>')
_lat_desc='أحدث المنتجات المضافة إلى متجر Bazar Dzair: توصيل لجميع ولايات الجزائر والدفع عند الاستلام.'
_lat_body=('<nav aria-label="breadcrumb" class="breadcrumb"><a href="/">Bazar Dzair</a> / <span aria-current="page">أحدث المنتجات</span></nav>'
           '<div class="cat-head"><h1>أحدث المنتجات</h1><p class="cat-desc">'+html.escape(_lat_desc)+'</p></div>'
           '<section class="grid">'+''.join(_lat_cards)+'</section>')
_lat_ld={'@context':'https://schema.org','@type':'CollectionPage','name':'أحدث المنتجات','url':LATEST_URL,
         'mainEntity':{'@type':'ItemList','itemListElement':[{'@type':'ListItem','position':i+1,'url':u,'name':pn} for i,(u,pn,_p,_s) in enumerate(latest_entries)]}}
write_page(root/'latest'/'index.html','أحدث المنتجات – Bazar Dzair',_lat_desc,LATEST_URL,_lat_body,_lat_ld)
print(f'Wrote feed.xml and latest/index.html with {len(latest_entries)} newest products.')
print(f'Generated {len(product_urls)} product pages and {len(cat_urls)} category pages.')
print(f'Generated {fr_generated} French product pages under /fr/product/ (name_fr + description_fr both present).')
if fr_skipped:
    print(f'Skipped French page for {len(fr_skipped)} product(s) missing name_fr/description_fr: {", ".join(fr_skipped[:20])}' + (' ...' if len(fr_skipped)>20 else ''))
print(f'Included {len(fr_urls)} /fr/product/ URL(s) in sitemap.xml and sitemap-products.xml, and added a real crawlable <a href> from each Arabic product page to its French version (and back).')

# ===================== محتوى ثابت للصفحة الرئيسية (SEO) =====================
# قبل هذا التعديل، الصفحة الرئيسية (index.html) لم تكن تحتوي أي محتوى ثابت —
# قائمة الفئات وقائمة المنتجات تُبنيان بالكامل عبر JavaScript بعد وصول بيانات
# Firestore، فيرى أي زائر (أو محرك بحث لا يُنفّذ JS بالكامل) صفحة شبه فارغة
# لحظة الوصول. هنا نحقن نسخة ثابتة — نفس بنية الـHTML التي يولّدها displayProducts()
# و renderStoreCategories() في index.html تمامًا — بين علامتي SSG المضبوطتين مسبقًا
# في index.html، فيظهر محتوى حقيقي فورًا في الـHTML الخام. الـJS يبقى يستبدل هذا
# المحتوى بالكامل (innerHTML=...) بمجرد وصول البيانات الحية — بدون أي تغيير في
# السلوك التفاعلي، فقط لحظة الوصول الأولى تصبح محتوى حقيقي بدل فراغ.


def inject_between_markers(text, start_marker, end_marker, new_inner):
    pattern = re.compile(re.escape(start_marker) + '.*?' + re.escape(end_marker), re.DOTALL)
    replacement = start_marker + new_inner + end_marker
    new_text, n = pattern.subn(replacement, text, count=1)
    if n == 0:
        raise RuntimeError(f'SSG markers not found in index.html: {start_marker} ... {end_marker}')
    return new_text


def home_is_available(p):
    stock = p.get('stock')
    try:
        stock_num = float(stock) if stock not in (None, '') else None
    except (TypeError, ValueError):
        stock_num = None
    return p.get('published') is not False and not (stock_num is not None and stock_num <= 0)


def home_price_html(price, old_price):
    discount_html = ''
    try:
        old_p = float(old_price) if old_price not in (None, '', 0, '0') else None
    except (TypeError, ValueError):
        old_p = None
    if old_p and old_p > price > 0:
        pct = round((old_p - price) / old_p * 100)
        if pct >= 1:
            discount_html = (f'<span class="pc-sub"><span class="pc-old">{html.escape(money(old_p))}</span>'
                              f'<span class="pc-off">-{pct}%</span></span>')
    return f'<span class="pc-prices"><span class="pc-now">{html.escape(money(price))}</span>{discount_html}</span>'


def homepage_product_card(url, name, price, img_attrs, p=None):
    # نفس بنية productCardHtml في index.html (الصورة + الاسم + السعر + سطر التوصيل + الأزرار) وبنفس
    # الارتفاع تقريبًا، كي لا تقفز الصفحة (CLS) عند استبدال JS لهذه البطاقات بالبطاقات الحيّة.
    # الأزرار هنا روابط عادية إلى صفحة المنتج (تعمل بلا JS)، ويستبدلها JS بالأزرار التفاعلية.
    p = p or {}
    available = home_is_available(p)
    old_price = p.get('oldPrice') or p.get('old_price') or p.get('compareAtPrice') or p.get('compare_at_price')
    safe_url = html.escape(url, quote=True)
    safe_name = html.escape(name, quote=True)
    badge = '' if available else '<span class="new" style="background:#9aa1ab">غير متوفر</span>'
    img_style = '' if available else ' style="filter:grayscale(60%);opacity:.75"'
    if available:
        meta = '<div class="pc-meta"><span aria-hidden="true">\U0001f69a</span> متوفر للتوصيل</div>'
        actions = (
            f'<a class="btn buybtn" href="{safe_url}" style="text-decoration:none">\u26a1 اطلب الآن</a>'
            f'<a class="btn cartbtn" href="{safe_url}" aria-label="إضافة إلى السلة" title="إضافة إلى السلة" '
            f'style="text-decoration:none"><span class="plus">+</span></a>'
        )
    else:
        meta = ''
        actions = ('<button class="btn buybtn" disabled style="opacity:.55;cursor:not-allowed">'
                   'غير متوفر حاليًا</button>')
    return (
        f'<article class="product{"" if available else " unavailable"}">'
        f'<a class="pic" href="{safe_url}" aria-label="{safe_name}" '
        f'style="display:block;color:inherit;text-decoration:none">{badge}'
        f'<img {img_attrs} alt="{safe_name}" loading="lazy" decoding="async"{img_style}></a>'
        f'<div class="info"><a class="name" href="{safe_url}" style="color:inherit;text-decoration:none">{html.escape(name)}</a>'
        f'<div class="price">{home_price_html(price, old_price)}</div>{meta}'
        f'<div class="buttons">{actions}</div></div></article>'
    )


HOME_MAX_PRODUCTS = 12
# عدد بطاقات قسمي «عروض مختارة» و«وصل حديثًا» في الصفحة الرئيسية؛ يجب أن يساوي HOME_HIGHLIGHT_LIMIT
# المعرَّف في index.html (JS) حتى لا يختلف المحتوى الثابت عن المحتوى الذي يبنيه المتصفح.
HOME_HIGHLIGHT_LIMIT = 8
def _created_ms(p):
    """createdAt (ISO من Firestore) بالمللي ثانية — نفس createdAtMs في index.html؛ 0 إن غاب/لم يصح."""
    v = str(p.get('createdAt') or '')
    try:
        return int(datetime.fromisoformat(v.replace('Z', '+00:00')).timestamp() * 1000)
    except ValueError:
        return 0

# شبكة «منتجاتنا» الثابتة يجب أن تطابق ترتيب المتصفح تمامًا (sortNewestFirst: الأحدث أولًا، بلا تاريخ في الآخر،
# وفرز مستقر) وإلا تظهر البطاقات بترتيب ثم تقفز لترتيب آخر عند وصول البيانات الحية على الشبكات الضعيفة.
home_grid_entries = sorted(product_urls, key=lambda e: _created_ms(e[2]), reverse=True)[:HOME_MAX_PRODUCTS]
home_products_html = ''.join(
    homepage_product_card(u, pn, float(p.get('price') or 0), img_src_attrs(p, HOME_SIZES_GRID, 320), p)
    for u, pn, p, _slug in home_grid_entries
)

home_cats_sorted = sorted(
    (c for c in categories if c.get('hidden') is not True),
    key=lambda c: str(c.get('name') or '')
)
home_cats_html = ''.join(
    f'<a class="cat" href="{html.escape(cat_url_map.get(str(c["_id"]), SITE), quote=True)}" '
    f'style="color:inherit;text-decoration:none">'
    f'<i>{html.escape(str(c.get("icon") or "🛍️"))}</i>{html.escape(str(c.get("name") or ""))}</a>'
    for c in home_cats_sorted
)

# ===================== محتوى ثابت لأقسام الصفحة الرئيسية الثلاثة (تسوّق حسب الفئة /
# عروض مختارة / وصل حديثًا) — إصلاح CLS (28/09/2026) =====================
# قبل هذا كانت هذه الأقسام الثلاثة تُبنى بالكامل عبر JS بعد وصول Firestore، فتقفز من
# ارتفاع صفر إلى الارتفاع الكامل دفعة واحدة (CLS مرتفع جدًا في تقرير PageSpeed). نحقن هنا
# نفس المحتوى (نفس بيانات product_urls/categories المستعملة أعلاه لصفحات SEO) بين علامات
# SSG مخصّصة في index.html، بنفس بنية القوالب التي يبنيها productCardHtml/latestCardHtml/
# hcat-card في JS — فيظهر محتوى حقيقي بنفس الحجم تقريبًا فور التحميل، والـJS يستبدله بصمت
# بمجرد وصول البيانات الحيّة (سلوك تفاعلي كما هو، فقط لحظة الوصول الأولى لم تعد فارغة).
HCAT_ICON_COLORS = ['#ffe3d1', '#fdf0c8', '#dceaff', '#fbdce7', '#dcf5e3', '#e6dcfb']


def home_latest_card_html(url, name, p, eager=False):
    safe_url = html.escape(url, quote=True)
    safe_name = html.escape(name, quote=True)
    available = home_is_available(p)
    img_src = img_src_attrs(p, HOME_SIZES_LATEST, 240)
    load_attrs = 'loading="eager" decoding="sync" fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    price = float(p.get('price') or 0)
    old_price = p.get('oldPrice') or p.get('old_price') or p.get('compareAtPrice') or p.get('compare_at_price')
    badge = ('<span class="lp-badge">جديد</span>' if available
             else '<span class="lp-badge off">غير متوفر حاليًا</span>')
    return (
        f'<div class="lp-card{"" if available else " lp-off"}">'
        f'<a class="lp-media" href="{safe_url}" tabindex="-1" aria-hidden="true">{badge}'
        f'<img {img_src} alt="{safe_name}" {load_attrs}></a>'
        f'<div class="lp-body"><h3 class="lp-name"><a href="{safe_url}" style="color:inherit;text-decoration:none">{html.escape(name)}</a></h3>'
        f'<div class="lp-price">{home_price_html(price, old_price)}</div></div></div>'
    )


def home_hcat_card_html(c, i):
    bg = HCAT_ICON_COLORS[i % len(HCAT_ICON_COLORS)]
    href = html.escape(cat_url_map.get(str(c['_id']), SITE), quote=True)
    icon = html.escape(str(c.get('icon') or '🛍️'))
    name = html.escape(str(c.get('name') or ''))
    return (
        f'<a class="hcat-card" href="{href}" style="color:inherit;text-decoration:none">'
        f'<span class="hcc-ic" style="background:{bg}">{icon}</span>'
        f'<span class="hcc-name">{name}</span>'
        f'<span class="hcc-go" aria-hidden="true">›</span></a>'
    )


# مميّزة: نفس منطق renderHomeHighlights في JS (featured===true، بلا ترتيب إضافي، أول 8 فقط)
home_featured_entries = [e for e in product_urls if e[2].get('featured') is True][:HOME_HIGHLIGHT_LIMIT]
home_featured_html = ''.join(
    homepage_product_card(u, pn, float(p.get('price') or 0), img_src_attrs(p, HOME_SIZES_GRID, 320), p)
    for u, pn, p, _slug in home_featured_entries
)

# وصل حديثًا: نفس منطق JS (ترتيب تنازلي حسب createdAt؛ الأحرف الأبجدية لتاريخ ISO تُفرز
# صحيحًا كنص مباشرة؛ المنتجات بلا تاريخ (سلسلة فارغة) تبقى في الآخر)، أول 8 فقط
home_latest_entries = sorted(
    product_urls, key=lambda e: str(e[2].get('createdAt') or ''), reverse=True
)[:HOME_HIGHLIGHT_LIMIT]
home_latest_html = ''.join(
    home_latest_card_html(u, pn, p, eager=(i == 0))
    for i, (u, pn, p, _slug) in enumerate(home_latest_entries)
)

home_hcats_html = ''.join(home_hcat_card_html(c, i) for i, c in enumerate(home_cats_sorted))

home_index_path = root / 'index.html'
home = home_index_path.read_text(encoding='utf-8')
home = inject_between_markers(home, '<!--SSG:PRODUCTS_START-->', '<!--SSG:PRODUCTS_END-->', home_products_html)
home = inject_between_markers(home, '<!--SSG:CATS_START-->', '<!--SSG:CATS_END-->', home_cats_html)
home = inject_between_markers(home, '<!--SSG:FEATURED_START-->', '<!--SSG:FEATURED_END-->', home_featured_html)
# قسم «عروض مختارة»: مخفي افتراضيًا (لا مساحة فارغة قبل تحميل البيانات)، ويظهر فقط إن وُجدت منتجات مميّزة
home = re.sub(r'(id="featuredProductsSection")(?: style="display:none")?',
              lambda m: m.group(1) + ('' if home_featured_html else ' style="display:none"'), home, count=1)
home = inject_between_markers(home, '<!--SSG:LATEST_START-->', '<!--SSG:LATEST_END-->', home_latest_html)
home = inject_between_markers(home, '<!--SSG:HCATS_START-->', '<!--SSG:HCATS_END-->', home_hcats_html)

# ===================== بانر الصفحة الرئيسية (og:image / twitter:image / صورة الهيدر) =====================
# البانر يُدار بالكامل من لوحة التحكم (settings/site → bannerUrl في Firestore)، ولم يعد الموقع
# يعتمد على ملف ثابت assets/hero.jpg. نضع هنا الرابط الحقيقي الحالي مباشرة داخل الـHTML الخام
# لأن محركات البحث وبرامج معاينة الروابط (فيسبوك/واتساب) لا تُنفّذ JavaScript عادة، فلا يكفي
# ترك تحديث og:image لسكربت applyBranding() في المتصفح وحده. عند عدم وجود بانر محفوظ، نستخدم
# شعار الموقع logo.svg كصورة احتياطية آمنة وموجودة فعلًا بدل رابط مكسور.
site_settings = _site_doc  # قُرئت مرة واحدة أعلاه (قسم catalog.json) فلا قراءة إضافية من Firestore
if site_settings is None:
    # تعذّر جلب الإعدادات (خطأ شبكة عابر مثلًا). لا نكتب فوق البانر الحالي بشعار احتياطي، لأن هذا
    # الملف يُحفظ الآن في المستودع (git) — فأي خلل عابر كان سيمسح البانر الصحيح فعليًا. نُبقي index.html
    # كما هو في هذا الجزء، وسيُعاد المحاولة تلقائيًا في التشغيل القادم (كل 6 ساعات أو عند تغيير البانر).
    print('Homepage banner: settings/site unavailable, keeping the current banner unchanged.')
else:
    banner_url = str(site_settings.get('bannerUrl') or '').strip()
    if not re.match(r'^https://', banner_url):
        # لا يوجد رابط بانر صالح: نُبقي البانر الحالي بدل استبداله بـ logo.svg.
        print('Homepage banner: no valid bannerUrl in settings/site, keeping the current banner unchanged.')
    else:
        home_banner = cld_opt(banner_url)
        home = replace_tag_attr(home, 'homeOgImage', 'content', home_banner)
        home = replace_tag_attr(home, 'homeTwitterImage', 'content', home_banner)
        home = replace_tag_attr(home, 'heroImg', 'src', home_banner)
        home = apply_hero_responsive(home, home_banner)
        print(f'Homepage banner set to: {home_banner}')

home_index_path.write_text(home, encoding='utf-8')
print(f'Injected {len(product_urls[:HOME_MAX_PRODUCTS])} static product cards and {len(home_cats_sorted)} static categories into index.html.')
