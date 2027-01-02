let firebasePromise=null;
async function getFirebase(){
  if(!firebasePromise){
    firebasePromise=Promise.all([
      import("https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js")
    ]).then(([app,store])=>({...app,...store}));
  }
  return firebasePromise;
}
const firebaseConfig={apiKey:"AIzaSyBWdA_QIy_2gOBl-bP1S1tLaGIqaZjpar8",authDomain:"bazar-dzair-33816.firebaseapp.com",projectId:"bazar-dzair-33816",storageBucket:"bazar-dzair-33816.firebasestorage.app",messagingSenderId:"51073161969",appId:"1:51073161969:web:cb75a3224bdca11ea8e750"};
// 🔒 استثناء دائم لجهاز صاحب المتجر عبر رابط سرّي: فتح صفحة منتج مرة واحدة بإضافة
// ?bz_owner_key=k9m2xq7v إلى الرابط يضع علامة bazarIsAdmin بشكل دائم على هذا المتصفح، دون
// الحاجة لتسجيل الدخول إلى لوحة التحكم. نفس المنطق والمفتاح الموجودين في index.html.
(function(){
  try{
    const params=new URLSearchParams(location.search);
    if(params.get("bz_owner_key")==="k9m2xq7v"){
      localStorage.setItem("bazarIsAdmin","1");
      params.delete("bz_owner_key");
      const clean=location.pathname+(params.toString()?"?"+params.toString():"")+location.hash;
      history.replaceState(null,"",clean);
    }
  }catch(e){}
})();
// 👁️ تتبّع الزيارات اليومية: مستند واحد في Firestore لكل يوم (visits/YYYY-MM-DD) يحمل عدد الزيارات فقط.
// لا يُحتسب الأدمن نفسه (علامة bazarIsAdmin التي يضعها admin.html عند تسجيل الدخول، أو الرابط
// السرّي أعلاه)، ولا تُحتسب أكثر من زيارة واحدة لنفس المتصفح في نفس اليوم.
// 🔔 شارة تأكيد بصرية صغيرة (شعار المتجر + رسالة) تبان لـ4 ثواني فـ زاوية الصفحة بعد كل محاولة
// تتبّع (زيارة موقع أو مشاهدة منتج)، باش تعرف مباشرة وانت كتصفّح واش الزيارة اتحسبت فعلاً،
// أو تجاهلها النظام وعلاش (وضع الأدمن، أو مشاهدة مكررة لنفس اليوم). غير بصرية محليًا فالمتصفح،
// ماعندهاش علاقة ببيانات Firestore نفسها.
function showVisitBadge(status,kind){
  try{
    let el=document.getElementById("bazarVisitBadge");
    if(!el){
      el=document.createElement("div");
      el.id="bazarVisitBadge";
      el.style.cssText="position:fixed;bottom:16px;inset-inline-start:16px;z-index:99999;display:flex;align-items:center;gap:8px;color:#fff;padding:9px 14px;border-radius:999px;box-shadow:0 10px 25px -8px rgba(0,0,0,.45);font:600 12.5px/1.3 -apple-system,system-ui,sans-serif;opacity:0;transform:translateY(8px);transition:opacity .25s,transform .25s;pointer-events:none;direction:rtl;max-width:88vw";
      el.innerHTML='<img src="/logo.svg" alt="" style="width:18px;height:18px;border-radius:50%;flex:none;background:#fff"><span id="bazarVisitBadgeText"></span>';
      document.body.appendChild(el);
    }
    const labels={
      site:{counted:["✅ زيارة الموقع احتُسبت","#16733e"],duplicate:["↺ زيارة الموقع مُكررة اليوم (لا تُحتسب مرتين)","#4b5563"],admin:["🔒 وضع الأدمن — هذه الزيارة لا تُحتسب","#7c2d12"]},
      product:{counted:["✅ مشاهدة هذا المنتج احتُسبت","#16733e"],duplicate:["↺ مشاهدة هذا المنتج مُكررة اليوم (لا تُحتسب مرتين)","#4b5563"],admin:["🔒 وضع الأدمن — هذه المشاهدة لا تُحتسب","#7c2d12"]}
    };
    const [text,bg]=(labels[kind]||labels.site)[status]||labels.site.counted;
    el.style.background=bg;
    document.getElementById("bazarVisitBadgeText").textContent=text;
    requestAnimationFrame(()=>{el.style.opacity="1";el.style.transform="translateY(0)";});
    clearTimeout(el._hideTimer);
    el._hideTimer=setTimeout(()=>{el.style.opacity="0";el.style.transform="translateY(8px)";},4000);
  }catch(e){}
}
// 🤖 الروبوتات (Googlebot/Lighthouse/فحص الرابط...) تُنفّذ JavaScript بذاكرة فارغة فكانت تُحتسب زواراً جدداً في كل زحف؛ نتجاهلها.
function bazarIsBot(){try{var u=navigator.userAgent||"";return navigator.webdriver===true||/bot|crawl|spider|slurp|adsbot|mediapartners|inspectiontool|storebot|lighthouse|pagespeed|headlesschrome|facebookexternalhit|bingpreview|petalbot|yandex|baiduspider|semrush|ahrefs|gtmetrix|pingdom/i.test(u)}catch(e){return false}}
// 🧍 فحص اسم المتصفح وحده لا يكفي: فواحص الروابط (مثلاً بعد النشر في مجموعات فيسبوك) قد تفتح الصفحة
// بمتصفح يبدو عاديًا وبذاكرة فارغة، والتطبيقات قد تحمّلها مسبقًا قبل أن يراها أحد. لذلك لا نحتسب إلا بعد
// تفاعل حقيقي (لمس/فأرة/عجلة/لوحة مفاتيح) مع بقاء الصفحة ظاهرة 3 ثوانٍ على الأقل.
// حدث scroll مستثنى عمدًا لأن السكربتات تستطيع إطلاقه.
let bazarHumanPromise=null;
function bazarWhenHuman(){
  if(bazarHumanPromise)return bazarHumanPromise;
  bazarHumanPromise=new Promise(resolve=>{
    const events=["pointerdown","touchstart","mousemove","wheel","keydown"];
    let interacted=false,dwelled=false,timer=null;
    const done=()=>{
      if(!interacted||!dwelled||document.visibilityState!=="visible")return;
      events.forEach(n=>removeEventListener(n,onInput,true));
      document.removeEventListener("visibilitychange",onVisibility);
      resolve();
    };
    const onInput=e=>{if(e.isTrusted){interacted=true;done();}};
    const onVisibility=()=>{
      clearTimeout(timer);
      if(document.visibilityState==="visible"&&!dwelled)timer=setTimeout(()=>{dwelled=true;done();},3000);
      else done();
    };
    events.forEach(n=>addEventListener(n,onInput,{capture:true,passive:true}));
    document.addEventListener("visibilitychange",onVisibility);
    onVisibility();
  });
  return bazarHumanPromise;
}
async function trackSiteVisit(dbInst,doc,setDoc,increment,serverTimestamp){
  try{
    if(bazarIsBot())return;
    if(localStorage.getItem("bazarIsAdmin")==="1"){showVisitBadge("admin","site");return;}
    await bazarWhenHuman();
    const today=new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"});
    if(localStorage.getItem("bazarVisitDate")===today){showVisitBadge("duplicate","site");return;}
    await setDoc(doc(dbInst,"visits",today),{count:increment(1),updatedAt:serverTimestamp()},{merge:true});
    localStorage.setItem("bazarVisitDate",today);
    showVisitBadge("counted","site");
  }catch(e){console.warn("Visit tracking failed",e);}
}
// 🖱️ تتبّع مشاهدات المنتج: عند فتح زبون لصفحة منتج (أي "نقرة" عليه من المتجر) يُحتسب ذلك
// كمشاهدة في productViews/{firestoreId}، فيظهر مباشرة في لوحة التحكم أن شخصًا دخل على هذا
// المنتج. نفس منطق trackSiteVisit أعلاه بالضبط: لا يُحتسب الأدمن نفسه، ولا تُحتسب أكثر من
// مشاهدة واحدة لنفس المنتج من نفس المتصفح في نفس اليوم (حتى لا يتضخم العدد بمجرد إعادة تحميل الصفحة).
// 🌐 كشف مصدر الزيارة (من وين جا الزبون): يعتمد على document.referrer (متاح بفضل meta
// referrer="strict-origin-when-cross-origin" أعلاه اللي يسمح بمرور الـ origin عبر https) وعلى
// معرّفات النقر المعروفة (fbclid/ttclid/gclid) و utm_source اللي كيزيدها المعلنون فالرابط.
// نرجع مفتاح ثابت من مجموعة معروفة فقط (وليس أي نص حر) حتى يبقى متوافقًا مع firestore.rules
// (sources.<key> كـ dot-path) ولا يتضخم عدد الحقول بلا حدود.
function detectTrafficSource(){
  try{
    const qs=new URLSearchParams(location.search);
    const utm=(qs.get("utm_source")||"").toLowerCase();
    const ref=(document.referrer||"").toLowerCase();
    const has=(s)=>ref.includes(s)||utm.includes(s);
    if(qs.get("fbclid")||has("facebook.")||has("fb.com")||has("messenger.com")||has("l.facebook")||utm==="fb")return"facebook";
    if(has("instagram."))return"instagram";
    if(qs.get("ttclid")||has("tiktok."))return"tiktok";
    if(has("wa.me")||has("whatsapp."))return"whatsapp";
    if(qs.get("gclid")||has("google."))return"google";
    if(has("snapchat."))return"snapchat";
    if(has("t.co")||has("twitter.")||has("x.com"))return"twitter";
    if(!ref)return"direct";
    return"other";
  }catch(e){return"other";}
}
async function trackProductView(dbInst,doc,setDoc,updateDoc,increment,serverTimestamp,productId,productName){
  try{
    if(!productId)return;
    if(bazarIsBot())return;
    if(localStorage.getItem("bazarIsAdmin")==="1"){showVisitBadge("admin","product");return;}
    const src=detectTrafficSource(); // يُقرأ قبل الانتظار، ما دام الرابط الأصلي (fbclid/utm) كما هو
    await bazarWhenHuman();
    const today=new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"});
    const key="bazarProductViewDate_"+productId;
    if(localStorage.getItem(key)===today){showVisitBadge("duplicate","product");return;}
    const ref=doc(dbInst,"productViews",productId);
    const name=String(productName||"").slice(0,200);
    // ⚠️ ملاحظة مهمة: المفتاح المنقّط ("sources."+src) يخدم فقط مع updateDoc — هو الوحيد اللي
    // Firestore كيفهمو كـ"مسار" لحقل متداخل (sources.facebook داخل خريطة sources) بلا ما يمسح
    // بقية المصادر المخزّنة قبل. لو استُعمل نفس المفتاح المنقّط مع setDoc(...,{merge:true}) فسيُفهم
    // كاسم حقل حرفي فيه نقطة (غير مسموح به في firestore.rules) فتُرفض الكتابة بالكامل بصمت.
    // لهذا: نحاول أولاً updateDoc (للمستند الموجود مسبقًا)، وإن لم يكن المستند موجودًا بعد (أول
    // مشاهدة لهذا المنتج) نُنشئه بـ setDoc بكائن sources متداخل حقيقي (وليس مفتاحًا منقّطًا).
    try{
      await updateDoc(ref,{count:increment(1),updatedAt:serverTimestamp(),name,["sources."+src]:increment(1)});
    }catch(inner){
      await setDoc(ref,{count:1,updatedAt:serverTimestamp(),name,sources:{[src]:1}});
    }
    localStorage.setItem(key,today);
    showVisitBadge("counted","product");
  }catch(e){console.warn("Product view tracking failed",e);}
}
const legacyShippingPrices={"01":1000,"02":600,"03":800,"04":600,"05":600,"06":600,"07":800,"08":950,"09":450,"10":550,"11":1200,"12":650,"13":600,"14":600,"15":550,"16":300,"17":800,"18":600,"19":600,"20":650,"21":600,"22":600,"23":600,"24":650,"25":600,"26":550,"27":650,"28":650,"29":600,"30":800,"31":600,"32":900,"33":1200,"34":600,"35":450,"36":650,"37":1100,"38":600,"39":800,"40":650,"41":650,"42":450,"43":650,"44":550,"45":800,"46":600,"47":800,"48":600,"49":1100,"50":null,"51":800,"52":1000,"53":1200,"54":null,"55":800,"56":null,"57":850,"58":850};
// أسعار المكتب الاحتياطية لكل الولايات الـ58 (نفس الأرقام المُدخلة فعليًا في لوحة التحكم — أسعار التوصيل / المكتب).
// تُستخدم فقط كخط احتياطي إذا لم تُحمَّل بيانات Firestore بعد أو لم يُحدَّد سعر بعد لولاية معيّنة؛ بيانات settings/shipping (التي تُدار من لوحة التحكم) تبقى المصدر الأساسي دائمًا وتُستخدم أولاً إن وُجدت.
const legacyOfficeShippingPrices={"01":500,"02":350,"03":450,"04":350,"05":350,"06":350,"07":450,"08":500,"09":450,"10":350,"11":700,"12":350,"13":350,"14":350,"15":350,"16":300,"17":450,"18":350,"19":350,"20":350,"21":350,"22":350,"23":350,"24":400,"25":350,"26":300,"27":400,"28":400,"29":350,"30":450,"31":350,"32":500,"33":700,"34":350,"35":250,"36":400,"37":650,"38":350,"39":450,"40":400,"41":400,"42":250,"43":400,"44":300,"45":450,"46":350,"47":450,"48":350,"49":650,"50":"","51":450,"52":600,"53":700,"54":"","55":450,"56":"","57":500,"58":500};
const carrierLabels={sapex:"SAPEX (مجاني)",transport:"Transport خاص",yalidine:"Yalidine Express",guepex:"Guepex Delivery",kazi:"Kazi Tour",guepexkazi:"Guepex ou Kazi Tour",dhd:"DHD Express",noest:"Noest Express","48hr":"48HR Express"};
const carrierLogos={"sapex":"/sapex-logo.png","yalidine":"/yalidine-logo.png","guepex":"/guepex-logo.webp","kazi":"/kazi-tour-logo.png","dhd":"data:image/png;base64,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","noest":"data:image/png;base64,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","48hr":"data:image/png;base64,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"};
function carrierCodes(v){return String(v||"").split(",").map(s=>s.trim()).filter(Boolean);}
function carrierIntersect(a,b){const A=carrierCodes(a),B=carrierCodes(b);if(!A.length)return B;if(!B.length)return A;return A.filter(x=>B.includes(x));}
let shippingRatesData={};
async function loadShippingRatesData(db){
  try{
    const {doc,getDoc}=await getFirebase();
    const snap=await getDoc(doc(db,"settings","shipping"));
    if(snap.exists()){
      const d=snap.data();
      shippingRatesData=(d&&d.rates)||{};
    }
  }catch(e){shippingRatesData={};}
}
const urlParams=new URLSearchParams(location.search);
const queryId=urlParams.get("id");
// nf=1: مُضافة فقط من 404.html عندما يكون قد تأكد فعلاً أن /product/<slug>/ (أو /fr/...)
// غير موجودة كملف ثابت. تُستخدَم أدناه لتفادي إعادة فحص نفس الرابط، ولتسريع ظهور "المنتج
// غير موجود" لمنتج محذوف بدل انتظار مسح كامل لمجموعة المنتجات (انظر التعليقات أدناه).
const cameFrom404=urlParams.get("nf")==="1";
const isFrenchProductPath=/^\/fr\/product\//.test(location.pathname)||urlParams.get("lang")==="fr";
const pathMatch=location.pathname.match(/\/(?:fr\/)?product\/([^\/]+)\/?$/);
const id=pathMatch ? decodeURIComponent(pathMatch[1]) : queryId;
const box=document.getElementById("product");let product=null,quantity=1;
// ===== اختيار اللون/القياس (اختياري حسب المنتج): تُقرأ من p.colors/p.sizes/p.shoeSizes
// (نفس الحقول المحفوظة من admin.html) وتُفرض قبل إتمام الشراء إن وُجدت في المنتج. =====
let selectedColor=null,selectedSize=null,selectedShoeSize=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));

// ================= اللغة (عربي/فرنسي) =================
// نصوص خاصة بهذه الصفحة فقط (غير موجودة في قاموس i18n.js المشترك). أي نص مشترك
// مع باقي الموقع (placeholders، أزرار الولاية، رسائل التوصيل...) يُؤخذ من BazarI18n.t
// مباشرة حتى يبقى مصدر الترجمة موحّدًا. هذا الكائن مستقل تمامًا عن نظام الطلبات.
const PAGE_DICT={
  product_loading:{ar:"⏳ جاري تحميل المنتج...",fr:"⏳ Chargement du produit..."},
  checkout_head_title:{ar:"تأكيد الطلب — الدفع عند الاستلام",fr:"Confirmation de commande — Paiement à la livraison"},
  checkout_head_sub:{ar:"لا تدفع شيئًا الآن، فقط أكمل بياناتك وسنتصل بك لتأكيد الطلب",fr:"Ne payez rien maintenant, complétez simplement vos informations et nous vous contacterons pour confirmer la commande"},
  back_to_product:{ar:"رجوع",fr:"Retour"},
  summary_ship_pending:{ar:"حسب الولاية",fr:"Selon la wilaya"},
  checkout_qty_label:{ar:"الكمية",fr:"Quantité"},
  checkout_policy_link:{ar:"↩️ سياسة الإرجاع والتوصيل",fr:"↩️ Politique de retour et de livraison"},
  similar_title:{ar:"قد يعجبك أيضًا",fr:"Vous pourriez aussi aimer"},
  similar_sub:{ar:"منتجات من نفس الفئة",fr:"Produits de la même catégorie"},
  similar_view_all:{ar:"عرض الكل",fr:"Voir tout"},
  checkout_summary_title:{ar:"ملخص الطلب",fr:"Résumé de la commande"},
  summary_price_label:{ar:"سعر المنتج",fr:"Prix du produit"},
  summary_shipping_label:{ar:"تكلفة التوصيل",fr:"Frais de livraison"},
  checkout_trust_note:{ar:"💵 الدفع عند الاستلام — لا تدفع شيئًا الآن",fr:"💵 Paiement à la livraison — rien à payer maintenant"},
  sec_contact_info:{ar:"معلومات التواصل",fr:"Informations de contact"},
  sec_delivery_address:{ar:"عنوان التوصيل",fr:"Adresse de livraison"},
  ship_note_default_emoji:{ar:"🚚 اختر الولاية لمعرفة سعر التوصيل.",fr:"🚚 Choisissez la wilaya pour connaître le prix de livraison."},
  checkout_total_label:{ar:"💰 المجموع الكلي",fr:"💰 Total à payer"},
  gallery_prev:{ar:"الصورة السابقة",fr:"Image précédente"},
  gallery_next:{ar:"الصورة التالية",fr:"Image suivante"},
  and_total_prefix:{ar:" — المجموع: ",fr:" — Total : "},
  order_write_failed:{ar:"تعذر تسجيل الطلب",fr:"Échec de l'enregistrement de la commande"},
  order_write_failed_detail:{ar:"تعذر تسجيل الطلب بهذه المعطيات، تحقق من رقم الهاتف أو تواصل معنا",fr:"Échec de l'enregistrement avec ces informations, vérifiez le numéro de téléphone ou contactez-nous"},
  order_write_failed_generic:{ar:"تعذر تسجيل الطلب، تحقق من الاتصال وحاول مجددًا",fr:"Échec de l'enregistrement de la commande, vérifiez votre connexion et réessayez"},
  order_blocked:{ar:"تعذّر تسجيل الطلب. إن كنت زبونًا حقيقيًا تواصل معنا هاتفيًا لإتمام طلبك",fr:"Impossible d'enregistrer la commande. Si vous êtes un vrai client, contactez-nous par téléphone pour finaliser votre commande"},
  product_not_found_title:{ar:"المنتج غير موجود",fr:"Produit introuvable"},
  product_not_found_desc:{ar:"تأكد من اسم المنتج في الرابط.",fr:"Vérifiez le nom du produit dans le lien."},
  product_load_failed_title:{ar:"تعذر تحميل المنتج",fr:"Échec du chargement du produit"},
  product_load_failed_desc:{ar:"حاول تحديث الصفحة.",fr:"Veuillez actualiser la page."},
  db_connect_error:{ar:"تعذر الاتصال بالخادم، أعد تحميل الصفحة",fr:"Connexion au serveur impossible, veuillez actualiser la page"},
  add_to_cart_btn:{ar:"إضافة إلى السلة",fr:"Ajouter au panier"},
  added_to_cart_toast:{ar:"✅ تمت الإضافة إلى السلة",fr:"✅ Ajouté au panier"},
  reviews_word:{ar:"تقييم",fr:"avis"},
  out_of_5:{ar:"من 5",fr:"sur 5"},
  delivery_strip_text:{ar:"توصيل سريع لجميع الولايات",fr:"Livraison rapide dans toutes les wilayas"},
  trust_cod_card:{ar:"دفع عند الاستلام",fr:"Paiement à la livraison"},
  trust_return_note:{ar:"↩️ إرجاع خلال 48 ساعة عند وجود عيب أو اختلاف",fr:"↩️ Retour sous 48 h en cas de défaut ou de produit différent"},
  trust_return_link:{ar:"سياسة الإرجاع",fr:"Politique de retour"},
  trust_delivery_card:{ar:"توصيل سريع لجميع الولايات",fr:"Livraison rapide partout"},
  trust_original_card:{ar:"منتوج أصلي ومضمون",fr:"Produit original garanti"},
  trust_support_card:{ar:"خدمة ما بعد البيع",fr:"Service après-vente"},
  desc_tab_label:{ar:"الوصف",fr:"Description"},
  reviews_tab_label:{ar:"التقييمات",fr:"Avis"},
  view_all_reviews:{ar:"عرض جميع التقييمات",fr:"Voir tous les avis"},
  footer_quality_title:{ar:"جودة مضمونة",fr:"Qualité garantie"},
  footer_quality_sub:{ar:"منتجات أصلية ومختارة بعناية",fr:"Produits authentiques et sélectionnés avec soin"},
  footer_customers_title:{ar:"ثقة زبائننا أولويتنا",fr:"Votre confiance, notre priorité"},
  footer_customers_sub:{ar:"نلتزم بالمصداقية والوضوح في كل طلب",fr:"Sérieux et transparence à chaque commande"},
  footer_delivery_title:{ar:"توصيل سريع",fr:"Livraison rapide"},
  footer_delivery_sub:{ar:"إلى جميع ولايات الوطن",fr:"Vers toutes les wilayas du pays"},
  specs_title:{ar:"المواصفات",fr:"Spécifications"},
  specs_col_key:{ar:"الخاصية",fr:"Caractéristique"},
  specs_col_value:{ar:"التفاصيل",fr:"Détails"},
  why_title:{ar:"لماذا تختار هذا المنتج؟",fr:"Pourquoi choisir ce produit ?"},
  why_delivery_n:{ar:"توصيل إلى {n} ولاية",fr:"Livraison dans {n} wilayas"},
  why_easy_order:{ar:"اطلب بسهولة دون إنشاء حساب",fr:"Commandez simplement, sans créer de compte"},
  variant_color_label:{ar:"اللون",fr:"Couleur"},
  variant_size_label:{ar:"القياس",fr:"Taille"},
  variant_shoe_size_label:{ar:"القياس",fr:"Pointure"},
  variant_required_toast:{ar:"اختر اللون/القياس قبل المتابعة",fr:"Choisissez la couleur/taille avant de continuer"},
  stock_in:{ar:"متوفر في المخزون",fr:"En stock"},
  stock_only_n:{ar:"{n} قطع فقط",fr:"Plus que {n} en stock"},
  highlights_title:{ar:"أبرز المميزات",fr:"Points forts"},
  desc_more:{ar:"عرض المزيد",fr:"Voir plus"},
  desc_less:{ar:"عرض أقل",fr:"Voir moins"},
  hide_reviews:{ar:"إخفاء التقييمات",fr:"Masquer les avis"},
  reviews_none:{ar:"لا توجد تقييمات منشورة لهذا المنتج بعد.",fr:"Aucun avis publié pour ce produit pour le moment."},
  review_add_title:{ar:"أضف تقييمك على هذا المنتج",fr:"Donnez votre avis sur ce produit"},
  review_stars_aria:{ar:"التقييم من 5 نجوم",fr:"Note sur 5 étoiles"},
  review_name_ph:{ar:"اسمك",fr:"Votre nom"},
  review_text_ph:{ar:"اكتب ملاحظتك عن المنتج (تجربتك معه، الجودة، التوصيل...)",fr:"Écrivez votre avis (expérience, qualité, livraison...)"},
  review_submit:{ar:"إرسال التقييم",fr:"Envoyer l'avis"},
  review_note:{ar:"تقييمك يظهر في الصفحة بعد مراجعته من فريقنا.",fr:"Votre avis sera publié sur la page après vérification par notre équipe."},
  review_sending:{ar:"جاري الإرسال...",fr:"Envoi en cours..."},
  review_err_product:{ar:"تعذر تحديد المنتج، أعد تحميل الصفحة وحاول مجددًا.",fr:"Produit introuvable, rechargez la page et réessayez."},
  review_err_stars:{ar:"رجاءً اختر عدد النجوم أولاً ⭐",fr:"Veuillez d'abord choisir le nombre d'étoiles ⭐"},
  review_err_name:{ar:"رجاءً اكتب اسمك.",fr:"Veuillez saisir votre nom."},
  review_err_text:{ar:"رجاءً اكتب ملاحظة عن تجربتك مع المنتج.",fr:"Veuillez écrire un commentaire sur votre expérience avec le produit."},
  review_ok:{ar:"شكرًا لك! تم استلام تقييمك وسيظهر في الصفحة بعد المراجعة. ✅",fr:"Merci ! Votre avis a bien été reçu et sera publié après vérification. ✅"},
  review_err_send:{ar:"تعذر إرسال التقييم، تحقق من اتصالك وحاول مجددًا.",fr:"Impossible d'envoyer l'avis, vérifiez votre connexion et réessayez."},
  review_link_invalid:{ar:"رابط التقييم غير صالح أو سبق استعماله.",fr:"Ce lien d'avis est invalide ou a déjà été utilisé."},
  review_verified_badge:{ar:"مشتري موثّق",fr:"Achat vérifié"},
  review_verified_intro:{ar:"شكرًا على ثقتك! شاركنا رأيك في المنتج الذي اشتريته.",fr:"Merci pour votre confiance ! Partagez votre avis sur le produit que vous avez acheté."}
};
// ===== ترجمة أسماء الألوان (عربي → فرنسي) =====
// المشكلة: c.name يُكتب من لوحة التحكم بالعربية فقط (لا يوجد حقل color_fr)، وكان
// يُعرض كما هو حتى عند التبديل للفرنسية. الحل: قاموس ثابت للألوان الشائعة (بدون أي
// طلب شبكة إضافي، فلا يزيد أي ثقل على الصفحة) مع مطابقة تتجاهل اختلاف كتابة الألف
// (أ/إ/آ/ا) الشائع بين إدخالات لوحة التحكم. لا يمس هذا القيمة الأصلية selectedColor
// المُستخدمة داخليًا (مطابقة الزر النشط، إرسال الطلب)، فقط النص المعروض للزبون.
const COLOR_NAME_FR={
  "اسود":"Noir","أسود":"Noir","ابيض":"Blanc","أبيض":"Blanc","رمادي":"Gris",
  "احمر":"Rouge","أحمر":"Rouge","ازرق":"Bleu","أزرق":"Bleu","اخضر":"Vert","أخضر":"Vert",
  "اصفر":"Jaune","أصفر":"Jaune","بني":"Marron","وردي":"Rose","زهري":"Rose",
  "بنفسجي":"Violet","موف":"Violet","ذهبي":"Doré","فضي":"Argenté","برتقالي":"Orange",
  "كحلي":"Bleu marine","بيج":"Beige","تركواز":"Turquoise","تركوازي":"Turquoise",
  "نحاسي":"Cuivré","فوشيا":"Fuchsia","سماوي":"Bleu ciel","زيتي":"Vert olive",
  "كريمي":"Crème","شفاف":"Transparent","خمري":"Bordeaux","عنابي":"Bordeaux",
  "فيروزي":"Turquoise","بترولي":"Bleu pétrole","ليموني":"Vert citron",
  "متعدد الألوان":"Multicolore","متعدد الالوان":"Multicolore","رصاصي":"Gris anthracite",
  "كاكي":"Kaki","عسلي":"Miel","ليلكي":"Lilas","ارجواني":"Pourpre","أرجواني":"Pourpre","طبيعي":"Naturel",
  "ملكي":"roi","فاتح":"clair","غامق":"foncé","داكن":"foncé"
};
// صفات اللون (فاتح/غامق...): إن جاءت كجزء مستقل بعد فاصل (مثل "ابيض/رمادي/فاتح") تُدمج مع الجزء السابق
const COLOR_MODIFIERS=["فاتح","غامق","داكن"];
function colorNameLookup(word){
  const t=String(word||"").trim();
  if(!t) return t;
  if(COLOR_NAME_FR[t]) return COLOR_NAME_FR[t];
  const norm=t.replace(/[إأآا]/g,"ا"); // توحيد أشكال الألف قبل المطابقة
  for(const k in COLOR_NAME_FR){ if(k.replace(/[إأآا]/g,"ا")===norm) return COLOR_NAME_FR[k]; }
  return t; // لون غير موجود في القاموس: يبقى بالعربية بدل كسر الواجهة
}
function colorNorm(t){return String(t||"").trim().replace(/[إأآ]/g,"ا");}
// تقسيم اسم اللون المركّب إلى أجزاء: يدعم / \\ - – — & + | × ، , و"و" المعطوفة، ثم يدمج الصفة المستقلة (فاتح/غامق) مع ما قبلها
function splitColorParts(raw){
  const parts=String(raw||"").split(/\s*(?:\/|\\|&|\+|\||×|–|—|-|،|,)\s*|\s+و\s+/).map(x=>x.trim()).filter(Boolean);
  const out=[];
  parts.forEach(p=>{
    if(out.length&&COLOR_MODIFIERS.some(m=>colorNorm(m)===colorNorm(p))) out[out.length-1]+=" "+p;
    else out.push(p);
  });
  return out;
}
// ترجمة جزء لون واحد (قد يكون من كلمتين مثل "رمادي فاتح" أو "اخضر زيتي")
function colorPartFr(part){
  const t=String(part||"").trim();
  if(!t) return t;
  const whole=colorNameLookup(t);
  if(whole!==t) return whole;
  const out=[];
  t.split(/\s+/).forEach(w=>{
    const tr=colorNameLookup(w);
    if(out.length&&tr.startsWith(out[out.length-1]+" ")) out[out.length-1]=tr; // "Vert"+"Vert olive" => "Vert olive"
    else out.push(tr);
  });
  return out.join(" ");
}
function colorPartsLabels(nameAr){
  const lang=window.BazarI18n?BazarI18n.getLang():"ar";
  const parts=splitColorParts(nameAr);
  return {lang:lang,labels:parts.map(p=>lang==="fr"?colorPartFr(p):p)};
}
// نص عادي (للـ title / aria-label)
function colorDisplayName(nameAr){
  const raw=String(nameAr||"").trim();
  if(!raw) return raw;
  return colorPartsLabels(raw).labels.join(" / ");
}
// HTML منظّم: كل لون في جزء مستقل بفاصل ثابت، واتجاه النص صريح (ltr للفرنسية / rtl للعربية) فلا يختلط الترتيب
function colorLabelHtml(nameAr){
  const r=colorPartsLabels(nameAr);
  const dir=r.lang==="fr"?"ltr":"rtl";
  return `<span class="vc-name" dir="${dir}">`+r.labels.map(l=>`<span class="vc-part">${esc(l)}</span>`).join('<span class="vc-sep" aria-hidden="true">/</span>')+`</span>`;
}
// تنسيق المنتقي (مضمَّن هنا حتى يبقى التعديل في هذا الملف فقط)
(function(){
  if(document.getElementById("vcStyle")) return;
  const st=document.createElement("style");
  st.id="vcStyle";
  st.textContent=".variant-opt-color{gap:8px;align-items:center}.variant-opt-color .vc-name{display:inline-flex;flex-wrap:wrap;align-items:center;gap:0 5px;line-height:1.35;text-align:start}.variant-opt-color .vc-part{white-space:nowrap}.variant-opt-color .vc-sep{opacity:.45;font-weight:600}.variant-options{align-items:stretch}";
  document.head.appendChild(st);
})();
// pt(key): يبحث أولاً في قاموس الصفحة الخاص، ثم في القاموس العام BazarI18n (i18n.js).
// إن لم يوجد المفتاح في أي منهما يرجع المفتاح نفسه كحل أخير (لا يكسر شيئًا).
function pt(key){
  const lang=window.BazarI18n?BazarI18n.getLang():"ar";
  const local=PAGE_DICT[key];
  if(local) return local[lang]||local.ar||key;
  if(window.BazarI18n) return BazarI18n.t(key);
  return key;
}
function applyPageI18n(){
  const lang=window.BazarI18n?BazarI18n.getLang():"ar";
  document.documentElement.setAttribute("lang",lang==="fr"?"fr":"ar");
  document.documentElement.setAttribute("dir","rtl"); // نفس منطق باقي الموقع: التصميم مبني على RTL حتى بالفرنسية
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    const k=el.getAttribute("data-i18n");
    if(k) el.textContent=pt(k);
  });
  document.querySelectorAll("[data-i18n-ph]").forEach(el=>{
    const k=el.getAttribute("data-i18n-ph");
    if(k) el.setAttribute("placeholder",pt(k));
  });
  const langBtn=document.getElementById("langToggleBtn");
  if(langBtn) langBtn.textContent=lang==="ar"?"FR":"AR";
}
function translateWilayaSelect(){
  const sel=document.getElementById("wilaya");
  if(!sel||!window.BazarI18n)return;
  const current=sel.value;
  Array.from(sel.options).forEach(opt=>{
    if(!opt.value)return; // خيار "اختر الولاية *" يُترجم عبر data-i18n
    opt.textContent=BazarI18n.wilayaOptionLabel(opt.value,BazarI18n.getLang());
  });
  sel.value=current;
}
// نستعمل try/finally لضمان إظهار الصفحة (إلغاء التخفية الموضوعة في سكربت منع وميض
// اللغة أعلى الصفحة) دائمًا، حتى لو رمت applyPageI18n()/translateWilayaSelect() خطأ.
try{
  applyPageI18n();
  translateWilayaSelect();
}finally{
  document.documentElement.style.visibility="";
}
const money=n=>window.BazarI18n?BazarI18n.formatMoney(n):(Number(n||0).toLocaleString("en-US",{maximumFractionDigits:2}).replace(/,/g," ")+" دج");
// سطر المنتج في ملخص الطلب: الاسم والسعر في عنصرين منفصلين (كان نصًا واحدًا "الاسم × 1 — السعر" فيتقطّع السعر
// ويتبعثر ترتيبه في الاتجاه RTL مع اسم لاتيني). لا علاقة له بالطلب نفسه (للعرض فقط).
function setCheckoutLine(name,qty,price){const el=document.getElementById("checkoutProduct");if(!el)return;el.innerHTML='<span data-i18n="checkout_qty_label">'+esc(pt("checkout_qty_label"))+'</span><b class="co-price">'+esc(qty)+"</b>";}
// يمنع بروتوكولات خطيرة (javascript:, data:, vbscript:) في روابط الصور القادمة من Firestore — يسمح فقط بـ https/http أو مسار نسبي.
// f_auto,q_auto: صيغة وجودة تلقائيتان حسب جهاز الزائر (WebP/AVIF عادة) لصور Cloudinary فقط،
// دون أي فرق يُلاحظ بالعين. لا يمس الروابط الأخرى (/logo.svg)، ولا يكرر الإضافة لو كانت موجودة.
const cldOpt=u=>/^https?:\/\/res\.cloudinary\.com\//i.test(u)?u.replace(/\/image\/upload\/(?!f_auto)/,"/image/upload/f_auto,q_auto/"):u;
const safeImg=u=>{const s=String(u??"").trim();if(!s)return"/logo.svg";if(/^https?:\/\//i.test(s)||s.startsWith("/")||s.startsWith("./"))return esc(cldOpt(s));return"/logo.svg";}; const CLD_RE=/^https?:\/\/res\.cloudinary\.com\/.+?\/image\/upload\/(?:f_auto,q_auto\/)?v\d+\//i,cldW=(u,w)=>{const s=String(u??"").trim();return CLD_RE.test(s)?esc(s.replace(/\/image\/upload\/(?:f_auto,q_auto\/)?/,"/image/upload/f_auto,q_auto,w_"+w+",c_limit/")):safeImg(s)},mainSet=u=>{const s=String(u??"").trim();return CLD_RE.test(s)?[480,640,800,1000].map(w=>cldW(s,w)+" "+w+"w").join(", "):""};
function productSlug(name){
  return String(name||"product")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g,"")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu,"-")
    .replace(/^-+|-+$/g,"");
}
// ===== روابط المنتجات والتصنيفات بالفرنسية (أحرف لاتينية a-z0-9 و"-" فقط) =====
// المنتج: name_fr، وإن كان فارغًا واسم المنتج بلا حروف عربية نستعمل name، وإلا "produit-<6 أحرف من المعرّف>".
// نفس المنطق حرفيًا في index.html / product.html / admin.html / scripts/generate_static_products.py
// حتى يتطابق الرابط المبني في المتصفح مع مجلد الصفحة الثابتة المولَّدة.
function frSlug(x){
  return String(x==null?"":x).toLowerCase()
    .replace(/\u0153/g,"oe").replace(/\u00e6/g,"ae").replace(/\u00df/g,"ss")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
}
function productSlugOf(p){
  p=p||{};
  const nm=String(p.name||p.product||"");
  let s=frSlug(p.name_fr);
  if(!s&&!/[\u0600-\u06ff]/.test(nm)) s=frSlug(nm);
  if(!s) s=("produit-"+frSlug(p.firestoreId||p.id||"").slice(0,6)).replace(/-+$/,"");
  return s;
}
// productSlug(name) أعلاه = الصيغة القديمة (من الاسم العربي) — للتوافق مع الروابط المفهرسة سابقًا فقط.
function slugMatches(p,wanted){
  if(!p||!wanted) return false;
  return productSlugOf(p)===String(wanted).toLowerCase()
    ||productSlug(p.name||p.product)===wanted
    ||String(p.firestoreId||p.id||"")===String(wanted);
}
let galleryImages=[];let galleryIndex=0;
// ===== ترجمة تلقائية احتياطية للوصف (MyMemory API، مجانية بلا مفتاح) =====
// تُستعمل فقط إذا: اللغة الحالية فرنسية + المنتج ما عندوش description_fr يدوي في الأدمن.
// إذا الأدمن عمّر description_fr يدويًا، هذا الكود ما يتدخلش إطلاقًا (الأولوية دائمًا لليدوي).
// النتيجة تُخزّن في localStorage مرتبطة بنص المصدر العربي، حتى لا نُعيد نفس الطلب لنفس
// الزبون في كل زيارة أو تبديل لغة (توفير حصة الطلبات اليومية المجانية).
// عند فشل الطلب (شبكة/حد يومي عند MyMemory) نترك الوصف العربي ظاهرًا بدون أي خطأ للزبون.
function autoFrCacheKey(id){return "bazarAutoFr:"+String(id||"");}
function getCachedAutoFr(id,srcText){
  try{
    var raw=localStorage.getItem(autoFrCacheKey(id));
    if(!raw) return null;
    var data=JSON.parse(raw);
    if(data&&data.src===srcText&&data.fr) return data.fr;
  }catch(_e){}
  return null;
}
function setCachedAutoFr(id,srcText,frText){
  try{localStorage.setItem(autoFrCacheKey(id),JSON.stringify({src:srcText,fr:frText}));}catch(_e){}
}
async function translateLineMyMemory(line){
  var text=line.trim();
  if(!text) return line;
  try{
    var url="https://api.mymemory.translated.net/get?q="+encodeURIComponent(text)+"&langpair=ar|fr";
    var res=await fetch(url);
    if(!res.ok) return line;
    var data=await res.json();
    var out=data&&data.responseData&&data.responseData.translatedText;
    return out?String(out):line;
  }catch(_e){return line;}
}
function applyAutoFrText(text){
  var descEl=box.querySelector("#descriptionContent");
  if(!descEl) return;
  var introEl=descEl.querySelector(":scope > .detail-intro");
  var listEl=descEl.querySelector(":scope > ul.feature-list");
  var lines=String(text||"").split("\n").map(function(l){return l.trim();}).filter(Boolean);
  var intro=lines.length?lines[0]:text;
  var rest=lines.length>1?lines.slice(1):[];
  if(introEl) introEl.textContent=intro||"";
  if(listEl) listEl.innerHTML=rest.map(function(x){return "<li>"+esc(x)+"</li>";}).join("");
}
async function maybeAutoTranslateDescription(p){
  if(!(window.BazarI18n&&BazarI18n.getLang()==="fr")) return;
  if(p.description_fr&&String(p.description_fr).trim()) return; // عندو ترجمة يدوية، ما نلمسوهاش
  var arSrc=String(p.description||p.desc||"");
  if(!arSrc.trim()) return;
  var cached=getCachedAutoFr(p.id||p.firestoreId||"",arSrc);
  if(cached){applyAutoFrText(cached);return;}
  var lines=arSrc.split("\n");
  // ترجمة الأسطر على دفعات محدودة (3 كحد أقصى في آن واحد) بدل إطلاق طلب متوازٍ
  // لكل سطر دفعة واحدة: وصف طويل (عدة أسطر) كان يفتح عشرات الطلبات المتزامنة نحو
  // خدمة MyMemory المجانية (محدودة المعدل)، وهو ما يُثقل فتح الصفحة بالفرنسية
  // ويجعلها تتجمد مؤقتًا لحين اكتمال/فشل كل تلك الطلبات. النتيجة النهائية نفسها
  // تمامًا، فقط بحمل أخف وقابلية أعلى للفشل الجزئي دون التأثير على البقية.
  var translatedLines=new Array(lines.length);
  var BATCH=3;
  for(var i=0;i<lines.length;i+=BATCH){
    // إن تغيّر المنتج المعروض أو رجعت اللغة للعربية أثناء الانتظار، لا داعي لمتابعة
    // الدفعات المتبقية (توفير طلبات لا فائدة من نتيجتها أصلاً).
    if(!(product===p&&window.BazarI18n&&BazarI18n.getLang()==="fr")) return;
    var chunk=lines.slice(i,i+BATCH);
    var chunkResults=await Promise.all(chunk.map(translateLineMyMemory));
    for(var j=0;j<chunkResults.length;j++) translatedLines[i+j]=chunkResults[j];
  }
  var frText=translatedLines.join("\n");
  // نتأكد أن الزبون مازال في نفس المنتج ونفس اللغة الفرنسية قبل التعديل (تفادي أي تعارض
  // لو تغيّر المنتج أثناء انتظار الرد — تبديل اللغة نفسه يعيد تحميل الصفحة فلا خطر منه).
  if(product===p&&window.BazarI18n&&BazarI18n.getLang()==="fr"){
    applyAutoFrText(frText);
    setCachedAutoFr(p.id||p.firestoreId||"",arSrc,frText);
  }
}
// ---- ذاكرة تخزين محلية لأسماء التصنيفات الحقيقية (كما هي في Firestore) ----
// الهدف: تفادي وميض/تبدّل اسم التصنيف في شريط التنقل. أول مرة يُفتح فيها تصنيف
// معيّن لا نملك اسمه المترجم بعد فنخفي الفئة الفرعية إلى حين وصول البيانات
// الحقيقية بدل عرض قيمة خاطئة (مثل معرّف التصنيف الخام) ثم استبدالها بعد لحظة.
// بعد وصول البيانات الحقيقية نحفظها هنا حتى تظهر فورًا في الزيارات القادمة.
function getCatNameCache(){
  try{return JSON.parse(localStorage.getItem("bazar_category_names")||"{}");}catch(_e){return {};}
}
function setCatNameCache(key,ar,fr){
  try{
    const c=getCatNameCache();
    c[key]={ar:ar||"",fr:fr||""};
    localStorage.setItem("bazar_category_names",JSON.stringify(c));
  }catch(_e){}
}
function trimMetaDescription(desc,limit){
  limit=limit||155;
  const flat=String(desc||"").replace(/\s+/g," ").trim();
  if(flat.length<=limit) return flat;
  let cut=flat.slice(0,limit);
  const lastSpace=cut.lastIndexOf(" ");
  if(lastSpace>0) cut=cut.slice(0,lastSpace);
  return cut.replace(/[\s,\-–—]+$/,"")+"…";
}
// ===== التقييمات: المصدر الوحيد هو تقييمات الزبائن الحقيقية المنشورة (مجموعة reviews في Firestore) =====
// أي رقم/تقييم قديم أُضيف يدويًا من لوحة التحكم ومخزَّن داخل وثيقة المنتج (reviewRating / reviewCount / reviews ...)
// يُتجاهل تمامًا: نحذفه من الكائن قبل العرض، فلا يظهر حتى لو بقي في Firestore أو في الصفحة الثابتة أو في الكاش.
function stripLegacyRatings(o){
  if(o&&typeof o==="object") ["reviewRating","reviewCount","aggregateRating","rating","ratingValue","ratingCount","reviews"].forEach(k=>{delete o[k];});
  return o;
}
// المعدل والعدد من التقييمات الحقيقية المنشورة فقط (p.reviews تُملأ في load() من مجموعة reviews بعد الفلترة approved == true).
function bazarRealRating(prod){
  const list=Array.isArray(prod&&prod.reviews)?prod.reviews.filter(r=>r&&Number.isFinite(Number(r.ratingValue))&&Number(r.ratingValue)>=1&&Number(r.ratingValue)<=5):[];
  if(!list.length) return null;
  const sum=list.reduce((s,r)=>s+Number(r.ratingValue),0);
  // counts: عدد التقييمات لكل نجمة (من نفس القائمة تمامًا، فمجموعها = count دائمًا)
  const counts={5:0,4:0,3:0,2:0,1:0};
  list.forEach(r=>{counts[Math.round(Number(r.ratingValue))]++;});
  return {value:Math.round((sum/list.length)*10)/10,count:list.length,counts};
}
// ===== بيانات المنتج المعروضة: المواصفات (الخاصية: القيمة) + أبرز المميزات (أسطر حرة) =====
// لوحة التحكم تحفظ حقلين منفصلين: specifications [{key,value}] و features [نصوص].
// كان العرض يستعمل specifications وحدها ويسمّيها "أبرز المميزات"، ويتجاهل features كليًا (لا تظهر في أي مكان).
// الآن: pairs → جدول المواصفات، features → "أبرز المميزات" (+ أي سطر في المواصفات بلا قيمة).
function bazarProductInfo(p){
  const pairs=[],notes=[];
  (Array.isArray(p&&p.specifications)?p.specifications:[]).forEach(x=>{
    let k="",v="";
    if(x&&typeof x==="object"){k=String(x.key??"").trim();v=String(x.value??"").trim();}
    else{const t=String(x||"").trim(),i=t.indexOf(":");if(i>0){k=t.slice(0,i).trim();v=t.slice(i+1).trim();}else k=t;}
    if(k&&v)pairs.push({key:k,value:v});else if(k)notes.push(k);
  });
  const raw=Array.isArray(p&&p.features)?p.features:(Array.isArray(p&&p.highlights)?p.highlights:[]);
  const feats=raw.map(x=>typeof x==="string"?x:((x&&(x.text||x.name))||"")).map(x=>String(x).trim()).filter(Boolean);
  const seen=new Set();
  const features=[...feats,...notes].filter(x=>{const k=x.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;});
  return {pairs,features};
}
// نقر على ملخص التقييمات تحت السعر: يفتح تبويب التقييمات وينزل إليه.
window.openReviewsFromSummary=function(){
  if(typeof window.switchDetailsTab==="function") window.switchDetailsTab("reviews");
  const c=document.getElementById("descCard");
  if(c) c.scrollIntoView({behavior:"smooth",block:"start"});
};
// ===== منتقي اللون/القياس: يُبنى فقط إذا كان المنتج يحمل colors/sizes/shoeSizes فعليًا. =====
// دائرة اللون: لون واحد = دائرة بلون واحد، عدة ألوان مدموجة (كحذاء أبيض×أحمر×أزرق) = دائرة
// مقسّمة بالتساوي (conic-gradient) بين الألوان. متوافق مع المنتجات القديمة (حقل hex بلون وحيد).
function colorDotStyle(c){
  const list=(Array.isArray(c.hexes)?c.hexes:(c.hex?[c.hex]:[])).filter(Boolean);
  if(!list.length) return "background:#cccccc";
  if(list.length===1) return `background:${esc(list[0])}`;
  const step=100/list.length;
  const stops=list.map((h,i)=>`${esc(h)} ${Math.round(i*step)}% ${Math.round((i+1)*step)}%`).join(",");
  return `background:conic-gradient(${stops})`;
}
function variantPickerHtml(prod){
  const colors=Array.isArray(prod.colors)?prod.colors.filter(c=>c&&c.name):[];
  const sizes=Array.isArray(prod.sizes)?prod.sizes.filter(Boolean):[];
  const shoeSizes=Array.isArray(prod.shoeSizes)?prod.shoeSizes.filter(Boolean):[];
  if(!colors.length&&!sizes.length&&!shoeSizes.length) return "";
  let html='<div class="variant-picker" id="variantPicker">';
  if(colors.length){
    html+=`<div class="variant-group"><span class="variant-group-label">${esc(pt("variant_color_label"))}</span><div class="variant-options">${colors.map(c=>`<button type="button" class="variant-opt variant-opt-color${selectedColor===c.name?" active":""}" title="${esc(colorDisplayName(c.name))}" onclick="selectVariantColor('${esc(c.name).replace(/'/g,"\\'")}')"><span class="dot" style="${colorDotStyle(c)}"></span>${colorLabelHtml(c.name)}</button>`).join("")}</div></div>`;
  }
  if(sizes.length){
    html+=`<div class="variant-group"><span class="variant-group-label">${esc(pt("variant_size_label"))}</span><div class="variant-options">${sizes.map(s=>`<button type="button" class="variant-opt${selectedSize===s?" active":""}" onclick="selectVariantSize('${esc(s).replace(/'/g,"\\'")}')">${esc(s)}</button>`).join("")}</div></div>`;
  }
  if(shoeSizes.length){
    html+=`<div class="variant-group"><span class="variant-group-label">${esc(pt("variant_shoe_size_label"))}</span><div class="variant-options">${shoeSizes.map(s=>`<button type="button" class="variant-opt${selectedShoeSize===s?" active":""}" onclick="selectVariantShoeSize('${esc(s).replace(/'/g,"\\'")}')">${esc(s)}</button>`).join("")}</div></div>`;
  }
  html+='<div class="variant-error" id="variantError">'+esc(pt("variant_required_toast"))+'</div></div>';
  return html;
}
function variantSelectionMissing(prod){
  const colors=Array.isArray(prod.colors)?prod.colors.filter(c=>c&&c.name):[];
  const sizes=Array.isArray(prod.sizes)?prod.sizes.filter(Boolean):[];
  const shoeSizes=Array.isArray(prod.shoeSizes)?prod.shoeSizes.filter(Boolean):[];
  if(colors.length&&!selectedColor) return true;
  if(sizes.length&&!selectedSize) return true;
  if(shoeSizes.length&&!selectedShoeSize) return true;
  return false;
}
function currentVariantLabel(){
  const parts=[];
  if(selectedColor) parts.push(pt("variant_color_label")+": "+selectedColor);
  if(selectedSize) parts.push(pt("variant_size_label")+": "+selectedSize);
  if(selectedShoeSize) parts.push(pt("variant_shoe_size_label")+": "+selectedShoeSize);
  return parts.join("، ");
}
function showVariantError(){
  const e=document.getElementById("variantError");
  if(e){e.classList.add("show");}
  const p=document.getElementById("variantPicker");
  if(p) p.scrollIntoView({behavior:"smooth",block:"center"});
}
window.selectVariantColor=name=>{selectedColor=name;const e=document.getElementById("variantError");if(e)e.classList.remove("show");renderVariantPickerInPlace();};
window.selectVariantSize=s=>{selectedSize=s;const e=document.getElementById("variantError");if(e)e.classList.remove("show");renderVariantPickerInPlace();};
window.selectVariantShoeSize=s=>{selectedShoeSize=s;const e=document.getElementById("variantError");if(e)e.classList.remove("show");renderVariantPickerInPlace();};
function renderVariantPickerInPlace(){
  const holder=document.getElementById("variantPickerHolder");
  if(holder&&product) holder.innerHTML=variantPickerHtml(product);
}

function bazarDebugBanner(){
  // تشخيص: أضف ‎&dbg=1‎ لرابط المنتج لإظهار نسخة الكود الشغّال وطريقة التوصيل المحفوظة في المنتج.
  try{
    if(!/[?&]dbg=1/.test(location.search)) return;
    let b=document.getElementById("bazarDbg");
    if(!b){b=document.createElement("div");b.id="bazarDbg";b.style.cssText="position:fixed;z-index:99999;left:8px;right:8px;top:8px;background:#111;color:#0f0;font:12px/1.6 monospace;padding:8px 10px;border-radius:8px;direction:ltr;word-break:break-all";document.body.appendChild(b);}
    b.textContent="build=special-v8 | deliveryMethod="+(product&&product.deliveryMethod)+" | specialDelivery="+JSON.stringify(product&&product.specialDelivery||null)+" | wilayas="+document.querySelectorAll('#wilaya option[value]:not([value=""])').length;
  }catch(_e){}
}
function render(p){product=p;
try{selectedAddonIds=[];renderAddonsBox();}catch(_e){}
try{renderTransportInfoButton();}catch(_e){}
try{syncSpecialWilayaOptions();}catch(_e){}
setTimeout(bazarDebugBanner,0);
// tp: الاسم والوصف المعروضان للزبون حسب اللغة الحالية (name_fr/description_fr إن توفرا).
// هذا للعرض فقط؛ بيانات الطلب المرسلة لاحقًا (Telegram/Firestore) تستعمل دائمًا product.name الأصلي.
const tp=isFrenchProductPath
  ? {name:String(p.name_fr||p.name||p.product||pt("default_product_name")),description:String(p.description_fr||p.desc_fr||p.description||p.desc||pt("default_product_desc"))}
  : (window.BazarI18n?BazarI18n.translateProduct(p):{name:p.name||p.product||pt("default_product_name"),description:p.description||p.desc||pt("default_product_desc")});
const name=tp.name;const desc=tp.description;
const rawGalleryImages=Array.isArray(p.images)?p.images.filter(Boolean):[];
galleryImages=rawGalleryImages.length?rawGalleryImages:[p.image||p.imageUrl||p.photo||"/logo.svg"];galleryIndex=0;

document.title=name+" | Bazar Dzair";
const md=document.getElementById("metaDescription");if(md)md.content=trimMetaDescription(desc);
applyProductSEO(p,name,desc);
if(window.bazarTrackEvent)window.bazarTrackEvent("ViewContent",{id:p.id||p.firestoreId||"",content_name:p.name||name,price:Number(p.price||0),category:p.category||""});
const stockValue=(p.stock===null||p.stock===undefined||p.stock==="")?NaN:Number(p.stock);
const outOfStock=Number.isFinite(stockValue)&&stockValue<=0;
const available=p.published!==false&&!outOfStock;
productAvailable=available;
// ===== تقييم المنتج: لا نعرض أي شيء إلا إذا توفرت بيانات تقييم حقيقية في المنتج (لا نختلق أرقامًا). =====
function getRatingInfo(prod){
  // المصدر الوحيد: تقييمات الزبائن الحقيقية المنشورة. لا نقرأ أي رقم تقييم يدوي/قديم من وثيقة المنتج.
  return bazarRealRating(prod);
}
function starsHtml(value){
  const filled=Math.max(0,Math.min(5,Math.round(Number(value)||0)));
  return "★".repeat(filled)+"☆".repeat(5-filled);
}
const ratingInfo=getRatingInfo(p);

// ===== السعر القديم ونسبة التخفيض: تُعرض فقط إذا كانت موجودة فعليًا في بيانات المنتج. =====
const oldPriceRaw=p.oldPrice??p.old_price??p.compareAtPrice??p.compare_at_price??null;
const oldPrice=Number(oldPriceRaw);
const hasDiscount=Number.isFinite(oldPrice)&&oldPrice>Number(p.price||0);
const discountPct=hasDiscount?Math.round((oldPrice-Number(p.price||0))/oldPrice*100):0;

const buyHtml=available?
  `<div class="action-row">
     <button type="button" class="btn-cart" onclick="addToCartUI()"><span aria-hidden="true">🛒</span> ${esc(pt("add_to_cart_btn"))}</button>
     <button type="button" class="btn-buy" onclick="showCheckout()">${esc(pt("detail_buy_now"))}</button>
   </div>`
  :`<div class="action-row">
     <button type="button" class="btn-cart" disabled>${esc(pt("button_unavailable"))}</button>
     <button type="button" class="btn-buy" disabled>${esc(pt("button_unavailable"))}</button>
   </div>`;

// ensureSkeleton(): يبني هيكل photo-wrap/info مرة واحدة فقط وينقل #checkout (العنصر الثابت
// خارج box) ليصبح طفلًا داخل عمود .info، مباشرة بعد infoContent. بعد هذه المرة الأولى، box.innerHTML
// ما يُستعملش أبدًا من جديد على المستوى الكامل — فقط #photoWrap و#infoContent يتحدّثان بمحتواهما — حتى لا يُحذف
// #checkout من DOM في كل مرة يُعاد فيها render() (مثلاً بعد وصول بيانات Firestore الحقيقية بعد النسخة المخزّنة محليًا).
function ensureSkeleton(){
  if(document.getElementById("infoContent")) return;
  box.innerHTML=`<div class="photo-wrap" id="photoWrap"></div><div class="info" id="infoCol"><div id="infoContent"></div></div>`;
  const infoCol=document.getElementById("infoCol");
  const checkoutEl=document.getElementById("checkout");
  if(infoCol&&checkoutEl) infoCol.appendChild(checkoutEl);
}
ensureSkeleton();
document.getElementById("photoWrap").innerHTML=`<div class="main-photo-box"><button class="gallery-arrow prev" onclick="galleryMove(-1)" aria-label="${esc(pt("gallery_prev"))}">‹</button><img id="mainProductPhoto" class="photo" onclick="openImageLightbox()" tabindex="0" role="button" src="${cldW(galleryImages[0],800)}"${mainSet(galleryImages[0])?` srcset="${mainSet(galleryImages[0])}" sizes="(max-width:900px) calc(100vw - 28px), 560px" width="800" height="800"`:""} fetchpriority="high" decoding="async" alt="${esc(name)}" onerror="this.removeAttribute('srcset');this.src='/logo.svg'" style="${available?"":"filter:grayscale(60%);opacity:.75"}"><button class="gallery-arrow next" onclick="galleryMove(1)" aria-label="${esc(pt("gallery_next"))}">›</button><span id="galleryCount" class="gallery-count">1 / ${galleryImages.length}</span></div><div id="productThumbs" class="thumbs">${galleryImages.map((im,i)=>`<button class="thumb ${i===0?'active':''}" onclick="galleryGo(${i})"><img src="${cldW(im,160)}" width="76" height="76" alt="${esc(name)} ${i+1}" loading="lazy" decoding="async" onerror="this.style.opacity=.35"></button>`).join('')}</div>`;

const badgeHtml=available?"":`<span class="badge-featured unavailable">${esc(pt("badge_unavailable"))}</span>`;
// ===== Social proof تحت السعر: لا يظهر أي شيء إلا إذا وُجدت تقييمات حقيقية منشورة (لا أرقام مختلقة). =====
// المعدل والعدد والتوزيع كلها تُحسب من نفس القائمة (bazarRealRating)، وتُعرض فقط مستويات النجوم التي لها تقييمات.
const spRowsHtml=ratingInfo?[5,4,3,2,1].filter(n=>ratingInfo.counts[n]>0).map(n=>`<div class="sp-row"><span class="sp-stars" aria-hidden="true">${starsHtml(n)}</span><span class="sp-track"><i style="width:${Math.round(ratingInfo.counts[n]/ratingInfo.count*100)}%"></i></span><span class="sp-n">${ratingInfo.counts[n]}</span></div>`).join(""):"";
const socialProofHtml=ratingInfo?`<div class="rp" role="button" tabindex="0" aria-label="${esc(pt("reviews_tab_label"))}: ${ratingInfo.value.toFixed(1)} / 5" onclick="openReviewsFromSummary()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openReviewsFromSummary()}"><span class="rp-stars" style="--p:${Math.max(0,Math.min(100,ratingInfo.value/5*100)).toFixed(0)}%" aria-hidden="true">★★★★★</span><span class="rp-value">${ratingInfo.value.toFixed(1)}</span><span class="rp-dot" aria-hidden="true">•</span><span class="rp-count">${ratingInfo.count} ${esc(pt("reviews_word"))}</span></div>`:"";
const priceRowHtml=`<div class="price-row"><span class="price-current">${money(p.price)}</span>${hasDiscount?`<span class="price-old">${money(oldPrice)}</span><span class="discount-badge">-${discountPct}%</span>`:""}</div>`;

const stockNoteHtml=Number.isFinite(stockValue)?(stockValue<=0?`<div class="stock-note out">⛔ ${esc(pt("badge_unavailable"))}</div>`:`<div class="stock-note">✓ ${esc(pt("stock_in"))}${stockValue<=5?` — ${esc(pt("stock_only_n").replace("{n}",stockValue))}`:``}</div>`):"";
const pinfo=bazarProductInfo(p);
// أبرز المميزات = حقل features الحقيقي؛ وإن لم يوجد نبقى على السلوك السابق (أول 4 مواصفات) حتى لا يختفي شيء.
const infoFeatures=pinfo.features.length?pinfo.features.slice(0,4):pinfo.pairs.slice(0,4).map(x=>`${x.key}: ${x.value}`);
const highlightsHtml=infoFeatures.length?`<div class="product-highlights"><div class="product-highlights-title">✨ ${esc(pt("highlights_title"))}</div><ul class="product-highlights-list">${infoFeatures.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:"";
document.getElementById("infoContent").innerHTML=`${badgeHtml}<h1 class="title">${esc(name)}</h1>${priceRowHtml}${socialProofHtml}<div class="delivery-strip"><span aria-hidden="true">🚚</span> <span>${esc(pt("delivery_strip_text"))}</span></div><div class="trust-grid">
  <div class="trust-card"><span class="ic">🛡️</span><span>${esc(pt("trust_original_card"))}</span></div>
  <div class="trust-card"><span class="ic">🚚</span><span>${esc(pt("trust_delivery_card"))}</span></div>
  <div class="trust-card"><span class="ic">🎧</span><span>${esc(pt("trust_support_card"))}</span></div>
  <div class="trust-card"><span class="ic">💵</span><span>${esc(pt("trust_cod_card"))}</span></div>
</div><p class="trust-return-note">${esc(pt("trust_return_note"))} <a href="/policies.html#returns">${esc(pt("trust_return_link"))}</a></p>${stockNoteHtml}${highlightsHtml}<div id="variantPickerHolder">${variantPickerHtml(p)}</div><div class="purchase-controls"><div class="qty"><button onclick="changeQty(-1)">−</button><span id="qty">1</span><button onclick="changeQty(1)">+</button></div>${buyHtml}</div>`;

setCheckoutLine(name,1,p.price);updateTotal();const sb=document.getElementById("stickyBuy");if(sb){document.getElementById("sbPrice").textContent=money(p.price);const sbBtn=sb.querySelector(".sb-btn");const sbCart=sb.querySelector(".sb-cart");if(sbBtn){sbBtn.disabled=!available;sbBtn.style.opacity=available?"1":".55";sbBtn.textContent=available?pt("detail_buy_now"):pt("badge_unavailable");}if(sbCart){sbCart.disabled=!available;sbCart.style.opacity=available?"1":".55";}}

// ===== بطاقة التفاصيل والتقييمات الموحدة =====
const descLines=String(desc||"").split("\n").map(l=>l.trim()).filter(Boolean);
// المواصفات تُعرض الآن في جدول مستقل (specsCard)؛ هنا فقط أبرز المميزات.
const featureLines=pinfo.features;
// ===== جدول المواصفات =====
const specsCard=document.getElementById("specsCard");
if(specsCard){
  specsCard.innerHTML=pinfo.pairs.length?`<h2 class="info-title" id="specsTitle"><span aria-hidden="true">📋</span> ${esc(pt("specs_title"))}</h2><div class="spec-wrap"><table class="spec-table"><thead><tr><th scope="col">${esc(pt("specs_col_key"))}</th><th scope="col">${esc(pt("specs_col_value"))}</th></tr></thead><tbody>${pinfo.pairs.map(x=>`<tr><th scope="row">${esc(x.key)}</th><td>${esc(x.value)}</td></tr>`).join("")}</tbody></table></div>`:"";
  specsCard.hidden=!pinfo.pairs.length;
}
// ===== لماذا تختار هذا المنتج؟ — ضمانات المتجر الفعلية فقط (لا ادعاءات عامة غير قابلة للإثبات) =====
// عدد الولايات يُقرأ من قائمة الولايات الفعلية في نموذج الطلب، فلا يبقى رقم ثابت قد يخالف الواقع.
const whyCard=document.getElementById("whyCard");
if(whyCard){
  const wilayaCount=document.querySelectorAll('#wilaya option[value]:not([value=""])').length;
  const whyItems=[wilayaCount?pt("why_delivery_n").replace("{n}",String(wilayaCount)):pt("delivery_strip_text"),pt("trust_cod_card"),pt("why_easy_order"),pt("trust_support_card")];
  whyCard.innerHTML=`<h2 class="info-title" id="whyTitle"><span aria-hidden="true">🌟</span> ${esc(pt("why_title"))}</h2><ul class="why-list">${whyItems.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`;
  whyCard.hidden=false;
}
const descCard=document.getElementById("descCard");
const allReviews=Array.isArray(p.reviews)?p.reviews:[];
const validReviewsForUI=allReviews.filter(r=>r&&String(r.text||r.reviewBody||r.comment||"").trim()&&String(r.author||r.authorName||r.name||"").trim());
if(descCard){
  const counts={5:0,4:0,3:0,2:0,1:0};
  validReviewsForUI.forEach(r=>{const v=Math.round(Number(r.ratingValue));if(v>=1&&v<=5)counts[v]++;});
  const maxCount=Math.max(1,...Object.values(counts));
  const barsHtml=[5,4,3,2,1].map(n=>`<div class="bar-row"><span class="bar-n">${n}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(counts[n]/maxCount*100)}%"></div></div><span class="bar-label">${n} ★</span></div>`).join("");
  const summaryHtml=ratingInfo?`<div class="rating-summary"><div class="rs-value">${ratingInfo.value}</div><div class="rs-outof">${esc(pt("out_of_5"))}</div><div class="rs-stars">${starsHtml(ratingInfo.value)}</div>${barsHtml}</div>`:"";
  const reviewCardHtml=r=>{const rv=Number(r.ratingValue??r.rating??r.stars);const date=r.datePublished||r.date||r.createdAt||r.created_at||"";return `<div class="review-card"><div class="review-head"><span class="review-avatar">👤</span><span class="review-name">${esc(String(r.author||r.authorName||r.name))}</span>${r.verified===true?`<span class="review-verified" style="font-size:11px;font-weight:800;color:#16a34a;background:#e8f8ee;border-radius:20px;padding:2px 8px">✔ ${esc(pt("review_verified_badge"))}</span>`:""}${Number.isFinite(rv)&&rv>=1&&rv<=5?`<span class="review-stars">${starsHtml(rv)}</span>`:""}</div><p class="review-text">${esc(String(r.text||r.reviewBody||r.comment))}</p>${date?`<span class="review-date" dir="ltr">${esc(fmtReviewDate(date))}</span>`:""}</div>`};
  const shownReviews=validReviewsForUI.slice(0,3), restReviews=validReviewsForUI.slice(3);
  const reviewFormHtml=`<div class="write-review-card" id="writeReviewCard">
    <h4>✍️ ${esc(pt("review_add_title"))}</h4>
    <div id="reviewFormMsg" class="review-form-msg" style="display:none"></div>
    <div class="star-picker" id="reviewStarPicker" role="radiogroup" aria-label="${esc(pt("review_stars_aria"))}">${[1,2,3,4,5].map(n=>`<span data-star="${n}" role="radio" aria-checked="false" tabindex="0" onclick="setReviewStars(${n})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();setReviewStars(${n})}">★</span>`).join("")}</div>
    <div class="review-form-row">
      <input id="reviewAuthorInput" maxlength="60" placeholder="${esc(pt("review_name_ph"))}">
      <textarea id="reviewTextInput" maxlength="600" placeholder="${esc(pt("review_text_ph"))}"></textarea>
      <input type="text" id="reviewHoneypot" class="review-honeypot" tabindex="-1" autocomplete="off" aria-hidden="true">
    </div>
    <button type="button" class="review-submit-btn" id="reviewSubmitBtn" onclick="submitProductReview()">${esc(pt("review_submit"))}</button>
    <p style="font-size:11.5px;color:var(--muted);margin:10px 0 0">${esc(pt("review_note"))}</p>
  </div>`;
  // النموذج لا يظهر لأي زائر: فقط لمن يملك رابط تقييم صالح (?review=…) بعد التحقق منه من الـ Worker.
  window.__bazarReviewFormHtml=reviewFormHtml;
  const writeReviewHtml='<div id="reviewFormSlot"></div>';
  const reviewsPane=(ratingInfo||validReviewsForUI.length)?`<div id="reviewsPane" class="review-panel"><div class="review-layout">${summaryHtml}<div class="review-list">${shownReviews.map(reviewCardHtml).join("")}<div id="moreReviews" style="display:none">${restReviews.map(reviewCardHtml).join("")}</div>${restReviews.length?`<button type="button" class="reviews-more" id="toggleAllReviewsBtn" onclick="toggleAllReviews()">${esc(pt("view_all_reviews"))} (${validReviewsForUI.length})</button>`:""}</div>${writeReviewHtml}</div></div>`:`<div id="reviewsPane" class="review-panel"><div class="reviews-empty">⭐ ${esc(pt("reviews_tab_label"))}<br><span style="font-size:12px">${esc(pt("reviews_none"))}</span></div>${writeReviewHtml}</div>`;
  const intro=descLines.length?descLines[0]:desc;
  const remaining=descLines.length>1?descLines.slice(1):[];
  const featureHtml=featureLines.length?`<div class="product-highlights" style="margin-top:14px"><div class="product-highlights-title">✨ ${esc(pt("highlights_title"))}</div><ul class="feature-list">${featureLines.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:"";
  const descriptionContent=`<div id="descriptionContent"><p class="detail-intro">${esc(intro||"")}</p>${remaining.length?`<ul class="feature-list">${remaining.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}${featureHtml}</div>`;
  const descriptionToggle=(remaining.length||featureLines.length)?`<button type="button" class="desc-more" id="descMoreBtn" onclick="toggleDescription()">${esc(pt("desc_more"))} <span>⌄</span></button>`:"";
  const descriptionPane=`<div id="descriptionPane" class="description-panel details-pane">${descriptionContent}${descriptionToggle}</div>`;
  const reviewTabLabel=`★ ${esc(pt("reviews_tab_label"))}${ratingInfo?` (${ratingInfo.count})`:validReviewsForUI.length?` (${validReviewsForUI.length})`:""}`;
  descCard.innerHTML=`<div class="details-shell"><div class="details-tabs"><button type="button" id="descTabBtn" class="details-tab active" onclick="switchDetailsTab('description')">📄 ${esc(pt("desc_tab_label"))}</button><button type="button" id="reviewsTabBtn" class="details-tab" onclick="switchDetailsTab('reviews')">${reviewTabLabel}</button></div>${descriptionPane}${reviewsPane}</div>`;
  if(window.innerWidth<=800 && (remaining.length||featureLines.length)){
    const dp=document.getElementById("descriptionPane");
    if(dp) dp.classList.add("collapsed");
  }
}
window.switchDetailsTab=tab=>{
  const d=document.getElementById('descriptionPane'),r=document.getElementById('reviewsPane'),dt=document.getElementById('descTabBtn'),rt=document.getElementById('reviewsTabBtn');
  const isR=tab==='reviews';
  if(d)d.style.display=isR?'none':'block'; if(r)r.classList.toggle('active',isR); if(dt)dt.classList.toggle('active',!isR); if(rt)rt.classList.toggle('active',isR);
};
window.toggleAllReviews=()=>{const more=document.getElementById("moreReviews"),btn=document.getElementById("toggleAllReviewsBtn");if(!more||!btn)return;const hidden=more.style.display==="none";more.style.display=hidden?"block":"none";btn.textContent=hidden?pt("hide_reviews"):pt("view_all_reviews")+" ("+validReviewsForUI.length+")";};
// ===== إرسال تقييم حقيقي من الزبون: يُحفظ في Firestore بحالة "قيد المراجعة" =====
// (approved:false) ولا يظهر لبقية الزوار إلا بعد موافقة الأدمن من لوحة التحكم.
const BAZAR_REVIEW_ENDPOINT="https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev/submit-review";
window.initVerifiedReviewForm=async function(prod){
  const tok=String(new URLSearchParams(location.search).get("review")||"").trim();
  const slot=document.getElementById("reviewFormSlot");
  if(!slot||!tok) return;
  const invalid=()=>{slot.innerHTML='<div class="review-form-msg err" style="display:block">'+esc(pt("review_link_invalid"))+'</div>';};
  if(window.__bazarReviewDone){slot.innerHTML='<div class="review-form-msg ok" style="display:block">'+esc(pt("review_ok"))+'</div>';return;}
  if(!/^[a-f0-9]{32}$/.test(tok)||!prod||!prod.firestoreId){invalid();return;}
  const key=prod.firestoreId+"|"+tok;
  if(window.__bazarReviewCheckKey!==key){
    window.__bazarReviewCheckKey=key;
    window.__bazarReviewCheck=fetch(BAZAR_REVIEW_ENDPOINT+"?token="+encodeURIComponent(tok)+"&productId="+encodeURIComponent(prod.firestoreId))
      .then(r=>r.json()).then(j=>!!(j&&j.valid===true)).catch(()=>null);
  }
  const ok=await window.__bazarReviewCheck;
  const cur=document.getElementById("reviewFormSlot"); // قد يُعاد الرندر أثناء الانتظار
  if(!cur) return;
  if(ok===null){window.__bazarReviewCheckKey=null;return;}
  if(!ok){cur.innerHTML='<div class="review-form-msg err" style="display:block">'+esc(pt("review_link_invalid"))+'</div>';return;}
  if(!document.getElementById("writeReviewCard")){
    cur.innerHTML='<p style="margin:14px 0 0;font-weight:700;color:var(--navy)">'+esc(pt("review_verified_intro"))+'</p>'+window.__bazarReviewFormHtml;
  }
  if(!window.__bazarReviewTabOpened){
    window.__bazarReviewTabOpened=true;
    try{window.switchDetailsTab("reviews");document.getElementById("writeReviewCard").scrollIntoView({behavior:"smooth",block:"center"});}catch(e){}
  }
};
window.__bazarReviewStars=window.__bazarReviewStars||0;
window.setReviewStars=function(n){
  window.__bazarReviewStars=n;
  document.querySelectorAll("#reviewStarPicker span").forEach(s=>{
    const on=Number(s.dataset.star)<=n;
    s.classList.toggle("on",on);
    s.setAttribute("aria-checked",on&&Number(s.dataset.star)===n?"true":"false");
  });
};
window.submitProductReview=async function(){
  const btn=document.getElementById("reviewSubmitBtn");
  const msg=document.getElementById("reviewFormMsg");
  const nameInput=document.getElementById("reviewAuthorInput");
  const textInput=document.getElementById("reviewTextInput");
  const honeypot=document.getElementById("reviewHoneypot");
  const showMsg=(t,cls)=>{if(!msg)return;msg.textContent=t;msg.className="review-form-msg "+cls;msg.style.display="block";};
  if(honeypot&&honeypot.value.trim()) return; // على الأرجح بوت — نتجاهل الإرسال بصمت
  const name=String(nameInput?.value||"").trim();
  const text=String(textInput?.value||"").trim();
  const stars=Number(window.__bazarReviewStars||0);
  const prod=window.__bazarCurrentProduct;
  if(!prod||!prod.firestoreId){showMsg(pt("review_err_product"),"err");return;}
  if(!stars||stars<1||stars>5){showMsg(pt("review_err_stars"),"err");return;}
  if(name.length<2){showMsg(pt("review_err_name"),"err");return;}
  if(text.length<3){showMsg(pt("review_err_text"),"err");return;}
  if(btn){btn.disabled=true;btn.textContent=pt("review_sending");}
  const tok=String(new URLSearchParams(location.search).get("review")||"").trim();
  if(!/^[a-f0-9]{32}$/.test(tok)){showMsg(pt("review_link_invalid"),"err");if(btn){btn.disabled=false;btn.textContent=pt("review_submit");}return;}
  try{
    const resp=await fetch(BAZAR_REVIEW_ENDPOINT,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({token:tok,productId:prod.firestoreId,authorName:name.slice(0,60),ratingValue:stars,text:text.slice(0,600),hp:honeypot?honeypot.value:""})
    });
    if(!resp.ok){
      showMsg(pt(resp.status===403?"review_link_invalid":"review_err_send"),"err");
      if(btn)btn.textContent=pt("review_submit");
      return;
    }
    window.__bazarReviewDone=true;
    const card=document.getElementById("writeReviewCard");
    if(card) card.innerHTML='<div class="review-form-msg ok" style="display:block">'+esc(pt("review_ok"))+'</div>';
    return;
  }catch(e){
    console.error(e);
    showMsg(pt("review_err_send"),"err");
    if(btn)btn.textContent=pt("review_submit");
  }finally{
    if(btn)btn.disabled=false;
  }
};
window.initVerifiedReviewForm(p);
maybeAutoTranslateDescription(p);
syncStepWithUrl();}
window.toggleDescription=()=>{
  const pane=document.getElementById("descriptionPane");
  const btn=document.getElementById("descMoreBtn");
  if(!pane||!btn)return;
  const collapsed=pane.classList.toggle("collapsed");
  btn.innerHTML=collapsed?(esc(pt("desc_more"))+' <span>⌄</span>'):(esc(pt("desc_less"))+' <span>⌃</span>');
};
// ===== السلة الدائمة: نفس مفتاح/صيغة index.html (bazar_cart_v1) =====
const CART_KEY="bazar_cart_v1",CART_TTL=30*24*3600*1000;
function readStoredCartItems(){
  try{
    const raw=JSON.parse(localStorage.getItem(CART_KEY)||"null");
    if(!raw||!Array.isArray(raw.items)||Date.now()-(raw.t||0)>CART_TTL)return [];
    return raw.items.filter(i=>i&&i.firestoreId&&Number(i.quantity)>0);
  }catch(_e){return [];}
}
function refreshCartBadge(){
  const n=readStoredCartItems().reduce((s,x)=>s+(Math.floor(Number(x.quantity))||0),0);
  const b=document.getElementById("pcCartCount");if(b){b.textContent=n;b.style.display=n?"flex":"none";}
}
window.addEventListener("storage",e=>{if(e.key===CART_KEY||e.key===null)refreshCartBadge();});
window.addEventListener("pageshow",refreshCartBadge);
refreshCartBadge();
window.addToCartUI=()=>{
  if(!product)return;
  if(variantSelectionMissing(product)){toast(pt("variant_required_toast"));showVariantError();return;}
  const fid=String(product.firestoreId||product.id||"");
  if(!fid){toast("تعذرت إضافة المنتج، أعد تحميل الصفحة");return;}
  const stockCap=Number(product.stock);
  const maxQty=Number.isFinite(stockCap)&&stockCap>0?stockCap:Infinity;
  const variant=currentVariantLabel();
  const items=readStoredCartItems();
  const ex=items.find(x=>String(x.firestoreId)===fid&&String(x.variant||"")===variant);
  if(ex)ex.quantity=Math.min(maxQty,(Math.floor(Number(ex.quantity))||0)+quantity);
  else{
    const imgs=Array.isArray(product.images)?product.images.filter(Boolean):[];
    items.push({firestoreId:fid,quantity:Math.min(maxQty,quantity),name:product.name||product.product||"",name_fr:product.name_fr||"",price:Number(product.price)||0,image:product.image||product.imageUrl||product.photo||imgs[0]||"/logo.svg",category:product.category||"",stock:(product.stock===undefined||product.stock===null||product.stock==="")?null:Number(product.stock),variant:variant});
  }
  try{localStorage.setItem(CART_KEY,JSON.stringify({t:Date.now(),items}));}
  catch(_e){toast("تعذر حفظ السلة (تحقق من إعدادات المتصفح)");return;}
  refreshCartBadge();
  toast(pt("added_to_cart_toast"));
  if(window.bazarTrackEvent)window.bazarTrackEvent("AddToCart",{id:fid,content_name:product.name||"",price:Number(product.price)||0,qty:quantity,category:product.category||""});
};
window.galleryGo=i=>{if(!galleryImages.length)return;galleryIndex=Math.max(0,Math.min(i,galleryImages.length-1));const main=document.getElementById('mainProductPhoto');if(main){const gi=galleryImages[galleryIndex],ms=mainSet(gi);main.src=cldW(gi,800);if(ms){main.srcset=ms;main.sizes='(max-width:900px) calc(100vw - 28px), 560px'}else main.removeAttribute('srcset')}const count=document.getElementById('galleryCount');if(count)count.textContent=(galleryIndex+1)+' / '+galleryImages.length;document.querySelectorAll('.thumb').forEach((el,n)=>el.classList.toggle('active',n===galleryIndex));if(document.getElementById('imageLightbox')?.classList.contains('open'))window.syncLightbox();};window.galleryMove=step=>{if(galleryImages.length<2)return;galleryGo((galleryIndex+step+galleryImages.length)%galleryImages.length);};
window.openImageLightbox=()=>{const l=document.getElementById('imageLightbox'),i=document.getElementById('lightboxImg');if(!l||!i)return;i.src=safeImg(galleryImages[galleryIndex]);i.alt=document.getElementById('mainProductPhoto')?.alt||'';l.classList.add('open');document.body.style.overflow='hidden';};window.closeImageLightbox=()=>{const l=document.getElementById('imageLightbox');if(l)l.classList.remove('open');document.body.style.overflow='';};window.syncLightbox=()=>{const i=document.getElementById('lightboxImg');if(i)i.src=safeImg(galleryImages[galleryIndex]);};
window.changeQty=x=>{const stockCap=Number(product?.stock);const maxQty=Number.isFinite(stockCap)&&stockCap>0?stockCap:Infinity;quantity=Math.max(1,Math.min(maxQty,quantity+x));document.getElementById("qty").textContent=quantity;const tp2=window.BazarI18n?BazarI18n.translateProduct(product):{name:product.name||product.product};setCheckoutLine(tp2.name,quantity,product.price*quantity);const sbp=document.getElementById("sbPrice");if(sbp)sbp.textContent=money(product.price*quantity);updateTotal();saveCheckoutDraft()};
// ===== التبديل بين معلومات المنتج ونموذج COD داخل نفس عمود .info =====
// hideProductInfo/showProductInfo: يُخفيان أو يُظهران محتوى المنتج (العنوان/السعر/الكمية/الأزرار) فقط،
// دون لمس عمود الصور أو الوصف أو التقييمات في الأسفل.
function hideProductInfo(){
  const ic=document.getElementById("infoContent");if(ic)ic.style.display="none";
  const sb=document.getElementById("stickyBuy");if(sb)sb.style.display="none";
}
function showProductInfo(){
  const ic=document.getElementById("infoContent");if(ic)ic.style.display="";
  const sb=document.getElementById("stickyBuy");if(sb)sb.style.display="";
}
// ===== حالة الصفحة (المنتج ⇄ تأكيد الطلب) =====
// الحالة تُحفظ في الرابط (#order) عبر History API وليس في متغيّر JS فقط، فتبقى عند:
//  • إعادة تحميل الصفحة (F5 / سحب للتحديث)
//  • تبديل اللغة (i18n.js ينفّذ location.reload())
//  • زر الرجوع/الأمام في المتصفح أو الهاتف (يعمل كخطوة حقيقية بدل مغادرة الصفحة)
// بيانات الزبون (الاسم/الهاتف/العنوان/الولاية/نوع الاستلام/الكمية) تُحفظ مؤقتًا في
// sessionStorage (لهذا التبويب فقط) لتُستعاد بعد التحديث، وتُمسح بعد نجاح الطلب.
const CHECKOUT_HASH="#order",CHECKOUT_DRAFT_KEY="bazar_checkout_draft_v1",CHECKOUT_DRAFT_TTL=2*3600*1000;
let productAvailable=true,stepInitialized=false;
function isCheckoutUrl(){return location.hash===CHECKOUT_HASH;}
function urlWithoutHash(){return location.pathname+location.search;}
function saveCheckoutDraft(){
  try{
    const g=i=>{const e=document.getElementById(i);return e?e.value:"";};
    sessionStorage.setItem(CHECKOUT_DRAFT_KEY,JSON.stringify({k:String(id||""),t:Date.now(),name:g("customerName"),phone:g("customerPhone"),address:g("address"),wilaya:g("wilaya"),dt:selectedDeliveryType,qty:quantity}));
  }catch(_e){}
}
function clearCheckoutDraft(){try{sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);}catch(_e){}}
// ✅ حدث Purchase لا يُرسَل قبل التحويل مباشرة (المتصفح قد يقطع الطلب أثناء مغادرة الصفحة فيضيع الحدث).
// نحفظه مؤقتًا في sessionStorage وتُرسله success.html بعد أن تكتمل الصفحة وتُحمَّل البكسلات هناك.
// إن تعذّر التخزين (وضع خاص/متصفح مدمج) نرجع للإرسال المباشر كما كان.
function bazarQueuePurchase(d){
  try{sessionStorage.setItem("bazar_purchase_pending",JSON.stringify({t:Date.now(),d:d}));return true;}catch(_e){}
  try{if(window.bazarTrackEvent)window.bazarTrackEvent("Purchase",d);}catch(_e){}
  return false;
}
function restoreCheckoutDraft(){
  let d=null;
  try{d=JSON.parse(sessionStorage.getItem(CHECKOUT_DRAFT_KEY)||"null");}catch(_e){}
  if(!d||d.k!==String(id||"")||Date.now()-Number(d.t||0)>CHECKOUT_DRAFT_TTL) return;
  const fill=(i,v)=>{const e=document.getElementById(i);if(e&&v&&!e.value)e.value=v;};
  fill("customerName",d.name);fill("customerPhone",d.phone);fill("address",d.address);
  const w=document.getElementById("wilaya");
  if(w&&d.wilaya&&!w.value){
    w.value=d.wilaya;
    if(w.value===d.wilaya){
      selectedDeliveryType=null;updateTotal();
      if(d.dt){selectedDeliveryType=d.dt;updateTotal();}
    }
  }
  const q=Math.floor(Number(d.qty));
  if(q>1) changeQty(q-1);
}
function showCODCheckout(opts){
  const c=document.getElementById("checkout");if(!c) return;
  c.classList.add("show");
  if(opts&&opts.restore){
    // استعادة بعد تحديث الصفحة: بدون حركة تمرير ولا فتح لوحة المفاتيح.
    requestAnimationFrame(()=>{
      const r=c.getBoundingClientRect();
      if(r.top<0||r.top>window.innerHeight*.6){
        try{c.scrollIntoView({behavior:"instant",block:"start"});}catch(_e){c.scrollIntoView(true);}
      }
    });
    return;
  }
  c.scrollIntoView({behavior:"smooth",block:"start"});
  setTimeout(()=>{const n=document.getElementById("customerName");if(n)n.focus();},350);
}
function hideCODCheckout(){const c=document.getElementById("checkout");if(c)c.classList.remove("show");}
// syncStepWithUrl(): المصدر الوحيد للحقيقة هو الرابط. تُستدعى بعد كل render() وعند popstate.
function syncStepWithUrl(){
  if(!product) return;
  const c=document.getElementById("checkout");if(!c) return;
  const first=!stepInitialized;stepInitialized=true;
  const wantCheckout=isCheckoutUrl()&&productAvailable;
  // رابط #order لمنتج غير متوفر (نفد المخزون/غير منشور): نعود لصفحة المنتج ونُنظّف الرابط.
  if(isCheckoutUrl()&&!productAvailable){try{history.replaceState(null,"",urlWithoutHash());}catch(_e){}}
  if(first){ if(wantCheckout) restoreCheckoutDraft(); else clearCheckoutDraft(); }
  // render() يعيد رسم عنصر الكمية (1) — نُزامنه مع القيمة الفعلية.
  if(quantity!==1) changeQty(0);
  const open=c.classList.contains("show");
  if(wantCheckout){
    hideProductInfo();
    if(!open) showCODCheckout({restore:true});
  }else if(open){
    hideCODCheckout();showProductInfo();
    const pc=document.getElementById("product");
    if(pc) pc.scrollIntoView({behavior:"smooth",block:"start"});
  }
}
window.addEventListener("popstate",syncStepWithUrl);
(function(){const co=document.getElementById("checkout");if(co)["input","change"].forEach(ev=>co.addEventListener(ev,saveCheckoutDraft));})();
// حدث FormStart: أول كتابة/اختيار فعلي في نموذج الطلب (لا يُطلق عند التركيز التلقائي ولا عند استعادة المسودة)
(function(){const co=document.getElementById("checkout");if(!co)return;let done=false;["input","change"].forEach(ev=>co.addEventListener(ev,()=>{if(done)return;done=true;try{if(window.bazarTrackEvent)window.bazarTrackEvent("FormStart",{id:product&&(product.firestoreId||product.id)||"",content_name:product&&product.name||"",price:Number(product&&product.price)||0});}catch(_e){}}));})();
window.showCheckout=()=>{
  if(!product||!productAvailable) return;
  if(variantSelectionMissing(product)){toast(pt("variant_required_toast"));showVariantError();return;}
  if(!isCheckoutUrl()){try{history.pushState({bazarStep:"order"},"",urlWithoutHash()+CHECKOUT_HASH);}catch(_e){}}
  hideProductInfo();showCODCheckout();saveCheckoutDraft();
  try{if(window.bazarTrackEvent)window.bazarTrackEvent("InitiateCheckout",{id:product.firestoreId||product.id||"",content_name:product.name||"",total:Number(product.price||0)*quantity});}catch(_e){}
};
window.backToProduct=()=>{
  // إن كانت خطوة الطلب مضافة عبر pushState نرجع خطوة واحدة في السجل (يتولّى popstate العرض)،
  // وإلا (رابط مفتوح مباشرة على #order) نُنظّف الرابط ونعرض المنتج.
  if(history.state&&history.state.bazarStep==="order"){history.back();return;}
  try{history.replaceState(null,"",urlWithoutHash());}catch(_e){}
  syncStepWithUrl();
};
let selectedDeliveryType=null;
// ===== إضافات/اكسسوارات اختيارية (لمنتجات Guepex ou Kazi Tour فقط) =====
let selectedAddonIds=[];
// ===== زر الضمان والوثائق المطلوبة (لشركة Transport خاص) =====
function transportInfoFor(){
  const ti=product&&product.transportInfo;
  if(!ti) return null;
  const ar=String(ti.ar||"").trim(), fr=String(ti.fr||"").trim();
  return (ar||fr)?{ar,fr}:null;
}
function renderTransportInfoButton(){
  const wrap=document.getElementById("deliveryTypeWrap");
  if(!wrap) return;
  let btn=document.getElementById("transportInfoBtn");
  const info=(product&&product.deliveryMethod==="transport")?transportInfoFor():null;
  if(!info){
    if(btn) btn.remove();
    const m=document.getElementById("transportInfoModal"); if(m) m.remove();
    return;
  }
  const fr=!!(window.BazarI18n&&BazarI18n.getLang&&BazarI18n.getLang()==="fr");
  if(!btn){
    btn=document.createElement("button");
    btn.type="button";
    btn.id="transportInfoBtn";
    btn.style.cssText="width:100%;margin:10px 0;padding:12px;border:2px solid #0f766e;background:#f0fdfa;color:#0f766e;border-radius:12px;font-weight:800;cursor:pointer";
    const ref=document.getElementById("addonsBox")||wrap;
    ref.parentNode.insertBefore(btn, ref.nextSibling);
    btn.onclick=()=>openTransportInfo();
  }
  btn.textContent=fr?"📄 Garantie et documents requis":"📄 الضمان والوثائق المطلوبة";
}
function openTransportInfo(){
  const info=transportInfoFor();
  if(!info) return;
  const fr=!!(window.BazarI18n&&BazarI18n.getLang&&BazarI18n.getLang()==="fr");
  const text=(fr&&info.fr)?info.fr:(info.ar||info.fr);
  let m=document.getElementById("transportInfoModal");
  if(!m){
    m=document.createElement("div");
    m.id="transportInfoModal";
    m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px";
    m.innerHTML='<div id="tiBox" style="background:#fff;max-width:520px;width:100%;max-height:85vh;overflow:auto;border-radius:16px;padding:18px">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px">'
      +'<b id="tiTitle" style="font-size:16px"></b>'
      +'<button type="button" id="tiClose" style="border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer">✕</button></div>'
      +'<div id="tiBody" style="line-height:1.9;font-size:14px;white-space:pre-line"></div></div>';
    m.addEventListener("click",e=>{ if(e.target===m||e.target.id==="tiClose") m.remove(); });
    document.body.appendChild(m);
  }
  const box=m.querySelector("#tiBox");
  box.setAttribute("dir", fr?"ltr":"rtl");
  m.querySelector("#tiTitle").textContent=fr?"Garantie et documents requis":"الضمان والوثائق المطلوبة";
  m.querySelector("#tiBody").textContent=text;
}
function productAddonList(){ return product && ["guepexkazi","transport","sapex"].includes(product.deliveryMethod) && Array.isArray(product.addons) ? product.addons.filter(a=>a&&a.id&&Number(a.price)>=0) : []; }
function addonsTotal(){ return productAddonList().filter(a=>selectedAddonIds.includes(a.id)).reduce((s,a)=>s+Number(a.price||0),0); }
function renderAddonsBox(){
  const wrap=document.getElementById("deliveryTypeWrap");
  if(!wrap) return;
  let box=document.getElementById("addonsBox");
  const list=productAddonList();
  if(!list.length){ if(box) box.remove(); selectedAddonIds=[]; return; }
  if(!box){
    box=document.createElement("div");
    box.id="addonsBox";
    box.style.cssText="margin:12px 0;padding:12px;border:1px solid #e5e7eb;border-radius:12px;background:#fafafa";
    wrap.parentNode.insertBefore(box, wrap.nextSibling);
  }
  const fr=!!(window.BazarI18n&&BazarI18n.getLang&&BazarI18n.getLang()==="fr");
  box.innerHTML='<div style="font-weight:800;margin-bottom:8px">'+(fr?"Accessoires supplémentaires (optionnel)":"إضافات واكسسوارات (اختياري)")+'</div>'
    + list.map(a=>{
        const name=fr&&a.nameFr?a.nameFr:a.nameAr;
        const on=selectedAddonIds.includes(a.id);
        return '<label style="display:flex;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px dashed #e5e7eb;cursor:pointer">'
          +'<input type="checkbox" value="'+esc(a.id)+'"'+(on?' checked':'')+' style="width:18px;height:18px">'
          +'<span style="flex:1;font-weight:600">'+esc(name)+'</span>'
          +'<span style="font-weight:800;color:#c2410c">+ '+money(Number(a.price||0))+'</span></label>';
      }).join("");
  box.querySelectorAll('input[type=checkbox]').forEach(cb=>cb.addEventListener('change',()=>{
    selectedAddonIds=Array.from(box.querySelectorAll('input:checked')).map(x=>x.value);
    updateTotal();
  }));
}

function computeAvail(prod,wil){
  const P=carrierCodes(prod),W=carrierCodes(wil);
  if(!P.length) return {available:true,codes:W};
  if(!W.length) return {available:true,codes:P};
  const inter=carrierIntersect(prod,wil);
  return {available:inter.length>0,codes:inter};
}
// سعر 0 يُعرض «مجاني» بدل «0 دج».
function shipMoney(p){return Number(p)===0?(document.documentElement.lang==="fr"?"Gratuite":"مجاني"):money(p);}
// «أسعار خاصة»: سعر مستقل لكل ولاية من الـ69 (حقل special في settings/shipping)، لا علاقة له بباب الدار ولا المكتب.
// (officeSpecial = الاسم القديم للحقل، يُقرأ فقط كاحتياط قبل أول حفظ من لوحة التحكم.)
function yalidineRateFor(rate){   if(!rate) return null;   const raw=rate.yalidine;   if(raw===""||raw==null) return null;   const n=Number(raw);   return Number.isFinite(n)&&n>=0?n:null; }
const CARRIER_KEYS_STORE=["yalidine","guepexkazi","transport","sapex"];
const CARRIER_DELIVERY_TYPE_LABEL={yalidine:"Yalidine",guepexkazi:"Guepex Delivery ou Kazi Tour",transport:"Transport خاص",sapex:"SAPEX مجانا"};
function carrierRateFor(rate,key){ if(!rate) return null; const raw=rate[key]; if(raw===""||raw==null) return null; const n=Number(raw); return Number.isFinite(n)&&n>=0?n:null; }
function specialRateFor(rate){
  if(!rate) return null;
  const raw=rate.special!==undefined?rate.special:rate.officeSpecial;
  if(raw===""||raw==null) return null;
  const n=Number(raw);
  return Number.isFinite(n)&&n>=0?n:null;
}
// الولايات 59–69 تُضاف لقائمة الولايات فقط للمنتجات ذات «أسعار خاصة»، وتُزال لغيرها.
function syncSpecialWilayaOptions(){
  const sel=document.getElementById("wilaya");
  if(!sel||!window.BazarI18n) return;
  const isSpecial=product?.deliveryMethod==="special"||CARRIER_KEYS_STORE.includes(product?.deliveryMethod);
  const has=!!sel.querySelector('option[value="59"]');
  if(isSpecial&&!has){
    BazarI18n.WILAYAS.filter(x=>Number(x.code)>58).forEach(x=>{
      const o=document.createElement("option");o.value=x.code;o.textContent=BazarI18n.wilayaOptionLabel(x.code,BazarI18n.getLang());sel.appendChild(o);
    });
  }else if(!isSpecial&&has){
    Array.from(sel.options).forEach(o=>{if(Number(o.value)>58) o.remove();});
  }
}
function computeDeliveryOptions(w){
  const opts={};
  if(!w) return opts;
  if(CARRIER_KEYS_STORE.includes(product?.deliveryMethod)){
    // شركات التوصيل المستقلة: السعر من جدول الشركة حسب الولاية (69 ولاية)؛ الفارغ = غير متوفر، و0 = مجاني.
    const k=product.deliveryMethod;
    if(k==="sapex"){ opts[k]={price:0,free:true,codes:[k]}; return opts; }
    if(k==="transport"){ const tv=carrierRateFor(shippingRatesData[w],k); opts[k]={price:tv!=null?tv:0,contact:tv==null,codes:[k]}; return opts; }
    const cv=carrierRateFor(shippingRatesData[w],k);
    if(cv!=null) opts[k]={price:cv,codes:k==="guepexkazi"?["guepex","kazi"]:[k]};
    return opts;
  }
  if(product?.deliveryMethod==="special"){
    // «أسعار خاصة»: السعر من جدول «أسعار خاصة» حسب الولاية (69 ولاية)؛ الفارغ = غير متوفر، و0 = مجاني.
    const sp=specialRateFor(shippingRatesData[w]);
    if(sp!=null) opts.special={price:sp,codes:[]};
    return opts;
  }
  const rate=shippingRatesData[w];
  // منتجات بها طريقة توصيل محفوظة (deliveryMethod): تُعرض فقط طريقة التوصيل المختارة لهذا المنتج (باب الدار أو المكتب).
  // منتجات قديمة بدون هذا الحقل: تبقى بالسلوك القديم (عرض الطريقتين إن توفرتا) حتى لا تتعطل.
  const method=product?.deliveryMethod||null;
  let homePrice=null,homeCompanyStr="";
  if(rate){homePrice=(rate.home===""||rate.home==null)?null:Number(rate.home);homeCompanyStr=rate.homeCompany||"";}
  else if(legacyShippingPrices[w]!=null){homePrice=legacyShippingPrices[w];}
  if((!method||method==="home") && homePrice!=null){
    const av=computeAvail(product?.shippingHome||"",homeCompanyStr);
    if(av.available) opts.home={price:homePrice,codes:av.codes};
  }
  let officePrice=null,officeCompanyStr="";
  if(rate){officePrice=(rate.office===""||rate.office==null)?null:Number(rate.office);officeCompanyStr=rate.officeCompany||"";}
  if(officePrice==null && legacyOfficeShippingPrices[w]!=null && legacyOfficeShippingPrices[w]!==""){officePrice=legacyOfficeShippingPrices[w];officeCompanyStr=officeCompanyStr||"dhd";}
  if((!method||method==="office") && officePrice!=null){
    const av=computeAvail(product?.shippingOffice||"",officeCompanyStr);
    if(av.available) opts.office={price:officePrice,codes:av.codes};
  }
  return opts;
}
function renderDeliveryRange(){
  try{
    const host=document.getElementById("shipping");
    if(!host||!host.parentNode) return;
    let box=document.getElementById("deliveryRangeBox");
    if(!box){
      box=document.createElement("div");
      box.id="deliveryRangeBox";
      box.style.cssText="margin:10px 0;padding:10px 12px;border-radius:12px;background:#f4f8ff;border:1px solid #dbe7f7;font-size:13px;line-height:1.8;color:#071d3b;text-align:start";
      host.parentNode.insertBefore(box,host);
    }
    const fr=document.documentElement.lang==="fr";
    const prices=[];
    const keys=new Set([...Object.keys(shippingRatesData||{}),...Object.keys(legacyShippingPrices||{}),...Object.keys(legacyOfficeShippingPrices||{})]);
    keys.forEach(w=>{ const o=computeDeliveryOptions(w); Object.values(o).forEach(x=>{ if(x&&typeof x.price==="number") prices.push(x.price); }); });
    let priceLine;
    if(product&&product.deliveryMethod==="special"){
      // «أسعار خاصة»: رسالة مخصصة بدل «سعر التوصيل: X حسب الولاية، يُدفع عند الاستلام»
      priceLine=fr?"🏢 Livraison au bureau uniquement — vous payez à la réception de votre commande, rien à payer maintenant.":"🏢 التوصيل إلى المكتب فقط — تدفع المبلغ عند استلام طلبك، ولا تدفع شيئًا الآن.";
    } else if(prices.length){
      const lo=Math.min(...prices), hi=Math.max(...prices);
      const range=lo===hi?shipMoney(lo):shipMoney(lo)+" – "+shipMoney(hi);
      priceLine=fr?("🚚 Frais de livraison : "+range+" selon la wilaya, payés à la livraison."):("🚚 سعر التوصيل: "+range+" حسب الولاية، يُدفع عند الاستلام.");
    } else {
      priceLine=fr?"🚚 Frais de livraison selon la wilaya, payés à la livraison.":"🚚 سعر التوصيل حسب الولاية، يُدفع عند الاستلام.";
    }
    box.textContent=priceLine;
  }catch(e){}
}
function renderDeliveryOptions(opts){
  const wrap=document.getElementById("deliveryTypeWrap");
  const box=document.getElementById("deliveryTypeOptions");
  const keys=Object.keys(opts);
  if(!keys.length){wrap.style.display="none";box.innerHTML="";selectedDeliveryType=null;return;}
  wrap.style.display="block";
  if(!selectedDeliveryType||!opts[selectedDeliveryType]) selectedDeliveryType=keys.includes("home")?"home":keys[0];
  box.innerHTML=keys.map(k=>{
    const o=opts[k];
    const label=CARRIER_KEYS_STORE.includes(k)?carrierLabels[k]:k==="special"?pt("delivery_special_label"):k==="home"?pt("delivery_home_label"):pt("delivery_office_label");
    const logos=o.codes.map(c=>carrierLogos[c]?`<img src="${carrierLogos[c]}" alt="${esc(carrierLabels[c]||c)}" title="${esc(carrierLabels[c]||c)}">`:"").join("");
    return `<div class="delivery-opt ${selectedDeliveryType===k?"active":""}" onclick="selectDeliveryType('${k}')"><span>${label} — ${o.free?"🎁 مجاني":o.contact?"📞 اتصال":shipMoney(o.price)}</span>${logos?`<span class="carrier-logos">${logos}</span>`:""}</div>`;
  }).join("");
}
window.selectDeliveryType=k=>{selectedDeliveryType=k;updateTotal();saveCheckoutDraft();};
function updateTotal(){
  const w=document.getElementById("wilaya").value;
  const base=Number(product?.price||0)*quantity+addonsTotal();
  const opts=computeDeliveryOptions(w);
  renderDeliveryOptions(opts);
  renderDeliveryRange();
  const chosen=selectedDeliveryType&&opts[selectedDeliveryType]?opts[selectedDeliveryType]:null;
  const shippingEl=document.getElementById("shipping");
  const spEl=document.getElementById("summaryPrice");
  const ssEl=document.getElementById("summaryShipping");
  if(spEl) spEl.textContent=money(base);
  if(!w){shippingEl.textContent=pt("ship_note_default");if(ssEl)ssEl.textContent=pt("summary_ship_pending");document.getElementById("grandTotal").textContent=money(base);return;}
  if(!chosen){shippingEl.textContent=pt("ship_unavailable_now");if(ssEl)ssEl.textContent="—";document.getElementById("grandTotal").textContent=money(base);return;}
  const s=chosen.price; const carrierNames=chosen.codes.map(c=>carrierLabels[c]||c).join(" + ");
  if(chosen.free){ shippingEl.textContent="🎁 توصيل مجاني"; if(ssEl) ssEl.textContent="🎁"; document.getElementById("grandTotal").textContent=money(base); return; }
  if(chosen.contact){ shippingEl.textContent="📞 سيتم الاتصال بك لتحديد سعر التوصيل"; if(ssEl) ssEl.textContent="📞 عند الاتصال"; document.getElementById("grandTotal").textContent=money(base); return; }
  shippingEl.textContent=pt("ship_price_prefix")+shipMoney(s)+(carrierNames?" ("+carrierNames+")":"")+pt("and_total_prefix")+money(base+s);
  if(ssEl) ssEl.textContent=shipMoney(s);
  document.getElementById("grandTotal").textContent=money(base+s);
}
document.getElementById("wilaya").addEventListener("change",()=>{selectedDeliveryType=null;updateTotal();});

// معرّف الجهاز (عشوائي، يُحفظ في المتصفح، لا يحمل أي بيانات شخصية): يستعمله الـ Worker مع IP
// والهاتف والعنوان لكشف الإساءة (مثلًا جهاز يجرّب عدة أرقام). فشل التخزين لا يوقف الطلب.
function bazarDeviceId(){
  if(window.__bazarDeviceId)return window.__bazarDeviceId;
  const K="bazar_device_id",OK=/^[A-Za-z0-9_-]{8,64}$/;
  let id="";
  try{const v=localStorage.getItem(K);if(v&&OK.test(v))id=v;}catch(_e){}
  if(!id){
    try{
      if(window.crypto&&crypto.randomUUID)id=crypto.randomUUID().replace(/-/g,"");
      else{const a=new Uint8Array(16);crypto.getRandomValues(a);id=Array.from(a,b=>("0"+b.toString(16)).slice(-2)).join("");}
    }catch(_e){id="";}
    if(!id)id=(Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)).slice(0,32);
    try{localStorage.setItem(K,id);}catch(_e){}
  }
  window.__bazarDeviceId=id;
  return id;
}

// إرسال الطلب إلى Cloudflare Worker (المسار الوحيد لتسجيل الطلبات: يقرأ IP الحقيقي، يطبّق حظر
// IP/الهاتف، يكشف الإساءة، يطابق السعر، يحفظ الطلب ويرسل إشعار Telegram). يعيد إحدى النتائج:
//   saved       → الـ Worker أكّد حفظ الطلب (يعيد id الوثيقة)
//   blocked     → الـ IP أو الهاتف محظور
//   rejected    → بيانات مرفوضة (400)
//   unavailable → الـ Worker لا يستجيب أو أعاد خطأ خادم: لا يُحفظ شيء ويُطلب من الزبون إعادة المحاولة
//                 (لا توجد كتابة مباشرة في Firestore: كانت تتجاوز الحظر وكشف الإساءة، وقواعد Firestore ترفضها أصلًا)
// تطبيع رقم الهاتف: أرقام عربية/فارسية → لاتينية، حذف المسافات والشرطات والنقاط والأقواس،
// و+213 / 00213 / 213 → 0، وإضافة 0 إن كتب الزبون 9 أرقام بدونها. هكذا لا يُرفض رقم صحيح بسبب طريقة كتابته.
function bazarNormPhone(v){
  v=String(v||"").replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0));
  v=v.replace(/[\s\-._()\u200e\u200f\u202a-\u202c]/g,"");
  v=v.replace(/^(\+|00)?213/,"0");
  if(/^[5-7][0-9]{8}$/.test(v))v="0"+v;
  return v;
}
// إبراز الحقل المعيب + تمرير إليه + تركيز، ليرى الزبون فورًا ما ينقصه (الرسالة وحدها قد لا تُلاحَظ).
function bazarFlagField(id){
  try{
    const e=document.getElementById(id);if(!e)return;
    e.classList.add("bazar-invalid");
    const clear=()=>{e.classList.remove("bazar-invalid");e.removeEventListener("input",clear);e.removeEventListener("change",clear);};
    e.addEventListener("input",clear);e.addEventListener("change",clear);
    e.scrollIntoView({behavior:"smooth",block:"center"});
    setTimeout(()=>{try{e.focus({preventScroll:true});}catch(_e){}},350);
  }catch(_e){}
}
async function bazarSendOrderToWorker(payload){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),15000);
  try{
    const r=await fetch("https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev/create-order",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(payload),
      signal:ctrl.signal
    });
    const body=await r.json().catch(()=>null);
    if(r.ok&&body&&body.ok===true&&body.id)return{outcome:"saved",code:""};
    const code=(body&&body.code)||String(r.status);
    if(code==="ip_blocked"||code==="phone_blocked")return{outcome:"blocked",code};
    if(code==="name_blocked")return{outcome:"blocked",code,reason:(body&&typeof body.reason==="string")?body.reason:""};
    if(r.status===400)return{outcome:"rejected",code,msg:(body&&typeof body.error==="string")?body.error:""};
    return{outcome:"unavailable",code};
  }catch(_e){
    return{outcome:"unavailable",code:"network"};
  }finally{clearTimeout(timer);}
}
window.submitOrder=async()=>{if(!product)return;if(window.__bazarSubmittingOrder)return;const n=document.getElementById("customerName").value.trim(),
// ⚠️ إصلاح مهم: الهاتف كان يُنظَّف من المسافات فقط أثناء التحقق أدناه، بينما القيمة
// الفعلية المُرسَلة لاحقًا لـ Firestore (orderPayload.customerPhone) كانت تبقى بمسافاتها
// الأصلية إن كتبها الزبون كذلك (شائع جدًا: "0555 12 34 56"). التحقق كان ينجح، لكن
// firestore.rules (نمط صارم ^0[5-7][0-9]{8}$ بلا مسافات) كان يرفض الكتابة فعليًا —
// فيفشل كل طلب من زبون كتب رقمه بمسافات، بالضبط عند خطوة "تأكيد الطلب" الأخيرة، دون
// أي سبب واضح للزبون أو للأدمن. الحل: تنظيف الرقم من كل مسافة فور قراءته، حتى تتطابق
// القيمة المُتحقَّق منها مع القيمة المُرسَلة فعليًا حرفًا بحرف.
ph=bazarNormPhone(document.getElementById("customerPhone").value),w=document.getElementById("wilaya").value,a=document.getElementById("address").value.trim();
// ⚠️ مهم: اسم الولاية المُرسَل إلى Telegram/Firestore يجب أن يبقى دائمًا بالعربية،
// بغض النظر عن لغة واجهة الزبون الحالية (نفس المنطق المستعمل في index.html).
const wn=w&&window.BazarI18n?BazarI18n.wilayaOptionLabel(w,"ar"):"";
if(variantSelectionMissing(product)){toast(pt("variant_required_toast"));window.backToProduct();showVariantError();return}
if(!n||!ph||!w||!a){toast(pt("toast_incomplete"),4000);bazarFlagField(!n?"customerName":!ph?"customerPhone":!w?"wilaya":"address");return}
if(!/^0[5-7][0-9]{8}$/.test(ph)){toast(pt("toast_invalid_phone"),4500);bazarFlagField("customerPhone");return}
const opts=computeDeliveryOptions(w);
const chosen=selectedDeliveryType&&opts[selectedDeliveryType]?opts[selectedDeliveryType]:null;
if(!chosen){toast(pt("toast_delivery_unavailable"),4500);bazarFlagField("wilaya");return}
// المحظور (هاتف/IP/اسم) يرى تحذير واتساب بدل نافذة «هل أنت متأكد». الفحص يبدأ مسبقًا أثناء كتابة الاسم والهاتف،
// فلا يتأخر الزبون العادي؛ إن لم يصل الجواب خلال 1.5 ثانية نكمل كالمعتاد (الـ Worker يرفض المحظور عند الإرسال على أي حال).
if(await Promise.race([bazarBlockProbe(n,ph),new Promise(r=>setTimeout(()=>r(false),1500))])){bazarShowBlockedWarning();return}
if(!(await bazarConfirmOrderIntent())) return; // تأكيد نية الشراء قبل الإرسال
  let identityImgs=null;
  if(product&&product.identityCheck===true){ identityImgs=await bazarCollectIdentity(); if(!identityImgs) return; }
const btn=document.querySelector(".confirm");window.__bazarSubmittingOrder=true;if(btn){btn.disabled=true;btn.style.opacity=".6";btn.style.pointerEvents="none"}
try{
const s=chosen.price;
const deliveryTypeLabel=CARRIER_KEYS_STORE.includes(selectedDeliveryType)?CARRIER_DELIVERY_TYPE_LABEL[selectedDeliveryType]:selectedDeliveryType==="special"?"أسعار خاصة":selectedDeliveryType==="office"?"المكتب":"المنزل";
const carrierNames=chosen.codes.map(c=>carrierLabels[c]||c).join(" + ")+(chosen.contact?" — اتصال لتحديد السعر":chosen.free?" — مجاني":""); const total=Number(product.price||0)*quantity+addonsTotal()+s;
const orderPayload={
  customerName: n,
  customerPhone: ph,
  customerPhone2: window.bazarPhone2(),
  wilaya: wn,
  address: a,
  product: product.name,
  productId: product.firestoreId || product.id || "",
  quantity: quantity,
  addons: selectedAddonIds.slice(),
  identity: identityImgs?identityImgs.map(x=>({slot:x.slot,data:x.data})):[],
  price: Number(product.price),
  shipping: s,
  deliveryType: deliveryTypeLabel,
  shippingCompany: carrierNames,
  total: total,
  variant: currentVariantLabel(),
  deviceId: bazarDeviceId()
};
// ✅ المسار الوحيد: Cloudflare Worker (حظر IP/الهاتف + كشف الإساءة). لا كتابة مباشرة في Firestore.
// إن أعاد الـ Worker خطأ خادم (وليس انقطاع شبكة) نعيد المحاولة مرة واحدة بعد لحظة، لأن هذه الأخطاء
// تعني أن الطلب لم يُحفظ. عند انقطاع الشبكة/انتهاء المهلة لا نعيد تلقائيًا كي لا يتكرر طلب حُفظ فعلًا.
let wr=await bazarSendOrderToWorker(orderPayload);
if(wr.outcome==="unavailable"&&wr.code!=="network"){
  await new Promise(r=>setTimeout(r,1200));
  wr=await bazarSendOrderToWorker(orderPayload);
}
if(wr.outcome==="blocked"){
  const e=new Error("blocked");
  e.userMessage=pt("order_blocked");
  e.silent=true;bazarShowBlockedWarning();
  throw e;
}
if(wr.outcome==="rejected"){
  console.error("create-order rejected:",wr.code);
  const e=new Error("rejected");
  e.userMessage=(wr.msg?wr.msg:pt("order_write_failed_detail"))+" ["+wr.code+"]";
  throw e;
}
if(wr.outcome!=="saved"){
  console.error("create-order unavailable:",wr.code);
  const e=new Error("unavailable");
  e.userMessage=pt("order_write_failed_generic")+" ["+wr.code+"]";
  throw e;
}
try{
  const addonsCfg=window.__bazarAddons||{};
  const gs=addonsCfg.googleSheets||{};
  const endpoint=typeof gs.endpoint==="string"?gs.endpoint.trim():"";
  const fieldChoice=Array.isArray(gs.fields)&&gs.fields.length?gs.fields:["customerName","customerPhone","wilaya","product","quantity","total"];
  if(gs.enabled===true && endpoint){
    const payload={};
    const map={customerName:n,customerPhone:ph,wilaya:wn,address:a,product:product.name,quantity:quantity,price:Number(product.price||0),shipping:s,deliveryType:deliveryTypeLabel,shippingCompany:carrierNames,
      total:total,status:"جديد",createdAt:new Date().toISOString(),order:product.id||""};
    fieldChoice.forEach(f=>{if(map[f]!==undefined)payload[f]=map[f];});
    fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).catch(()=>{});
  }
}catch(e){}
bazarQueuePurchase({content_name:product.name,price:total,category:product.category||"",qty:quantity,id:product.id||""});
window.__bazarOrderDone=true;
clearCheckoutDraft();
window.location.href="/success.html?v=2";

}catch(err){
  console.error("order submit failed:",err);
  if(!(err&&err.silent))toast(err&&err.userMessage?err.userMessage+" ⚠️":pt("toast_order_failed"),7000);
  window.__bazarSubmittingOrder=false;if(btn){btn.disabled=false;btn.style.opacity="";btn.style.pointerEvents=""}
}};
// ===== طلبات غير مكتملة: يصلك إشعار Telegram إن كتب الزبون اسمه ورقمه الصحيح ثم غادر دون تأكيد =====
// يُرسَل بعد 90 ثانية خمولًا أو عند مغادرة الصفحة/تبديل التطبيق، مرة واحدة لكل (هاتف + منتج) في الصفحة،
// ولا يُرسَل إن كان الطلب قد أُكمل. فشل الإرسال لا يؤثر على الزبون إطلاقًا.
(function(){
  const co=document.getElementById("checkout");if(!co)return;
  const IDLE_MS=90000,sent=new Set();let timer=null;
  function snapshot(){
    if(!product||window.__bazarOrderDone||window.__bazarSubmittingOrder)return null;
    if(!co.classList.contains("show"))return null;
    const g=i=>{const e=document.getElementById(i);return e?String(e.value||""):"";};
    const n=g("customerName").trim(),ph=bazarNormPhone(g("customerPhone"));
    if(n.length<2||!/^0[5-7][0-9]{8}$/.test(ph))return null;
    const wv=g("wilaya"),wn=wv&&window.BazarI18n?BazarI18n.wilayaOptionLabel(wv,"ar"):"";
    let ship=0;try{const o=wv?computeDeliveryOptions(wv):{};if(selectedDeliveryType&&o[selectedDeliveryType])ship=Number(o[selectedDeliveryType].price)||0;}catch(_e){}
    return{customerName:n,customerPhone:ph,wilaya:wn,address:g("address").trim(),product:product.name||"",productId:String(product.firestoreId||product.id||""),quantity:quantity,total:(Number(product.price)||0)*quantity+ship,variant:currentVariantLabel()};
  }
  function send(){
    clearTimeout(timer);
    const d=snapshot();if(!d)return;
    const key=d.customerPhone+"|"+d.productId;if(sent.has(key))return;sent.add(key);
    try{
      // text/plain = طلب بسيط بدون preflight، و keepalive يضمن وصوله حتى أثناء إغلاق الصفحة
      fetch("https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev/abandoned-order",{method:"POST",keepalive:true,headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify(d)}).catch(()=>{sent.delete(key);});
    }catch(_e){sent.delete(key);}
  }
  ["input","change"].forEach(ev=>co.addEventListener(ev,()=>{clearTimeout(timer);timer=setTimeout(send,IDLE_MS);}));
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")send();});
  window.addEventListener("pagehide",send);
})();
function toast(t,ms){const x=document.getElementById("toast");x.textContent=t;x.classList.add("show");clearTimeout(window.tt);window.tt=setTimeout(()=>x.classList.remove("show"),ms||2400)}

// ===== SEO حقيقي لكل منتج =====
function applyProductSEO(p,name,desc){
  // Preserve the exact pretty URL currently being viewed. This prevents SEO metadata
  // from rewriting an existing product URL when the stored name/name_fr changes.
  const pathSlugMatch=location.pathname.match(/^\/(?:fr\/)?product\/([^\/]+)\/?$/);
  const slug=pathSlugMatch ? decodeURIComponent(pathSlugMatch[1]) : productSlugOf(p);
  const arabicUrl="https://bazar-dzair.github.io/product/"+encodeURIComponent(slug)+"/";
  const frenchUrl="https://bazar-dzair.github.io/fr/product/"+encodeURIComponent(slug)+"/";
  const url=isFrenchProductPath?frenchUrl:arabicUrl;
  const image=(Array.isArray(p.images)&&p.images[0])||p.image||p.imageUrl||p.photo||"https://bazar-dzair.github.io/logo.svg";
  const setMeta=(id,prop,content)=>{let el=document.getElementById(id);if(!el&&prop){el=document.createElement("meta");el.setAttribute(prop?"property":"name",prop||"name");el.id=id;document.head.appendChild(el);}if(el)el.content=content;};
  const setOG=(id,property,content)=>{let el=document.getElementById(id);if(!el){el=document.createElement("meta");el.setAttribute("property",property);el.id=id;document.head.appendChild(el);}el.content=content;};

  document.querySelector('link[rel="canonical"]')&&(document.querySelector('link[rel="canonical"]').href=url);
  const hasFrench=!!(String(p.name_fr||"").trim()&&String(p.description_fr||p.desc_fr||"").trim());
  document.querySelectorAll('link[data-bazar-hreflang]').forEach(el=>el.remove());
  if(hasFrench){
    ["ar","fr","x-default"].forEach(k=>{
      const el=document.createElement("link");el.rel="alternate";el.hreflang=k;el.setAttribute("data-bazar-hreflang",k);
      el.href=k==="fr"?frenchUrl:arabicUrl;document.head.appendChild(el);
    });
  }
  setOG("ogTitle","og:title",name);
  setOG("ogDescription","og:description",trimMetaDescription(p.description||p.desc));
  setOG("ogUrl","og:url",url);
  setOG("ogImage","og:image",image);
  // سعر صريح بلا أي التباس في الفاصل أو العملة (رقم خام + رمز ISO) لمحركات البحث ومشاركات السوشيال.
  if(Number.isFinite(Number(p.price))&&Number(p.price)>0){setOG("ogPriceAmount","product:price:amount",String(Number(p.price)));setOG("ogPriceCurrency","product:price:currency","DZD");}
  setMeta("twitterCard","name","summary_large_image");
  if(!document.querySelector('meta[name="twitter:title"]')){const t=document.createElement("meta");t.name="twitter:title";t.content=name;document.head.appendChild(t);}
  if(!document.querySelector('meta[name="twitter:description"]')){const t=document.createElement("meta");t.name="twitter:description";t.content=trimMetaDescription(p.description||p.desc);document.head.appendChild(t);}

  // Product JSON-LD — بيانات حقيقية فقط، بدون اختلاق تقييمات أو مراجعات.
  const ld={
    "@context":"https://schema.org/",
    "@type":"Product",
    "name":name,
    "image":(Array.isArray(p.images)&&p.images.length?p.images.slice(0,5):[p.image].filter(Boolean)),
    "description":(p.description||p.desc||"").slice(0,500),
    "brand":{"@type":"Brand","name":"Bazar Dzair"},
    "offers":{
      "@type":"Offer",
      "priceCurrency":"DZD",
      "price":Number(p.price||0),
      "availability":"https://schema.org/InStock",
      "url":url
    }
  };

  if(p.stock!==null&&p.stock!==undefined&&p.stock!==""&&Number.isFinite(Number(p.stock))&&Number(p.stock)<=0)ld.offers.availability="https://schema.org/OutOfStock";

  // نضيف aggregateRating فقط من تقييمات الزبائن الحقيقية المنشورة (لا أرقام يدوية).
  // ملاحظة جذرية: applyProductSEO تُستدعى أكثر من مرة لكل زيارة — أولًا برندر مبكّر
  // (نسخة محلية مخزّنة من زيارة سابقة، أو نسخة الـSSG الثابتة) قبل أن يتأكد Firestore،
  // ثم أخيرًا بعد جلب تقييمات "reviews" الحقيقية فعلاً. p.reviews لا يكون مصفوفة إلا
  // في هذا الرندر الأخير (انظر load()). قبل ذلك p.reviews غير معرَّف، فلا نعرف بعد إن
  // كان للمنتج تقييمات أم لا — وكان الكود القديم يعتبر ذلك "لا تقييمات" فيمسح فورًا أي
  // aggregateRating حقيقي كانت صفحة الـSSG الثابتة قد ضمّنته بالفعل من نفس تقييمات
  // Firestore، فيظهر المنتج بلا تقييم في تلك اللحظة (وأحيانًا في اللحظة الوحيدة التي
  // تفحصها أدوات SEO/الزحف) رغم وجود تقييمات حقيقية معتمَدة. الإصلاح: عند عدم معرفة
  // حالة التقييمات بعد، نُبقي أي aggregateRating موجود مسبقًا في الصفحة كما هو، إلى أن
  // يصل الرندر الأخير الحقيقي فيثبّته أو يزيله حسب البيانات الفعلية.
  const reviewsConfirmed = Array.isArray(p.reviews);
  const realRating = bazarRealRating(p);
  if(realRating){
    ld.aggregateRating={
      "@type":"AggregateRating",
      "ratingValue":realRating.value,
      "reviewCount":realRating.count
    };
  }else if(!reviewsConfirmed){
    const prevLdEl=document.getElementById("bazar_product_jsonld");
    if(prevLdEl){
      try{
        const prevLd=JSON.parse(prevLdEl.textContent||"{}");
        if(prevLd&&prevLd.aggregateRating) ld.aggregateRating=prevLd.aggregateRating;
      }catch(_e){}
    }
  }

  // نضيف review فقط إذا كان المنتج يحتوي على مراجعة حقيقية محفوظة.
  const reviews = Array.isArray(p.reviews) ? p.reviews : [];
  const validReviews = reviews.filter(r =>
    r &&
    String(r.text || r.reviewBody || r.comment || "").trim() &&
    String(r.author || r.authorName || r.name || "").trim()
  );

  if(validReviews.length){
    ld.review = validReviews.slice(0,10).map(r=>({
      "@type":"Review",
      "author":{
        "@type":"Person",
        "name":String(r.author || r.authorName).trim()
      },
      "datePublished":String(r.datePublished),
      "reviewBody":String(r.text || r.reviewBody).trim(),
      ...(Number.isFinite(Number(r.ratingValue)) ? {
        "reviewRating":{
          "@type":"Rating",
          "ratingValue":Number(r.ratingValue),
          "bestRating":5,
          "worstRating":1
        }
      } : {})
    }));
  }

  const existing=document.getElementById("bazar_product_jsonld");
  if(existing){
    existing.textContent=JSON.stringify(ld);
  }else{
    const s=document.createElement("script");
    s.type="application/ld+json";
    s.id="bazar_product_jsonld";
    s.text=JSON.stringify(ld);
    document.head.appendChild(s);
  }

  // Breadcrumb JSON-LD — عنصرين فقط (الرئيسية والمنتج) لأن كل عنصر في Schema BreadcrumbList
  // يلزمه رابط URL خاص به، وما عندناش رابط مؤكد لصفحة الفئة داخل هذا القالب.
  const category=String(p.category||"").trim();
  const items=[
    {"@type":"ListItem","position":1,"name":pt("nav_home"),"item":"https://bazar-dzair.github.io/"},
    {"@type":"ListItem","position":2,"name":name,"item":url}
  ];
  const breadcrumbLd={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":items};
  const existingBc=document.getElementById("bazar_breadcrumb_jsonld");
  if(existingBc){
    existingBc.textContent=JSON.stringify(breadcrumbLd);
  }else{
    const sb=document.createElement("script");
    sb.type="application/ld+json";
    sb.id="bazar_breadcrumb_jsonld";
    sb.text=JSON.stringify(breadcrumbLd);
    document.head.appendChild(sb);
  }

  // شريط التنقل: الرئيسية ← القسم ← التصنيف الحقيقي للمنتج.
  // مهم: قيمة p.category هي مفتاح التصنيف في Firestore، وقد تكون مختلفة
  // عن اسم التصنيف الظاهر للزبون. لذلك لا نعتمد على اسم المنتج لتحديد الفئة.
  const crumbEl=document.getElementById("crumb");
  if(crumbEl){
    const lang=window.BazarI18n?BazarI18n.getLang():"ar";
    const isKeyboard=/(clavier|keyboard|لوحة|مفتاح|gaming)/i.test(name);
    // كل تصنيف يحمل اسمه بالعربية والفرنسية معًا حتى يتغيّر شريط التنقل
    // فورًا حسب اللغة الحالية دون أي نص عربي ثابت.
    const catMap={
      tools:{parent:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},sub:isKeyboard?{ar:"لوحات المفاتيح",fr:"Claviers"}:{ar:"أدوات",fr:"Outils"}},
      home:{parent:{ar:"المنزل والمطبخ",fr:"Maison et cuisine"},sub:{ar:"المنزل والمطبخ",fr:"Maison et cuisine"}},
      electronics:{parent:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},sub:{ar:"أكسسوارات وإلكترونيات",fr:"Accessoires et électronique"}},
      phones:{parent:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},sub:{ar:"هواتف وإكسسواراتها",fr:"Téléphones et accessoires"}},
      laptops:{parent:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},sub:{ar:"حاسوب محمول",fr:"Ordinateurs portables"}},
      clothes:{parent:{ar:"ملابس وأحذية",fr:"Vêtements et chaussures"},sub:{ar:"ملابس وأحذية",fr:"Vêtements et chaussures"}},
      beauty:{parent:{ar:"صحة وجمال",fr:"Santé et beauté"},sub:{ar:"صحة وجمال",fr:"Santé et beauté"}},
      women:{parent:{ar:"معدات نسوية",fr:"Équipements féminins"},sub:{ar:"معدات نسوية",fr:"Équipements féminins"}},
      jewelry:{parent:{ar:"مجوهرات وإكسسوارات نسائية",fr:"Bijoux et accessoires femme"},sub:{ar:"مجوهرات وإكسسوارات نسائية",fr:"Bijoux et accessoires femme"}},
      baby:{parent:{ar:"مستلزمات الأطفال والرضع",fr:"Articles pour bébés et enfants"},sub:{ar:"مستلزمات الأطفال والرضع",fr:"Articles pour bébés et enfants"}},
      medical:{parent:{ar:"أدوات طبية",fr:"Matériel médical"},sub:{ar:"أدوات طبية",fr:"Matériel médical"}},
      carparts:{parent:{ar:"قطع غيار السيارات",fr:"Pièces automobiles"},sub:{ar:"قطع غيار السيارات",fr:"Pièces automobiles"}},
      summer:{parent:{ar:"منتجات الصيف",fr:"Produits d'été"},sub:{ar:"منتجات الصيف",fr:"Produits d'été"}},
      shaving:{parent:{ar:"آلات الحلاقة",fr:"Rasoirs et tondeuses"},sub:{ar:"آلات الحلاقة",fr:"Rasoirs et tondeuses"}},
      gifts:{parent:{ar:"هدايا متنوعة",fr:"Idées cadeaux"},sub:{ar:"هدايا متنوعة",fr:"Idées cadeaux"}},
      library:{parent:{ar:"مكتبة",fr:"Librairie"},sub:{ar:"مكتبة",fr:"Librairie"}},
      realestate:{parent:{ar:"عقارات وأراضي",fr:"Immobilier et terrains"},sub:{ar:"عقارات وأراضي",fr:"Immobilier et terrains"}},
      clearance:{parent:{ar:"تصفية مخزون",fr:"Liquidation de stock"},sub:{ar:"تصفية مخزون",fr:"Liquidation de stock"}},
      misc:{parent:{ar:"منتجات متنوعة",fr:"Produits divers"},sub:{ar:"منتجات متنوعة",fr:"Produits divers"}}
    };
    const normalized=category.toLowerCase().trim();
    const aliases={
      "أكسسوارات وإلكترونيات":"electronics",
      "اكسسوارات وإلكترونيات":"electronics",
      "إكسسوارات وإلكترونيات":"electronics",
      "accessoires et electronique":"electronics",
      "accessoires et électronique":"electronics",
      "electronics":"electronics"
    };
    const resolvedKey=catMap[normalized]?normalized:(aliases[category]||aliases[normalized]||normalized);
    // إذا كان التصنيف معروفًا في الجدول الثابت نستعمله مباشرة (أسرع، بدون انتظار شبكة).
    // إن لم يكن كذلك (تصنيفات مخصّصة أُنشئت من لوحة التحكم بمعرّف حر مثل "outils")
    // فلا نخترع نصًا من المعرّف الخام؛ بدل ذلك نبحث في الذاكرة المحلية عن اسمه الحقيقي
    // المحفوظ من زيارة سابقة، وإن لم يوجد نترك الفئة الفرعية فارغة مؤقتًا إلى حين
    // وصول اسمها الحقيقي من Firestore (بدل عرض المعرّف الخام كوميض أولي خاطئ).
    // منعًا للوميض (اسم ثابت من الكود ثم استبداله باسم Firestore الحقيقي، مثل "هواتف وإكسسواراتها" ← "هواتف"):
    // 1) إن وُجد الاسم الحقيقي في الذاكرة المحلية نعرضه فورًا. 2) وإلا لا نعرض أي اسم مؤقت، وننتظر اسم Firestore الحقيقي.
    // 3) الاسم الثابت يبقى احتياطيًا فقط إن تعذّر وصول Firestore خلال ثانيتين ونصف.
    const cachedNames=getCatNameCache();
    const cached=cachedNames[category]||cachedNames[normalized]||cachedNames[resolvedKey];
    const staticInfo=catMap[resolvedKey];
    const cachedText=cached?(cached[lang]||cached.ar||""):"";
    const staticSub=staticInfo&&staticInfo.sub?(staticInfo.sub[lang]||staticInfo.sub.ar):"";
    const parentText="";
    const subText=cachedText;
    // "parentText" مجرد تجميع عرضي لعدة تصنيفات حقيقية معًا (مثلاً "أدوات وملحقاتها" تضم tools/electronics/phones/laptops)
    // وليس له تصنيف واحد فعلي في Firestore، لذلك يبقى نصًا بدون رابط. أما تصنيف المنتج نفسه (resolvedKey)
    // فهو مفتاح حقيقي في مجموعة categories، لذلك يصبح رابطًا يفتح صفحة المتجر مفلترة على هذا التصنيف مباشرة.
    const catHref="/?category="+encodeURIComponent(resolvedKey);
    window.__crumbFinal=!!subText;
    crumbEl.innerHTML=buildCrumbHtml(parentText,subText,catHref);
    if(!subText&&staticSub){
      setTimeout(()=>{ if(!window.__crumbFinal) crumbEl.innerHTML=buildCrumbHtml("",staticSub,catHref); },2500);
    }
  }
}
// ===== شريط التنقل (Breadcrumb) — مصدر واحد للبناء =====
// السبب القديم للتكرار: "القسم الأب" و"التصنيف" كانا يُبنيان من مصدرين مختلفين
// (جدول ثابت في الكود + اسم التصنيف القادم من Firestore)، وبالنسبة لتصنيفات مثل
// "ملابس وأحذية" / "Vêtements et chaussures" النصان متطابقان تقريبًا (يختلفان فقط في
// حالة الأحرف أو المسافات أو الهمزة) فكان يظهر نفس الاسم مرتين: الرئيسية › X › X.
// الحل: نطبّع النصين ونعرض القسم الأب فقط إذا كان مختلفًا فعلًا عن التصنيف.
// تاريخ التقييم: يُخزَّن كـ ISO (YYYY-MM-DD) ويُعرض دائمًا بصيغة d/m/yyyy (مثل 23/9/2026) في العربية والفرنسية،
// والوسم dir="ltr" على العنصر يمنع اختلاط ترتيب الأرقام داخل صفحة RTL (كان يظهر 232026/9/).
function fmtReviewDate(v){
  const raw=String(v||"").trim();
  if(!raw) return "";
  let m=raw.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if(m) return `${+m[3]}/${+m[2]}/${m[1]}`;
  return raw;
}
function crumbKey(s){
  return String(s||"").normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g,"")
    .replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
    .toLowerCase().replace(/&/g,"et").replace(/[^\p{L}\p{N}]+/gu,"");
}
function buildCrumbHtml(parentText,subText,catHref){
  const parts=[`<a href="/">🏠 ${esc(pt("nav_home"))}</a>`];
  // ملاحظة: لا نعرض "القسم الأب" (مثل "أدوات وملحقاتها") — هو تجميع عرضي مُختلق ليس تصنيفًا حقيقيًا في المتجر،
  // فكان يظهر بين "الرئيسية" وتصنيف المنتج ويربك الزبون. الشريط الآن: الرئيسية › تصنيف المنتج فقط.
  if(subText) parts.push(`<span class="crumb-sep">›</span><a class="crumb-current" href="${esc(catHref)}">${esc(subText)}</a>`);
  return parts.join("");
}
// ===== منتجات مشابهة: شريط أفقي بالسحب، ويعرض فقط المنتجات التي تشبه المنتج الحالي فعلًا =====
// (Nettoyeur ← Nettoyeur، Visseuse ← Visseuse ...). لا يُعرض أي منتج غير مشابه؛ وإن لم يوجد شبيه يبقى القسم مخفيًا.
// التشابه: نفس كلمة "نوع المنتج" (أول كلمة في الاسم العربي أو الفرنسي) أو 3 كلمات مهمة مشتركة على الأقل.
// القراءة من Firestore: استعلام واحد محدود (≤30 وثيقة) بنفس التصنيف، مع تخزين مؤقت 10 دقائق في المتصفح.
// لا يمس نظام الطلبات ولا Telegram. عند أي فشل يبقى القسم مخفيًا والصفحة تعمل عاديًا.
let similarItems=[];let similarFor="";
const SIM_STOP=new Set(["le","la","les","de","des","du","un","une","et","en","pour","avec","sans","sur","au","aux","the","and","for","with","pro","kit","set","new","fil","من","في","علي","مع","الي","عن","او","ذو","ذات","قطعه"]);
function simNorm(w){
  w=w.replace(/[إأآٱ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي");
  if(w.length>5&&w.indexOf("ال")===0) w=w.slice(2);
  if(w.length>4&&w.charAt(w.length-1)==="s") w=w.slice(0,-1);
  return w;
}
function simWords(str){
  return String(str||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(simNorm)
    .filter(w=>w.length>=3&&!/\d/.test(w)&&!SIM_STOP.has(w));
}
function simProfile(x){
  const a=simWords(x.name||x.product),b=simWords(x.name_fr);
  const heads=new Set();if(a[0])heads.add(a[0]);if(b[0])heads.add(b[0]);
  return {words:new Set([...a,...b]),heads};
}
// درجة تشابه نصية بين منتجين (تُستخدم للترتيب فقط، وليست شرط استبعاد — انظر sameCategory في loadSimilarProducts)
function simScore(cur,x){
  let head=false;
  for(const h of x.heads){if(cur.heads.has(h)){head=true;break;}}
  let shared=0;
  for(const w of x.words){if(cur.words.has(w))shared++;}
  return (head?10:0)+shared*2;
}
function simAvailable(x){
  const st=(x.stock===null||x.stock===undefined||x.stock==="")?NaN:Number(x.stock);
  return x.published!==false&&!(Number.isFinite(st)&&st<=0);
}
function simTrim(id,x){
  const imgs=Array.isArray(x.images)?x.images.filter(Boolean):[];
  return {firestoreId:id,name:x.name||x.product||"",name_fr:x.name_fr||"",price:Number(x.price)||0,
    image:x.image||x.imageUrl||x.photo||imgs[0]||"",stock:(x.stock===undefined?null:x.stock),published:x.published!==false,
    oldPrice:x.oldPrice??x.old_price??x.compareAtPrice??x.compare_at_price??null,
    showReviews:x.showReviews!==false,category:x.category||""};
}
function simCacheRead(scope){
  try{const c=JSON.parse(sessionStorage.getItem("bazar_sim_"+scope)||"null");if(c&&Array.isArray(c.items)&&Date.now()-c.t<600000)return c.items;}catch(_e){}
  return null;
}
function simCacheWrite(scope,items){try{sessionStorage.setItem("bazar_sim_"+scope,JSON.stringify({t:Date.now(),items}));}catch(_e){}}
async function loadSimilarProducts(fb,db,cur){
  const boxEl=document.getElementById("similarCard");
  if(!boxEl||!cur||!fb||!db) return;
  const key=String(cur.firestoreId||cur.name||"");
  if(!key||similarFor===key) return;
  similarFor=key;
  try{
    const cat=String(cur.category||"").trim();
    const scope=(cat&&cat!=="all")?cat:"*";
    let pool=simCacheRead(scope);
    if(!pool){
      const base=fb.collection(db,"products");
      const q=scope==="*"?fb.query(base,fb.limit(30)):fb.query(base,fb.where("category","==",scope),fb.limit(30));
      const snap=await fb.getDocs(q);
      pool=[];snap.forEach(d=>pool.push(simTrim(d.id,d.data()||{})));
      simCacheWrite(scope,pool);
    }
    const curSlug=productSlugOf(cur);
    const curProfile=simProfile(cur);
    const curPrice=Number(cur.price)||0;
    const sameCategory=scope!=="*";
    // بدون فئة محدَّدة، لا أساس للتشابه سوى الكلمات المشتركة في الاسم، فنطلب وجودها فعلاً.
    if(!sameCategory&&!curProfile.words.size){boxEl.hidden=true;return;}
    const ranked=[];
    pool.forEach(x=>{
      if(!x.name||x.published===false||String(x.firestoreId)===String(cur.firestoreId||"")||productSlugOf(x)===curSlug) return;
      const sc=simScore(curProfile,simProfile(x));
      // داخل نفس الفئة: كل منتج مرشّح أصلاً (الفئة نفسها هي معيار "التشابه")، والتشابه النصي
      // يُستخدم فقط لترتيب الأقرب اسمًا أولاً. بدون فئة (scope="*") نطلب تشابهًا نصيًا حقيقيًا.
      if(!sameCategory&&sc<=0) return;
      const px=Number(x.price)||0;
      const near=curPrice>0&&px>0?1-Math.min(1,Math.abs(px-curPrice)/curPrice):0;
      ranked.push({x,score:sc+(simAvailable(x)?3:0)+near*2});
    });
    ranked.sort((a,b)=>b.score-a.score);
    similarItems=ranked.slice(0,4).map(r=>r.x);
    if(!similarItems.length){boxEl.hidden=true;return;}
    renderSimilar(boxEl,cat);
  }catch(e){
    console.warn("Similar products failed",e);
    boxEl.hidden=true;
  }
}
function renderSimilar(boxEl,cat){
  const cards=similarItems.map((x,i)=>{
    const tp=window.BazarI18n?BazarI18n.translateProduct(x):{name:x.name};
    const name=tp.name||x.name||"";
    const ok=simAvailable(x);
    const price=Number(x.price)||0;
    const oldP=Number(x.oldPrice);
    const disc=Number.isFinite(oldP)&&oldP>price&&price>0?Math.round((oldP-price)/oldP*100):0;
    const badge=!ok?`<span class="sim-badge gray">${esc(pt("badge_unavailable"))}</span>`:(disc?`<span class="sim-badge">-${disc}%</span>`:"");
    const slug=productSlugOf(x);
    // رابط أساسي نظيف مباشرة (/product/<slug>/ أو /fr/product/<slug>/) بدل product.html?id=
    // المحظور في robots.txt: بهذا الشكل يمر أي زاحف (أو نقر بزر الفأرة الأوسط/يمين "فتح
    // في تبويب جديد") مباشرة على الرابط النظيف القابل للفهرسة. إن لم توجد صفحة SSG لهذا
    // المنتج بعد، يتكفل 404.html بإعادة التحويل التلقائي إلى product.html?id= كخط دفاع أخير،
    // فلا ينكسر شيء. onclick أدناه يبقى فقط كتحسين إضافي للنقر العادي (بدون تحميل صفحة كاملة).
    const simHref=(isFrenchProductPath?"/fr/product/":"/product/")+encodeURIComponent(slug)+"/";
    return `<a class="sim-card${ok?"":" sim-off"}" draggable="false" href="${simHref}" onclick="goSimilar(event,${i})">`
      +`<div class="sim-media"><img src="${safeImg(x.image)}" alt="${esc(name)}" loading="lazy" decoding="async" draggable="false">${badge}</div>`
      +`<div class="sim-body"><h3 class="sim-name">${esc(name)}</h3>`
      +`<div class="sim-price"><span class="sim-now">${money(price)}</span>${disc?`<span class="sim-old">${money(oldP)}</span>`:""}</div></div></a>`;
  }).join("");
  const allLink=(cat&&cat!=="all")?`<a class="sim-all" href="/?category=${encodeURIComponent(cat)}">${esc(pt("similar_view_all"))}</a>`:"";
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
  boxEl.innerHTML=`<div class="sim-head"><div><h2 class="sim-title" id="similarTitle">${icon}${esc(pt("similar_title"))}</h2><p class="sim-sub">${esc(pt("similar_sub"))}</p></div>${allLink}</div><div class="sim-track" id="simTrack">${cards}</div>`;
  boxEl.hidden=false;
  initSimilarDrag(document.getElementById("simTrack"));
}
// سحب بالماوس على الكمبيوتر (على الهاتف يعمل السحب باللمس تلقائيًا). لا يفتح المنتج إن كان المستخدم يسحب فقط.
let simDragBound=false;
function initSimilarDrag(track){
  if(!track) return;
  let down=false,moved=false,sx=0,ss=0;
  track.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="mouse"||e.button!==0) return;
    down=true;moved=false;sx=e.clientX;ss=track.scrollLeft;
  });
  track.addEventListener("click",e=>{
    if(moved){e.preventDefault();e.stopPropagation();moved=false;}
  },true);
  if(simDragBound) return;
  simDragBound=true;
  window.addEventListener("pointermove",e=>{
    if(!down) return;
    const dx=e.clientX-sx;
    if(!moved&&Math.abs(dx)>5){moved=true;track.classList.add("dragging");}
    if(moved) track.scrollLeft=ss-dx;
  });
  const end=()=>{if(!down)return;down=false;track.classList.remove("dragging");};
  window.addEventListener("pointerup",end);
  window.addEventListener("pointercancel",end);
}
// نفس آلية index.html: الصفحة الجميلة /product/<slug>/ إن وُجدت، وإلا الصفحة الديناميكية product.html?id=
async function goSimilar(ev,i){
  if(ev&&(ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||ev.button===1)) return;
  const x=similarItems[i];
  if(!x) return;
  if(ev) ev.preventDefault();
  const slug=productSlugOf(x);
  const prefix=isFrenchProductPath?"/fr/product/":"/product/";
  const pretty=new URL(prefix+encodeURIComponent(slug)+"/",location.origin).href;
  // الاحتفاظ بـ lang=fr في المسار الاحتياطي عند غياب الصفحة الثابتة، حتى لا تُفتح صفحة
  // منتج فرنسية بالعربية افتراضيًا (كان الرابط السابق يهمل isFrenchProductPath هنا).
  let target=new URL("/product.html?id="+encodeURIComponent(slug)+(isFrenchProductPath?"&lang=fr":""),location.origin).href;
  try{const r=await fetch(pretty,{method:"HEAD",cache:"no-store"});if(r.ok)target=pretty;}catch(_e){}
  location.href=target;
}
window.goSimilar=goSimilar;
// 🔁 إعادة محاولة خفيفة لأي عملية Firestore قد تفشل بسبب انقطاع مؤقت في الاتصال، خصوصًا
// عند تحميل منتج من رابط قديم (product.html?id=...) لا يملك نسخة SSG احتياطية يُرجع إليها
// عند الفشل. بدون هذا، فشل شبكة عابر واحد كان يكفي لإظهار "تعذر تحميل المنتج" لمنتج موجود فعلاً.
async function withRetry(fn,attempts=3,delayMs=700){
  let lastErr;
  for(let i=0;i<attempts;i++){
    try{ return await fn(); }
    catch(e){ lastErr=e; if(i<attempts-1) await new Promise(r=>setTimeout(r,delayMs)); }
  }
  throw lastErr;
}
// يبني ذيل الرابط (?review=... + الـ hash) عند إعادة التوجيه من رابط قديم إلى الصفحة الثابتة
// الجميلة، حتى لا ينكسر رابط تقييم الزبون (?review=TOKEN) الذي قد يكون مرفقًا بالرابط القديم.
// دالة واحدة مشتركة بدل تكرار نفس السطرين في كل من redirectLegacyIdToStaticPage والتحويل
// اللاحق بعد التعرّف على المنتج داخل load().
function reviewAndHashSuffix(){
  const reviewTok=urlParams.get("review");
  return (reviewTok?"?review="+encodeURIComponent(reviewTok):"")+location.hash;
}
async function redirectLegacyIdToStaticPage(){
  // روابط قديمة من نوع product.html?id=xxx: إن كانت الصفحة الثابتة الجميلة
  // /product/xxx/ موجودة فعلاً (SSG)، نحوّل إليها فورًا قبل أي محاولة اتصال
  // بـ Firestore — فلا تتأثر هذه الروابط القديمة بأي عطل في الشبكة أو القاعدة،
  // ولا تظهر رسالة "تعذر تحميل المنتج" ما دامت الصفحة الثابتة موجودة.
  // cameFrom404: هذا الفحص بالذات (HEAD على نفس /product/<slug>/) هو ما فشل للتو
  // داخل 404.html قبل أن يُحوِّل إلى هنا — إعادته هنا طلب شبكة مهدور بلا فائدة.
  if(!queryId || pathMatch || cameFrom404) return false;
  const candidate=(isFrenchProductPath?"/fr/product/":"/product/")+encodeURIComponent(queryId)+"/";
  try{
    const res=await fetch(candidate,{method:"HEAD",cache:"no-store"});
    if(res.ok){ location.replace(candidate+reviewAndHashSuffix()); return true; }
  }catch(_e){ /* لا اتصال أو فشل الطلب: نكمل بالمسار الديناميكي المعتاد أدناه */ }
  return false;
}
// إصلاح جذري لمشكلة أرشفة روابط المنتج المعطوبة (القديمة من نوع product.html?id=xxx
// أو أي رابط منتج لم يعد له وجود): عندما تفشل الصفحة فعليًا في عرض منتج حقيقي (غير
// موجود أو تعذّر تحميله ولا توجد نسخة SSG/محلية بديلة)، نُحوّل وسم robots فورًا إلى
// noindex حتى لا تبقى مثل هذه الروابط مفهرَسة في نتائج البحث برسالة خطأ. هذا لا يمس
// إطلاقًا الصفحات الثابتة الناجحة (product/<slug>/) ولا آلية redirectLegacyIdToStaticPage
// أعلاه، لأنه يُستدعى فقط داخل مسارَي "غير موجود" و"تعذر التحميل" أدناه.
function markPageNoIndex(){
  try{
    const m=document.querySelector('meta[name="robots"]');
    if(m) m.setAttribute("content","noindex,follow");
  }catch(_e){}
}
async function load(){
  if(await redirectLegacyIdToStaticPage()) return;
  let cachedProduct=null;
  try{
    // 🐛 إصلاح: بدون id على الإطلاق (product.html مباشرة، أو ?id= فارغ)، كان الشرط
    // القديم (!id||...) يعرض دائمًا آخر منتج محفوظ في localStorage من زيارة سابقة —
    // حتى لو لم يكن له أي علاقة بالرابط الحالي، ودون أي رسالة "غير موجود". id
    // مطلوب الآن صراحة هنا حتى لا يُعرض منتج عشوائي بلا معرّف صريح في الرابط.
    const cp=JSON.parse(localStorage.getItem("bazar_selected_product")||"null");
    if(cp && id && slugMatches(cp,decodeURIComponent(id))) cachedProduct=stripLegacyRatings(cp);
  }catch(_e){}
  if(cachedProduct) render(cachedProduct);

  // fresh.json (تعديلات الأدمن الفورية): نستعمله فقط عند تعذّر Firestore (حصة Spark، انقطاع) كي لا تبقى
  // صفحة المنتج على نسخة SSG القديمة.
  const bazarFreshOverlay=async(fid)=>{
    try{
      const r=await fetch("/fresh.json",{cache:"no-store"});
      if(!r.ok)return null;
      const j=await r.json();
      const suffix="/products/"+fid;
      const ends=n=>typeof n==="string"&&n.endsWith(suffix);
      if((j.removed||[]).some(x=>x&&ends(x.name)))return{removed:true};
      const it=(j.items||[]).find(x=>x&&ends(x.name)&&x.fields);
      if(!it)return null;
      const out={};
      for(const [k,v] of Object.entries(it.fields)){
        if(!v)continue;
        if(v.stringValue!==undefined)out[k]=v.stringValue;
        else if(v.integerValue!==undefined)out[k]=Number(v.integerValue);
        else if(v.doubleValue!==undefined)out[k]=v.doubleValue;
        else if(v.booleanValue!==undefined)out[k]=v.booleanValue;
        else if(v.arrayValue)out[k]=(v.arrayValue.values||[]).map(x=>x&&x.stringValue).filter(Boolean);
      }
      return{fields:out};
    }catch(_e){return null;}
  };

  // بيانات المنتج الحقيقية كما وُلِّدت وقت البناء (SSG) — مضمَّنة في هذه الصفحة
  // نفسها (انظر scripts/generate_static_products.py). إن وُجدت ولها firestoreId
  // مطابق، فهي مصدر العرض الفوري بدون أي طلب شبكة على الإطلاق، بدل الاعتماد
  // على استعلام Firestore إضافي (أو الأسوأ: تحميل كل مجموعة products) في كل زيارة.
  let staticProduct=null;
  try{
    const tag=document.getElementById("bazar-static-product");
    if(tag){
      const sp=JSON.parse(tag.textContent);
      // نفس الإصلاح: id مطلوب صراحة (انظر التعليق أعلاه على cachedProduct).
      if(sp && sp.firestoreId && id && slugMatches(sp,decodeURIComponent(id))) staticProduct=stripLegacyRatings(sp);
    }
  }catch(_e){}
  if(staticProduct && !cachedProduct) render(staticProduct);

  try{
    const {initializeApp,getFirestore,doc,getDoc,collection,getDocs,query,where,limit,setDoc,updateDoc,increment,serverTimestamp}=await getFirebase();
    const app=initializeApp(firebaseConfig);
    const db=getFirestore(app);
    window.__bazarDb=db;
    trackSiteVisit(db,doc,setDoc,increment,serverTimestamp);
    loadShippingRatesData(db).then(()=>{ if(document.getElementById("wilaya").value) updateTotal(); });
    let p=null;
    // true فقط إذا أكّد Firestore أن وثيقة المنتج لم تعد موجودة (حُذف بعد توليد الصفحة الثابتة).
    let productGone=false;
    let fsFailed=false; // تعذّرت قراءة Firestore
    if(staticProduct){
      // الصفحة تملك أصلاً بيانات المنتج الحقيقية (مُضمَّنة وقت البناء)، فلا حاجة
      // لأي استعلام (where/slug) ولا لتحميل المجموعة كاملة. نكتفي بقراءة وثيقة
      // واحدة بمعرّفها المباشر — أرخص عملية ممكنة على Firestore — فقط لتحديث
      // السعر/المخزون إن تغيّرا بعد توليد الصفحة. عند أي فشل (لا اتصال، إلخ)
      // تبقى بيانات SSG المعروضة أصلاً هي المستخدمة، دون أي انقطاع للزبون.
      try{
        const snap=await getDoc(doc(db,"products",staticProduct.firestoreId));
        if(snap.exists()) p={...snap.data(),firestoreId:snap.id};
        else productGone=true;
      }catch(e){fsFailed=true;}
      // نرجع لبيانات SSG فقط عند تعذّر الاتصال، لا عندما يؤكّد Firestore أن المنتج حُذف.
      if(!p && !productGone) p=staticProduct;
      if(fsFailed && staticProduct){
        const fo=await bazarFreshOverlay(staticProduct.firestoreId);
        if(fo&&fo.removed){ productGone=true; p=null; }
        else if(fo&&fo.fields){ p={...(p||staticProduct),...fo.fields,firestoreId:staticProduct.firestoreId}; }
      }
    }else if(id){
      // مسار احتياطي فقط للصفحات القديمة التي لم تُعَد توليدها بعد بالنسخة
      // الجديدة (بدون بيانات SSG مُضمَّنة). الصفحات المُولَّدة حديثًا تدخل من
      // الفرع أعلاه ولا تحتاج أيًا من هذه الطلبات الإضافية.
      // الروابط الجديدة هي slug؛ لا نرسل طلب Firestore إضافي لها.
      // نحتفظ بـ getDoc فقط للروابط القديمة التي كانت تحتوي على Firestore ID.
      // كل عملية شبكة هنا مغلّفة بـ withRetry: رابط قديم بلا نسخة SSG احتياطية لا يجب
      // أن يُظهر "تعذر تحميل المنتج" لمجرد انقطاع شبكة عابر، طالما المنتج موجود فعلاً.
      const isLegacyFirestoreId=/^[A-Za-z0-9]{20}$/.test(id);
      if(isLegacyFirestoreId){
        try{
          const snap=await withRetry(()=>getDoc(doc(db,"products",id)));
          if(snap.exists()) p={...snap.data(),firestoreId:snap.id};
        }catch(e){}
      }
      if(!p){
        const wanted=decodeURIComponent(id);
        // الوصول المباشر: كل منتج يملك الآن حقل "slug" مخزَّن في وثيقته (يُكتب من
        // لوحة التحكم عند الإضافة/التعديل). هذا الاستعلام يقرأ وثيقة واحدة فقط
        // بدل تحميل مجموعة products كاملة عند كل زيارة لصفحة منتج.
        try{
          const bySlug=await withRetry(()=>getDocs(query(collection(db,"products"),where("slug","==",wanted),limit(1))));
          if(!bySlug.empty){
            const snap=bySlug.docs[0];
            p={...snap.data(),firestoreId:snap.id};
          }
        }catch(e){}
        // خط احتياطي فقط للمنتجات القديمة التي لم يُحفَظ لها بعد حقل "slug"
        // (قبل تشغيل أداة "إصلاح روابط المنتجات" من لوحة التحكم، أو لحظيًا قبل
        // أن تُحفظ. يقرأ المجموعة كاملة مرة واحدة، ثم لن يُستدعى مجددًا لهذا
        // المنتج بمجرد إصلاح حقل slug الخاص به.
        // لا يُنفَّذ عند القدوم من 404.html (cameFrom404): أي منتج منشور حاليًا
        // يملك حقل slug أصلاً (يُكتب من لوحة التحكم عند الإنشاء)، فاستعلام
        // slug أعلاه كافٍ لإيجاده إن كان موجودًا؛ تخطي هذا المسح الكامل هنا
        // يعني ظهور "المنتج غير موجود" لمنتج محذوف فورًا بدل انتظار تحميل كل
        // المنتجات. الروابط القديمة العادية (?id= بدون nf=1) تبقى تستفيد من هذا
        // الاحتياط كما كان تمامًا.
        if(!p && !cameFrom404){
          try{
            const all=await withRetry(()=>getDocs(collection(db,"products")));
            all.forEach(snap=>{
              if(p)return;
              const data=snap.data();
              if(slugMatches({...data,firestoreId:snap.id},wanted) || String(data.name||data.product||"").toLowerCase()===wanted.toLowerCase()) p={...data,firestoreId:snap.id};
            });
          }catch(e){}
        }
      }
      // 🔀 إعادة توجيه احترافية للروابط القديمة (product.html?id=...): بمجرد التعرّف على
      // هوية المنتج الحقيقية (سواء عبر Firestore ID القديم، أو حقل slug، أو المسح الاحتياطي
      // بالاسم)، إن كانت صفحته الثابتة الجميلة (/product/<slug>/) موجودة فعلاً، نحوّل المتصفح
      // إليها مباشرة بدل إبقائه على الرابط القديم — بنفس منطق redirectLegacyIdToStaticPage
      // أعلاه، لكن بعد معرفة الـ slug الحقيقي بدل الاعتماد على تطابقه مصادفةً مع queryId.
      // إن لم توجد الصفحة الثابتة بعد (لم يُعِد SSG توليدها)، نبقى على المسار الديناميكي
      // الحالي بدون أي تحويل، تفاديًا لتحويل الزائر نحو رابط غير موجود (404).
      if(p && queryId && !pathMatch){
        try{
          const realSlug=productSlugOf(p);
          const pretty=(isFrenchProductPath?"/fr/product/":"/product/")+encodeURIComponent(realSlug)+"/";
          const res=await fetch(pretty,{method:"HEAD",cache:"no-store"});
          if(res.ok){ location.replace(pretty+reviewAndHashSuffix()); return; }
        }catch(_e){ /* لا اتصال أو فشل الطلب: نكمل بعرض المنتج على رابطه الحالي أدناه */ }
      }
    }
    if(p){
      stripLegacyRatings(p); // تجاهل أي تقييم يدوي قديم؛ التقييمات الحقيقية تُضاف بعد قليل من مجموعة reviews
      try{localStorage.setItem("bazar_selected_product",JSON.stringify(p));}catch(_e){}
      // ===== تقييمات حقيقية منشورة فقط (approved == true) من مجموعة reviews =====
      // نجلبها قبل render() الأول القائم على بيانات Firestore الحقيقية حتى يظهر
      // المعدل الحقيقي وبطاقات المراجعات وبيانات SEO (JSON-LD) متطابقة تمامًا.
      try{
        if(p.firestoreId){
          const revQ=query(collection(db,"reviews"),where("productId","==",p.firestoreId),where("approved","==",true));
          const revSnap=await getDocs(revQ);
          const raw=revSnap.docs.map(d=>d.data()||{});
          raw.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
          p.reviews=raw.map(rd=>({
            verified:rd.verified===true,
            author:String(rd.authorName||"").trim()||"زبون",
            text:String(rd.text||"").trim(),
            ratingValue:Number(rd.ratingValue),
            datePublished:rd.createdAt?.seconds?(d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"))(new Date(rd.createdAt.seconds*1000)):""
          }));
        }
      }catch(e){console.error("reviews fetch failed",e);}
      window.__bazarCurrentProduct=p;
      trackProductView(db,doc,setDoc,updateDoc,increment,serverTimestamp,p.firestoreId,p.name||p.product);
      render(p);
      loadSimilarProducts({collection,getDocs,query,where,limit},db,p);
      // جلب التصنيف من Firestore حتى يظهر اسم التصنيف الصحيح حتى لو كان
      // المفتاح مختلفًا عن الاسم (أو إذا كان التصنيف مخصصًا من لوحة التحكم).
      try{
        const catValue=String(p.category||"").trim();
        if(catValue){
          const catSnap=await getDoc(doc(db,"categories",catValue));
          if(catSnap.exists()){
            const cd=catSnap.data()||{};
            const catNameAr=String(cd.name||"").trim();
            const catNameFr=String(cd.name_fr||"").trim();
            const lang=window.BazarI18n?BazarI18n.getLang():"ar";
            // إن لم يتوفر اسم فرنسي للتصنيف في Firestore نرجع للاسم العربي كحل احتياطي
            // بدل ترك الشريط فارغًا.
            const catName=(lang==="fr"&&catNameFr)?catNameFr:catNameAr;
            const catKey=catSnap.id;
            const aliasKey=catKey||catValue;
            // نحفظ الاسم الحقيقي (بالعربية والفرنسية) في الذاكرة المحلية حتى لا يحدث
            // أي وميض في الزيارات القادمة لنفس هذا التصنيف (انظر render أعلاه).
            setCatNameCache(aliasKey,catNameAr,catNameFr);
            const crumb=document.getElementById("crumb");
            if(crumb && catName){
              const parentMap={
                electronics:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},
                phones:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},
                laptops:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},
                tools:{ar:"أدوات وملحقاتها",fr:"Outils et accessoires"},
                home:{ar:"المنزل والمطبخ",fr:"Maison et cuisine"},
                clothes:{ar:"ملابس وأحذية",fr:"Vêtements et chaussures"},
                beauty:{ar:"صحة وجمال",fr:"Santé et beauté"},
                women:{ar:"معدات نسوية",fr:"Équipements féminins"},
                jewelry:{ar:"مجوهرات وإكسسوارات نسائية",fr:"Bijoux et accessoires femme"},
                baby:{ar:"مستلزمات الأطفال والرضع",fr:"Articles pour bébés et enfants"},
                medical:{ar:"أدوات طبية",fr:"Matériel médical"},
                carparts:{ar:"قطع غيار السيارات",fr:"Pièces automobiles"},
                summer:{ar:"منتجات الصيف",fr:"Produits d'été"},
                shaving:{ar:"آلات الحلاقة",fr:"Rasoirs et tondeuses"},
                gifts:{ar:"هدايا متنوعة",fr:"Idées cadeaux"},
                library:{ar:"مكتبة",fr:"Librairie"},
                realestate:{ar:"عقارات وأراضي",fr:"Immobilier et terrains"},
                clearance:{ar:"تصفية مخزون",fr:"Liquidation de stock"},
                misc:{ar:"منتجات متنوعة",fr:"Produits divers"}
              };
              const parentInfo=parentMap[aliasKey];
              const parent=parentInfo?(parentInfo[lang]||parentInfo.ar):"";
              // aliasKey هو معرّف التصنيف الحقيقي في مجموعة categories، فنستعمله لبناء رابط
              // يفتح صفحة المتجر مفلترة مباشرة على هذا التصنيف (نفس آلية ?category= في index.html).
              const catHref="/?category="+encodeURIComponent(aliasKey);
              window.__crumbFinal=true;
              crumb.innerHTML=buildCrumbHtml(parent,catName,catHref);
            }
          }
        }
      }catch(_catErr){ /* يبقى التصنيف الاحتياطي الظاهر */ }
    }else if(productGone || id || (!cachedProduct && !staticProduct)){
      // Firestore أجاب ولا يوجد منتج بهذا الرابط (حُذف): لا نُبقي نسخة قديمة معروضة من SSG أو من الذاكرة المحلية.
      try{localStorage.removeItem("bazar_selected_product");}catch(_e){}
      markPageNoIndex();
      box.innerHTML='<div class="error"><h2>'+esc(pt("product_not_found_title"))+'</h2><p>'+esc(pt("product_not_found_desc"))+'</p><a class="back" href="/">'+esc(pt("back_to_store"))+'</a></div>';
    }
  }catch(e){
    console.error(e);
    // إن كانت بيانات المنتج ظاهرة أصلاً (من SSG أو من ذاكرة التصفح المحلية)، لا
    // نمسحها برسالة خطأ فقط لأن Firestore فشل في تحديثها — تبقى النسخة المعروضة
    // صحيحة وكاملة للزبون.
    if(!cachedProduct && !staticProduct){
      markPageNoIndex();
      box.innerHTML='<div class="error"><h2>'+esc(pt("product_load_failed_title"))+'</h2><p>'+esc(pt("product_load_failed_desc"))+'</p><a class="back" href="/">'+esc(pt("back_to_store"))+'</a></div>';
    }
  }
}
load();

;(function(){try{var a=document.querySelector('.checkout-links a[href^="/policies.html"]');if(a)a.addEventListener("click",function(){a.href="/policies.html?back="+encodeURIComponent(location.pathname+location.search)+"#returns";});}catch(e){}})();



// ===== تحذير المحظورين: يظهر بدل «هل أنت متأكد» ولا يظهر لغيرهم =====
const BAZAR_WA_NUMBER="213542195834";
let bzBlockCache={key:"",p:null};
function bazarBlockProbe(n,ph){
  const key=ph+"|"+String(n||"").trim().toLowerCase();
  if(bzBlockCache.key===key&&bzBlockCache.p)return bzBlockCache.p;
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),4000);
  // text/plain = طلب بسيط بلا preflight. أي فشل = غير محظور (الـ Worker يفرض الحظر الفعلي عند إرسال الطلب).
  const pr=fetch("https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev/check-blocked",{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({customerName:String(n||"").trim(),customerPhone:ph}),signal:ctrl.signal})
    .then(r=>r.json()).then(b=>!!(b&&b.blocked===true)).catch(()=>false).finally(()=>clearTimeout(timer));
  bzBlockCache={key,p:pr};
  return pr;
}
(function(){
  const co=document.getElementById("checkout");if(!co)return;
  let t=null;
  ["input","change"].forEach(ev=>co.addEventListener(ev,()=>{
    clearTimeout(t);
    t=setTimeout(()=>{
      try{
        const n=(document.getElementById("customerName")||{}).value||"";
        const ph=bazarNormPhone((document.getElementById("customerPhone")||{}).value||"");
        if(n.trim().length>=2&&/^0[5-7][0-9]{8}$/.test(ph))bazarBlockProbe(n,ph);
      }catch(_e){}
    },800);
  }));
})();
function bazarShowBlockedWarning(){
  if(document.getElementById("bazarBlockedOverlay"))return;
  const fr=(window.BazarI18n?BazarI18n.getLang():"ar")==="fr";
  const wa="https://wa.me/"+BAZAR_WA_NUMBER+"?text="+encodeURIComponent(fr?"Bonjour, j'ai une question concernant l'enregistrement d'une commande.":"السلام عليكم، لدي استفسار بخصوص تسجيل طلبية.");
  const ov=document.createElement("div");
  ov.id="bazarBlockedOverlay";
  ov.setAttribute("role","alertdialog");
  ov.setAttribute("aria-modal","true");
  ov.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit";
  ov.innerHTML=
    '<div style="background:#fff;border-radius:18px;max-width:380px;width:100%;padding:24px 20px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3);direction:'+(fr?"ltr":"rtl")+'">'+
      '<div style="font-size:40px;line-height:1">⛔</div>'+
      '<h3 style="margin:10px 0 8px;font-size:18px;color:#b42318">'+(fr?"Vous ne pouvez pas passer de commande":"لا يمكنك تسجيل طلبية")+'</h3>'+
      '<p style="margin:0 0 18px;font-size:14px;line-height:1.8;color:#475467">'+(fr?"Pour toute question, écrivez-nous sur WhatsApp.":"للاستفسار راسلنا على واتساب.")+'</p>'+
      '<a href="'+wa+'" target="_blank" rel="noopener" style="display:block;padding:12px;border-radius:12px;background:#16a34a;color:#fff;font-weight:700;font-size:15px;text-decoration:none;margin-bottom:10px">💬 '+(fr?"Écrire sur WhatsApp":"مراسلتنا على واتساب")+'</a>'+
      '<button type="button" data-close="1" style="width:100%;padding:11px;border-radius:12px;border:1px solid #d0d5dd;background:#f9fafb;color:#344054;font-weight:700;font-size:14px;cursor:pointer">'+(fr?"Fermer":"إغلاق")+'</button>'+
    '</div>';
  const close=()=>{document.removeEventListener("keydown",onKey);ov.remove();};
  const onKey=e=>{if(e.key==="Escape")close();};
  ov.addEventListener("click",e=>{if(e.target===ov||e.target.closest("[data-close]"))close();});
  document.addEventListener("keydown",onKey);
  document.body.appendChild(ov);
}

// ===== تأكيد نية الشراء (نعم / لا) قبل إرسال الطلب =====
function bazarConfirmOrderIntent(){
  return new Promise(resolve=>{
    if(document.getElementById("bazarConfirmOverlay")) return resolve(false);
    const ov=document.createElement("div");
    ov.id="bazarConfirmOverlay";
    ov.setAttribute("role","dialog");
    ov.setAttribute("aria-modal","true");
    ov.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;overflow-y:auto";
    ov.innerHTML=
      '<div style="background:#fff;border-radius:18px;max-width:380px;width:100%;padding:24px 20px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3);direction:rtl;margin:auto">'+
        '<div style="font-size:40px;line-height:1">🛒</div>'+
        '<h3 style="margin:10px 0 6px;font-size:18px;color:#1c2b40">هل أنت متأكد أنك تريد تأكيد هذا الطلب؟</h3>'+
        '<p style="margin:0 0 4px;font-size:13px;color:#667085">الدفع عند الاستلام، لن تدفع أي شيء الآن.</p>'+
        '<p style="margin:0 0 14px;font-size:12px;color:#98a2b3;direction:ltr">Confirmez-vous vraiment cette commande ? Paiement à la livraison.</p>'+
        '<div style="background:#fff7ed;border:1px solid #fdba74;border-radius:12px;padding:12px;margin:0 0 14px;text-align:right">'+
          '<p style="margin:0 0 6px;font-weight:700;color:#9a3412;font-size:13px">⚠️ تنبيه مهم</p>'+
          '<p style="margin:0 0 8px;font-size:12.5px;line-height:1.8;color:#7c2d12">إذا سبق لك طلب هذا المنتج من متجر آخر، يرجى عدم تأكيد هذه الطلبية. فتكرار الطلب ثم إلغاؤه يسبب خسائر للمتجر ويؤخر طلبيات الزبائن الآخرين الذين ينتظرون توصيل مشترياتهم.</p>'+
          '<p style="margin:0;font-size:11.5px;line-height:1.6;color:#9a3412;direction:ltr;text-align:left">Si vous avez déjà commandé ce produit ailleurs, merci de ne pas confirmer. Une commande en double puis annulée nous cause des pertes et retarde les autres clients.</p>'+
        '</div>'+
        '<label style="display:flex;align-items:flex-start;gap:8px;margin:0 0 16px;cursor:pointer;text-align:right;font-size:13px;color:#344054;line-height:1.7">'+
          '<input type="checkbox" id="bazarConfirmCheck" style="margin-top:5px;width:16px;height:16px;flex-shrink:0;accent-color:#16a34a;cursor:pointer">'+
          '<span>أؤكد أنني لم أطلب هذا المنتج من متجر آخر</span>'+
        '</label>'+
        '<div style="display:flex;gap:10px">'+
          '<button type="button" data-ans="no" style="flex:1;padding:12px;border-radius:12px;border:1px solid #d0d5dd;background:#f9fafb;color:#344054;font-weight:700;font-size:15px;cursor:pointer">❌ لا</button>'+
          '<button type="button" data-ans="yes" id="bazarConfirmYes" disabled style="flex:1;padding:12px;border-radius:12px;border:0;background:#16a34a;color:#fff;font-weight:700;font-size:15px;cursor:not-allowed;opacity:.45">✅ نعم</button>'+
        '</div>'+
      '</div>';
    const yes=ov.querySelector("#bazarConfirmYes");
    const chk=ov.querySelector("#bazarConfirmCheck");
    chk.addEventListener("change",()=>{
      yes.disabled=!chk.checked;
      yes.style.opacity=chk.checked?"1":".45";
      yes.style.cursor=chk.checked?"pointer":"not-allowed";
    });
    const close=ans=>{
      document.removeEventListener("keydown",onKey);
      ov.remove();
      resolve(ans);
    };
    const onKey=e=>{ if(e.key==="Escape") close(false); };
    ov.addEventListener("click",e=>{
      if(e.target===ov) return close(false);
      const b=e.target.closest("button[data-ans]");
      if(!b) return;
      if(b.dataset.ans==="yes"){ if(chk.checked) close(true); return; }
      close(false);
    });
    document.addEventListener("keydown",onKey);
    document.body.appendChild(ov);
    chk.focus();
  });
}

// ===== توثيق الهوية قبل تأكيد الطلب (لمنتجات آلات الآيس كريم فقط) =====
const BAZAR_ID_SLOTS=[
  {slot:"id_front",ar:"بطاقة التعريف (الوجه الأمامي فقط)",fr:"Carte d’identité (recto uniquement)"}
];
function bazarCompressImage(file){
  return new Promise((resolve,reject)=>{
    const fr=new FileReader();
    fr.onerror=()=>reject(new Error("read"));
    fr.onload=()=>{
      const img=new Image();
      img.onerror=()=>reject(new Error("decode"));
      img.onload=()=>{
        const attempts=[[1280,0.72],[960,0.6],[800,0.5]];
        for(const [max,q] of attempts){
          const k=Math.min(1,max/Math.max(img.width,img.height));
          const c=document.createElement("canvas");
          c.width=Math.max(1,Math.round(img.width*k));
          c.height=Math.max(1,Math.round(img.height*k));
          c.getContext("2d").drawImage(img,0,0,c.width,c.height);
          const url=c.toDataURL("image/jpeg",q);
          if(url.length<=600000) return resolve(url);
        }
        reject(new Error("too_large"));
      };
      img.src=fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function bazarEncodeCrop(src,sx,sy,sw,sh){
  const attempts=[[1280,0.82],[1100,0.72],[900,0.62],[720,0.5]];
  for(const [max,q] of attempts){
    const w=Math.min(max,Math.round(sw)), h=Math.max(1,Math.round(w*sh/sw));
    const c=document.createElement("canvas"); c.width=w; c.height=h;
    c.getContext("2d").drawImage(src,sx,sy,sw,sh,0,0,w,h);
    const url=c.toDataURL("image/jpeg",q);
    if(url.length<=600000) return url;
  }
  return null;
}
// شاشة كاميرا كاملة (على نمط توثيق الحساب): إطار بطاقة + زر التقاط، ثم مراجعة وموافقة وإرسال
function bazarCollectIdentity(){
  return new Promise(resolve=>{
    if(document.getElementById("bazarIdOverlay")) return resolve(null);
    let stream=null, shot=null, finished=false;
    const ov=document.createElement("div");
    ov.id="bazarIdOverlay";
    ov.setAttribute("role","dialog");
    ov.setAttribute("aria-modal","true");
    ov.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;font-family:inherit;direction:rtl;height:100vh;height:100dvh";
    const fs=(min,vw)=>"font-size:"+min+"px;font-size:max("+min+"px,"+vw+"vw);";
    const corner=(pos)=>'<span style="position:absolute;width:34px;height:34px;border:5px solid #fff;'+pos+'"></span>';
    ov.innerHTML=
      '<div style="flex:0 0 auto;display:flex;justify-content:space-between;align-items:center;padding:14px 18px">'
        +'<button type="button" data-act="close" aria-label="إغلاق" style="background:none;border:0;color:#fff;'+fs(30,7.5)+'line-height:1;cursor:pointer;padding:4px 8px">✕</button>'
        +'<button type="button" data-act="help" style="background:none;border:0;color:#fff;'+fs(17,4.4)+'font-weight:600;cursor:pointer;padding:4px 8px">مساعدة</button>'
      +'</div>'
      +'<div id="bzIdStage" style="position:relative;flex:1 1 auto;min-height:0;border-radius:26px;overflow:hidden;background:#111;margin:0 2px">'
        +'<video id="bzIdVideo" playsinline muted autoplay style="position:absolute;top:0;left:0;right:0;bottom:0;width:100%;height:100%;object-fit:cover"></video>'
        +'<img id="bzIdShot" alt="" style="display:none;position:absolute;top:0;left:0;right:0;bottom:0;width:100%;height:100%;object-fit:contain;background:#000">'
        +'<div id="bzIdFrame" style="position:absolute;left:50%;top:44%;width:88%;max-height:70%;aspect-ratio:1.586;transform:translate(-50%,-50%);border-radius:18px;box-shadow:0 0 0 200vmax rgba(0,0,0,.45)">'
          +corner("top:-10px;left:-10px;border-right:0;border-bottom:0;border-top-left-radius:24px")
          +corner("top:-10px;right:-10px;border-left:0;border-bottom:0;border-top-right-radius:24px")
          +corner("bottom:-10px;left:-10px;border-right:0;border-top:0;border-bottom-left-radius:24px")
          +corner("bottom:-10px;right:-10px;border-left:0;border-top:0;border-bottom-right-radius:24px")
        +'</div>'
        +'<div id="bzIdCaption" style="position:absolute;left:0;right:0;bottom:7%;text-align:center;'+fs(22,5.6)+'font-weight:700;text-shadow:0 2px 8px rgba(0,0,0,.8);padding:0 16px">ضع بطاقة هويتك في الإطار<div style="'+fs(14,3.6)+'font-weight:500;margin-top:6px;opacity:.9">الوجه الأمامي فقط</div></div>'
        +'<div id="bzIdMsg" style="display:none;position:absolute;top:0;left:0;right:0;bottom:0;align-items:center;justify-content:center;text-align:center;padding:28px;line-height:1.9;'+fs(16,4.2)+'background:rgba(0,0,0,.85)"></div>'
        +'<div id="bzIdHelp" style="display:none;position:absolute;top:0;left:0;right:0;bottom:0;align-items:center;justify-content:center;text-align:center;padding:28px;line-height:2;'+fs(16,4.2)+'background:rgba(0,0,0,.88)">ضع الوجه الأمامي لبطاقة التعريف داخل الإطار، في مكان مضاء، وتأكد أن الاسم والصورة واضحان دون انعكاس ضوء.<br>تُستعمل الصورة لتجهيز بطاقة الضمان الخاصة بآلة الآيس كريم فقط.<br><button type="button" data-act="helpclose" style="margin-top:14px;padding:10px 22px;border-radius:12px;border:0;background:#fff;color:#111;font-weight:700;cursor:pointer">حسنًا</button></div>'
      +'</div>'
      +'<div id="bzIdBottom" style="flex:0 0 auto"></div>';
    document.body.appendChild(ov);
    const $=s=>ov.querySelector(s);
    const stage=$("#bzIdStage"), video=$("#bzIdVideo"), frame=$("#bzIdFrame"), shotImg=$("#bzIdShot"), caption=$("#bzIdCaption"), msg=$("#bzIdMsg"), help=$("#bzIdHelp"), bottom=$("#bzIdBottom");
    const fitShot=()=>{
      try{
        const nw=shotImg.naturalWidth, nh=shotImg.naturalHeight; if(!nw||!nh) return;
        const h=Math.min(stage.clientWidth*nh/nw, window.innerHeight*0.42);
        stage.style.height=Math.round(h)+"px";
      }catch(e){}
    };
    shotImg.addEventListener("load",()=>{ if(shot) fitShot(); });
    const stopStream=()=>{ if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; } video.srcObject=null; };
    const finish=val=>{ if(finished) return; finished=true; stopStream(); document.removeEventListener("keydown",onKey); window.removeEventListener("resize",fitFrame); ov.remove(); resolve(val); };
    const onKey=e=>{ if(e.key==="Escape") finish(null); };
    document.addEventListener("keydown",onKey);

    const setMode=mode=>{
      const cam=mode==="cam", review=mode==="review", fb=mode==="fallback";
      video.style.display=cam?"block":"none";
      frame.style.display=cam?"block":"none";
      caption.style.display=cam?"block":"none";
      shotImg.style.display=review?"block":"none";
      msg.style.display=fb?"flex":"none";
      const hb=$('[data-act="help"]'); if(hb) hb.style.visibility=review?"hidden":"visible";
      if(review){
        // مراجعة: الصورة والنص والموافقة كتلة واحدة متوسطة في الشاشة
        stage.style.flex="0 0 auto"; stage.style.height="38vh"; stage.style.height="38dvh"; stage.style.margin="auto 14px 0";
        fitShot();
      }else{
        stage.style.flex="1 1 auto"; stage.style.height=""; stage.style.margin="0 2px";
      }
      if(cam){
        bottom.style.cssText="padding:22px 0 30px;display:flex;justify-content:center";
        bottom.innerHTML='<button type="button" data-act="shoot" aria-label="التقاط" style="width:84px;height:84px;border-radius:50%;border:6px solid #6b6b6b;background:#fff;cursor:pointer;padding:0;box-shadow:inset 0 0 0 4px #fff"></button>';
      }else if(review){
        bottom.style.cssText="padding:14px 16px 0;margin-bottom:auto";
        bottom.innerHTML='<p style="margin:0 0 12px;'+fs(15,4)+'color:#e2e8f0;line-height:1.8;text-align:center">لتجهيز بطاقة الضمان الخاصة بآلة الآيس كريم (Machine Ice Cream) — تُستعمل الصورة لهذا الغرض ولتأكيد طلبك فقط.</p>'
          +'<label for="bzIdConsent" style="display:flex;align-items:center;justify-content:center;gap:14px;margin:0 0 16px;padding:14px 16px;border:2px solid #22c55e;border-radius:16px;background:rgba(34,197,94,.12);cursor:pointer;text-align:center">'
            +'<input type="checkbox" id="bzIdConsent" style="flex:0 0 auto;width:30px;height:30px;width:max(30px,7.5vw);height:max(30px,7.5vw);margin:0;accent-color:#22c55e;cursor:pointer">'
            +'<span style="'+fs(16,4.2)+'color:#fff;font-weight:700;line-height:1.7">أوافق على استخدام هذه الصورة لتجهيز بطاقة الضمان والتحقق من طلبي فقط.<br><span style="'+fs(13,3.4)+'font-weight:400;color:#cbd5e1">J’accepte que cette photo serve uniquement à préparer ma carte de garantie et vérifier ma commande.</span></span></label>'
          +'<div style="display:flex;gap:10px"><button type="button" data-act="retake" style="flex:1;padding:15px 8px;border-radius:14px;border:1px solid #64748b;background:transparent;color:#fff;'+fs(16,4.2)+'font-weight:700;cursor:pointer">إعادة التصوير</button>'
          +'<button type="button" data-act="send" disabled style="flex:1.3;padding:15px 8px;border-radius:14px;border:0;background:#16a34a;color:#fff;'+fs(16,4.2)+'font-weight:700;opacity:.45;cursor:not-allowed">إرسال الطلب ✅</button></div>';
        const consent=$("#bzIdConsent"), send=$('[data-act="send"]');
        consent.addEventListener("change",()=>{ send.disabled=!consent.checked; send.style.opacity=consent.checked?"1":".45"; send.style.cursor=consent.checked?"pointer":"not-allowed"; });
      }else{
        bottom.style.cssText="padding:18px 18px 28px;display:flex;justify-content:center;flex-wrap:wrap";
        bottom.innerHTML='<label style="display:inline-block;margin:4px;padding:14px 22px;border-radius:14px;background:#fff;color:#111;font-weight:700;cursor:pointer">📷 التقاط أو اختيار صورة<input type="file" accept="image/*" capture="environment" id="bzIdFile" style="display:none"></label>'
          +'<button type="button" data-act="retrycam" style="margin:4px;padding:14px 22px;border-radius:14px;border:1px solid #6b7280;background:transparent;color:#fff;font-weight:700;cursor:pointer">إعادة المحاولة</button>';
        $("#bzIdFile").addEventListener("change",async e=>{
          const f=e.target.files&&e.target.files[0]; if(!f) return;
          try{ shot=await bazarCompressImage(f); shotImg.src=shot; setMode("review"); }
          catch(err){ toast("تعذر معالجة الصورة، جرّب صورة أخرى",4500); e.target.value=""; }
        });
      }
    };
    const showFallback=reason=>{
      msg.innerHTML=reason||"تعذّر فتح الكاميرا. اضغط الزر أدناه لالتقاط صورة الوجه الأمامي لبطاقة التعريف.";
      setMode("fallback");
    };
    const fitFrame=()=>{ try{ if(window.CSS&&CSS.supports&&CSS.supports("aspect-ratio","1")) return; const w=frame.offsetWidth; if(w) frame.style.height=Math.round(w/1.586)+"px"; }catch(e){} };
    window.addEventListener("resize",fitFrame);
    const getMedia=constraints=>{
      const md=navigator.mediaDevices;
      if(md&&md.getUserMedia) return md.getUserMedia(constraints);
      const legacy=navigator.getUserMedia||navigator.webkitGetUserMedia||navigator.mozGetUserMedia||navigator.msGetUserMedia;
      if(!legacy) return Promise.reject(Object.assign(new Error("nocam"),{name:"NotSupportedError"}));
      return new Promise((ok,no)=>legacy.call(navigator,constraints,ok,no));
    };
    const openStream=async()=>{
      // محاولات متدرجة: كاميرا خلفية بدقة عالية ← كاميرا خلفية ← أي كاميرا (متصفحات وأجهزة قديمة)
      const tries=[
        {video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false},
        {video:{facingMode:"environment"},audio:false},
        {video:true,audio:false}
      ];
      let lastErr=null;
      for(const c of tries){
        try{ return await getMedia(c); }
        catch(e){
          lastErr=e;
          if(e&&(e.name==="NotAllowedError"||e.name==="PermissionDeniedError"||e.name==="SecurityError"||e.name==="NotSupportedError")) break;
        }
      }
      throw lastErr||new Error("nocam");
    };
    const startCamera=async()=>{
      setMode("cam"); fitFrame();
      try{
        if(window.isSecureContext===false) throw Object.assign(new Error("insecure"),{name:"SecurityError"});
        stream=await openStream();
        if(finished){ stopStream(); return; }
        video.setAttribute("playsinline",""); video.setAttribute("webkit-playsinline",""); video.muted=true;
        if("srcObject" in video) video.srcObject=stream;
        else video.src=(window.URL||window.webkitURL).createObjectURL(stream);
        try{ await video.play(); }catch(e){}
        setTimeout(fitFrame,50);
      }catch(e){
        const n=e&&e.name;
        const denied=n==="NotAllowedError"||n==="PermissionDeniedError";
        let m;
        if(denied) m="لم يُسمح للموقع باستعمال الكاميرا.<br>اضغط 🔒 بجانب رابط الموقع ← الأذونات ← الكاميرا ← سماح، ثم اضغط «إعادة المحاولة». أو التقط الصورة بالزر أدناه.";
        else if(n==="NotFoundError"||n==="DevicesNotFoundError") m="لم يتم العثور على كاميرا في هذا الجهاز. استعمل الزر أدناه لاختيار صورة.";
        else if(n==="NotReadableError"||n==="TrackStartError") m="الكاميرا مستعملة من تطبيق آخر. أغلق التطبيقات الأخرى ثم أعد المحاولة، أو استعمل الزر أدناه.";
        else m="تعذّر فتح الكاميرا داخل هذا المتصفح. اضغط الزر أدناه لالتقاط صورة الوجه الأمامي لبطاقة التعريف.";
        showFallback(m);
      }
    };
    const capture=()=>{
      if(!video.videoWidth||!video.videoHeight){ toast("الكاميرا تُجهَّز، انتظر لحظة ثم أعد الضغط",2500); return; }
      const sr=stage.getBoundingClientRect(), fr=frame.getBoundingClientRect();
      const vw=video.videoWidth, vh=video.videoHeight;
      const k=Math.max(sr.width/vw,sr.height/vh);
      const ox=(sr.width-vw*k)/2, oy=(sr.height-vh*k)/2;
      let sx=(fr.left-sr.left-ox)/k, sy=(fr.top-sr.top-oy)/k, sw=fr.width/k, sh=fr.height/k;
      sx=Math.max(0,sx); sy=Math.max(0,sy); sw=Math.min(sw,vw-sx); sh=Math.min(sh,vh-sy);
      const data=bazarEncodeCrop(video,sx,sy,sw,sh);
      if(!data){ toast("تعذر معالجة الصورة، حاول مرة أخرى",4500); return; }
      shot=data; shotImg.src=data;
      stopStream();
      setMode("review");
    };
    ov.addEventListener("click",e=>{
      const b=e.target.closest("[data-act]"); if(!b) return;
      const act=b.dataset.act;
      if(act==="close") finish(null);
      else if(act==="help") help.style.display="flex";
      else if(act==="helpclose") help.style.display="none";
      else if(act==="shoot") capture();
      else if(act==="retake"||act==="retrycam"){ shot=null; startCamera(); }
      else if(act==="send"){ if(b.disabled||!shot) return; finish([{slot:"id_front",data:shot}]); }
    });
    startCamera();
  });
}

/* رقم هاتف ثانٍ (اختياري) */
(function(){
  function norm(v){return String(v||"").replace(/[٠-٩]/g,function(d){return d.charCodeAt(0)-1632;}).replace(/[\s.\-()]/g,"").replace(/^(\+|00)213/,"0");}
  function ok(v){return /^0[5-7][0-9]{8}$/.test(v);}
  window.bazarPhone2=function(){var el=document.getElementById("customerPhone2"),v=norm(el&&el.value);return ok(v)&&v!==norm((document.getElementById("customerPhone")||{}).value)?v:"";};
  function add(){
    var first=document.getElementById("customerPhone");if(!first||document.getElementById("customerPhone2"))return;
    var el=document.createElement("input");el.className="field";el.id="customerPhone2";el.type="tel";el.inputMode="tel";
    var hint=document.createElement("small");hint.style.cssText="display:none;color:#d93025;grid-column:1/-1;width:100%";
    function lang(){var fr=document.documentElement.lang==="fr";el.placeholder=fr?"2e numéro (facultatif)":"رقم هاتف ثانٍ (اختياري)";hint.textContent=fr?"2e numéro invalide, il ne sera pas envoyé":"الرقم الثاني غير صحيح ولن يُرسل";}
    lang();new MutationObserver(lang).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
    el.addEventListener("input",function(){var v=norm(el.value);hint.style.display=v.length>=10&&!ok(v)?"block":"none";});
    el.addEventListener("blur",function(){hint.style.display=el.value&&!ok(norm(el.value))?"block":"none";});
    var wrap=first.closest(".field-wrap"),box=el;
    if(wrap){box=document.createElement("div");box.className="field-wrap";var ic=document.createElement("span");ic.className="fic";ic.textContent="📞";box.append(el,ic);}
    box.style.gridColumn="1 / -1";box.style.width="100%";
    (wrap||first).after(box,hint);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",add);else add();
})();
