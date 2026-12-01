// ==UserScript==
// @name         Bazar Dzair - تعبئة Marketplace
// @namespace    bazar-dzair
// @version      2.0
// @description  يملأ العنوان والسعر والوصف في Marketplace ويرفع الصور بزر مستقل (يحتاج سكربت الصور المساعد)
// @match        https://*.facebook.com/*
// @match        https://bazar-dzair.github.io/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
(function () {
  "use strict";
  var KEY = "bdmp_data", IMG = "bdmp_imgs", FILLED = "bdmp_filled", VER = "2.0";

  // علامة تخبر لوحة التحكم أن السكربت مثبّت (لا يفعل شيئًا آخر هناك)
  if (location.hostname.indexOf("facebook.com") === -1) {
    try { document.documentElement.setAttribute("data-bdmp", VER); } catch (e) {}
    return;
  }

  var curT = 0;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function clearAll() { lsDel(KEY); lsDel(IMG); }
  function load() {
    try {
      var raw = ls(KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (Date.now() - o.t > 15 * 60 * 1000) { clearAll(); return null; }
      curT = o.t;
      return o.d;
    } catch (e) { return null; }
  }

  // استلام البيانات من رابط لوحة التحكم
  try {
    var m = location.hash.match(/bdmp=([^&]+)/);
    if (m) {
      var json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
      lsDel(IMG); lsDel(FILLED);
      lsSet(KEY, JSON.stringify({ t: Date.now(), d: JSON.parse(json) }));
      history.replaceState(null, "", location.pathname + location.search);
    }
  } catch (e) {}

  /* ---------- أدوات ---------- */
  function visible(e) {
    if (!e || e.disabled || e.type === "hidden") return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function digits(s) { return String(s || "").replace(/[^\d]/g, ""); }
  function norm(s) { return String(s || "").replace(/\s+/g, " ").trim(); }

  // يضبط القيمة بالطريقة التي يلتقطها React ويرمي الأحداث الصحيحة
  function setVal(el, v) {
    var proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    try { el.focus({ preventScroll: true }); } catch (e) {}
    setter.call(el, v);
    var ev;
    try { ev = new InputEvent("input", { bubbles: true, inputType: "insertText", data: v }); }
    catch (e) { ev = new Event("input", { bubbles: true }); }
    el.dispatchEvent(ev);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // نص العنوان الظاهر للحقل: aria-label / placeholder / label / أقرب حاوية قصيرة النص
  function labelOf(e) {
    var t = (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("placeholder") || "");
    var lab = e.closest("label");
    if (lab) t += " " + lab.innerText;
    if (e.id) { var f = document.querySelector('label[for="' + e.id + '"]'); if (f) t += " " + f.innerText; }
    var p = e.parentElement;
    for (var i = 0; i < 4 && p; i++, p = p.parentElement) {
      var tx = p.innerText || "";
      if (tx && tx.length < 70) { t += " " + tx; break; }
    }
    return t.toLowerCase();
  }
  var RE = {
    title: /ماذا تبيع|العنوان|\btitle\b|titre|what are you selling|quoi vendez/i,
    price: /السعر|\bprice\b|prix|\(da\)/i,
    description: /الوصف|description/i
  };
  function fields() {
    return Array.prototype.slice.call(document.querySelectorAll("input,textarea")).filter(function (e) {
      if (!visible(e)) return false;
      if (e.tagName === "INPUT" && ["text", "number", "tel", ""].indexOf(e.type || "") === -1) return false;
      return !e.readOnly;
    });
  }
  var used = [];
  function pick(kind, list, tag) {
    var c = list.filter(function (e) { return used.indexOf(e) === -1 && (!tag || e.tagName === tag); });
    var hit = c.find(function (e) { return RE[kind].test(labelOf(e)); });
    return hit || null;
  }

  /* ---------- الواجهة ---------- */
  var bar = null, barMsg = null, barBtns = null;
  function ui() {
    if (bar && document.documentElement.contains(bar)) return bar;
    bar = document.createElement("div");
    bar.id = "bdmp-banner";
    bar.style.cssText = "position:fixed;z-index:2147483647;top:64px;left:50%;transform:translateX(-50%);width:92%;max-width:420px;background:#182536;color:#fff;padding:12px 14px;border-radius:14px;font:14px/1.6 sans-serif;direction:rtl;box-shadow:0 8px 28px rgba(0,0,0,.35)";
    barMsg = document.createElement("div");
    barBtns = document.createElement("div");
    barBtns.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
    var x = document.createElement("button");
    x.textContent = "✕";
    x.setAttribute("aria-label", "إغلاق");
    x.style.cssText = "position:absolute;left:8px;top:6px;background:none;border:0;color:#fff;font-size:16px;padding:4px 8px";
    x.onclick = function () { bar.remove(); clearAll(); };
    bar.appendChild(x); bar.appendChild(barMsg); bar.appendChild(barBtns);
    (document.body || document.documentElement).appendChild(bar);
    return bar;
  }
  function say(text, buttons) {
    ui(); barMsg.textContent = text; barBtns.innerHTML = "";
    (buttons || []).forEach(function (b) {
      var el = document.createElement("button");
      el.textContent = b[0];
      el.style.cssText = "background:#1877f2;color:#fff;border:0;border-radius:10px;padding:9px 12px;font:600 13px sans-serif";
      el.onclick = b[1];
      barBtns.appendChild(el);
    });
  }

  /* ---------- الصور ---------- */
  function readImages() {
    try {
      var o = JSON.parse(ls(IMG) || "null");
      if (o && o.t === curT) return o;
    } catch (e) {}
    return null;
  }
  function toFile(x) {
    var bin = atob(x.data.split(",")[1]);
    var u = new Uint8Array(bin.length);
    for (var j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
    return new File([u], x.name, { type: x.type || "image/jpeg" });
  }
  function toDT(o) {
    var dt = new DataTransfer();
    o.files.forEach(function (x) { dt.items.add(toFile(x)); });
    return dt;
  }
  function previews() {
    var n = Array.prototype.filter.call(document.images, function (i) { return (i.src || "").indexOf("blob:") === 0; }).length;
    return n + document.querySelectorAll('[style*="blob:"]').length;
  }
  function fileInputs() {
    return Array.prototype.slice.call(document.querySelectorAll('input[type="file"]')).filter(function (e) {
      var a = e.getAttribute("accept") || "";
      return !a || a.indexOf("image") > -1;
    });
  }
  function feed(input, dt) {
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  var PHOTO_RE = /إضافة صور|اضافة صور|add photos|ajouter des photos/i;
  function photoButton() {
    var els = Array.prototype.slice.call(document.querySelectorAll("[role=button],button,label")).filter(function (e) {
      var t = (e.textContent || "") + " " + (e.getAttribute("aria-label") || "");
      return t.length < 60 && PHOTO_RE.test(t) && visible(e);
    });
    els.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    return els[0] || null;
  }
  // اعتراض مؤقت جدًا (6 ثوانٍ) لنافذة اختيار الملفات ثم إزالته نهائيًا حتى لا يتعارض مع الاختيار اليدوي
  function interceptOnce(dt, ms, done) {
    var P = HTMLInputElement.prototype, origClick = P.click, origPick = P.showPicker, hit = false;
    function restore() { P.click = origClick; if (origPick) P.showPicker = origPick; }
    function handler(orig) {
      return function () {
        if (!hit && this.type === "file") { hit = true; try { feed(this, dt); } catch (e) {} restore(); return; }
        return orig && orig.apply(this, arguments);
      };
    }
    P.click = handler(origClick);
    if (origPick) P.showPicker = handler(origPick);
    setTimeout(function () { restore(); done(hit); }, ms);
  }
  var uploading = false;
  function uploadPhotos() {
    if (uploading) return;
    var o = readImages();
    if (!o) { say("الصور لم تصل بعد من السكربت المساعد… انتظر ثوانٍ ثم اضغط مجددًا.", [["📷 إعادة المحاولة", uploadPhotos]]); return; }
    if (o.error) { say("تعذر تحميل الصور: " + o.error, [["💾 حفظ الصور", saveImages]]); return; }
    uploading = true;
    say("جارٍ رفع الصور…");
    var dt = toDT(o), before = previews();
    function check(cb) { setTimeout(function () { cb(previews() > before); }, 3500); }
    function fail() {
      uploading = false;
      say("لم ينجح الرفع التلقائي. احفظ الصور في هاتفك ثم أضفها من زر الصور في فيسبوك.", [["💾 حفظ الصور في الهاتف", saveImages], ["📷 محاولة أخرى", uploadPhotos]]);
    }
    function success() { uploading = false; say("تم رفع الصور ✅ راجع الفئة ثم اضغط نشر.", []); lsDel(IMG); lsDel(KEY); }
    // 1) تمرير الملفات مباشرة لخانة الملفات إن وُجدت
    var inp = fileInputs()[0];
    if (inp) { try { feed(inp, dt); } catch (e) {} }
    check(function (good) {
      if (good) { success(); return; }
      // 2) نضغط زر «إضافة صور» ونعترض نافذة الاختيار لفترة قصيرة
      var btn = photoButton();
      if (!btn) { fail(); return; }
      interceptOnce(dt, 6000, function () {
        check(function (g2) { g2 ? success() : fail(); });
      });
      try { btn.click(); } catch (e) {}
    });
  }
  function saveImages() {
    var o = readImages();
    if (!o || !o.files) { say("لا توجد صور محمّلة."); return; }
    o.files.forEach(function (x, i) {
      setTimeout(function () {
        var f = toFile(x), a = document.createElement("a");
        a.href = URL.createObjectURL(f); a.download = x.name; document.body.appendChild(a); a.click(); a.remove();
      }, i * 700);
    });
    say("تم حفظ " + o.files.length + " صورة في التنزيلات. اضغط زر الصور في فيسبوك واختَرها من «التنزيلات».");
  }

  /* ---------- التعبئة ---------- */
  var ok = { title: false, price: false, description: false };
  var started = Date.now(), notified = false, photoOffered = false, noData = false;
  var timer = setInterval(function () {
    var age = Date.now() - started;
    if (age > 120000) { clearInterval(timer); return; }
    if (!/\/marketplace\/(create|selling|you)/.test(location.pathname)) return;
    var d = load();
    if (!d) {
      if (!noData && age > 6000) { noData = true; say("لم تصل بيانات المنتج. ارجع للوحة التحكم واضغط «نشر» مرة أخرى."); }
      return;
    }
    var hasImgs = d.images && d.images.length;

    if (ls(FILLED) !== String(curT)) {
      used = [];
      var list = fields();
      var vals = { title: d.title, price: digits(d.price) || "0", description: d.description };
      var els = {
        price: pick("price", list, "INPUT"),
        title: null, description: null
      };
      if (els.price) used.push(els.price);
      els.title = pick("title", list);
      if (els.title) used.push(els.title);
      els.description = pick("description", list, "TEXTAREA") || (list.filter(function (e) { return e.tagName === "TEXTAREA" && used.indexOf(e) === -1; })[0] || null);
      // احتياط بعد 4 ثوانٍ: السعر = حقل رقمي قيمته أرقام فقط (مثل 0)
      if (!els.price && age > 4000) {
        els.price = list.filter(function (e) { return e.tagName === "INPUT" && used.indexOf(e) === -1 && e !== els.title && /^[\d,\s.]*$/.test(e.value); })[0] || null;
      }
      ["title", "price", "description"].forEach(function (k) {
        var el = els[k];
        if (!el) return;
        var cur = k === "price" ? digits(el.value) : norm(el.value);
        var want = k === "price" ? vals.price : norm(vals[k]);
        if (cur === want) { ok[k] = true; return; }
        ok[k] = false;
        setVal(el, vals[k]);
      });
      var n = (ok.title ? 1 : 0) + (ok.price ? 1 : 0) + (ok.description ? 1 : 0);
      if (n === 3) {
        lsSet(FILLED, String(curT));
        try { document.activeElement && document.activeElement.blur(); } catch (e) {}
      } else if (age > 15000 && !notified) {
        notified = true;
        say("تمت تعبئة " + n + " من 3 حقول. أكمل الناقص يدويًا (تأكد أنك في صفحة «عنصر للبيع»).");
      }
    }

    if (ls(FILLED) === String(curT) && !photoOffered) {
      photoOffered = true;
      if (hasImgs) say("تمت تعبئة الحقول ✅ لإضافة الصور اضغط الزر ثم اختر الفئة وانشر.", [["📷 رفع الصور تلقائيًا", uploadPhotos], ["💾 حفظ الصور في الهاتف", saveImages]]);
      else { say("تمت تعبئة الحقول ✅ أضف الصورة ثم انشر."); lsDel(KEY); }
    }
  }, 800);
})();
