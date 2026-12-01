// ==UserScript==
// @name         Bazar Dzair - تعبئة Marketplace
// @namespace    bazar-dzair
// @version      2.2
// @description  يملأ العنوان والسعر والوصف في Marketplace ويوفّر زر حفظ الصور للرفع اليدوي (سكربت واحد، بدون رفع تلقائي)
// @match        https://*.facebook.com/*
// @match        https://bazar-dzair.github.io/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      res.cloudinary.com
// @updateURL    https://bazar-dzair.github.io/bazar-marketplace-fill.user.js
// @downloadURL  https://bazar-dzair.github.io/bazar-marketplace-fill.user.js
// ==/UserScript==
(function () {
  "use strict";
  var KEY = "bdmp_data", FILLED = "bdmp_filled", VER = "2.2";

  // علامة تخبر لوحة التحكم أن السكربت مثبّت (لا يفعل شيئًا آخر هناك)
  if (location.hostname.indexOf("facebook.com") === -1) {
    var mark = function () { try { document.documentElement.setAttribute("data-bdmp", VER); return true; } catch (e) { return false; } };
    if (!mark()) document.addEventListener("DOMContentLoaded", mark);
    return;
  }

  var curT = 0;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function clearAll() { lsDel(KEY); }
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
      lsDel(FILLED);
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
    bar.style.cssText = "position:fixed;z-index:2147483647;top:8px;left:50%;transform:translateX(-50%);width:92%;max-width:420px;background:#182536;color:#fff;padding:10px 12px;opacity:.97;border-radius:14px;font:14px/1.6 sans-serif;direction:rtl;box-shadow:0 8px 28px rgba(0,0,0,.35)";
    barMsg = document.createElement("div");
    barBtns = document.createElement("div");
    barBtns.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
    var x = document.createElement("button");
    x.textContent = "✕";
    x.setAttribute("aria-label", "إغلاق");
    x.style.cssText = "position:absolute;left:8px;top:6px;background:none;border:0;color:#fff;font-size:16px;padding:4px 8px";
    x.onclick = function () { finished = true; bar.remove(); clearAll(); };
    bar.appendChild(x); bar.appendChild(barMsg); bar.appendChild(barBtns);
    (document.body || document.documentElement).appendChild(bar);
    return bar;
  }
  var hideT = null;
  function hideLater(ms) {
    clearTimeout(hideT);
    hideT = setTimeout(function () { if (bar && bar.parentNode) bar.remove(); }, ms);
  }
  function say(text, buttons) {
    clearTimeout(hideT); ui(); barMsg.textContent = text; barBtns.innerHTML = "";
    (buttons || []).forEach(function (b) {
      var el = document.createElement("button");
      el.textContent = b[0];
      el.style.cssText = "background:#1877f2;color:#fff;border:0;border-radius:10px;padding:9px 12px;font:600 13px sans-serif";
      el.onclick = b[1];
      barBtns.appendChild(el);
    });
  }

  /* ---------- الصور (حفظ يدوي عند الطلب فقط — لا تدخّل في نافذة اختيار الملفات) ---------- */
  function gmBlob(url) {
    return new Promise(function (res, rej) {
      GM_xmlhttpRequest({
        method: "GET", url: url, responseType: "blob", timeout: 25000,
        onload: function (r) { r.status >= 200 && r.status < 300 && r.response ? res(r.response) : rej(new Error("HTTP " + r.status)); },
        onerror: function () { rej(new Error("network")); },
        ontimeout: function () { rej(new Error("timeout")); }
      });
    });
  }
  function saveBlob(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 20000);
  }
  var saving = false;
  function saveImages() {
    if (saving) return;
    var d = load();
    var urls = d && d.images ? d.images.slice(0, 10) : [];
    if (!urls.length) { say("لا توجد صور لهذا المنتج. ارجع للوحة التحكم واضغط «نشر» مرة أخرى.", []); return; }
    saving = true;
    var ok = 0, i = 0;
    (function next() {
      if (i >= urls.length) {
        saving = false;
        say(ok ? "تم حفظ " + ok + " صورة في التنزيلات ✅ اضغط «إضافة صور» في فيسبوك واختَرها يدويًا." : "تعذر حفظ الصور. تحقق من الاتصال وأعد المحاولة.",
            ok ? [] : [["💾 إعادة المحاولة", saveImages]]);
        hideLater(15000);
        return;
      }
      say("جارٍ حفظ الصور… " + (i + 1) + " / " + urls.length, []);
      var n = i++;
      gmBlob(urls[n]).then(function (blob) { saveBlob(blob, "bazar-" + (n + 1) + ".jpg"); ok++; })
        .catch(function () {})
        .then(function () { setTimeout(next, 600); });
    })();
  }

  /* ---------- التعبئة ---------- */
  var ok = { title: false, price: false, description: false };
  var started = Date.now(), notified = false, photoOffered = false, noData = false, finished = false;
  var timer = setInterval(function () {
    var age = Date.now() - started;
    if (age > 120000) { clearInterval(timer); return; }
    if (!/\/marketplace\/(create|selling|you)/.test(location.pathname)) return;
    var d = load();
    if (!d) {
      // لا تُعرض رسالة «لم تصل البيانات» إذا اكتملت التعبئة سابقًا أو أُغلق الشريط
      if (!noData && !finished && age > 8000) { noData = true; say("لم تصل بيانات المنتج. ارجع للوحة التحكم واضغط «نشر» مرة أخرى.", []); }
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
      if (hasImgs) { say("تمت تعبئة الحقول ✅ لإضافة الصور احفظها ثم أضفها يدويًا، واختر الفئة وانشر.", [["💾 حفظ الصور في الهاتف", saveImages]]); hideLater(40000); }
      else { say("تمت تعبئة الحقول ✅ أضف الصورة ثم انشر."); hideLater(10000); finished = true; clearAll(); }
    }
  }, 800);
})();
