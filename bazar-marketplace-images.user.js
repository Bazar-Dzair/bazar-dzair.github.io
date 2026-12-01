// ==UserScript==
// @name         Bazar Dzair - تحميل الصور (مساعد)
// @namespace    bazar-dzair
// @version      2.0
// @description  يحمّل صور المنتج ويسلّمها لسكربت تعبئة Marketplace
// @match        https://*.facebook.com/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      res.cloudinary.com
// @connect      *
// ==/UserScript==
(function () {
  "use strict";
  var KEY = "bdmp_data", IMG = "bdmp_imgs", handled = 0, busy = false, started = Date.now();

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
  function toDataUrl(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(new Error("read")); };
      fr.readAsDataURL(blob);
    });
  }
  function resize(u, w) { return u.replace(/w_\d+/, "w_" + w); }

  // يحفظ النتيجة؛ عند امتلاء التخزين يقلّل عدد الصور تدريجيًا
  function store(t, files) {
    var n = files.length;
    while (n > 0) {
      try { localStorage.setItem(IMG, JSON.stringify({ t: t, files: files.slice(0, n) })); return true; }
      catch (e) { n = Math.floor(n / 2); }
    }
    return false;
  }

  function run(o) {
    busy = true;
    var urls = o.d.images.slice(0, 6).map(function (u) { return resize(u, 1000); });
    var files = [];
    urls.reduce(function (chain, u, i) {
      return chain.then(function () {
        return gmBlob(u).then(toDataUrl).then(function (data) {
          files.push({ name: "bazar-" + (i + 1) + ".jpg", type: "image/jpeg", data: data });
        }).catch(function (e) { if (i === 0) throw e; });
      });
    }, Promise.resolve()).then(function () {
      if (!files.length || !store(o.t, files)) throw new Error("storage");
    }).catch(function (e) {
      try { localStorage.setItem(IMG, JSON.stringify({ t: o.t, error: (e && e.message) || "error" })); } catch (x) {}
    }).then(function () { busy = false; });
  }

  var timer = setInterval(function () {
    if (Date.now() - started > 150000) { clearInterval(timer); return; }
    if (busy) return;
    var o;
    try { o = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return; }
    if (!o || !o.d || !o.d.images || !o.d.images.length || handled === o.t) return;
    handled = o.t;
    run(o);
  }, 500);
})();
