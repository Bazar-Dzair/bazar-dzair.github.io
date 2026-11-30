// Bazar Dzair Worker (نسخة مضغوطة بلا تعليقات). الأسرار: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, GITHUB_TOKEN
const ALLOWED_ORIGINS = ["https://bazar-dzair.github.io"];

// عند فشل قراءة قائمة الحظر لسبب تقني (حصة Firestore، انقطاع عابر...) بعد إعادة المحاولة:
// true  = نُكمل الطلب (لا نخسر زبونًا حقيقيًا بسبب عطل في بنيتنا، ويبقى تحليل المخاطر وإشعار Telegram يعملان)
// false = نرفض الطلب برمز blocklist_check_failed (الصرامة الأقصى)
const BLOCKLIST_FAIL_OPEN = true;

const FRAUD = {
  KEEP_MS: 24 * 3600 * 1000, // مدة الاحتفاظ بأحداث كل مفتاح
  MAX_EVENTS: 40, // أقصى عدد أحداث محفوظة لكل مفتاح
  IP_BURST: { windowMs: 10 * 60 * 1000, count: 5 }, // 5 طلبات من نفس IP خلال 10 دقائق
  IP_MANY_PHONES: { distinct: 4 }, // 4 أرقام مختلفة من نفس IP خلال 24 ساعة
  PHONE_REPEAT: { windowMs: 30 * 60 * 1000, count: 3 }, // 3 طلبات لنفس الهاتف خلال 30 دقيقة
  DEVICE_MANY_PHONES: { distinct: 3 }, // نفس الجهاز جرّب 3 أرقام مختلفة خلال 24 ساعة
  DEVICE_BURST: { windowMs: 10 * 60 * 1000, count: 5 }, // 5 طلبات من نفس الجهاز خلال 10 دقائق
  ADDRESS_REPEAT: { count: 4 }, // 4 طلبات لنفس العنوان خلال 24 ساعة
  ADDRESS_MIN_LENGTH: 12, // عنوان أقصر من هذا (مثل "الجزائر") لا يُعتبر مفتاحًا موثوقًا
  BLOCK_EVASION_MS: 30 * 24 * 3600 * 1000, // مدة تذكّر جهاز حاول الطلب وهو محظور
  CART_DEDUPE_MS: 10 * 60 * 1000, // نفس cartId خلال هذه المدة = نفس عملية الشراء (حدث واحد لا أكثر)
  SIGNAL_TTL_MS: 30 * 24 * 3600 * 1000, // حقل expireAt (يمكنك لاحقًا تفعيل TTL Policy عليه)
  ANALYSIS_TIMEOUT_MS: 3500, // لو تأخر التحليل أكثر من هذا نتجاوزه ولا نؤخّر الزبون
};

const FLAG_INFO = {
  ip_burst: { weight: 1, viaIp: true, ar: "عدد كبير من الطلبات من نفس الـ IP في وقت قصير" },
  ip_many_phones: { weight: 1, viaIp: true, ar: "نفس الـ IP استعمل عدة أرقام هاتف مختلفة" },
  phone_repeat: { weight: 2, ar: "نفس رقم الهاتف أرسل عدة طلبات متتالية" },
  device_many_phones: { weight: 3, ar: "نفس الجهاز جرّب أرقام هاتف مختلفة" },
  device_burst: { weight: 2, ar: "نفس الجهاز أرسل عدد كبير من الطلبات في وقت قصير" },
  address_repeat: { weight: 2, ar: "عدد كبير من الطلبات لنفس العنوان" },
  device_evading_block: { weight: 3, ar: "جهاز سبق أن حاول الطلب برقم/IP محظور عاد الآن بمعطيات مختلفة" },
};

function parseIpv6(ip) {
  ip = ip.split("%")[0];
  const m = ip.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (m) {
    const p = m[2].split(".").map(Number);
    if (p.some((n) => n > 255)) return null;
    ip = m[1] + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups;
  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    groups = [...head, ...Array(missing).fill("0"), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  const out = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    out.push(parseInt(g, 16));
  }
  return out;
}

function normalizeIp(raw) {
  if (!raw || typeof raw !== "string") return null;
  const ip = raw.trim().toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.some((n) => n > 255)) return null;
    const v4 = parts.join(".");
    return { raw: v4, key: v4, display: v4 };
  }
  if (ip.includes(":")) {
    const g = parseIpv6(ip);
    if (!g) return null;
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      const v4 = [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join(".");
      return { raw: v4, key: v4, display: v4 };
    }
    const prefix = g.slice(0, 4).map((x) => x.toString(16));
    return { raw: ip, key: "v6-" + prefix.join("-"), display: prefix.join(":") + "::/64" };
  }
  return null;
}

function getClientIp(request) {
  return normalizeIp(request.headers.get("CF-Connecting-IP"));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

// قراءات Firestore (GET فقط، آمنة للتكرار): إعادة محاولة قصيرة عند 429 وأخطاء الخادم العابرة وأخطاء الشبكة.
// لا تُستعمل للكتابة (POST) كي لا يتكرر حفظ الطلب.
const FS_RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
async function fsFetch(url, init) {
  const delays = [300, 900];
  let lastErr;
  for (let i = 0; i <= delays.length; i++) {
    try {
      const resp = await fetch(url, init);
      if (!FS_RETRY_STATUS.has(resp.status) || i === delays.length) return resp;
      lastErr = new Error("HTTP " + resp.status);
    } catch (e) {
      lastErr = e;
      if (i === delays.length) throw e;
    }
    await new Promise((r) => setTimeout(r, delays[i]));
  }
  throw lastErr;
}

// رسالة خطأ تحمل رمز الحالة وسبب Firestore (مثل RESOURCE_EXHAUSTED / PERMISSION_DENIED) لتشخيص أسرع.
async function fsFail(what, resp) {
  let reason = "";
  try {
    const j = await resp.json();
    reason = (j && j.error && (j.error.status || j.error.message)) || "";
  } catch {}
  return new Error(what + " lookup failed: " + resp.status + (reason ? " " + String(reason).slice(0, 80) : ""));
}

async function handleCreateOrder(request, env, ctx) {
  const cors = corsHeaders(request);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, cors);
  }

  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return json({ error: "Origin not allowed" }, 403, cors);
  }

  const missing = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"].filter(
    (k) => !env[k]
  );
  if (missing.length) {
    console.error("Missing Worker secrets:", missing.join(", "));
    return json({ error: "إعداد الخادم ناقص", code: "config_missing", detail: missing.join(", ") }, 500, cors);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "بيانات غير صالحة" }, 400, cors);
  }

  const {
    customerName,
    customerPhone,
    wilaya,
    address,
    product,
    productId,
    quantity,
    price,
    shipping,
    deliveryType,
    shippingCompany,
    total,
    variant,
    deviceId,
    cartId,
  } = body || {};

  const validationError = validateOrder({
    customerName,
    customerPhone,
    wilaya,
    address,
    product,
    productId,
    quantity,
    price,
    shipping,
    total,
  }); // ← shipping أصبحت الآن جزءًا من التحقق الفعلي داخل validateOrder()
  if (validationError) {
    return json({ error: validationError }, 400, cors);
  }

  const customerNameClean = customerName.trim();
  const wilayaClean = wilaya.trim();
  const addressClean = address.trim();
  const productClean = product.trim();
  const productIdClean = productId.trim();
  const variantClean = typeof variant === "string" && variant.trim().length > 0 && variant.length < 200 ? variant.trim() : "";

  const clientIp = getClientIp(request);

  let accessToken;
  try {
    accessToken = await getGoogleAccessToken(env);
  } catch (e) {
    console.error("Google auth failed:", e);
    return json({ error: "تعذّر الاتصال بالخادم", code: "auth_failed", detail: errDetail(e) }, 502, cors);
  }

  const deviceKey = typeof deviceId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(deviceId) ? deviceId : "";
  const cartKey = typeof cartId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(cartId) ? cartId : "";
  const addrKey = await addressKey(wilayaClean, addressClean);
  const country = (request.cf && request.cf.country) || "";

  let ipBlock = null;
  let phoneBlock = null;
  let blocklistSkipped = false;
  try {
    [ipBlock, phoneBlock] = await Promise.all([
      clientIp ? getBlockRecord(env, accessToken, "blockedIps", clientIp.key) : null,
      getBlockRecord(env, accessToken, "blockedPhones", customerPhone),
    ]);
  } catch (e) {
    console.error("Block-list check failed:", e);
    if (!BLOCKLIST_FAIL_OPEN) {
      return json({ error: "تعذّر التحقق من الطلب", code: "blocklist_check_failed", detail: errDetail(e) }, 502, cors);
    }
    blocklistSkipped = true; // نُكمل، ونوسم الطلب ليراجعه الأدمن يدويًا
  }
  if (ipBlock || phoneBlock) {
    await background(
      ctx,
      handleBlockedAttempt(env, accessToken, {
        ipBlock,
        phoneBlock,
        clientIp,
        phone: customerPhone,
        deviceKey,
        cartKey,
        addrKey,
        country,
      })
    );
    return json(
      {
        error: "تعذّر تسجيل الطلب. إن كنت زبونًا حقيقيًا تواصل معنا هاتفيًا لإتمام طلبك.",
        code: ipBlock ? "ip_blocked" : "phone_blocked",
      },
      403,
      cors
    );
  }

  let realPrice, productInfo;
  try {
    productInfo = await getProductPrice(env, productIdClean);
    realPrice = productInfo ? productInfo.price : null;
  } catch (e) {
    console.error("Product lookup failed:", e);
    return json({ error: "تعذّر التحقق من المنتج", code: "product_check_failed", detail: errDetail(e) }, 502, cors);
  }
  if (realPrice === null || Math.abs(realPrice - Number(price)) > 0.001) {
    return json({ error: "السعر لا يطابق المنتج الحقيقي" }, 400, cors);
  }
  if (
    productInfo.published === false ||
    (productInfo.stock !== null && (productInfo.stock <= 0 || Number(quantity) > productInfo.stock))
  ) {
    return json({ error: "المنتج غير متوفر حاليًا أو الكمية المطلوبة أكبر من المخزون", code: "out_of_stock" }, 400, cors);
  }
  let realRates = null;
  let shippingUnverified = false;
  try {
    realRates = await getShippingRates(env);
  } catch (e) {
    // وضع الطوارئ: تعذّر جلب جدول التوصيل من كل المصادر (Firestore + الكاش + الكتالوج).
    // بدل منع الزبون من الشراء، نقبل سعر التوصيل المرسل إن كان ضمن حدّ معقول، ونسجّل ذلك في الـ Logs.
    console.error("Shipping lookup failed, emergency accept:", errDetail(e));
    shippingUnverified = true;
  }
  if (shippingUnverified) {
    const sv = Number(shipping || 0);
    if (!Number.isFinite(sv) || sv < 0 || sv > 30000) {
      return json({ error: "تعذّر التحقق من سعر التوصيل", code: "shipping_check_failed" }, 502, cors);
    }
    console.warn("ORDER_WITH_UNVERIFIED_SHIPPING", String(wilayaClean).slice(0, 40), sv);
  } else {
    const realShipping = expectedShipping(realRates, wilayaClean, deliveryType, productInfo.deliveryMethod || null);
    if (realShipping === null) {
      return json({ error: "التوصيل غير متوفر لهذه الولاية أو هذا النوع", code: "delivery_unavailable" }, 400, cors);
    }
    if (Math.abs(realShipping - Number(shipping || 0)) > 0.001) {
      return json({ error: "سعر التوصيل غير صحيح", code: "shipping_mismatch" }, 400, cors);
    }
  }
  const shippingValue = Number(shipping || 0);
  const totalValue = Number(total);
  // إضافات اختيارية: الأسعار تُقرأ من المنتج في الخادم وليس من الزبون
  const addonIds = Array.isArray(body && body.addons) ? body.addons.map(String).slice(0, 20) : [];
  let addonsSum = 0;
  const addonNames = [];
  for (const id of addonIds) {
    const found = (productInfo.addons || []).find((a) => a.id === id);
    if (!found || !Number.isFinite(found.price) || found.price < 0) {
      return json({ error: "إضافة غير متوفرة لهذا المنتج", code: "addon_invalid" }, 400, cors);
    }
    addonsSum += found.price;
    addonNames.push(found.nameAr);
  }
  const expectedTotal = Number(price) * Number(quantity) + addonsSum + shippingValue;

  if (
    !Number.isFinite(shippingValue) ||
    shippingValue < 0 ||
    !Number.isFinite(totalValue) ||
    !Number.isFinite(expectedTotal) ||
    Math.abs(expectedTotal - totalValue) > 0.01
  ) {
    return json({ error: "المجموع غير صحيح" }, 400, cors);
  }

  let risk = { flags: [], score: 0, level: "" };
  try {
    risk = await withTimeout(
      assessRisk(env, accessToken, {
        phone: customerPhone,
        ipKey: clientIp ? clientIp.key : "",
        deviceKey,
        cartKey,
        addrKey,
        blockedAttempt: false,
      }),
      FRAUD.ANALYSIS_TIMEOUT_MS,
      risk
    );
  } catch (e) {
    console.error("Risk assessment failed:", e);
  }

  let doc;
  try {
    doc = await createOrderDoc(env, accessToken, {
      customerName: customerNameClean,
      customerPhone,
      wilaya: wilayaClean,
      address: addressClean,
      product: productClean,
      productId: productIdClean,
      quantity: Number(quantity),
      price: Number(price),
      shipping: Number(shipping || 0),
      deliveryType: typeof deliveryType === "string" ? deliveryType.trim().slice(0, 49) : "",
      shippingCompany: typeof shippingCompany === "string" ? shippingCompany.trim().slice(0, 99) : "",
      addons: addonNames.join(" + "),
      total: Number(total),
      ...(variantClean ? { variant: variantClean } : {}),
      status: "جديد",
      createdAt: new Date(),
      ip: clientIp ? clientIp.raw : "",
      ipKey: clientIp ? clientIp.key : "",
      country,
      ...(deviceKey ? { deviceId: deviceKey } : {}),
      ...(addrKey ? { addrKey } : {}),
      ...(blocklistSkipped ? { blocklistChecked: false } : {}),
      ...(risk.flags.length
        ? { riskLevel: risk.level, riskScore: risk.score, riskFlags: risk.flags.map((f) => f.code) }
        : {}),
    });
  } catch (e) {
    console.error("Order write failed:", e);
    return json({ error: "تعذّر حفظ الطلب", code: "firestore_write", detail: errDetail(e) }, 502, cors);
  }

  const id = doc && doc.name ? doc.name.split("/").pop() : null;

  if (risk.flags.length) {
    await background(
      ctx,
      createAlerts(env, accessToken, {
        flags: risk.flags,
        orderId: id,
        phone: customerPhone,
        ip: clientIp ? clientIp.display : "",
        country,
        blockedAttempt: false,
      })
    );
  }

  try {
    await sendTelegram(env, {
      customerName: customerNameClean,
      customerPhone,
      wilaya: wilayaClean,
      address: addressClean,
      product: productClean,
      quantity,
      total,
      variant: variantClean,
        addons: addonNames.join(" + "),
      ip: clientIp ? clientIp.display : "",
      country,
      risk,
    });
  } catch (e) {
    console.error("Telegram notify failed:", e);
  }

  return json({ ok: true, id }, 200, cors);
}

async function getBlockRecord(env, accessToken, collectionName, id) {
  if (!id || typeof id !== "string") return null;
  const doc = await getDocFields(env, accessToken, collectionName, id);
  return doc && isBlockActive(doc.data, Date.now()) ? doc : null;
}

function isBlockActive(d, now) {
  if (d.status === "lifted") return false;
  if (d.expiresAt instanceof Date && d.expiresAt.getTime() <= now) return false;
  return true;
}

async function recordBlockedAttempt(env, accessToken, collectionName, id, info) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const name = `projects/${projectId}/databases/(default)/documents/${collectionName}/${id}`;
  const fields = {
    lastAttemptIp: { stringValue: info.ip || "" },
    lastAttemptPhone: { stringValue: info.phone || "" },
    lastAttemptCountry: { stringValue: info.country || "" },
  };
  const resp = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:commit`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        writes: [
          {
            update: { name, fields },
            updateMask: { fieldPaths: Object.keys(fields) },
            updateTransforms: [
              { fieldPath: "attempts", increment: { integerValue: "1" } },
              { fieldPath: "lastAttemptAt", setToServerValue: "REQUEST_TIME" },
            ],
            currentDocument: { exists: true },
          },
        ],
      }),
    }
  );
  if (!resp.ok) throw new Error("blocked attempt write failed: " + resp.status);
}

async function handleBlockedAttempt(env, accessToken, o) {
  const info = { ip: o.clientIp ? o.clientIp.raw : "", phone: o.phone, country: o.country };
  const jobs = [];
  if (o.ipBlock && o.clientIp) jobs.push(recordBlockedAttempt(env, accessToken, "blockedIps", o.clientIp.key, info));
  if (o.phoneBlock) jobs.push(recordBlockedAttempt(env, accessToken, "blockedPhones", o.phone, info));
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === "rejected") console.error("Blocked attempt record failed:", r.reason);

  let risk = { flags: [], score: 0, level: "" };
  try {
    risk = await withTimeout(
      assessRisk(env, accessToken, {
        phone: o.phone,
        ipKey: o.clientIp ? o.clientIp.key : "",
        deviceKey: o.deviceKey,
        cartKey: o.cartKey,
        addrKey: o.addrKey,
        blockedAttempt: true,
      }),
      FRAUD.ANALYSIS_TIMEOUT_MS,
      risk
    );
  } catch (e) {
    console.error("Risk assessment (blocked) failed:", e);
  }
  await createAlerts(env, accessToken, {
    flags: risk.flags,
    orderId: "",
    phone: o.phone,
    ip: o.clientIp ? o.clientIp.display : "",
    country: o.country,
    blockedAttempt: true,
    blockedBy: [o.phoneBlock ? "phone" : "", o.ipBlock ? "ip" : ""].filter(Boolean),
    blockKey: o.phoneBlock ? o.phone : o.clientIp ? o.clientIp.key : "",
  });
}

async function docExists(env, accessToken, collectionName, id) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${encodeURIComponent(
    id
  )}`;
  const resp = await fsFetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 404) return false;
  if (!resp.ok) throw await fsFail(collectionName, resp);
  return true;
}

async function getDocFields(env, accessToken, collectionName, id) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${encodeURIComponent(
    id
  )}`;
  const resp = await fsFetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (resp.status === 404) return null;
  if (!resp.ok) throw await fsFail(collectionName, resp);
  const data = await resp.json();
  const out = {};
  for (const [k, v] of Object.entries(data.fields || {})) out[k] = fromFs(v);
  return { name: data.name, data: out };
}

function fromFs(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return new Date(v.timestampValue);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFs);
  if ("mapValue" in v) {
    const o = {};
    for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = fromFs(x);
    return o;
  }
  return null;
}

function fsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsValue) } };
  return { stringValue: String(v) };
}

function background(ctx, promise) {
  const p = Promise.resolve(promise).catch((e) => console.error("Background task failed:", e));
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(p);
    return Promise.resolve();
  }
  return p;
}

function withTimeout(promise, ms, fallback) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function addressKey(wilaya, address) {
  const norm = String(wilaya || "")
    .concat(" ", String(address || ""))
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  if (norm.length < FRAUD.ADDRESS_MIN_LENGTH) return "";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm));
  return Array.from(new Uint8Array(buf).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeId(str) {
  return String(str).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
}

function parseEvents(arr, now) {
  return (Array.isArray(arr) ? arr : [])
    .map((s) => {
      const [t, p, i, d, c] = String(s).split("|");
      return { t: Number(t), p: p || "", i: i || "", d: d || "", c: c || "" };
    })
    .filter((e) => Number.isFinite(e.t) && now - e.t <= FRAUD.KEEP_MS);
}

const inWindow = (evs, ms, now) => evs.filter((e) => now - e.t <= ms);
const distinctOf = (evs, k) => new Set(evs.map((e) => e[k]).filter(Boolean)).size;

function detectFlags(kind, evs, now, prev, o) {
  const out = [];
  if (kind === "ip") {
    const n = inWindow(evs, FRAUD.IP_BURST.windowMs, now).length;
    if (n >= FRAUD.IP_BURST.count) out.push({ code: "ip_burst", count: n });
    const d = distinctOf(evs, "p");
    if (d >= FRAUD.IP_MANY_PHONES.distinct) out.push({ code: "ip_many_phones", count: d });
  } else if (kind === "phone") {
    const n = inWindow(evs, FRAUD.PHONE_REPEAT.windowMs, now).length;
    if (n >= FRAUD.PHONE_REPEAT.count) out.push({ code: "phone_repeat", count: n });
  } else if (kind === "device") {
    const d = distinctOf(evs, "p");
    if (d >= FRAUD.DEVICE_MANY_PHONES.distinct) out.push({ code: "device_many_phones", count: d });
    const n = inWindow(evs, FRAUD.DEVICE_BURST.windowMs, now).length;
    if (n >= FRAUD.DEVICE_BURST.count) out.push({ code: "device_burst", count: n });
    const hitAt = prev && prev.blockedHitAt instanceof Date ? prev.blockedHitAt.getTime() : 0;
    if (!o.blockedAttempt && hitAt && now - hitAt <= FRAUD.BLOCK_EVASION_MS && prev.blockedHitPhone !== o.phone) {
      out.push({ code: "device_evading_block", count: 1 });
    }
  } else if (kind === "addr") {
    if (evs.length >= FRAUD.ADDRESS_REPEAT.count) out.push({ code: "address_repeat", count: evs.length });
  }
  return out;
}

function scoreFlags(flags) {
  let ipPart = 0;
  let other = 0;
  for (const f of flags) {
    const info = FLAG_INFO[f.code];
    if (info.viaIp) ipPart = Math.max(ipPart, info.weight);
    else other += info.weight;
  }
  const score = Math.min(ipPart, 1) + other; // IP وحده لا يتجاوز نقطة واحدة
  const level = score >= 3 ? "high" : score >= 2 ? "medium" : score >= 1 ? "low" : "";
  return { score, level };
}

async function assessRisk(env, accessToken, o) {
  const now = Date.now();
  const keys = [];
  if (o.ipKey) keys.push({ kind: "ip", key: o.ipKey });
  if (o.phone) keys.push({ kind: "phone", key: o.phone });
  if (o.deviceKey) keys.push({ kind: "device", key: o.deviceKey });
  if (o.addrKey) keys.push({ kind: "addr", key: o.addrKey });

  const perKey = await Promise.all(
    keys.map(async ({ kind, key }) => {
      try {
        const id = kind + "_" + safeId(key);
        const existing = await getDocFields(env, accessToken, "fraudSignals", id);
        const prev = existing ? existing.data : {};
        const events = parseEvents(prev.events, now);
        const last = events[events.length - 1];
        const isSameCart = !!(o.cartKey && last && last.c === o.cartKey && now - last.t <= FRAUD.CART_DEDUPE_MS);
        if (!isSameCart) {
          events.push({ t: now, p: o.phone || "", i: o.ipKey || "", d: o.deviceKey || "", c: o.cartKey || "" });
        }
        const trimmed = events.slice(-FRAUD.MAX_EVENTS);

        const fields = {
          kind,
          key,
          events: trimmed.map((e) => `${e.t}|${e.p}|${e.i}|${e.d}|${e.c}`),
          updatedAt: new Date(now),
          expireAt: new Date(now + FRAUD.SIGNAL_TTL_MS),
        };
        if (kind === "device") {
          if (o.blockedAttempt) {
            fields.blockedHitAt = new Date(now);
            fields.blockedHitPhone = o.phone || "";
          } else if (prev.blockedHitAt instanceof Date) {
            fields.blockedHitAt = prev.blockedHitAt;
            fields.blockedHitPhone = prev.blockedHitPhone || "";
          }
        }
        await patchDoc(env, accessToken, "fraudSignals", id, fields);

        return detectFlags(kind, trimmed, now, prev, o).map((f) => ({ ...f, kind, key }));
      } catch (e) {
        console.error("Fraud signal failed (" + kind + "):", e);
        return [];
      }
    })
  );

  const flags = perKey.flat();
  return { flags, ...scoreFlags(flags) };
}

async function patchDoc(env, accessToken, collectionName, id, obj) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const fields = {};
  for (const [k, v] of Object.entries(obj)) fields[k] = fsValue(v);
  const mask = Object.keys(fields)
    .map((k) => "updateMask.fieldPaths=" + encodeURIComponent(k))
    .join("&");
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${encodeURIComponent(
    id
  )}?${mask}`;
  const resp = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) throw new Error(collectionName + " write failed: " + resp.status);
}

async function createAlerts(env, accessToken, o) {
  const hour = Math.floor(Date.now() / 3600000);
  const alerts = o.flags.map((f) => {
    const w = FLAG_INFO[f.code].weight;
    return {
      id: `${f.code}_${safeId(f.key)}_${hour}`,
      fields: {
        type: f.code,
        severity: w >= 3 ? "high" : w >= 2 ? "medium" : "low",
        keyType: f.kind,
        key: f.kind === "device" ? String(f.key).slice(0, 12) + "…" : f.key,
        count: f.count,
        message: FLAG_INFO[f.code].ar,
        phone: o.phone || "",
        ip: o.ip || "",
        country: o.country || "",
        orderId: o.orderId || "",
        blockedAttempt: !!o.blockedAttempt,
        seen: false,
        resolved: false,
        createdAt: new Date(),
      },
    };
  });
  if (o.blockedAttempt && o.blockKey) {
    alerts.push({
      id: `blocked_attempt_${safeId(o.blockKey)}_${hour}`,
      fields: {
        type: "blocked_attempt",
        severity: "medium",
        keyType: (o.blockedBy || []).join("+"),
        key: o.blockKey,
        count: 1,
        message: "محاولة طلب من رقم أو IP محظور",
        phone: o.phone || "",
        ip: o.ip || "",
        country: o.country || "",
        orderId: "",
        blockedAttempt: true,
        seen: false,
        resolved: false,
        createdAt: new Date(),
      },
    });
  }
  const projectId = env.FIREBASE_PROJECT_ID;
  await Promise.all(
    alerts.map(async (a) => {
      try {
        const fields = {};
        for (const [k, v] of Object.entries(a.fields)) fields[k] = fsValue(v);
        const resp = await fetch(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/fraudAlerts?documentId=${encodeURIComponent(
            a.id
          )}`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ fields }),
          }
        );
        if (!resp.ok && resp.status !== 409) throw new Error("alert write failed: " + resp.status);
      } catch (e) {
        console.error("Fraud alert failed:", e);
      }
    })
  );
}

function validateOrder(d) {
  if (
    typeof d.customerName !== "string" ||
    d.customerName.trim().length === 0 ||
    d.customerName.length >= 100
  )
    return "اسم غير صالح";
  if (
    typeof d.customerPhone !== "string" ||
    !/^0[5-7][0-9]{8}$/.test(d.customerPhone)
  )
    return "رقم هاتف غير صالح";
  if (
    typeof d.wilaya !== "string" ||
    d.wilaya.trim().length === 0 ||
    d.wilaya.length >= 100
  )
    return "ولاية غير صالحة";
  if (
    typeof d.address !== "string" ||
    d.address.trim().length === 0 ||
    d.address.length >= 300
  )
    return "عنوان غير صالح";
  if (
    typeof d.product !== "string" ||
    d.product.trim().length === 0 ||
    d.product.length >= 200
  )
    return "اسم منتج غير صالح";
  if (
    typeof d.productId !== "string" ||
    d.productId.trim().length === 0 ||
    d.productId.length >= 200
  )
    return "معرّف منتج غير صالح";
  if (
    !Number.isInteger(d.quantity) ||
    d.quantity <= 0 ||
    d.quantity > 50
  )
    return "كمية غير صالحة";
  if (typeof d.price !== "number" || d.price < 0) return "سعر غير صالح";
  if (typeof d.total !== "number" || d.total < 0) return "مجموع غير صالح";
  if (
    d.shipping !== undefined &&
    d.shipping !== null &&
    (typeof d.shipping !== "number" || !Number.isFinite(d.shipping) || d.shipping < 0)
  )
    return "قيمة شحن غير صالحة";
  return null;
}

// ---- كتالوج ثابت (catalog.json على GitHub Pages) كاحتياط عندما ترفض Firestore القراءة (حصة Spark اليومية، 429...) ----
// لا يُستعمل إلا عند فشل Firestore، فالمصدر الأصلي يبقى هو الأساس. يُحدَّث الملف كل 6 ساعات عبر الـ workflow.
const CATALOG_URL_DEFAULT = "https://bazar-dzair.github.io/catalog.json";
const CATALOG_TTL_MS = 10 * 60 * 1000;
let catalogCache = null; // { data, at }
async function getStaticCatalog(env) {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.data;
  const resp = await fetch(env.CATALOG_URL || CATALOG_URL_DEFAULT, { cf: { cacheTtl: 600, cacheEverything: true } });
  if (!resp.ok) throw new Error("catalog " + resp.status);
  const data = await resp.json();
  catalogCache = { data, at: Date.now() };
  return data;
}

function productInfoFromFields(f) {
  const p = f.price;
  if (!p) return null;
  let price = null;
  if ("doubleValue" in p) price = Number(p.doubleValue);
  else if ("integerValue" in p) price = Number(p.integerValue);
  if (price === null) return null;
  const stock = fsNumber(f.stock);
  const published = !(f.published && f.published.booleanValue === false);
  // طريقة التوصيل: "special" = «أسعار خاصة» (سعر كل ولاية من حقل special في settings/shipping، 69 ولاية).
  const dm = f.deliveryMethod && f.deliveryMethod.stringValue;
  const deliveryMethod = dm === "special" || (typeof dm === "string" && Object.prototype.hasOwnProperty.call(CARRIER_DELIVERY_LABELS, dm)) ? dm : null;
  const addons = parseAddonsField(f.addons);
  return { price, stock, published, deliveryMethod, addons };
}

// إضافات المنتج (addons): مصفوفة من خرائط {id, nameAr, nameFr, price} في Firestore
function parseAddonsField(v) {
  const vals = v && v.arrayValue && Array.isArray(v.arrayValue.values) ? v.arrayValue.values : [];
  return vals
    .map((x) => {
      const f = x && x.mapValue && x.mapValue.fields;
      if (!f) return null;
      const str = (k) => (f[k] && typeof f[k].stringValue === "string" ? f[k].stringValue : "");
      const price = fsNumber(f.price);
      return { id: str("id"), nameAr: str("nameAr"), nameFr: str("nameFr"), price: price == null ? NaN : price };
    })
    .filter((a) => a && a.id);
}

async function getProductPrice(env, productId) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/products/${encodeURIComponent(
    productId
  )}`;
  let fsError = null;
  try {
    const resp = await fsFetch(url);
    if (resp.status === 404) return null;
    if (!resp.ok) throw await fsFail("product", resp);
    const data = await resp.json();
    return productInfoFromFields(data.fields || {});
  } catch (e) {
    fsError = e;
  }
  // احتياط: Firestore فشلت (غالبًا 429) → نقرأ المنتج من الكتالوج الثابت بدل رفض الطلب.
  try {
    const cat = await getStaticCatalog(env);
    const suffix = "/products/" + encodeURIComponent(productId);
    const doc = (cat.products || []).find((d) => d && typeof d.name === "string" && (d.name.endsWith(suffix) || d.name.endsWith("/products/" + productId)));
    if (doc) {
      console.warn("Product served from static catalog fallback:", errDetail(fsError));
      return productInfoFromFields(doc.fields || {});
    }
  } catch (e2) {
    console.error("Static catalog fallback failed:", e2);
  }
  throw fsError; // لا بديل: نُبقي الخطأ الأصلي (product_check_failed)
}

const LEGACY_HOME_SHIPPING = {"01":1000,"02":600,"03":800,"04":600,"05":600,"06":600,"07":800,"08":950,"09":450,"10":550,"11":1200,"12":650,"13":600,"14":600,"15":550,"16":300,"17":800,"18":600,"19":600,"20":650,"21":600,"22":600,"23":600,"24":650,"25":600,"26":550,"27":650,"28":650,"29":600,"30":800,"31":600,"32":900,"33":1200,"34":600,"35":450,"36":650,"37":1100,"38":600,"39":800,"40":650,"41":650,"42":450,"43":650,"44":550,"45":800,"46":600,"47":800,"48":600,"49":1100,"50":null,"51":800,"52":1000,"53":1200,"54":null,"55":800,"56":null,"57":850,"58":850};
const LEGACY_OFFICE_SHIPPING = {"01":500,"02":350,"03":450,"04":350,"05":350,"06":350,"07":450,"08":500,"09":450,"10":350,"11":700,"12":350,"13":350,"14":350,"15":350,"16":300,"17":450,"18":350,"19":350,"20":350,"21":350,"22":350,"23":350,"24":400,"25":350,"26":300,"27":400,"28":400,"29":350,"30":450,"31":350,"32":500,"33":700,"34":350,"35":250,"36":400,"37":650,"38":350,"39":450,"40":400,"41":400,"42":250,"43":400,"44":300,"45":450,"46":350,"47":450,"48":350,"49":650,"50":"","51":450,"52":600,"53":700,"54":"","55":450,"56":"","57":500,"58":500};
const DELIVERY_OFFICE_LABEL = "المكتب";
const DELIVERY_HOME_LABEL = "المنزل";
const DELIVERY_SPECIAL_LABEL = "أسعار خاصة";
const CARRIER_DELIVERY_LABELS = { yalidine: "Yalidine", guepexkazi: "Guepex Delivery ou Kazi Tour", transport: "Transport خاص" };

function fsNumber(v) {
  if (!v) return null;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) {
    const s = String(v.stringValue).trim();
    return s !== "" && Number.isFinite(Number(s)) ? Number(s) : null;
  }
  return null;
}

async function getShippingRatesFirestore(env) {
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/shipping`;
  const resp = await fsFetch(url);
  if (resp.status === 404) return {};
  if (!resp.ok) throw await fsFail("shipping", resp);
  const data = await resp.json();
  const fields =
    data.fields && data.fields.rates && data.fields.rates.mapValue && data.fields.rates.mapValue.fields;
  const out = {};
  for (const [code, v] of Object.entries(fields || {})) {
    const f = v && v.mapValue && v.mapValue.fields;
    if (!f) continue;
    // special = السعر الخاص المستقل (officeSpecial = الاسم القديم، احتياط قبل أول حفظ من لوحة التحكم)
    out[code] = {
      home: fsNumber(f.home),
      office: fsNumber(f.office),
      special: fsNumber(f.special !== undefined ? f.special : f.officeSpecial),
      yalidine: fsNumber(f.yalidine),
      guepexkazi: fsNumber(f.guepexkazi),
      transport: fsNumber(f.transport),
    };
  }
  return out;
}

let shipRatesCache = null; // { rates, at } آخر قراءة ناجحة من Firestore
function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
async function getShippingRates(env) {
  try {
    const rates = await getShippingRatesFirestore(env);
    shipRatesCache = { rates, at: Date.now() };
    return rates;
  } catch (e) {
    if (shipRatesCache) {
      console.warn("Shipping rates from in-memory cache:", errDetail(e));
      return shipRatesCache.rates;
    }
    try {
      const cat = await getStaticCatalog(env);
      if (cat && cat.shipping && typeof cat.shipping === "object") {
        const out = {};
        for (const [code, r] of Object.entries(cat.shipping)) {
          if (!r) continue;
          out[code] = {
            home: numOrNull(r.home),
            office: numOrNull(r.office),
            special: numOrNull(r.special !== undefined ? r.special : r.officeSpecial),
          };
        }
        console.warn("Shipping rates from static catalog fallback:", errDetail(e));
        return out;
      }
    } catch (e2) {
      console.error("Static catalog shipping fallback failed:", e2);
    }
    throw e;
  }
}

function expectedShipping(rates, wilayaLabel, deliveryType, method = null) {
  const m = String(wilayaLabel || "").trim().match(/^(\d{1,2})/);
  if (!m) return null;
  const type = String(deliveryType || "").trim();
  // «أسعار خاصة»: سعر كل ولاية من الجدول الخاص (مستقل عن باب الدار والمكتب).
  if (method === "special") {
    if (type !== DELIVERY_SPECIAL_LABEL) return null;
    const r = rates[m[1].padStart(2, "0")];
    return r && r.special != null && r.special >= 0 ? r.special : null;
  }
  // شركات التوصيل المستقلة (Yalidine / Guepex / Kazi Tour): سعر كل ولاية من حقل الشركة في settings/shipping
  // Transport خاص: سعر حسب الولاية؛ الخانة الفارغة = بالاتصال (يُسجَّل الطلب بتوصيل 0 ويُحدَّد السعر لاحقًا)
  if (method === "transport") {
    if (type !== CARRIER_DELIVERY_LABELS.transport) return null;
    const rt = rates[m[1].padStart(2, "0")];
    const tv = rt ? rt.transport : null;
    if (tv == null) return 0;
    return tv >= 0 ? tv : null;
  }
  if (method && Object.prototype.hasOwnProperty.call(CARRIER_DELIVERY_LABELS, method)) {
    if (type !== CARRIER_DELIVERY_LABELS[method]) return null;
    const rc = rates[m[1].padStart(2, "0")];
    const v = rc ? rc[method] : null;
    return v != null && v >= 0 ? v : null;
  }
  const code = m[1].padStart(2, "0");
  const rate = rates[code];
  if (type === DELIVERY_OFFICE_LABEL) {
    let p = rate ? rate.office : null;
    if (p == null) {
      const l = LEGACY_OFFICE_SHIPPING[code];
      if (l != null && l !== "") p = l;
    }
    return p;
  }
  if (type === DELIVERY_HOME_LABEL) {
    if (rate) return rate.home;
    const l = LEGACY_HOME_SHIPPING[code];
    return l != null ? l : null;
  }
  return null;
}

let cachedToken = null; // { value, expiresAt(ms) }

async function getGoogleAccessToken(env) {
  if (cachedToken && cachedToken.expiresAt - 60000 > Date.now()) {
    return cachedToken.value;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: env.FIREBASE_CLIENT_EMAIL,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const encHeader = base64url(new TextEncoder().encode(JSON.stringify(header)));
  const encClaims = base64url(new TextEncoder().encode(JSON.stringify(claims)));
  const signingInput = `${encHeader}.${encClaims}`;

  const key = await importPrivateKey(env.FIREBASE_PRIVATE_KEY);
  const signature = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64url(signature)}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:
      `grant_type=${encodeURIComponent(
        "urn:ietf:params:oauth:grant-type:jwt-bearer"
      )}&assertion=${jwt}`,
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error("OAuth token error: " + JSON.stringify(data));
  }
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return data.access_token;
}

async function importPrivateKey(pem) {
  const pemContents = String(pem)
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binaryDer = Uint8Array.from(atob(pemContents), (c) =>
    c.charCodeAt(0)
  );
  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

function base64url(buf) {
  let str = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createOrderDoc(env, accessToken, order) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/orders`;
  const fields = {};
  for (const [k, v] of Object.entries(order)) {
    fields[k] = v === null || v === undefined ? { stringValue: "" } : fsValue(v);
  }
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields }),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error("Firestore write error: " + JSON.stringify(data));
  return data;
}

async function sendTelegram(env, o) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  const text =
    `🛒 طلب جديد\n👤 الاسم: ${o.customerName}\n📞 الهاتف: ${o.customerPhone}\n` +
    `📍 الولاية: ${o.wilaya}\n🏠 العنوان: ${o.address}\n📦 المنتج: ${o.product}\n` +
    (o.variant ? `🎨 الخيار: ${o.variant}\n` : "") +
    (o.addons ? `➕ الإضافات: ${o.addons}\n` : "") +
    `🔢 الكمية: ${o.quantity}\n💰 المجموع: ${o.total} دج` +
    (o.ip ? `\n🌐 IP: ${o.ip}${o.country ? " (" + o.country + ")" : ""}` : "") +
    (o.risk && (o.risk.level === "medium" || o.risk.level === "high")
      ? `\n⚠️ طلب مشبوه (${o.risk.level === "high" ? "خطر عالٍ" : "خطر متوسط"}): ` +
        o.risk.flags.map((f) => FLAG_INFO[f.code].ar).join(" — ")
      : "");
  await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
    }
  );
}

function errDetail(e) {
  return String((e && e.message) || e).slice(0, 200);
}

function json(obj, status, extraHeaders) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...(extraHeaders || {}) },
  });
}

const SEO_ADMIN_UID = "GOBngnCP2eMTLZrJpf72GOmXvvO2";
const SEO_FIREBASE_WEB_API_KEY = "AIzaSyBWdA_QIy_2gOBl-bP1S1tLaGIqaZjpar8";
const SEO_DEFAULT_REPO = "bazar-dzair/bazar-dzair.github.io";
const SEO_WORKFLOW_FILE = "generate-seo-pages.yml";
const SEO_WORKFLOW_REF = "main";

async function handleTriggerSeo(request, env) {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);

  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403, cors);

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: "Invalid JSON" }, 400, cors);
  }
  const idToken = body && typeof body.idToken === "string" ? body.idToken.trim() : "";
  if (!idToken || idToken.length > 4096) return json({ error: "Missing idToken" }, 401, cors);

  if (!env.GITHUB_TOKEN) return json({ error: "GITHUB_TOKEN is not configured on the Worker" }, 503, cors);

  let uid = null;
  try {
    const key = env.FIREBASE_API_KEY || SEO_FIREBASE_WEB_API_KEY;
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!r.ok) return json({ error: "Invalid or expired token" }, 401, cors);
    const data = await r.json();
    uid = data && data.users && data.users[0] ? data.users[0].localId : null;
  } catch (e) {
    return json({ error: "Auth check failed", detail: errDetail(e) }, 502, cors);
  }
  if (uid !== SEO_ADMIN_UID) return json({ error: "Forbidden" }, 403, cors);

  // تغييرات المنتجات من لوحة التحكم (اختياري): تُمرَّر كمدخل للـ workflow فيكتبها في fresh.json بلا قراءة Firestore.
  let dispatchInputs = null;
  if (body && body.fresh !== undefined && body.fresh !== null) {
    const fs = typeof body.fresh === "string" ? body.fresh : JSON.stringify(body.fresh);
    if (fs.length > 60000) return json({ error: "fresh payload too large" }, 413, cors);
    try {
      const o = JSON.parse(fs);
      if (!o || !Array.isArray(o.ops) || o.ops.length > 30) throw new Error("bad");
    } catch (e) {
      return json({ error: "Invalid fresh payload" }, 400, cors);
    }
    dispatchInputs = { fresh: fs };
  }

  const repo = env.GITHUB_REPO || SEO_DEFAULT_REPO;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${SEO_WORKFLOW_FILE}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "bazar-dzair-worker",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(dispatchInputs ? { ref: SEO_WORKFLOW_REF, inputs: dispatchInputs } : { ref: SEO_WORKFLOW_REF }),
    });
    if (r.status !== 204) {
      const t = await r.text().catch(() => "");
      return json({ error: "GitHub dispatch failed", status: r.status, detail: t.slice(0, 200) }, 502, cors);
    }
  } catch (e) {
    return json({ error: "GitHub request failed", detail: errDetail(e) }, 502, cors);
  }
  return json({ ok: true }, 200, { ...cors, "Cache-Control": "no-store" });
}

async function findOrderByReviewToken(env, accessToken, token) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const resp = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "orders" }],
          where: { fieldFilter: { field: { fieldPath: "reviewToken" }, op: "EQUAL", value: { stringValue: token } } },
          limit: 1,
        },
      }),
    }
  );
  if (!resp.ok) throw new Error("orders query failed: " + resp.status);
  const rows = await resp.json();
  const hit = Array.isArray(rows) ? rows.find((r) => r && r.document) : null;
  if (!hit) return null;
  const data = {};
  for (const [k, v] of Object.entries(hit.document.fields || {})) data[k] = fromFs(v);
  return { name: hit.document.name, updateTime: hit.document.updateTime, id: hit.document.name.split("/").pop(), data };
}

function reviewOrderUsable(order, productId) {
  return !!order &&
    order.data.status === "مكتملة" &&
    order.data.reviewUsed !== true &&
    typeof order.data.productId === "string" &&
    order.data.productId === productId;
}

async function handleSubmitReview(request, env) {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST" && request.method !== "GET") return json({ error: "Method not allowed" }, 405, cors);

  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403, cors);

  const missing = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"].filter((k) => !env[k]);
  if (missing.length) return json({ error: "إعداد الخادم ناقص", code: "config_missing" }, 500, cors);

  const noStore = { ...cors, "Cache-Control": "no-store" };
  const TOKEN_RE = /^[a-f0-9]{32}$/;

  let body = {};
  if (request.method === "GET") {
    const u = new URL(request.url);
    body = { token: u.searchParams.get("token"), productId: u.searchParams.get("productId") };
  } else {
    try { body = await request.json(); } catch { return json({ error: "بيانات غير صالحة" }, 400, noStore); }
  }
  const { token, productId, authorName, ratingValue, text, hp } = body || {};

  if (typeof token !== "string" || !TOKEN_RE.test(token) || typeof productId !== "string" || !productId || productId.length > 200) {
    return request.method === "GET" ? json({ valid: false }, 200, noStore) : json({ error: "رابط التقييم غير صالح" }, 400, noStore);
  }

  let accessToken, order;
  try {
    accessToken = await getGoogleAccessToken(env);
    order = await findOrderByReviewToken(env, accessToken, token);
  } catch (e) {
    console.error("submit-review lookup failed:", e);
    return json({ error: "تعذّر الاتصال بالخادم" }, 502, noStore);
  }
  const usable = reviewOrderUsable(order, productId);

  if (request.method === "GET") return json({ valid: usable }, 200, noStore);

  if (typeof hp === "string" && hp.trim() !== "") return json({ ok: true }, 200, noStore);

  if (!usable) return json({ error: "رابط التقييم غير صالح أو سبق استعماله", code: "token_invalid" }, 403, noStore);

  const name = typeof authorName === "string" ? authorName.trim() : "";
  const txt = typeof text === "string" ? text.trim() : "";
  if (name.length < 2 || name.length > 60) return json({ error: "الاسم غير صالح" }, 400, noStore);
  if (txt.length < 3 || txt.length > 600) return json({ error: "نص التقييم غير صالح" }, 400, noStore);
  if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) return json({ error: "عدد النجوم غير صالح" }, 400, noStore);

  const projectId = env.FIREBASE_PROJECT_ID;
  const base = `projects/${projectId}/databases/(default)/documents`;
  const reviewName = `${base}/reviews/rv-${order.id}`;
  const productName = typeof order.data.product === "string" ? order.data.product.slice(0, 199) : "";
  const commit = {
    writes: [
      {
        update: {
          name: reviewName,
          fields: {
            productId: fsValue(productId),
            productName: fsValue(productName),
            authorName: fsValue(name),
            ratingValue: fsValue(ratingValue),
            text: fsValue(txt),
            approved: fsValue(false),
            verified: fsValue(true),
            orderId: fsValue(order.id),
          },
        },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
      },
      {
        update: { name: order.name, fields: { reviewUsed: fsValue(true) } },
        updateMask: { fieldPaths: ["reviewUsed"] },
        currentDocument: { updateTime: order.updateTime },
      },
    ],
  };
  try {
    const resp = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:commit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(commit),
    });
    if (resp.status === 409 || resp.status === 400 || resp.status === 412) {
      return json({ error: "رابط التقييم غير صالح أو سبق استعماله", code: "token_invalid" }, 403, noStore);
    }
    if (!resp.ok) throw new Error("commit failed: " + resp.status);
  } catch (e) {
    console.error("submit-review commit failed:", e);
    return json({ error: "تعذّر حفظ التقييم، حاول لاحقًا" }, 502, noStore);
  }
  return json({ ok: true }, 200, noStore);
}

const ABANDON_PHONE_COOLDOWN_MS = 6 * 3600 * 1000;
const ABANDON_IP_COOLDOWN_MS = 60 * 1000;

async function handleAbandonedOrder(request, env, ctx) {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403, cors);
  if (!["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"].every((k) => env[k])) {
    return json({ ok: false, code: "config_missing" }, 500, cors);
  }

  let b;
  try {
    b = await request.json();
  } catch {
    return json({ error: "بيانات غير صالحة" }, 400, cors);
  }
  b = b || {};
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = str(b.customerName, 99);
  const phone = typeof b.customerPhone === "string" ? b.customerPhone : "";
  const product = str(b.product, 199);
  const productId = str(b.productId, 199);
  const wilaya = str(b.wilaya, 99);
  const address = str(b.address, 299);
  const variant = str(b.variant, 199);
  const qty = Number.isInteger(b.quantity) && b.quantity > 0 && b.quantity <= 50 ? b.quantity : 1;
  const total = typeof b.total === "number" && Number.isFinite(b.total) && b.total >= 0 ? b.total : 0;
  if (!name || !/^0[5-7][0-9]{8}$/.test(phone) || !product) {
    return json({ error: "بيانات ناقصة" }, 400, cors);
  }

  let accessToken;
  try {
    accessToken = await getGoogleAccessToken(env);
  } catch (e) {
    return json({ ok: false, code: "auth_failed", detail: errDetail(e) }, 502, cors);
  }

  const clientIp = getClientIp(request);
  try {
    const [ipBlock, phoneBlock] = await Promise.all([
      clientIp ? getBlockRecord(env, accessToken, "blockedIps", clientIp.key) : null,
      getBlockRecord(env, accessToken, "blockedPhones", phone),
    ]);
    if (ipBlock || phoneBlock) return json({ ok: true, skipped: "blocked" }, 200, cors);

    const now = Date.now();
    const phoneKey = safeId("p_" + phone + "_" + (productId || product));
    const ipDocId = clientIp ? safeId("ip_" + clientIp.key) : "";
    const [prev, prevIp] = await Promise.all([
      getDocFields(env, accessToken, "abandonedCheckouts", phoneKey),
      ipDocId ? getDocFields(env, accessToken, "abandonedCheckouts", ipDocId) : null,
    ]);
    const lastP = prev && prev.data.sentAt instanceof Date ? prev.data.sentAt.getTime() : 0;
    if (now - lastP < ABANDON_PHONE_COOLDOWN_MS) return json({ ok: true, skipped: "duplicate" }, 200, cors);
    const lastI = prevIp && prevIp.data.sentAt instanceof Date ? prevIp.data.sentAt.getTime() : 0;
    if (now - lastI < ABANDON_IP_COOLDOWN_MS) return json({ ok: true, skipped: "rate" }, 200, cors);

    await patchDoc(env, accessToken, "abandonedCheckouts", phoneKey, {
      customerPhone: phone,
      product,
      productId,
      sentAt: new Date(now),
    });
    if (ipDocId) await patchDoc(env, accessToken, "abandonedCheckouts", ipDocId, { sentAt: new Date(now) });
  } catch (e) {
    console.error("Abandoned checkout check failed:", e);
    return json({ ok: false, code: "check_failed", detail: errDetail(e) }, 502, cors);
  }

  try {
    await patchDoc(env, accessToken, "abandonedOrders", safeId("p_" + phone + "_" + (productId || product)), {
      customerName: name,
      customerPhone: phone,
      wilaya,
      address,
      product,
      productId,
      variant,
      quantity: qty,
      total,
      status: "new",
      createdAt: new Date(),
    });
  } catch (e) {
    console.error("abandonedOrders save failed:", e);
  }

  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    const text =
      `⏳ طلب غير مكتمل (لم يضغط «تأكيد الطلب»)\n👤 الاسم: ${name}\n📞 الهاتف: ${phone}\n` +
      `📍 الولاية: ${wilaya || "—"}\n🏠 العنوان: ${address || "—"}\n📦 المنتج: ${product}\n` +
      (variant ? `🎨 الخيار: ${variant}\n` : "") +
      `🔢 الكمية: ${qty}\n💰 المجموع التقريبي: ${total} دج\n` +
      `ℹ️ قد يكون أكمل طلبه لاحقًا — راجع الطلبات قبل الاتصال.`;
    await background(
      ctx,
      fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
      })
    );
  }
  return json({ ok: true }, 200, cors);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/create-order") return handleCreateOrder(request, env, ctx);
    if (url.pathname === "/abandoned-order") return handleAbandonedOrder(request, env, ctx);
    if (url.pathname === "/submit-review") return handleSubmitReview(request, env);
    if (url.pathname === "/trigger-seo") return handleTriggerSeo(request, env);
    if (url.pathname === "/health") return handleHealth(request, env);
    return new Response("Not found", { status: 404 });
  },
};

async function handleHealth(request, env) {
  const cors = corsHeaders(request);
  const names = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"];
  const configured = {};
  for (const k of names) configured[k] = !!env[k];
  let auth = "skipped (missing secrets)";
  let firestore = "skipped";
  if (names.every((k) => env[k])) {
    let token = null;
    try {
      token = await getGoogleAccessToken(env);
      auth = "ok";
    } catch (e) {
      auth = "failed: " + errDetail(e);
    }
    if (token) {
      try {
        await docExists(env, token, "blockedIps", "health-check");
        firestore = "ok";
      } catch (e) {
        firestore = "failed: " + errDetail(e);
      }
    }
  }
  return json(
    {
      ok: true,
      version: "fraud-guard-v1.1-retry",
      configured,
      telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
      seoTrigger: !!env.GITHUB_TOKEN,
      auth,
      firestore,
      ready: names.every((k) => env[k]) && auth === "ok" && firestore === "ok",
    },
    200,
    { ...cors, "Cache-Control": "no-store" }
  );
}
