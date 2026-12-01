// ==UserScript==
// @name         Bazar Dzair - تعبئة Marketplace
// @namespace    bazar-dzair
// @version      4.1
// @description  يملأ الفئة والحالة والعلامة والعنوان والسعر (0) والموقع والوصف في Marketplace. الباقي يدويًا.
// @match        https://*.facebook.com/*
// @match        https://bazar-dzair.github.io/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        unsafeWindow
// @updateURL    https://bazar-dzair.github.io/bazar-marketplace-fill.user.js
// @downloadURL  https://bazar-dzair.github.io/bazar-marketplace-fill.user.js
// ==/UserScript==
(function () {
  "use strict";
  var VER = "4.1", KEY = "bdmp4_data";

  /* ===== القيم الثابتة (عدّلها هنا فقط عند الحاجة) ===== */
  var CFG = {
    category: "أدوات",
    condition: "جديد",
    price: "0",
    location: "باب الزوار",
    locationAliases: ["باب الزوار", "باب زوار", "باب الزوّار", "bab ezzouar", "bab ezouar", "bab-ezzouar"],
    locationSearchAlt: "Bab Ezzouar",
    brandFallback: "Bazar Dzair"
  };

  var W = (typeof unsafeWindow !== "undefined" && unsafeWindow) || window;

  /* ===== تخزين البيانات: GM (مشترك بين كل النطاقات) + localStorage احتياطًا ===== */
  var hasGM = typeof GM_getValue === "function" && typeof GM_setValue === "function";
  function store(d) {
    var s = JSON.stringify({ t: Date.now(), d: d });
    if (hasGM) { try { GM_setValue(KEY, s); } catch (e) {} }
    try { localStorage.setItem(KEY, s); } catch (e) {}
  }
  function wipe() {
    if (hasGM && typeof GM_deleteValue === "function") { try { GM_deleteValue(KEY); } catch (e) {} }
    try { localStorage.removeItem(KEY); } catch (e) {}
  }
  function read() {
    var raw = null;
    if (hasGM) { try { raw = GM_getValue(KEY, null); } catch (e) {} }
    if (!raw) { try { raw = localStorage.getItem(KEY); } catch (e) {} }
    if (!raw || typeof raw !== "string") return null;
    try {
      var o = JSON.parse(raw);
      if (!o || !o.d || Date.now() - o.t > 15 * 60 * 1000) { wipe(); return null; }
      return o;
    } catch (e) { return null; }
  }
  // يقبل JSON مباشرة أو نصًا يبدأ بـ BDMP: (نسخ الحافظة من اللوحة)
  function ingest(text) {
    try {
      var s = String(text || "").trim().replace(/^BDMP:/i, "");
      if (!s) return false;
      var o = JSON.parse(s);
      if (!o || typeof o !== "object" || (!o.title && !o.description)) return false;
      store(o);
      return true;
    } catch (e) { return false; }
  }

  /* ===== على لوحة التحكم: علامة التثبيت + استلام البيانات ===== */
  if (location.hostname.indexOf("facebook.com") === -1) {
    var de = document.documentElement;
    var lastRaw = "";
    var mark = function () {
      try { document.documentElement.setAttribute("data-bdmp", VER); return true; } catch (e) { return false; }
    };
    if (!mark()) document.addEventListener("DOMContentLoaded", mark);
    // تستلم اللوحة البيانات بثلاث طرق متزامنة؛ الأولى تعمل فورًا قبل فتح فيسبوك
    var take = function (raw) {
      try {
        if (typeof raw !== "string" || !raw || raw === lastRaw) return;
        var o = JSON.parse(raw);
        if (!o || typeof o !== "object") return;
        lastRaw = raw;
        store(o);
        document.documentElement.setAttribute("data-bdmp-ack", String(Date.now()));
      } catch (e) {}
    };
    var pull = function () {
      try { take(document.documentElement.getAttribute("data-bdmp-payload")); } catch (e) {}
    };
    document.addEventListener("bdmp-data", function (e) { try { take(e && e.detail); } catch (x) {} }, true);
    window.addEventListener("message", function (e) {
      try {
        if (e.origin !== location.origin || !e.data) return;
        take(typeof e.data.bdmp3 === "string" ? e.data.bdmp3 : (typeof e.data.bdmp4 === "string" ? e.data.bdmp4 : ""));
      } catch (x) {}
    });
    try { new MutationObserver(pull).observe(de, { attributes: true, attributeFilter: ["data-bdmp-payload"] }); } catch (e) {}
    setInterval(pull, 500);
    return;
  }

  /* ===== على Facebook: الاستلام الاحتياطي من رابط الصفحة ===== */
  try {
    var m = (location.hash + "&" + location.search).match(/bdmp[234]=([^&]+)/);
    if (m) {
      var json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
      store(JSON.parse(json));
      history.replaceState(null, "", location.pathname + (location.search || "").replace(/[?&]bdmp[234]=[^&]*/g, ""));
    }
  } catch (e) {}

  /* ===== أدوات ===== */
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function visible(e) {
    if (!e || e.disabled) return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function digits(s) { return String(s || "").replace(/[^\d]/g, ""); }
  // تطبيع النص (عربي/لاتيني) للمقارنة
  function nz(s) {
    return String(s || "").toLowerCase()
      .replace(/[ً-ٰٟـ]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
      .replace(/\s+/g, " ").trim();
  }
  function ev(name, extra) {
    try {
      var C = name === "input" && W.InputEvent ? W.InputEvent : W.Event;
      return new C(name, extra);
    } catch (e) { return new Event(name, { bubbles: true }); }
  }
  function fire(el, names) {
    names.forEach(function (n) { el.dispatchEvent(ev(n, { bubbles: true })); });
  }
  // يضبط القيمة بالطريقة التي يلتقطها React
  function setNative(el, v) {
    var P = el.tagName === "TEXTAREA" ? W.HTMLTextAreaElement : el.tagName === "SELECT" ? W.HTMLSelectElement : W.HTMLInputElement;
    var d = Object.getOwnPropertyDescriptor(P.prototype, "value");
    try { el.focus({ preventScroll: true }); } catch (e) {}
    if (d && d.set) d.set.call(el, v); else el.value = v;
    fire(el, ["input", "change"]);
  }
  function tap(el) {
    try {
      ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach(function (n) {
        try { el.dispatchEvent(new W.MouseEvent(n, { bubbles: true, cancelable: true, view: W })); } catch (e) {}
      });
      el.click();
    } catch (e) {}
  }

  // نص العنوان الظاهر للحقل (بدون خيارات القوائم)
  function ownText(node) {
    var c = node.cloneNode(true);
    qa("select,option,textarea,script,style,input", c).forEach(function (x) { x.remove(); });
    return (c.textContent || "").replace(/\s+/g, " ").trim();
  }
  function labelOf(e) {
    var t = (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("placeholder") || "");
    var lab = e.closest("label");
    if (lab) t += " " + ownText(lab);
    if (e.id) { var f = document.querySelector('label[for="' + e.id + '"]'); if (f) t += " " + ownText(f); }
    var p = e.parentElement;
    for (var i = 0; i < 4 && p; i++, p = p.parentElement) {
      var tx = ownText(p);
      if (tx && tx.length < 70) { t += " " + tx; break; }
    }
    return nz(t);
  }
  var RE = {
    title: /ماذا تبيع|العنوان|\btitle\b|titre|what are you selling|quoi vendez/,
    price: /السعر|\bprice\b|prix|\(da\)/,
    brand: /العلامه التجاريه|العلامة التجارية|العلامه|\bbrand\b|marque/,
    description: /الوصف|description/,
    location: /الموقع|\blocation\b|emplacement|localisation/,
    category: /الفئه|الفئة|\bcategory\b|categorie|catégorie/,
    condition: /الحاله|الحالة|\bcondition\b|\betat\b|état/
  };
  function isTextInput(e) {
    return e.tagName === "TEXTAREA" || (e.tagName === "INPUT" && ["text", "number", "tel", "search", ""].indexOf(e.type || "") !== -1);
  }
  // يجد الحقل النصي الذي عنوانه يطابق النوع (ويستثني ما استُخدم لأنواع أخرى)
  function findText(kind, tag, allowReadonly) {
    var list = qa("input,textarea").filter(function (e) {
      return visible(e) && isTextInput(e) && (allowReadonly || !e.readOnly) && (!tag || e.tagName === tag);
    });
    return list.filter(function (e) { return RE[kind].test(labelOf(e)); })[0] || null;
  }
  function findSelect(kind) {
    return qa("select").filter(function (e) { return visible(e) && RE[kind].test(labelOf(e)); })[0] || null;
  }
  // عنوان صارم للقوائم المخصصة: لا يصعد لعناصر الأب الكبيرة حتى لا نخلط بين الحقول
  var EXCL = /التوفر|availab|disponib|الشحن|shipping|livraison|اخفاء|hide|التعليق|comment|الاصدقاء|friends/;
  function strictLabel(e) {
    var t = e.getAttribute("aria-label") || "";
    var ids = e.getAttribute("aria-labelledby");
    if (ids) ids.split(/\s+/).forEach(function (i) { var n = document.getElementById(i); if (n) t += " " + ownText(n); });
    var lab = e.closest("label");
    if (lab) t += " " + ownText(lab).slice(0, 60);
    var p = e, hops = 0;
    while (p && hops < 3) {
      var sib = p.previousElementSibling;
      if (sib) { var tx = ownText(sib); if (tx && tx.length < 40) { t += " " + tx; break; } }
      p = p.parentElement; hops++;
    }
    return nz(t);
  }
  function findCombo(kind) {
    return qa('[role="combobox"],[aria-haspopup="listbox"],[aria-haspopup="true"]').filter(function (e) {
      if (!visible(e) || e.tagName === "INPUT") return false;
      var l = strictLabel(e);
      return RE[kind].test(l) && !EXCL.test(l);
    })[0] || null;
  }
  // هل توجد نافذة/قائمة منبثقة مفتوحة لا نملكها (مثل التوفّر أو إضافة صور)؟
  function foreignDialog() {
    return qa('[role="dialog"],[role="listbox"],[aria-modal="true"]').some(function (d) {
      return visible(d) && !(bar && bar.contains(d));
    });
  }
  // نقرة محدودة: لا أكثر من مرتين لكل حقل، وليس أثناء وجود نافذة أخرى
  function safeTap(key, el) {
    st.tapN = st.tapN || {};
    if ((st.tapN[key] || 0) >= 2) return false;
    if (Date.now() - (st["tapT_" + key] || 0) < 2500) return false;
    if (foreignDialog()) return false;
    st.tapN[key] = (st.tapN[key] || 0) + 1;
    st["tapT_" + key] = Date.now();
    tap(el);
    return true;
  }

  /* ===== مطابقة الخيارات ===== */
  function isTarget(kind, text) {
    var t = nz(text);
    if (kind === "category") return t === "ادوات" || t === "tools" || t === "outils";
    if (kind === "condition") return t === "جديد" || t === "new" || t === "neuf";
    return false;
  }
  function hasLoc(text) {
    var t = nz(text);
    return CFG.locationAliases.some(function (a) { return t.indexOf(nz(a)) !== -1; });
  }
  function visibleOptions() {
    return qa('[role="option"],[role="listbox"] li,[role="menuitem"],[role="menuitemradio"]').filter(visible);
  }

  /* ===== الواجهة ===== */
  var bar = null, barMsg = null, hideT = null, dismissed = false;
  function ui() {
    if (bar && document.documentElement.contains(bar)) return bar;
    bar = document.createElement("div");
    bar.id = "bdmp-banner";
    bar.style.cssText = "position:fixed;z-index:2147483647;top:8px;left:50%;transform:translateX(-50%);width:92%;max-width:420px;background:#182536;color:#fff;padding:10px 12px;opacity:.97;border-radius:14px;font:14px/1.6 sans-serif;direction:rtl;box-shadow:0 8px 28px rgba(0,0,0,.35);pointer-events:auto";
    barMsg = document.createElement("div");
    barMsg.style.cssText = "padding-left:26px";
    var x = document.createElement("button");
    x.textContent = "✕";
    x.setAttribute("aria-label", "إغلاق");
    x.style.cssText = "position:absolute;left:8px;top:6px;background:none;border:0;color:#fff;font-size:16px;padding:4px 8px";
    x.onclick = function () { dismissed = true; bar.remove(); wipe(); };
    bar.appendChild(x); bar.appendChild(barMsg);
    (document.body || document.documentElement).appendChild(bar);
    return bar;
  }
  function say(text, hideMs) {
    if (dismissed) return;
    clearTimeout(hideT); ui(); barMsg.textContent = text;
    if (hideMs) hideT = setTimeout(function () { if (bar && bar.parentNode) bar.remove(); }, hideMs);
  }
  // صندوق اللصق اليدوي: يعمل حتى لو تعذّر نقل البيانات تلقائيًا (مثل فتح اللوحة من التطبيق)
  var pasteWrap = null;
  function showPaste() {
    ui();
    if (pasteWrap && pasteWrap.parentNode) return;
    pasteWrap = document.createElement("div");
    pasteWrap.style.cssText = "margin-top:8px";
    var ta = document.createElement("textarea");
    ta.setAttribute("placeholder", "الصق هنا بيانات المنتج (تُنسخ تلقائيًا عند الضغط على «نشر»)");
    ta.style.cssText = "width:100%;box-sizing:border-box;height:56px;border-radius:8px;border:0;padding:6px;font:13px sans-serif;direction:ltr;color:#000;background:#fff";
    var go = document.createElement("button");
    go.textContent = "📋 لصق من الحافظة وتعبئة";
    go.style.cssText = "margin-top:6px;width:100%;padding:8px;border:0;border-radius:8px;background:#1877f2;color:#fff;font:bold 14px sans-serif";
    var done = function () {
      if (ingest(ta.value)) {
        if (pasteWrap && pasteWrap.parentNode) pasteWrap.remove();
        if (st) { st.noDataShown = false; st.start = Date.now(); st.dataT = 0; }
        say("تم استلام البيانات، جارٍ التعبئة…");
      } else if (ta.value.trim()) {
        say("النص الملصوق غير صالح. ارجع للوحة التحكم واضغط «نشر» أو «نسخ للماركيت» ثم الصق مجددًا.");
      }
    };
    ta.addEventListener("input", done);
    ta.addEventListener("paste", function () { setTimeout(done, 50); });
    go.onclick = function () {
      try {
        navigator.clipboard.readText().then(function (t) { ta.value = t || ""; done(); }, function () { ta.focus(); });
      } catch (e) { ta.focus(); }
    };
    pasteWrap.appendChild(ta); pasteWrap.appendChild(go);
    bar.appendChild(pasteWrap);
  }

  /* ===== التعبئة ===== */
  var LABELS = {
    category: "الفئة", condition: "الحالة", brand: "العلامة التجارية", title: "العنوان",
    price: "السعر", location: "الموقع", description: "الوصف"
  };
  var ORDER = ["category", "condition", "brand", "title", "price", "location", "description"];
  var st = null; // حالة الزيارة الحالية لصفحة إنشاء الإعلان

  function newState() {
    return { start: Date.now(), done: {}, tries: {}, finished: false, noDataShown: false, dataT: 0, locTapAt: 0, locAltUsed: false, locTypedAt: 0 };
  }

  // حقول نصية بسيطة: عنوان/علامة/سعر/وصف
  function fillText(kind, want) {
    var el = findText(kind, kind === "description" ? "TEXTAREA" : null);
    if (!el && kind === "description") {
      // احتياط: أول textarea ظاهر
      el = qa("textarea").filter(function (e) { return visible(e) && !e.readOnly; })[0] || null;
    }
    if (!el) return;
    var cur = kind === "price" ? digits(el.value) : el.value.replace(/\s+/g, " ").trim();
    var w = kind === "price" ? digits(want) : String(want).replace(/\s+/g, " ").trim();
    if (cur === w) { st.done[kind] = true; return; }
    if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.done[kind] = false; st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }
    setNative(el, String(want));
  }

  // قوائم (select أصلي أو قائمة مخصصة)
  function fillChoice(kind) {
    var sel = findSelect(kind);
    if (sel) {
      var opts = Array.prototype.slice.call(sel.options);
      var cur = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
      if (cur && isTarget(kind, cur.textContent)) { st.done[kind] = true; return; }
      var hit = opts.filter(function (o) { return isTarget(kind, o.textContent); })[0];
      if (!hit) return; // الخيارات لم تُحمَّل بعد
      if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }
      setNative(sel, hit.value);
      return;
    }
    var combo = findCombo(kind);
    if (combo) {
      if (isTarget(kind, combo.textContent)) { st.done[kind] = true; return; }
      var o = visibleOptions().filter(function (x) { return isTarget(kind, x.textContent); })[0];
      if (o) {
        if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }
        tap(o);
        return;
      }
      safeTap("c_" + kind, combo);
      return;
    }
    // حقل نصي يشبه القائمة (للقراءة فقط)، الفئة/الحالة تُعرض كقيمة جاهزة
    var ro = findText(kind, null, true);
    if (ro && isTarget(kind, ro.value)) st.done[kind] = true;
  }

  // الموقع: حقل اقتراحات
  function fillLocation() {
    var el = findText("location", null, true);
    var combo = el ? null : findCombo("location");
    var ctl = el || combo;
    if (!ctl) return;
    var curTxt = el ? el.value : combo.textContent;
    if (hasLoc(curTxt)) { st.done.location = true; return; }

    // 1) اضغط على اقتراح مطابق إن ظهر
    var o = visibleOptions().filter(function (x) { return hasLoc(x.textContent); })[0];
    if (o) {
      if ((st.tries.locClick = (st.tries.locClick || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp.location = true; return; }
      tap(o);
      return;
    }
    // 2) اكتب اسم المكان في حقل البحث
    var box = null;
    if (el && !el.readOnly) box = el;
    else {
      box = qa('[role="dialog"] input,[role="search"] input,input[type="search"]').filter(function (x) {
        return visible(x) && !x.readOnly && x !== el;
      })[0] || null;
      if (!box) safeTap("loc", ctl);
    }
    if (!box) return;
    var want = st.locAltUsed ? CFG.locationSearchAlt : CFG.location;
    if (nz(box.value) !== nz(want)) {
      if ((st.tries.locType = (st.tries.locType || 0) + 1) > 8) { st.gaveUp = st.gaveUp || {}; st.gaveUp.location = true; return; }
      st.locTypedAt = Date.now();
      setNative(box, want);
    } else if (!st.locAltUsed && Date.now() - st.locTypedAt > 6000) {
      st.locAltUsed = true; // لم تظهر اقتراحات بالعربية: جرّب الاسم اللاتيني مرة واحدة
    }
  }

  function summarize(timeout) {
    var ok = [], bad = [];
    ORDER.forEach(function (k) { (st.done[k] ? ok : bad).push(LABELS[k]); });
    if (!bad.length) {
      say("تمت تعبئة: " + ok.join("، ") + " ✅ اختر الباقي يدويًا (الصور...) ثم انشر.", 14000);
    } else {
      say("تمت تعبئة: " + (ok.join("، ") || "—") + ". تعذّرت: " + bad.join("، ") + " — أكملها يدويًا.", 20000);
    }
    st.finished = true;
    wipe();
  }

  // أي لمسة حقيقية من المستخدم بعد بدء التعبئة توقف السكربت فورًا حتى لا يعرقل رفع الصور
  var userTook = false;
  ["touchstart", "pointerdown", "keydown"].forEach(function (n) {
    document.addEventListener(n, function (e) {
      if (e && e.isTrusted && st && st.dataT && Date.now() - st.dataT > 1500) userTook = true;
    }, true);
  });
  var lastStamp = 0;

  function tick() {
    var onForm = /\/marketplace\/(create|selling|you)/.test(location.pathname);
    if (!onForm) return;
    var o = read();
    // بيانات جديدة بعد انتهاء عملية سابقة = عملية جديدة
    if (o && st && st.finished && o.t !== lastStamp) { st = null; userTook = false; }
    if (!st) st = newState();
    if (st.finished) return;
    var age = Date.now() - st.start;
    if (age > 100000) { st.finished = true; wipe(); return; }

    if (!o) {
      if (!st.noDataShown && age > 4000) {
        st.noDataShown = true;
        say("لم تصل بيانات المنتج تلقائيًا. الصقها هنا (تم نسخها عند الضغط على «نشر»)، أو ارجع للوحة التحكم واضغط «نشر» مجددًا.");
        showPaste();
      }
      return;
    }
    if (st.noDataShown) { st.noDataShown = false; if (pasteWrap && pasteWrap.parentNode) pasteWrap.remove(); say("تم استلام البيانات، جارٍ التعبئة…"); }
    var d = o.d;
    if (!st.dataT) st.dataT = Date.now();
    lastStamp = o.t;

    if (userTook) { summarize(true); return; }

    var since = Date.now() - st.dataT;
    var brand = String(d.brand || "").trim() || CFG.brandFallback;
    var jobs = {
      category: function () { fillChoice("category"); },
      condition: function () { fillChoice("condition"); },
      brand: function () { fillText("brand", brand); },
      title: function () { fillText("title", String(d.title || "")); },
      price: function () { fillText("price", digits(d.price) || CFG.price); },
      location: function () { fillLocation(); },
      description: function () { fillText("description", String(d.description || "")); }
    };
    ORDER.forEach(function (k) {
      if (st.done[k] || (st.gaveUp && st.gaveUp[k])) return;
      try { jobs[k](); } catch (e) {}
    });
    // حقول قد لا توجد في هذه الصفحة: نتوقف عنها بعد 10 ثوانٍ، والموقع بعد 25
    st.gaveUp = st.gaveUp || {};
    if (since > 10000) ["category", "condition", "brand"].forEach(function (k) { if (!st.done[k]) st.gaveUp[k] = true; });
    if (since > 25000 && !st.done.location) st.gaveUp.location = true;

    var all = ORDER.every(function (k) { return st.done[k]; });
    var settled = ORDER.every(function (k) { return st.done[k] || st.gaveUp[k]; });
    if (all || settled || since > 40000) {
      try { document.activeElement && document.activeElement.blur(); } catch (e) {}
      summarize(!all);
    }
  }

  setInterval(function () { try { tick(); } catch (e) {} }, 800);
})();
