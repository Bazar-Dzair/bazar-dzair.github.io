// Bazar Dzair — Catalog cache Worker (اسم الـ Worker المقترح: bazar-catalog)
// الهدف: قراءة المنتجات والتصنيفات من Firestore مرة كل بضع دقائق فقط ثم تقديمها لكل الزوار من الكاش،
// فتبقى قراءات Firestore ثابتة تقريبًا مهما زاد عدد الزوار (يكفي الحساب المجاني Spark).
// لا يمسّ هذا الـ Worker الطلبات ولا Telegram ولا الـ Worker الحالي إطلاقًا.

const PROJECT_ID = "bazar-dzair-33816";
const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/";
const FRESH_TTL = 600;     // ثوانٍ: أقصى عمر للبيانات قبل إعادة القراءة من Firestore (10 دقائق)
const STALE_TTL = 86400;   // نسخة احتياطية تُقدَّم عند فشل Firestore (مثلًا نفاد الحصة)
const ALLOWED_ORIGINS = ["https://bazar-dzair.github.io"];

function cors(req) {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function withCors(res, req, state) {
  const r = new Response(res.body, res);
  const h = cors(req);
  for (const k in h) r.headers.set(k, h[k]);
  r.headers.set("Cache-Control", "public, max-age=60");
  r.headers.set("X-Catalog-Cache", state);
  return r;
}

async function listAll(collection) {
  const docs = [];
  let token = null;
  do {
    const url = BASE + collection + "?pageSize=1000" + (token ? "&pageToken=" + encodeURIComponent(token) : "");
    const r = await fetch(url, { headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error("Firestore " + collection + " " + r.status);
    const d = await r.json();
    (d.documents || []).forEach((x) => docs.push(x));
    token = d.nextPageToken || null;
  } while (token);
  return docs;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (req.method !== "GET" || url.pathname !== "/catalog") {
      return new Response("Not found", { status: 404, headers: cors(req) });
    }

    const cache = caches.default;
    const freshKey = new Request(url.origin + "/__catalog_fresh");
    const staleKey = new Request(url.origin + "/__catalog_stale");
    // اختياري: إن عرّفت متغيرًا اسمه PURGE_KEY يمكنك فرض التحديث الفوري بـ /catalog?refresh=<القيمة>
    const force = !!env.PURGE_KEY && url.searchParams.get("refresh") === env.PURGE_KEY;

    if (!force) {
      const hit = await cache.match(freshKey);
      if (hit) return withCors(hit, req, "HIT");
    }

    try {
      const [categories, products] = await Promise.all([listAll("categories"), listAll("products")]);
      const body = JSON.stringify({ categories, products, t: Date.now() });
      const make = (ttl) => new Response(body, {
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + ttl }
      });
      ctx.waitUntil(Promise.all([cache.put(freshKey, make(FRESH_TTL)), cache.put(staleKey, make(STALE_TTL))]));
      return withCors(make(60), req, "MISS");
    } catch (e) {
      const stale = await cache.match(staleKey);
      if (stale) return withCors(stale, req, "STALE");
      return new Response(JSON.stringify({ error: "catalog_unavailable" }), {
        status: 502,
        headers: Object.assign({ "Content-Type": "application/json" }, cors(req))
      });
    }
  }
};
