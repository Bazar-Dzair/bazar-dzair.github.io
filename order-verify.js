/* تحقق الزبون من طلبه بكود WhatsApp (4 أرقام). يعتمد على /verify-order و /resend-code في الـ Worker.
   الاستعمال: await BazarOrderVerify.run({ key, phone })  → "verified" | "skipped"
   الطلب محفوظ أصلًا قبل ظهور النافذة؛ تخطّيها لا يلغيه، فقط يبقى "بحاجة اتصال". */
(function () {
  var WORKER = "https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev";
  var T = {
    ar: {
      title: "أكّد طلبك", sub: "بعثنا لك كود من 4 أرقام على WhatsApp للرقم ", confirm: "تأكيد", resend: "إعادة إرسال الكود",
      resendIn: "إعادة الإرسال بعد ", s: " ث", skip: "لاحقًا", ok: "شكرًا! تم تأكيد طلبك ✅",
      wrong: "الكود غير صحيح. المحاولات المتبقية: ", expired: "انتهت صلاحية الكود، اطلب كودًا جديدًا.",
      many: "تجاوزت عدد المحاولات. سنتصل بك لتأكيد الطلب.", sendFail: "تعذّر إرسال الكود الآن.",
      net: "تعذّر الاتصال، حاول مرة أخرى.", sent: "تم إرسال كود جديد."
    },
    fr: {
      title: "Confirmez votre commande", sub: "Nous avons envoyé un code à 4 chiffres sur WhatsApp au ", confirm: "Confirmer", resend: "Renvoyer le code",
      resendIn: "Renvoyer dans ", s: " s", skip: "Plus tard", ok: "Merci ! Votre commande est confirmée ✅",
      wrong: "Code incorrect. Tentatives restantes : ", expired: "Code expiré, demandez-en un nouveau.",
      many: "Trop de tentatives. Nous vous appellerons pour confirmer.", sendFail: "Impossible d'envoyer le code pour le moment.",
      net: "Connexion impossible, réessayez.", sent: "Nouveau code envoyé."
    }
  };
  function lang() {
    try { if (window.BazarI18n && BazarI18n.getLang) return BazarI18n.getLang() === "fr" ? "fr" : "ar"; } catch (e) {}
    try { return localStorage.getItem("bazarLang") === "fr" ? "fr" : "ar"; } catch (e) {}
    return "ar";
  }
  function post(path, body) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 12000);
    return fetch(WORKER + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); })
      .finally(function () { clearTimeout(t); });
  }
  function css() {
    if (document.getElementById("bov-css")) return;
    var s = document.createElement("style"); s.id = "bov-css";
    s.textContent =
      "#bov{position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit}" +
      "#bov .bov-box{background:#fff;border-radius:18px;max-width:380px;width:100%;padding:24px 20px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25)}" +
      "#bov h3{margin:0 0 8px;font-size:20px;color:#0f172a}#bov p{margin:0 0 16px;color:#475569;font-size:14px;line-height:1.7}" +
      "#bov .bov-ph{direction:ltr;unicode-bidi:embed;font-weight:700;color:#0f172a}" +
      "#bov .bov-in{display:flex;gap:10px;justify-content:center;direction:ltr;margin-bottom:12px}" +
      "#bov .bov-in input{width:52px;height:60px;font-size:28px;text-align:center;border:2px solid #cbd5e1;border-radius:12px;outline:none;font-weight:800}" +
      "#bov .bov-in input:focus{border-color:#0f172a}" +
      "#bov .bov-msg{min-height:20px;font-size:13px;margin-bottom:10px;color:#b91c1c}#bov .bov-msg.ok{color:#15803d}" +
      "#bov button{font:inherit;cursor:pointer;border:0;border-radius:12px;padding:12px 16px;font-weight:800}" +
      "#bov .bov-go{width:100%;background:#0f172a;color:#fff;margin-bottom:8px}#bov .bov-go:disabled{opacity:.5}" +
      "#bov .bov-sec{background:none;color:#475569;font-weight:700;padding:8px}#bov .bov-sec:disabled{opacity:.5;cursor:default}";
    document.head.appendChild(s);
  }
  function run(opts) {
    return new Promise(function (resolve) {
      css();
      var L = T[lang()], key = opts.key, phone = String(opts.phone || ""), left = 60, timer = null, busy = false;
      var ov = document.createElement("div"); ov.id = "bov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
      ov.innerHTML = '<div class="bov-box"><h3></h3><p></p><div class="bov-in"></div><div class="bov-msg" aria-live="polite"></div>' +
        '<button class="bov-go" type="button"></button><button class="bov-sec bov-rs" type="button"></button><button class="bov-sec bov-sk" type="button"></button></div>';
      var q = function (s) { return ov.querySelector(s); };
      q("h3").textContent = L.title;
      var p = q("p"); p.appendChild(document.createTextNode(L.sub));
      var ph = document.createElement("span"); ph.className = "bov-ph"; ph.textContent = phone; p.appendChild(ph);
      var wrap = q(".bov-in"), ins = [];
      for (var i = 0; i < 4; i++) {
        var el = document.createElement("input"); el.type = "text"; el.inputMode = "numeric"; el.maxLength = 1; el.autocomplete = i === 0 ? "one-time-code" : "off";
        el.setAttribute("aria-label", "digit " + (i + 1)); wrap.appendChild(el); ins.push(el);
      }
      var msg = q(".bov-msg"), go = q(".bov-go"), rs = q(".bov-rs"), sk = q(".bov-sk");
      go.textContent = L.confirm; sk.textContent = L.skip;
      function say(t, ok) { msg.textContent = t; msg.className = "bov-msg" + (ok ? " ok" : ""); }
      function val() { return ins.map(function (x) { return x.value; }).join(""); }
      function tick() {
        if (left > 0) { rs.disabled = true; rs.textContent = L.resendIn + left + L.s; left--; timer = setTimeout(tick, 1000); }
        else { rs.disabled = false; rs.textContent = L.resend; }
      }
      function close(r) { clearTimeout(timer); document.removeEventListener("keydown", onKey); ov.remove(); resolve(r); }
      function onKey(e) { if (e.key === "Escape") close("skipped"); }
      ins.forEach(function (el, i) {
        el.addEventListener("input", function () {
          el.value = el.value.replace(/\D/g, "").slice(-1);
          if (el.value && ins[i + 1]) ins[i + 1].focus();
          if (val().length === 4) submit();
        });
        el.addEventListener("keydown", function (e) { if (e.key === "Backspace" && !el.value && ins[i - 1]) ins[i - 1].focus(); });
        el.addEventListener("paste", function (e) {
          var d = ((e.clipboardData || window.clipboardData).getData("text") || "").replace(/\D/g, "").slice(0, 4);
          if (!d) return; e.preventDefault();
          for (var k = 0; k < 4; k++) ins[k].value = d[k] || "";
          if (d.length === 4) submit(); else ins[d.length].focus();
        });
      });
      function submit() {
        var code = val(); if (busy || code.length !== 4) return;
        busy = true; go.disabled = true; say("");
        post("/verify-order", { key: key, code: code }).then(function (r) {
          if (r.ok) { say(L.ok, true); setTimeout(function () { close("verified"); }, 1200); return; }
          if (r.code === "wrong_code") say(L.wrong + (r.attemptsLeft == null ? "" : r.attemptsLeft));
          else if (r.code === "expired") say(L.expired);
          else if (r.code === "too_many_attempts") { say(L.many); setTimeout(function () { close("skipped"); }, 2500); return; }
          else say(L.net);
          ins.forEach(function (x) { x.value = ""; }); ins[0].focus();
        }).catch(function () { say(L.net); }).then(function () { busy = false; go.disabled = false; });
      }
      go.addEventListener("click", submit);
      sk.addEventListener("click", function () { close("skipped"); });
      rs.addEventListener("click", function () {
        rs.disabled = true;
        post("/resend-code", { key: key }).then(function (r) {
          if (r.ok) { say(L.sent, true); left = r.retryAfterSec || 60; }
          else if (r.code === "cooldown") { left = r.retryAfterSec || 30; }
          else if (r.code === "too_many_sends") { say(L.many); rs.style.display = "none"; return; }
          else say(L.sendFail);
          tick();
        }).catch(function () { say(L.net); left = 10; tick(); });
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(ov); tick(); ins[0].focus();
    });
  }
  window.BazarOrderVerify = { run: run };
})();
