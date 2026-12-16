(function () {
  if (window.__bazarAddonsLoaded) return;
  window.__bazarAddonsLoaded = true;

  var BASE = "https://firestore.googleapis.com/v1/projects/bazar-dzair-33816/databases/(default)/documents/";

  function val(v) {
    if (!v) return null;
    if (v.stringValue !== undefined) return v.stringValue;
    if (v.booleanValue !== undefined) return v.booleanValue;
    if (v.integerValue !== undefined) return Number(v.integerValue);
    if (v.doubleValue !== undefined) return Number(v.doubleValue);
    if (v.arrayValue) return (v.arrayValue.values || []).map(val);
    if (v.mapValue) return mapData(v.mapValue); // الحقول المتداخلة (metaPixel وغيرها) داخل mapValue.fields
    return null;
  }
  function mapData(doc) {
    var out = {};
    var f = (doc && doc.fields) || {};
    Object.keys(f).forEach(function (k) { out[k] = val(f[k]); });
    return out;
  }
  function node() { return document.head; }

  function external(id, src, opt) {
    if (document.getElementById(id)) return false;
    var s = document.createElement("script");
    s.id = id;
    s.src = src;
    s.async = true;
    if (opt && opt.defer) s.defer = true;
    node().appendChild(s);
    return true;
  }
  function inline(id, code) {
    if (document.getElementById(id)) return;
    var s = document.createElement("script");
    s.id = id;
    s.text = code;
    node().appendChild(s);
  }

  var cfg = {};
  var installing = false;

  // طابور الأحداث: نؤجّل تحميل أكواد التتبع الخارجية حتى تظهر الصفحة، وأي حدث يُطلق قبل ذلك
  // (ViewContent، FormStart...) يُحفظ هنا ثم يُعاد تشغيله بعد التحميل بدل أن يضيع.
  var evQueue = [];
  if (!window.bazarTrackEvent) {
    var stub = function (name, data) { if (evQueue.length < 50) evQueue.push([name, data]); };
    stub.__q = true;
    window.bazarTrackEvent = stub;
  }

  function initGoogleAnalytics(a) {
    var c = a.googleAnalytics || {};
    if (!(c.enabled === true)) return;
    var gid = (typeof c.id === "string" ? c.id.trim() : "");
    if (!/^(G|T|GT|AW)-[A-Za-z0-9-]{6,}$/.test(gid)) return;
    var s = document.createElement("script");
    s.id = "bazar_ga_script";
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(gid);
    node().appendChild(s);
    inline("bazar_ga_cfg", [
      "window.dataLayer=window.dataLayer||[];",
      "function gtag(){dataLayer.push(arguments);}",
      "gtag('js',new Date());",
      "gtag('config','" + gid.replace(/"/g, "") + "',{'send_page_view':true});"
    ].join(""));

  }

  function initGoogleTagManager(a) {
    var gtm = a.googleTagManager || {};
    if (!(gtm.enabled === true)) return;
    var id = (typeof gtm.id === "string") ? gtm.id.trim() : "";
    if (!/^GTM-[A-Za-z0-9]+$/.test(id)) return;
    if (document.getElementById("bazar_gtm_js")) return;

    inline("bazar_gtm_script", [
      "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});",
      "var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';",
      "j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);",
      "})(window,document,'script','dataLayer','" + id.replace(/"/g, "") + "');"
    ].join(""));

    if (document.body) {
      var nos = document.createElement("noscript");
      nos.id = "bazar_gtm_noscript";
      nos.innerHTML = '<iframe src="https://www.googletagmanager.com/ns.html?id=' + id + '" height="0" width="0" style="display:none;visibility:hidden"></iframe>';
      document.body.insertBefore(nos, document.body.firstChild);
    } else {
      window.addEventListener("DOMContentLoaded", function () {
        var nos = document.createElement("noscript");
        nos.id = "bazar_gtm_noscript";
        nos.innerHTML = '<iframe src="https://www.googletagmanager.com/ns.html?id=' + id + '" height="0" width="0" style="display:none;visibility:hidden"></iframe>';
        document.body.insertBefore(nos, document.body.firstChild);
      });
    }

  }

  function initMetaPixel(a) {
    var mp = a.metaPixel || {};
    if (!(mp.enabled === true)) return;
    var id = (typeof mp.id === "string") ? mp.id.trim() : "";
    if (!/^[0-9]{8,20}$/.test(id)) return;
    if (document.getElementById("bazar_meta_cfg")) return;
    inline("bazar_meta_cfg", [
      "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments);};",
      "if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;",
      "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s);}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');",
      "fbq('init','" + id + "');fbq('track','PageView');"
    ].join(""));

  }

  function initTikTokPixel(a) {
    var tk = a.tiktokPixel || {};
    if (!(tk.enabled === true)) return;
    var id = (typeof tk.id === "string") ? tk.id.trim() : "";
    if (!/^[A-Za-z0-9]{9,25}$/.test(id)) return;
    if (document.getElementById("bazar_tt_base")) return;
    inline("bazar_tt_base", [
      "!function (w, d, t) { w.TiktokAnalyticsObject=t; var ttq=w[t]=w[t]||[];",
      "ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie','holdConsent','revokeConsent','grantConsent'];",
      "ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};",
      "for(var i=0;i<ttq.methods.length;i++){ttq.setAndDefer(ttq,ttq.methods[i]);}",
      "ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++){ttq.setAndDefer(e,ttq.methods[n]);}return e};",
      "ttq.load=function(e,n){var i='https://analytics.tiktok.com/i18n/pixel/events.js',o=n&&n.partner;ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};",
      "var p1=d.createElement('script');p1.type='text/javascript';p1.async=!0;p1.src=i+'?sdkid='+e+'&lib='+t;var s=d.getElementsByTagName('script')[0];s.parentNode.insertBefore(p1,s);};",
      "}(window, document, 'ttq');"
    ].join(""));
    inline("bazar_tt_init", [
      "ttq.load('" + id.replace(/'/g, "") + "');ttq.page();"
    ].join(""));

  }

  function initGoogleSearchConsole(a) {
    var sc = a.searchConsole || {};
    if (!(sc.enabled === true)) return;
    var code = (typeof sc.id === "string") ? sc.id.trim() : "";
    if (!code) return;
    var existing = false;
    var metas = (document.querySelectorAll('meta[name="google-site-verification"]') || []);
    for (var i = 0; i < metas.length; i++) {
      if (metas[i].content === code) { existing = true; break; }
    }
    if (!existing) {
      var m = document.createElement("meta");
      m.name = "google-site-verification";
      m.content = code;
      m.setAttribute("data-bazar-gsc", "1");
      var headEl = document.head;
      if (headEl && headEl.firstChild) headEl.insertBefore(m, headEl.firstChild);
      else if (headEl) headEl.appendChild(m);
    }

  }

  function installEvents() {
    if (window.bazarTrackEvent && !window.bazarTrackEvent.__q) return;
    window.bazarTrackEvent = function (eventName, data) {
      data = data || {};
      function on(x) { return !!(x && x.enabled === true); }
      function rid(x) { return typeof x === "string" ? x.trim() : ""; }
      var C = window.__bazarAddons || {};
      try {

        if (on(C.metaPixel) && /^[0-9]{8,20}$/.test(rid(C.metaPixel.id)) && window.fbq) {
          var mpd = {};
          if (eventName === "ViewContent") {
            mpd = { content_name: data.content_name, content_category: data.category || "", value: Number(data.price || 0) || undefined, currency: "DZD", content_ids: data.id ? [data.id] : undefined };
          } else if (eventName === "AddToCart") {
            mpd = { content_name: data.content_name || "", content_category: data.category || "", value: Number(data.price || 0) || undefined, currency: "DZD", content_ids: data.id ? [data.id] : undefined };
          } else if (eventName === "InitiateCheckout" || eventName === "Purchase") {
            mpd = { content_name: data.content_name || "", value: Number(data.total || data.price || 0) || undefined, currency: "DZD" };
          }
          try { fbq("track", eventName, mpd); } catch (e) {}
        }

        if (on(C.tiktokPixel) && rid(C.tiktokPixel.id) && window.ttq) {
          var evName = null;
          if (eventName === "PageView") evName = "page";
          else if (eventName === "ViewContent") evName = "view_content";
          else if (eventName === "AddToCart") evName = "add_to_cart";
          else if (eventName === "InitiateCheckout") evName = "initiate_checkout";
          else if (eventName === "Purchase") evName = "complete_payment";
          if (evName) {
            try { ttq.track(evName, { contents: [{ id: data.id || "", quantity: Number(data.qty || 1), price: Number(data.price || 0) }], value: Number(data.total || data.price || 0) || undefined, currency: "DZD" }); } catch (e) {}
          }
        }
        // Google Analytics 4: نُمرّر نفس الأحداث بأسماء GA4 الموصى بها (مسار الشراء)، وحدث form_start مخصّص.
        // لا يعمل إلا إن كان gtag محمّلًا (أي أن Google Analytics مفعّل من لوحة التحكم).
        if (typeof window.gtag === "function") {
          var gaMap = { ViewContent: "view_item", AddToCart: "add_to_cart", InitiateCheckout: "begin_checkout", Purchase: "purchase", FormStart: "form_start" };
          var gaName = gaMap[eventName];
          if (gaName) {
            try {
              var gv = Number(data.total || data.price || 0) || undefined;
              var gp = { currency: "DZD" };
              if (gv !== undefined) gp.value = gv;
              if (data.content_name) gp.item_name = String(data.content_name).slice(0, 100);
              if (data.id) gp.item_id = String(data.id).slice(0, 100);
              if (data.category) gp.item_category = String(data.category).slice(0, 100);
              window.gtag("event", gaName, gp);
            } catch (e) {}
          }
        }
      } catch (e) {  }
    };
    var pending = evQueue.splice(0);
    for (var qi = 0; qi < pending.length; qi++) {
      try { window.bazarTrackEvent(pending[qi][0], pending[qi][1]); } catch (e) {}
    }
  }

  function initYandexMetrica(a) {
    var ym = a.yandexMetrica || {};
    if (!(ym.enabled === true)) return;
    var id = (typeof ym.id === "string") ? ym.id.trim() : "";
    if (!/^[0-9]{5,12}$/.test(id)) return;
    if (document.getElementById("bazar_ym_base")) return;
    inline("bazar_ym_base", [
      "(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})(window,document,'script','https://mc.yandex.ru/metrika/tag.js','ym');",
      "ym(" + id + ",'init',{clickmap:true,trackLinks:true,accurateTrackBounce:true});"
    ].join(""));
  }

  function install() {
    if (installing) return;
    installing = true;
    try {
      initGoogleAnalytics(cfg);
    } catch (e) { console.warn("[bazar] GA:", e); }
    try { initGoogleTagManager(cfg); } catch (e) { console.warn("[baz] GTM:", e); }
    try { initMetaPixel(cfg); } catch (e) { console.warn("[baz] Meta Pixel:", e); }
    try { initTikTokPixel(cfg); } catch (e) { console.warn("[baz] TikTok Pixel:", e); }
    try { initYandexMetrica(cfg); } catch (e) { console.warn("[baz] Yandex Metrica:", e); }
    try { initGoogleSearchConsole(cfg); } catch (e) { console.warn("[baz] Search Console:", e); }
    window.__bazarAddons = cfg;
    installEvents();
  }

  function startLoad() {
    try {
      var req = new XMLHttpRequest();
      req.open("GET", BASE + "settings/addons", true);
      req.setRequestHeader("Accept", "application/json");
      req.onreadystatechange = function () {
        if (req.readyState === 4) {
          if (req.status === 200) {
            try { cfg = mapData(JSON.parse(req.responseText)); } catch (e) {}
          }
          install();
        }
      };
      req.timeout = 8000;
      req.ontimeout = function () { install(); };
      req.send();
    } catch (e) { install(); }
  }


  window.gscVerificationContent = function (code) {
    code = (code || "").trim();
    if (!code) return "";
    return "google-site-verification: " + code + "\n";
  };
  window.gscDownloadVerificationFile = function (code) {
    code = (code || "").trim();
    if (!code) { console.warn("[baz] GSC: لم يُدخل رمز تحقق"); return; }
    var fileName = "google" + code + ".html";
    var content = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Google verification</title></head><body><p>google-site-verification: " + code + "</p></body></html>";
    var blob = new Blob([content], { type: "text/html" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  };

  // لا نحمّل إعدادات التتبع ولا سكربتات Google/Meta/TikTok أثناء رسم الصفحة الأولى (تخفيف على شبكة 4G).
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    ["pointerdown", "touchstart", "keydown", "scroll"].forEach(function (t) { window.removeEventListener(t, boot, true); });
    startLoad();
  }
  ["pointerdown", "touchstart", "keydown", "scroll"].forEach(function (t) {
    window.addEventListener(t, boot, { capture: true, passive: true, once: true });
  });
  if (document.readyState === "complete") setTimeout(boot, 1000);
  else window.addEventListener("load", function () { setTimeout(boot, 1000); });
})();
