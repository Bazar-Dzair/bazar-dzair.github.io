// =============================================================
// Bazar Dzair — Admin Panel: منطق التطبيق الرئيسي (ES module)
// تم فصل هذا الملف من admin.html (كان داخل <script type="module">)
// بدون أي تعديل على المنطق — فقط نقل المحتوى لملف خارجي.
// السكريبتات من نوع module مؤجلة (deferred) دائمًا بشكل افتراضي، سواء
// كانت مضمّنة أو خارجية — فتوقيت التنفيذ يبقى نفسه بالضبط.
// =============================================================
import{initializeApp}from"https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
let db;let collection,addDoc,updateDoc,deleteDoc,doc,onSnapshot,getDocs,serverTimestamp,setDoc,getDoc,writeBatch,deleteField,query,orderBy,limit,where,documentId;  // Firestore يُحمَّل بعد تسجيل دخول الأدمن فقط (تسريع ظهور الصفحة)
import{getAuth,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
// ملاحظة 17/09/2026: تم حذف import الخاص بـ Firebase Storage (getStorage/uploadBytes/...)
// من هنا لأنه لم يكن مستعملاً فعليًا فأي مكان — المشروع على خطة Spark المجانية بلا
// Firebase Storage، ورفع الصور (شعار/بانر/منتجات) يمر بالكامل عبر Cloudinary
// (دالة uploadToCloudinary أسفله). الإبقاء على import غير مستعمل كان يخلق وهمًا
// بأن storage.rules فعّال، بينما لم يكن كذلك.

const config={
apiKey:"AIzaSyBWdA_QIy_2gOBl-bP1S1tLaGIqaZjpar8",
authDomain:"bazar-dzair-33816.firebaseapp.com",
projectId:"bazar-dzair-33816",
storageBucket:"bazar-dzair-33816.firebasestorage.app",
messagingSenderId:"51073161969",
appId:"1:51073161969:web:cb75a3224bdca11ea8e750"};
const firebaseApp=initializeApp(config),auth=getAuth(firebaseApp);
async function loadFirestore(){
  if(db)return;
  const m=await import("https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js");
  ({collection,addDoc,updateDoc,deleteDoc,doc,onSnapshot,getDocs,serverTimestamp,setDoc,getDoc,writeBatch,deleteField,query,orderBy,limit,where,documentId}=m);
  db=m.getFirestore(firebaseApp);
  // إعادة ربط الدوال المستعملة من ملفات الإعدادات (admin-init.js) بعد التحميل المتأخر
  window.bazarDb=db;window.bazarDoc=doc;window.bazarSetDoc=setDoc;window.bazarGetDoc=getDoc;window.bazarServerTimestamp=serverTimestamp;
}
// 👁️ إحصائية "زوار اليوم" في لوحة التحكم: قراءة حيّة (onSnapshot) لمستند visits/{اليوم} الذي
// تكتبه صفحات الموقع (index.html و product.html). تُستدعى بعد تأكيد تسجيل دخول الأدمن فقط،
// لأن قواعد Firestore تمنع أي حساب آخر من قراءة هذه المجموعة.
let visitsStatUnsub=null;
function loadVisitsStat(){
  if(visitsStatUnsub)return;
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"});
  const el=document.getElementById("statVisitsToday");
  visitsStatUnsub=onSnapshot(doc(db,"visits",today),snap=>{
    if(el)el.textContent=((snap.exists()&&snap.data().count)||0).toLocaleString("ar-DZ");
  },e=>console.warn("Visits stat load failed",e));
}
// 📈 مخطط الزوار لآخر 14 يومًا: قراءة واحدة (وليست حيّة، لتفادي استهلاك بيانات إضافي) لكل
// مستندات visits التي معرّفها (YYYY-MM-DD) يقع ضمن آخر 14 يومًا، ثم رسمها كأعمدة SVG بسيطة
// بدون أي مكتبة خارجية (تجنبًا لتحميل سكربتات إضافية على اتصال بطيء أو متقطّع).
let visitsChartLoaded=false;
async function loadVisitsChart(){
  if(visitsChartLoaded)return;
  visitsChartLoaded=true;
  const box=document.getElementById("visitsChartBox");
  if(!box)return;
  const DAYS=14;
  const days=[];
  for(let i=DAYS-1;i>=0;i--){
    const d=new Date();
    d.setDate(d.getDate()-i);
    days.push(d.toLocaleDateString("en-CA",{timeZone:"Africa/Algiers"}));
  }
  const counts={};
  try{
    const snap=await getDocs(query(collection(db,"visits"),where(documentId(),">=",days[0]),orderBy(documentId())));
    snap.forEach(docSnap=>{counts[docSnap.id]=docSnap.data().count||0;});
  }catch(e){
    console.warn("Visits chart load failed",e);
    box.innerHTML='<small style="color:#c0392b">تعذّر تحميل بيانات الزوار.</small>';
    visitsChartLoaded=false;
    return;
  }
  const data=days.map(d=>({date:d,count:counts[d]||0}));
  const max=Math.max(1,...data.map(d=>d.count));
  const barW=28,gap=8,leftPad=6,h=140,chartH=96;
  const w=data.length*(barW+gap)+leftPad;
  const bars=data.map((d,i)=>{
    const bh=Math.max(d.count>0?2:0,Math.round((d.count/max)*chartH));
    const x=leftPad+i*(barW+gap);
    const y=chartH-bh+18;
    const label=d.date.slice(5).replace("-","/");
    return '<g><rect x="'+x+'" y="'+y+'" width="'+barW+'" height="'+bh+'" rx="4" fill="#ff6a00"><title>'+d.date+': '+d.count+' زائر</title></rect>'+
      '<text x="'+(x+barW/2)+'" y="'+(y-4)+'" font-size="10" text-anchor="middle" fill="#374151">'+d.count+'</text>'+
      '<text x="'+(x+barW/2)+'" y="'+(chartH+32)+'" font-size="9" text-anchor="middle" fill="#9099a6">'+label+'</text></g>';
  }).join("");
  box.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" style="min-width:'+w+'px">'+bars+'</svg>';
}
// 🖱️ لوحة "مشاهدات المنتجات": قراءة حيّة (onSnapshot) لمجموعة productViews التي يكتبها
// product.html في كل مرة يفتح فيها زبون صفحة منتج (انظر trackProductView هناك). تُستدعى
// بعد تأكيد تسجيل دخول الأدمن فقط، لأن قواعد Firestore تمنع أي حساب آخر من قراءتها.
let productViewsUnsub=null;
function loadProductViews(){
  if(productViewsUnsub)return;
  const box=document.getElementById("productViewsBox");
  if(!box)return;
  productViewsUnsub=onSnapshot(collection(db,"productViews"),snap=>{
    const rows=[];
    snap.forEach(docSnap=>{
      const d=docSnap.data()||{};
      rows.push({name:d.name||docSnap.id,count:Number(d.count)||0,updatedAt:d.updatedAt,sources:d.sources||{}});
    });
    if(!rows.length){box.innerHTML='<div class="pv-empty"><span>🖱️</span>لا توجد مشاهدات مسجّلة بعد.</div>';return;}
    rows.sort((a,b)=>b.count-a.count);
    // النسبة تُحسب من إجمالي كل المشاهدات (وليس فقط بالنسبة لأعلى رقم)، حتى لا يظهر
    // المنتج الأول دائمًا بشريط ممتلئ 100% ولو كان عدد مشاهداته بسيطًا (5 مثلاً)؛
    // هكذا الشريط يعكس فعلاً حصة كل منتج من الحركة الكلية على المتجر.
    const total=Math.max(1,rows.reduce((s,r)=>s+r.count,0));
    const medals=["gold","silver","bronze"];
    const rowsHtml=rows.map((r,i)=>{
      const t=(r.updatedAt&&r.updatedAt.seconds)?timeAgoAr(r.updatedAt.seconds*1000):"—";
      const share=r.count/total*100;
      const pct=Math.max(3,Math.round(share));
      const shareLabel=share<1?"<1%":Math.round(share)+"%";
      const rankClass=medals[i]?" "+medals[i]:"";
      return '<div class="pv-row"><div class="pv-rank'+rankClass+'">'+(i+1)+'</div>'+
        '<div class="pv-info"><p class="pv-name" title="'+esc(r.name)+'">'+esc(r.name)+'</p>'+
        '<div class="pv-bar-row"><div class="pv-bar-track"><div class="pv-bar-fill" style="width:'+pct+'%"></div></div><span class="pv-bar-pct">'+shareLabel+'</span></div>'+
        sourceChipsHtml(r.sources)+'</div>'+
        '<div class="pv-count"><strong>'+r.count.toLocaleString("ar-DZ")+'</strong><small>مشاهدة</small></div>'+
        '<div class="pv-time">'+t+'</div></div>';
    }).join("");
    box.innerHTML='<div class="pv-list">'+rowsHtml+'</div>';
  },e=>{console.warn("Product views load failed",e);box.innerHTML='<small style="color:#c0392b">تعذّر تحميل مشاهدات المنتجات.</small>';});
}
// 🌐 خريطة مصادر الزيارة (نفس المفاتيح الثابتة اللي كيكتبها detectTrafficSource فـ product.html)
// لتحويل كل مفتاح لأيقونة + اسم عربي مختصر يبانو كـ"شارات" تحت كل منتج فلوحة التحكم.
// شعارات SVG مضمَّنة (بدون أي طلب شبكة، وتتوافق مع CSP الحالي) لكل مصدر زيارة:
// bg = خلفية الدائرة بلون هوية المنصة، svg = الشعار نفسه.
const _svg=(inner)=>'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">'+inner+'</svg>';
const TRAFFIC_SOURCE_META={
  facebook:{label:"فيسبوك",bg:"#1877F2",svg:_svg('<path fill="#fff" d="M14 8.5V6.9c0-.7.2-1.1 1.2-1.1H17V3.1C16.7 3.1 15.7 3 14.6 3 12.3 3 10.8 4.4 10.8 6.8v1.7H8v3h2.8V21h3.2v-9.5h2.5l.4-3H14z"/>')},
  instagram:{label:"إنستغرام",bg:"linear-gradient(45deg,#feda75,#fa7e1e 30%,#d62976 60%,#962fbf 80%,#4f5bd5)",svg:_svg('<rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16.8" cy="7.2" r="1.2" fill="#fff"/>')},
  tiktok:{label:"تيك توك",bg:"#000",svg:_svg('<path fill="#fff" transform="translate(3.6 3.6) scale(.7)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>')},
  whatsapp:{label:"واتساب",bg:"#25D366",svg:_svg('<path fill="#fff" fill-rule="evenodd" d="M12 3.5a8.4 8.4 0 0 0-7.2 12.7L3.6 20.5l4.4-1.2A8.4 8.4 0 1 0 12 3.5zm-2.600 4.300c.2 0 .4 0 .5.4l.8 1.900c.1.200.1.300 0 .5l-.3.400c-.2.200-.3.300-.1.600.2.300.7 1.200 1.500 1.900 1 .9 1.900 1.200 2.200 1.300.3.100.4.100.6-.1l.8-1c.2-.2.3-.2.5-.1l1.800.9c.3.100.4.200.5.300.1.200.1.700-.1 1.200-.2.500-1.100 1-1.600 1-.4.100-.9.100-1.500-.1-.3-.1-.8-.3-1.400-.5-2.500-1.100-4.100-3.600-4.200-3.800-.1-.2-1-1.300-1-2.500s.6-1.800.9-2c.2-.2.5-.3.700-.3z"/>')},
  google:{label:"غوغل",bg:"#fff",border:"#dadce0",svg:_svg('<path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.600-.2-2.300H12v4.500h6.500c-.3 1.500-1.100 2.800-2.400 3.600v3h3.900c2.300-2.100 3.500-5.200 3.500-8.800z"/><path fill="#34A853" d="M12 24c3.200 0 6-1.100 7.900-2.900l-3.900-3c-1.100.7-2.400 1.200-4 1.200-3.100 0-5.700-2.100-6.600-4.900H1.400v3.100C3.400 21.500 7.400 24 12 24z"/><path fill="#FBBC05" d="M5.400 14.300c-.2-.7-.4-1.500-.4-2.300s.1-1.600.4-2.300V6.600H1.400C.5 8.200 0 10 0 12s.5 3.800 1.400 5.400l4-3.100z"/><path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400C18 1.200 15.200 0 12 0 7.400 0 3.400 2.500 1.400 6.600l4 3.100C6.300 6.900 8.900 4.800 12 4.800z"/>')},
  snapchat:{label:"سناب شات",bg:"#FFFC00",svg:_svg('<path fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round" d="M12 3.500c-2.600 0-4.400 2-4.400 4.600v2.100c-.5.100-1 .1-1.400 0-.3-.1-.6.300-.3.600.4.400 1 .6 1.600.8-.4 1.100-1.200 2-2.300 2.500-.4.200-.4.600 0 .8.6.3 1.200.4 1.700.5.1.400.2.800.4 1.100.3.100.9-.1 1.500 0 .8.1 1.300 1.500 3.200 1.500s2.400-1.400 3.200-1.500c.6-.1 1.200.1 1.500 0 .2-.3.3-.7.4-1.100.5-.1 1.100-.2 1.700-.5.4-.2.4-.6 0-.8-1.100-.5-1.900-1.400-2.300-2.500.6-.2 1.200-.4 1.600-.8.3-.3 0-.7-.3-.6-.4.1-.9.1-1.400 0V8.100c0-2.600-1.800-4.600-4.400-4.600z"/>')},
  twitter:{label:"تويتر/X",bg:"#000",svg:_svg('<path d="M6.500 5.500l11 13M17.500 5.500l-11 13" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>')},
  direct:{label:"مباشر",bg:"#eef1f5",border:"#dfe3e8",svg:_svg('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" fill="none" stroke="#5b6472" stroke-width="2" stroke-linecap="round"/>')},
  other:{label:"أخرى",bg:"#eef1f5",border:"#dfe3e8",svg:_svg('<g fill="none" stroke="#5b6472" stroke-width="1.800" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.500 2.300 2.500 13.700 0 16M12 4c-2.500 2.300-2.500 13.700 0 16"/></g>')}
};
// شارة كل مصدر تُعرض عموديًا: الأيقونة فوق، وعدد المشاهدات من هذا المصدر تحتها مباشرة
// (بدل شارة أفقية بنص طويل) — أخف بصريًا وأسهل مسحًا بالعين ضمن قائمة طويلة من المنتجات.
function sourceChipsHtml(sources){
  const entries=Object.entries(sources||{}).filter(([,n])=>Number(n)>0).sort((a,b)=>b[1]-a[1]);
  if(!entries.length)return"";
  const chips=entries.slice(0,5).map(([key,n])=>{
    const meta=TRAFFIC_SOURCE_META[key]||TRAFFIC_SOURCE_META.other;
    return '<div class="pv-src" title="'+esc(meta.label)+'"><span class="pv-src-ic" style="width:28px;height:28px;background:'+meta.bg+';border:1px solid '+(meta.border||"transparent")+'">'+meta.svg+'</span><b>'+Number(n).toLocaleString("ar-DZ")+'</b></div>';
  }).join("");
  const restCount=entries.slice(5).reduce((s,[,n])=>s+Number(n),0);
  const rest=restCount>0?'<div class="pv-src pv-src-more" title="مصادر أخرى"><span class="pv-src-ic">＋</span><b>'+restCount.toLocaleString("ar-DZ")+'</b></div>':"";
  return '<div class="pv-sources">'+chips+rest+'</div>';
}
// نفس UID المستخدم فـ isAdmin() فـ firestore.rules/storage.rules. Firestore Rules هي خط
// الدفاع الحقيقي (أي طلب قراءة/كتابة من حساب غير هذا الـ UID يُرفض هناك مهما فعل الكود هنا)،
// لكن بدون هذا الفحص هنا كان أي حساب Firebase آخر (لو تم إنشاؤه، مثلاً عبر REST API
// لـ Identity Toolkit باستخدام apiKey العام لو كان تسجيل حسابات جديدة مفعّلاً فمشروع
// Firebase) يقدر يسجّل دخول ويشوف هيكل لوحة التحكم كاملاً (حتى لو كل القراءات فشلت
// بـ permission-denied) — تسريب غير ضروري لبنية اللوحة لأي حساب غير الأدمن.
const ADMIN_UID="GOBngnCP2eMTLZrJpf72GOmXvvO2";
window.bazarDb=db;window.bazarDoc=doc;window.bazarSetDoc=setDoc;window.bazarGetDoc=getDoc;window.bazarServerTimestamp=serverTimestamp;window.bazarAuth=auth;
// إتاحة دوال رفع Cloudinary/ضغط الصور (معرّفة أدناه فنفس هذا الـ module) للـ <script>
// العادي الأول فالصفحة (لي فيه uploadBrandFile) — السكربتات من نوع module لها نطاق
// خاص بها ولا تشارك المتغيرات تلقائيًا مع سكربت عادي آخر.
window.bazarUploadToCloudinary=uploadToCloudinary;window.bazarCompressImage=compressImageToBlob;

// ===== رفع الصور عبر Cloudinary (خطة Free دائمة، بدون اشتراك أو بطاقة بنكية) =====
// Firebase Storage يتطلب خطة Blaze (اشتراك مربوط ببطاقة) من Google منذ فبراير 2026، لذلك تم
// استبداله بـ Cloudinary (Unsigned Upload Preset — لا حاجة لأي مفتاح سري في الكود).
// ملاحظة: CLOUDINARY_CLOUD_NAME/CLOUDINARY_UPLOAD_PRESET انتقلا لـ admin-config.js
// (مُعرَّفين بـ var هناك ليصبحا خاصية window يشوفها هذا الـmodule بلا أي تغيير هنا).
async function uploadToCloudinary(blob){
  // محاولات متعددة لأن الاتصال (H+/4G) قد ينقطع أثناء الرفع فيظهر "Failed to fetch"
  let lastErr;
  for(let attempt=1;attempt<=3;attempt++){
    const fd=new FormData();
    fd.append("file",blob);
    fd.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),45000);
    try{
      const res=await fetch("https://api.cloudinary.com/v1_1/"+CLOUDINARY_CLOUD_NAME+"/image/upload",{method:"POST",body:fd,signal:controller.signal});
      let json;
      try{ json=await res.json(); }catch(_e){ throw new Error("رد غير صالح من خدمة رفع الصور."); }
      if(!res.ok||!json||!json.secure_url){
        // خطأ من Cloudinary نفسه (preset غير موجود/غير Unsigned...) — إعادة المحاولة لن تفيد
        const err=new Error(json&&json.error&&json.error.message?json.error.message:("فشل الرفع (HTTP "+res.status+"). تحقق من إعدادات Cloudinary (Cloud name / Upload preset)."));
        err.fatal=true; throw err;
      }
      return json.secure_url;
    }catch(e){
      if(e.fatal) throw e;
      lastErr=e;
      if(attempt<3) await new Promise(r=>setTimeout(r,1500*attempt));
    }finally{ clearTimeout(timeout); }
  }
  if(lastErr&&lastErr.name==="AbortError") throw new Error("انتهت مهلة رفع الصورة. الاتصال ضعيف — جرّب صورة أصغر أو أعد المحاولة، أو ضع رابط الصورة مباشرة.");
  throw new Error("تعذر الوصول لخدمة رفع الصور (Cloudinary). تحقق من الإنترنت أو جرّب شبكة أخرى، أو ضع رابط الصورة مباشرة في خانة الرابط.");
}

const loginBox=document.getElementById("login");
const appBox=document.getElementById("app");
const emailInput=document.getElementById("email");
const passwordInput=document.getElementById("password");
const loginErrBox=document.getElementById("loginErr");
const nameInput=document.getElementById("name");
const nameFrInput=document.getElementById("name_fr");
const skuInput=document.getElementById("sku");
const priceInput=document.getElementById("price");
const oldPriceInput=document.getElementById("oldPrice");
const categoryInput=document.getElementById("category");
const stockInput=document.getElementById("stock");
const showOldPriceInput=document.getElementById("showOldPrice");
const showReviewsInput=document.getElementById("showReviews");
const publishedInput=document.getElementById("published");
const featuredInput=document.getElementById("featured");
const descriptionInput=document.getElementById("description");
const descriptionFrInput=document.getElementById("description_fr");
const titleBox=document.getElementById("title");
const statusBox=document.getElementById("status");
const listBox=document.getElementById("list");
const searchInput=document.getElementById("search");
const imagePreviewBox=document.getElementById("imagePreview");
const imageFilesInput=document.getElementById("imageFiles");
const imageCountBox=document.getElementById("imageCount");
const shippingHomeSelect=document.getElementById("shippingHomeSelect");
const shippingOfficeSelect=document.getElementById("shippingOfficeSelect");
(function initProductShippingMenus(){
  const homeMenu=document.getElementById("shippingHomeMenu");
  const officeMenu=document.getElementById("shippingOfficeMenu");
  if(homeMenu) homeMenu.innerHTML=Object.entries(homeCompanyLabels).map(([v,l])=>carrierOptionHtml(v,l,false)).join("");
  if(officeMenu) officeMenu.innerHTML=Object.entries(officeCompanyLabels).map(([v,l])=>carrierOptionHtml(v,l,false)).join("");
})();
// ===== طريقة التوصيل داخل "إنشاء منتج" — اختيار واحد فقط: باب الدار أو المكتب =====
// عند اختيار "باب الدار" تظهر فقط شركات باب الدار، وعند اختيار "المكتب" تظهر فقط شركات المكتب.
const deliveryMethodHomeRadio=document.getElementById("deliveryMethodHome");
const deliveryMethodOfficeRadio=document.getElementById("deliveryMethodOffice");
const deliveryMethodSpecialRadio=document.getElementById("deliveryMethodSpecial");
const deliveryMethodHomeFields=document.getElementById("deliveryMethodHomeFields");
const deliveryMethodOfficeFields=document.getElementById("deliveryMethodOfficeFields");
const deliveryMethodSpecialFields=document.getElementById("deliveryMethodSpecialFields");
window.updateDeliveryMethodUI=function(){ const isSpecial=isSpecialDeliverySelected(); const isYal=isYalidineDeliverySelected(); const isOffice=!!(deliveryMethodOfficeRadio&&deliveryMethodOfficeRadio.checked); if(deliveryMethodHomeFields) deliveryMethodHomeFields.style.display=(!isOffice&&!isSpecial&&!isYal)?"block":"none"; const yalF=document.getElementById("deliveryMethodCarrierFields"); if(yalF) yalF.style.display=isYal?"block":"none";
  if(deliveryMethodOfficeFields) deliveryMethodOfficeFields.style.display=isOffice?"block":"none";
  if(deliveryMethodSpecialFields) deliveryMethodSpecialFields.style.display=isSpecial?"block":"none";
};
// «أسعار خاصة»: خيار مستقل — سعر التوصيل من جدول «أسعار التوصيل ← أسعار خاصة» (69 ولاية). يُحفظ deliveryMethod="special" فقط.
function isSpecialDeliverySelected(){return !!(deliveryMethodSpecialRadio&&deliveryMethodSpecialRadio.checked);}
const BZ_CARRIER_KEYS=["yalidine","guepexkazi","transport","sapex"];
function selectedCarrierKey(){const r=document.querySelector('input[name="deliveryMethod"]:checked');return r&&BZ_CARRIER_KEYS.includes(r.value)?r.value:null;}
function isYalidineDeliverySelected(){return !!selectedCarrierKey();}
function currentDeliveryMethod(){ if(isSpecialDeliverySelected()) return "special"; {const ck=selectedCarrierKey(); if(ck) return ck;}
  return (deliveryMethodOfficeRadio&&deliveryMethodOfficeRadio.checked)?"office":"home";
}
function setDeliveryMethod(method){ const isSpecial=method==="special"; const isOffice=method==="office"; const isYal=BZ_CARRIER_KEYS.includes(method); if(deliveryMethodHomeRadio) deliveryMethodHomeRadio.checked=!isOffice&&!isSpecial&&!isYal; document.querySelectorAll('input[name="deliveryMethod"]').forEach(r=>{ if(BZ_CARRIER_KEYS.includes(r.value)) r.checked=(r.value===method); });
  if(deliveryMethodOfficeRadio) deliveryMethodOfficeRadio.checked=isOffice;
  if(deliveryMethodSpecialRadio) deliveryMethodSpecialRadio.checked=isSpecial;
  window.updateDeliveryMethodUI();
}
window.updateDeliveryMethodUI();
function setMultiSelectValue(wrap,val){
  if(!wrap)return;
  const codes=new Set(String(val||"").split(",").map(v=>v.trim()).filter(Boolean));
  wrap.dataset.value=[...codes].join(",");
  wrap.classList.toggle("empty",!codes.size);
  wrap.querySelectorAll('input[type="checkbox"]').forEach(cb=>{cb.checked=codes.has(cb.value);});
  const btn=wrap.querySelector(".multi-select-btn");
  if(btn) btn.textContent=homeCompanyDisplay([...codes].join(","));
}
let products=[],editing=null;
let productsPage=1, ordersPage=1;
let lowStockFilter=false;
let availFilter="all"; // all | available | unavailable
const ITEMS_PER_PAGE=10;
const selectedProducts=new Set(), selectedOrders=new Set();
let orderSearchQuery="", orderStatusFilter="جديد";
function money(n){return Number(n||0).toLocaleString("ar-DZ")+" دج"}
function pad2(n){return String(n).padStart(2,"0")}
function orderDisplayId(o){if(o&&o.orderSeq)return "#"+String(o.orderSeq).padStart(4,"0");return "#"+String(o?.id||"").slice(-6).toUpperCase()}
function orderDateObj(o){
  const c=o?.createdAt; if(!c) return null;
  if(typeof c.toDate==="function") return c.toDate();
  if(c.seconds!=null) return new Date(c.seconds*1000);
  if(typeof c==="string"||c instanceof Date){const d=new Date(c);return isNaN(d)?null:d;}
  return null;
}
function orderListDate(o){const d=orderDateObj(o);return d?(d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate())):"—"}
function orderListTime(o){const d=orderDateObj(o);return d?(pad2(d.getHours())+":"+pad2(d.getMinutes())):""}
function orderDetailDateTime(o){const d=orderDateObj(o);return d?(pad2(d.getDate())+"/"+pad2(d.getMonth()+1)+"/"+d.getFullYear()+" - "+pad2(d.getHours())+":"+pad2(d.getMinutes())):"—"}
function orderStatusClass(status){
  const s=String(status||"").trim();
  if(s==="مكتملة") return "st-completed";
  if(s==="ملغية") return "st-cancelled";
  if(s==="محظورة") return "st-blocked";
  if(s==="قيد المعالجة") return "st-processing";
  if(s==="قيد التسليم") return "st-delivery";
  return "st-new";
}
function findOrderProductImage(name){
  const p=(products||[]).find(x=>String(x.name||"").trim()===String(name||"").trim());
  if(!p) return "";
  return (Array.isArray(p.images)&&p.images[0])||p.image||p.imageUrl||p.photo||"";
}
function toast(t,c){
  const box=document.getElementById("ordersToast"); if(!box)return;
  box.textContent=t; box.className="toast-msg show"+(c?(" "+c):"");
  clearTimeout(window.__ordersToastTimer);
  window.__ordersToastTimer=setTimeout(()=>{box.className="toast-msg";},2600);
}
let selectedImages=[]; // {file,url,existing}
let saving=false;
const saveBtn=document.getElementById("saveBtn");

// ===== مصدر واحد للمنتجات =====
// `products` (هذه الـ module scope) هو المرجع الوحيد. كل العمليات
// (إضافة/تعديل/حذف/عرض/إحصائيات) تقرأ منه، فلا يحدث تعارض أو undefined.
function updateStats(){
  if(typeof productsLoaded!=="undefined" && !productsLoaded)return;
  const list=Array.isArray(products)?products:[];
  const values={
    statProducts:list.length,
    statPublished:list.filter(p=>p.published!==false).length,
    statLowStock:list.filter(p=>Number(p.stock||0)<=5).length,
    statInventory:list.reduce((sum,p)=>sum+Math.max(0,Number(p.stock||0)),0)
  };
  Object.entries(values).forEach(([id,value])=>{
    const el=document.getElementById(id);
    if(el)el.textContent=Number(value).toLocaleString("ar-DZ");
  });
}
// ===== جرس الإشعارات: يعدّ الطلبيات الجديدة التي لم تُفتح بعد =====
let bellOrders=[];
const isUnseenOrder=o=>!o.seen&&String(o.status||"جديد").trim()==="جديد";
function refreshBell(){
  const n=(Array.isArray(window.adminOrders)?window.adminOrders:bellOrders).filter(isUnseenOrder).length;
  const badge=document.getElementById("bellBadge");
  if(badge){badge.textContent=n>99?"99+":n;badge.classList.toggle("hidden",n<=0);}
}
function markOrderSeen(o){
  if(!o||o.__abandoned||o.seen)return;
  o.seen=true; refreshBell();
  updateDoc(doc(db,"orders",o.id),{seen:true}).catch(e=>console.warn("mark seen",e));
}
function drawBellPanel(panel){
  const list=(window.adminOrders||[]).filter(isUnseenOrder);
  const item="display:block;width:100%;text-align:right;border:0;border-bottom:1px solid #eee;background:#fff;color:#16202e;padding:12px 14px;font:inherit;cursor:pointer";
  panel.innerHTML='<div style="padding:12px 14px;font-weight:800;border-bottom:1px solid #eee">🔔 طلبيات جديدة ('+list.length+')</div>'+
    (list.length?list.map(o=>`<button type="button" data-id="${esc(o.id)}" style="${item}"><b>${esc(o.customerName||o.name||"زبون")}</b> — ${money(o.total)}<br><small style="color:#6b7280">${esc(String(o.product||"").slice(0,60))}<br>${orderListDate(o)} ${orderListTime(o)}</small></button>`).join("")
      :'<div style="padding:18px;text-align:center;color:#6b7280">لا توجد طلبيات جديدة ✅</div>')+
    `<button type="button" data-all style="${item};text-align:center;font-weight:800;color:#ea580c">عرض كل الطلبات</button>`;
}
window.toggleBellPanel=async function(ev){
  ev?.stopPropagation();
  const old=document.getElementById("bellPanel"); if(old){old.remove();return;}
  const panel=document.createElement("div");
  panel.id="bellPanel"; panel.dir="rtl";
  panel.style.cssText="position:fixed;top:70px;left:10px;right:10px;max-width:420px;margin:auto;max-height:70vh;overflow:auto;background:#fff;color:#16202e;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);z-index:9999";
  panel.innerHTML='<div style="padding:18px;text-align:center">⏳ جاري التحميل...</div>';
  panel.addEventListener("click",e=>{
    e.stopPropagation();
    const row=e.target.closest("[data-id]");
    if(row){panel.remove();window.openOrderDetail(row.dataset.id);return;}
    if(e.target.closest("[data-all]")){panel.remove();showView("orders",document.querySelector('.nav-item[onclick*="orders"]'));}
  });
  document.body.appendChild(panel);
  try{await window.bazarLoadOrders(true);}catch(e){console.error(e);}
  drawBellPanel(panel); refreshBell();
};
document.addEventListener("click",()=>document.getElementById("bellPanel")?.remove());

function updateOrderStats(count){
  const el=document.getElementById("statOrders");
  if(el)el.textContent=Number(count||0).toLocaleString("ar-DZ");
  refreshBell();
}

let dashboardStatsLoaded=false;
window.bazarLoadDashboardStats=async function(force=false){
  if(dashboardStatsLoaded && !force) return;
  try{
    const snap=window.adminOrders?{docs:window.adminOrders.map(o=>({data:()=>o}))}:await getDocs(collection(db,"orders"));
    const orders=snap.docs.map(d=>d.data());
    bellOrders=orders;
    updateOrderStats(orders.length);
    const phones=new Set(orders.map(o=>String(o.phone||o.customerPhone||o.tel||"").trim()).filter(Boolean));
    const custEl=document.getElementById("statCustomers");
    if(custEl) custEl.textContent=(phones.size||orders.length).toLocaleString("ar-DZ");
    dashboardStatsLoaded=true;
  }catch(e){ console.error("dashboard stats failed",e); }
};

const defaultCategories=[
  {key:"tools",name:"أدوات",name_fr:"Outils",icon:"🔧"},{key:"home",name:"المطبخ والمنزل",name_fr:"Maison et cuisine",icon:"🏠"},{key:"electronics",name:"أكسسوارات وإلكترونيات",name_fr:"Accessoires et électronique",icon:"⚡"},{key:"phones",name:"هواتف",name_fr:"Téléphones",icon:"📱"},{key:"laptops",name:"حاسوب محمول",name_fr:"Ordinateurs portables",icon:"💻"},{key:"clothes",name:"ملابس وأحذية",name_fr:"Vêtements et chaussures",icon:"👕"},{key:"beauty",name:"صحة وجمال",name_fr:"Santé et beauté",icon:"✨"},{key:"women",name:"معدات نسوية",name_fr:"Équipements femme",icon:"👩"},{key:"jewelry",name:"مجوهرات وإكسسوارات نسائية",name_fr:"Bijoux et accessoires femme",icon:"💎"},{key:"baby",name:"مستلزمات الأطفال والرضع",name_fr:"Articles pour bébés",icon:"🧸"},{key:"medical",name:"أدوات طبية",name_fr:"Matériel médical",icon:"🩺"},{key:"carparts",name:"قطع غيار السيارات",name_fr:"Pièces détachées automobiles",icon:"🚗"},{key:"summer",name:"منتجات الصيف",name_fr:"Produits d'été",icon:"☀️"},{key:"shaving",name:"آلات الحلاقة",name_fr:"Machines à raser",icon:"🪒"},{key:"gifts",name:"هدايا متنوعة",name_fr:"Idées cadeaux",icon:"🎁"},{key:"library",name:"مكتبة",name_fr:"Librairie",icon:"📚"},{key:"realestate",name:"عقارات وأراضي",name_fr:"Immobilier et terrains",icon:"🏡"},{key:"clearance",name:"تصفية مخزون",name_fr:"Déstockage",icon:"🏷️"},{key:"misc",name:"منتجات متنوعة",name_fr:"Produits divers",icon:"🛍️"}
];
let categories=[];
function categoryIconFor(name){
  const n=String(name||"").toLowerCase();
  const rules=[[/سيارات|قطع غيار|auto|car/,'🚗'],[/هاتف|هواتف|mobile|phone/,'📱'],[/حاسوب|كمبيوتر|لابتوب|laptop|computer/,'💻'],[/إلكترون|الكترون|accessor/,'⚡'],[/أدوات|tool/,'🔧'],[/منزل|مطبخ|home|kitchen/,'🏠'],[/ملابس|أحذية|clothes|shoes/,'👕'],[/جمال|صحة|beauty/,'✨'],[/نساء|نسوية|woman|women/,'👩'],[/مجوهر|jewelry/,'💎'],[/أطفال|رضع|baby|kids/,'🧸'],[/طبية|medical/,'🩺'],[/صيف|summer/,'☀️'],[/حلاقة|shav/,'🪒'],[/هدايا|gift/,'🎁'],[/مكتبة|كتب|book/,'📚'],[/عقار|أراضي|real estate|land/,'🏡'],[/تصفية|clearance/,'🏷️']];
  for(const [re,ic] of rules)if(re.test(n))return ic; return '🛍️';
}
function normalizeCategoryList(list){const map=new Map();(Array.isArray(list)?list:[]).forEach(c=>{const key=String(c.key||"").trim(),name=String(c.name||"").trim();if(!key||!name||map.has(key))return;map.set(key,{key,name,name_fr:String(c.name_fr||"").trim(),slug:String(c.slug||"").trim(),icon:String(c.icon||categoryIconFor(name)),hidden:c.hidden===true,description:String(c.description||"").trim(),description_fr:String(c.description_fr||"").trim()});});return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,"ar"));}

/* توحيد التصنيفات المكررة مثل: أدوات / أدوات-2 / هواتف / هواتف-2،
   وكذلك التصنيفات المكررة بنفس الاسم مع اختلاف حالة الأحرف أو المسافات
   الزائدة (Tools / tools / "  Tools  "). يتم الاحتفاظ بنسخة واحدة فقط
   (التصنيف الأساسي)، ونقل المنتجات المرتبطة بالنسخ المكررة إلى التصنيف
   الأساسي قبل حذف النسخ المكررة فعليًا من مصدر البيانات (Firestore). */
function categoryCollapseSpaces(s){
  return String(s||"").trim().replace(/\s+/g," ");
}
function categoryBaseName(name){
  return categoryCollapseSpaces(name)
    .replace(/(?:\s*[-–—]\s*|\s*_\s*|\s*\()([2-9]\d*)\)?$/u,"")
    .trim();
}
function categoryBaseKey(key){
  return String(key||"").trim().toLowerCase().replace(/(?:[-_]\d+)$/,"");
}
// مقارنة "منطقية" للاسم تتجاهل المسافات الزائدة واختلاف حالة الأحرف،
// تُستخدم لاكتشاف التكرار سواء عند الحفظ أو عند توحيد التصنيفات القديمة.
function categoryNameSignature(name){
  return categoryCollapseSpaces(categoryBaseName(name)).toLowerCase();
}
async function consolidateDuplicateCategories(snap){
  const raw=(snap?.docs||[]).map(d=>({key:d.id,name:categoryCollapseSpaces(d.data()?.name||""),icon:String(d.data()?.icon||"")}))
    .filter(c=>c.key&&c.name);
  const byName=new Map();
  raw.forEach(c=>{
    const sig=categoryNameSignature(c.name);
    if(!byName.has(sig))byName.set(sig,[]);
    byName.get(sig).push(c);
  });
  let changed=false;
  for(const [sig,items] of byName){
    if(items.length<2)continue;
    // اختيار نسخة أساسية ثابتة دائمًا (لا نتخطى أي مجموعة مكررة): نُفضّل
    // اسمًا بلا لاحقة رقمية ومعرّفًا بلا لاحقة رقمية، وإلا نأخذ الأقدم أبجديًا.
    const sorted=[...items].sort((a,b)=>a.key.localeCompare(b.key));
    const canonical=sorted.find(c=>categoryBaseName(c.name)===c.name && categoryBaseKey(c.key)===c.key.toLowerCase())
      ||sorted.find(c=>categoryBaseName(c.name)===c.name)
      ||sorted.find(c=>categoryBaseKey(c.key)===c.key.toLowerCase())
      ||sorted[0];
    const duplicates=items.filter(c=>c.key!==canonical.key);
    if(!duplicates.length)continue;
    try{
      // حذف صريح وبدون أي دمج/إعادة تعيين لفئة المنتجات: المنتجات التابعة
      // للفئات المكررة تبقى كما هي (لن تُنسَب إلى النسخة المحتفَظ بها).
      for(const dup of duplicates){
        await deleteDoc(doc(db,"categories",dup.key));
        changed=true;
      }
    }catch(e){
      console.error("category duplicate migration",e);
    }
  }
  return changed ? await getDocs(collection(db,"categories")) : snap;
}

imageFilesInput?.addEventListener("change",()=>{
  const incoming=[...imageFilesInput.files],available=10-selectedImages.length;
  if(incoming.length>available)show("يمكن إضافة 10 صور فقط للمنتج.","err");
  incoming.slice(0,Math.max(0,available)).forEach(file=>{if(!file.type.startsWith("image/"))return;selectedImages.push({file,url:URL.createObjectURL(file),existing:false});});
  imageFilesInput.value="";renderSelectedImages();
});

window.login=async()=>{const e=emailInput.value.trim(),p=passwordInput.value;loginErrBox.classList.add("hidden");if(!e||!p){loginErrBox.textContent="اكتب البريد الإلكتروني وكلمة المرور.";loginErrBox.classList.remove("hidden");return}try{await signInWithEmailAndPassword(auth,e,p)}catch(x){console.error("Firebase login error:",x);loginErrBox.textContent="فشل الدخول: "+(x.code==="auth/invalid-credential"||x.code==="auth/wrong-password"||x.code==="auth/user-not-found"?"البريد أو كلمة المرور غير صحيحة.":x.message);loginErrBox.classList.remove("hidden")}};
window.logout=()=>signOut(auth);
onAuthStateChanged(auth,async u=>{document.body.classList.remove("auth-check");
  // 👁️ علامة bazarIsAdmin: تمنع صفحات الموقع (index.html و product.html) من احتساب
  // زيارات الأدمن نفسه ضمن إحصائية "زوار اليوم". تُوضع فقط لحساب الأدمن الحقيقي (ADMIN_UID).
  // ⚠️ لا تُزال أبدًا من هذا الملف (لا عند الخروج ولا عند فتح اللوحة بدون جلسة): كانت تُمسح سابقًا
  // في هذه الحالات فيعود احتساب زيارات صاحب المتجر. تبقى على الجهاز حتى يمسح المتصفح بياناته.
  if(u && u.uid!==ADMIN_UID){
    // حساب Firebase صحيح لكن ليس حساب الأدمن — لا نعرض حتى هيكل اللوحة، نسجّل خروجه فورًا.
    console.error("Auth: non-admin account signed in, forcing sign-out:",u.uid);
    signOut(auth);
    appBox.classList.add("hidden");loginBox.classList.remove("hidden");
    loginErrBox.textContent="هذا الحساب غير مصرّح له بالدخول إلى لوحة التحكم.";loginErrBox.classList.remove("hidden");
    return;
  }
if(u&&u.uid===ADMIN_UID){try{await loadFirestore();}catch(e){console.error("Firestore load failed:",e);alert("تعذّر تحميل قاعدة البيانات. تحقق من الاتصال ثم أعد المحاولة.");}}
  try{if(u)localStorage.setItem("bazarIsAdmin","1");}catch(e){}
  if(u){loginBox.classList.add("hidden");appPage();renderCategorySelect();renderCategories();loadCategories();renderCurrentUser(u);if(window.bazarLoadReviews)window.bazarLoadReviews();if(window.bazarLoadMessages)window.bazarLoadMessages();if(window.bazarLoadFraudAlerts)window.bazarLoadFraudAlerts(true);if(window.bazarLoadAbandoned)window.bazarLoadAbandoned(true);loadVisitsStat();loadVisitsChart();loadProductViews();try{const cachedCount=localStorage.getItem("bazarProductsCount"),pc=document.getElementById("statProducts");if(pc&&cachedCount)pc.textContent=Number(cachedCount).toLocaleString("ar-DZ")}catch(e){}}else{appBox.classList.add("hidden");loginBox.classList.remove("hidden")}});

// الرابط الثابت للتصنيف (/product-category/<slug>/): نفس ترتيب الأولوية في index.html و scripts/generate_static_products.py.
// slug المحفوظ أولًا (لا يتغيّر بتعديل الاسم)، وإلا الاشتقاق القديم من name_fr ثم المعرّف.
function categorySlugOf(c){return frSlug(c&&c.slug)||frSlug(c&&c.name_fr)||frSlug(c&&c.key)||"categorie";}
function categoryKeySafe(value){return String(value||"").trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}\-_]+/gu,"-").replace(/^-+|-+$/g,"");}
function renderCategorySelect(selectedValue){if(!categoryInput)return;const current=selectedValue!==undefined?String(selectedValue):String(categoryInput.value||"");categoryInput.innerHTML=categories.map(c=>`<option value="${esc(c.key)}">${esc(c.icon||"🛍️")} ${esc(c.name)}</option>`).join("");if(categories.some(c=>String(c.key)===current))categoryInput.value=current;else if(categories.length)categoryInput.value=categories[0].key;}
function renderCategories(){const box=document.getElementById("categoriesList");if(!box)return;if(!categories.length){box.innerHTML='<div class="empty-card">لا توجد فئات حاليًا.<br><button class="edit-cat" type="button" style="margin-top:10px" onclick="window.restoreDefaultCategories()">🔄 استعادة الفئات الافتراضية</button><br><small style="color:#888">أضف فئة جديدة بنفسك، أو اضغط الزر أعلاه لاستعادة القائمة الجاهزة — لا شيء يُضاف تلقائيًا بلا ضغطك على الزر.</small></div>';renderCategorySelect("");return}box.innerHTML=categories.map(c=>`<div class="category-row"${c.hidden?' style="opacity:.55"':''}><div class="category-info"><span class="category-icon">${esc(c.icon||"🛍️")}</span><div><b>${esc(c.name)}${c.hidden?' <span style="font-weight:400;font-size:11px;color:#c62828">(مخفية)</span>':''}</b>${c.name_fr?`<small style="display:block;color:#888">FR: ${esc(c.name_fr)}</small>`:''}<small>${esc(c.key)}</small><small dir="ltr" style="display:block;color:#888">/product-category/${esc(categorySlugOf(c))}/</small></div></div><div class="category-actions"><button class="edit-cat" type="button" style="${c.hidden?'background:#eafaf0;color:#1a7d3c':'background:#fff7e6;color:#a15c00'}" onclick="toggleCategoryVisibility('${esc(c.key)}')">${c.hidden?'👁️ إظهار':'🙈 إخفاء'}</button><button class="edit-cat" type="button" onclick="editCategory('${esc(c.key)}')">✏️ تعديل</button><button class="delete-cat" type="button" onclick="deleteCategory('${esc(c.key)}')">🗑️ حذف</button></div></div>`).join("");renderCategorySelect(categoryInput?.value||"");}
window.toggleCategoryVisibility=async key=>{const c=categories.find(x=>String(x.key)===String(key));if(!c)return;const newHidden=!c.hidden;try{await setDoc(doc(db,"categories",key),{hidden:newHidden,updatedAt:serverTimestamp()},{merge:true});await loadCategories();window.bazarRefreshSeoAfterDelete&&window.bazarRefreshSeoAfterDelete()}catch(e){console.error(e);alert("تعذر تحديث حالة الفئة: "+(e.message||"خطأ غير معروف"))}};
// ⚠️ إصلاح: كانت هذه الدالة تُستدعى تلقائيًا من loadCategories() في كل مرة تُفتح
// فيها لوحة التحكم، وتعيد زرع الفئات الافتراضية بمجرد ما تصبح قائمة الفئات فارغة —
// حتى لو أفرغتها أنت عمدًا بالحذف اليدوي. علامة الحماية settings/categories.initialized
// كانت مفروضة تمنع هذا بعد أول مرة، لكن لو فشل حفظها ولو لمرة واحدة (فشل شبكة، إلخ)
// تبقى "غير مُهيّأة" للأبد، فتتكرر إعادة الزرع من جديد في كل مرة تصبح القائمة فارغة.
// الإصلاح: لا نزرع أي شيء تلقائيًا بتاتًا بعد الآن — فقط بضغطة صريحة من الأدمن على
// الزر في الحالة الفارغة (renderCategories)، وحتى عند الضغط لا نكتب فوق أي فئة
// موجودة أصلًا بنفس المعرّف (تفاديًا لأي ازدواجية).
window.restoreDefaultCategories=async function(){
  if(!confirm(`سيتم إضافة ${defaultCategories.length} فئة افتراضية (لن تُستبدل أي فئة موجودة حاليًا). متابعة؟`))return;
  try{
    const snap=await getDocs(collection(db,"categories"));
    const existingKeys=new Set(snap.docs.map(d=>d.id));
    let added=0;
    for(const c of defaultCategories){
      if(existingKeys.has(c.key))continue;
      await setDoc(doc(db,"categories",c.key),{name:c.name,name_fr:c.name_fr||"",slug:frSlug(c.name_fr)||frSlug(c.key),icon:c.icon,createdAt:serverTimestamp(),updatedAt:serverTimestamp()},{merge:false});
      added++;
    }
    await loadCategories();
    show(added?`تمت إضافة ${added} فئة ✅`:"كل الفئات الافتراضية موجودة أصلًا","ok");
  }catch(e){console.error(e);alert("تعذرت استعادة الفئات: "+(e.message||"خطأ غير معروف"))}
};
async function loadCategories(){const box=document.getElementById("categoriesList");try{let snap=await getDocs(collection(db,"categories"));snap=await consolidateDuplicateCategories(snap);categories=normalizeCategoryList(snap.docs.map(d=>({key:d.id,...(d.data()||{})})));renderCategories();window.render()}catch(e){console.error("categories load",e);categories=[];if(box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل التصنيفات. تحقق من اتصال Firebase والصلاحيات.</div>'}}
window.openCategoryForm=()=>{document.getElementById("categoryForm")?.classList.remove("hidden");document.getElementById("categoryId").value="";document.getElementById("categoryName").value="";document.getElementById("categoryNameFr").value="";document.getElementById("categoryKey").value="";document.getElementById("categoryIcon").value="🛍️";document.getElementById("categoryDescription").value="";document.getElementById("categoryDescriptionFr").value="";document.getElementById("categoryName").focus()};
window.closeCategoryForm=()=>document.getElementById("categoryForm")?.classList.add("hidden");
window.editCategory=key=>{const c=categories.find(x=>String(x.key)===String(key));if(!c)return;document.getElementById("categoryForm")?.classList.remove("hidden");document.getElementById("categoryId").value=c.key;document.getElementById("categoryName").value=c.name||"";document.getElementById("categoryNameFr").value=c.name_fr||"";document.getElementById("categoryKey").value=c.key||"";document.getElementById("categoryIcon").value=c.icon||categoryIconFor(c.name);document.getElementById("categoryDescription").value=c.description||"";document.getElementById("categoryDescriptionFr").value=c.description_fr||"";document.getElementById("categoryName").focus()};
window.saveCategory=async()=>{const oldKey=document.getElementById("categoryId").value.trim(),name=document.getElementById("categoryName").value.trim(),name_fr=document.getElementById("categoryNameFr").value.trim(),key=categoryKeySafe(document.getElementById("categoryKey").value.trim()||name),icon=document.getElementById("categoryIcon").value.trim()||categoryIconFor(name),description=document.getElementById("categoryDescription").value.trim(),description_fr=document.getElementById("categoryDescriptionFr").value.trim(),status=document.getElementById("categoryStatus");if(!name||!key){if(status){status.textContent="اكتب اسم الفئة والمعرّف.";status.className="status err"}return}try{const existing=await getDoc(doc(db,"categories",key));if(existing.exists()&&key!==oldKey){if(status){status.textContent="هذا المعرّف موجود مسبقًا. اختر معرّفًا آخر.";status.className="status err"}return}
  const all=await getDocs(collection(db,"categories"));
  const sig=categoryNameSignature(name);
  const duplicate=all.docs.map(d=>({key:d.id,name:String(d.data()?.name||"").trim()}))
    .find(c=>c.key!==oldKey&&categoryNameSignature(c.name)===sig&&c.name);
  if(duplicate){if(status){status.textContent=`يوجد تصنيف بنفس الاسم: «${duplicate.name}». تم منع التكرار.`;status.className="status err"}return}
  // ===== الرابط الثابت للتصنيف =====
  // يُحسب مرة واحدة ثم يُخزَّن في الحقل slug ولا يتغيّر بعدها حتى لو عُدّل الاسم الفرنسي أو المعرّف:
  // الرابط /product-category/<slug>/ يبقى واحدًا وثابتًا (SEO)، والاسم المعروض هو الذي يتبدّل حسب اللغة.
  // فئة موجودة: نُثبّت رابطها الحالي (من قيمها القديمة قبل هذا التعديل). فئة جديدة: من الاسم الفرنسي ثم المعرّف.
  const selfId=oldKey||key;
  const prevDoc=all.docs.find(d=>d.id===selfId);
  let slug=prevDoc?categorySlugOf({key:prevDoc.id,...(prevDoc.data()||{})}):(frSlug(name_fr)||frSlug(key)||"categorie");
  if(slug==="categorie")slug=""; // لا أصل لاتيني بعد: لا نُثبّت رابطًا عامًا، يُشتق لاحقًا عند إضافة الاسم الفرنسي
  else if(!prevDoc){
    const takenSlugs=new Set(all.docs.filter(d=>d.id!==selfId).map(d=>categorySlugOf({key:d.id,...(d.data()||{})})));
    if(takenSlugs.has(slug)){let n=2;while(takenSlugs.has(slug+"-"+n))n++;slug=slug+"-"+n;}
  }
  if(oldKey&&oldKey!==key){await setDoc(doc(db,"categories",key),{name,name_fr,slug,icon,description,description_fr,updatedAt:serverTimestamp()},{merge:false});const ps=await getDocs(collection(db,"products"));await Promise.all(ps.docs.filter(d=>String(d.data()?.category||"")===oldKey).map(d=>updateDoc(d.ref,{category:key,updatedAt:serverTimestamp()})));await deleteDoc(doc(db,"categories",oldKey))}else await setDoc(doc(db,"categories",key),{name,name_fr,slug,icon,description,description_fr,updatedAt:serverTimestamp()},{merge:true});await loadCategories();window.bazarRefreshSeoAfterDelete&&window.bazarRefreshSeoAfterDelete();closeCategoryForm();if(status){status.textContent="تم حفظ الفئة بنجاح ✅";status.className="status ok"}}catch(e){console.error(e);if(status){status.textContent="تعذر حفظ الفئة: "+(e.message||"خطأ غير معروف");status.className="status err"}}};
window.deleteCategory=async key=>{const c=categories.find(x=>String(x.key)===String(key));if(!c||!confirm("حذف الفئة «"+c.name+"»؟\nلن يتم حذف أو تعديل المنتجات التابعة لها (تبقى محتفظة بربطها القديم بهذه الفئة حتى تُعاد تصنيفها يدويًا)."))return;try{
  // ⚠️ إصلاح: كانت هذه الدالة تحذف الفئة ثم تمسح (category:"") من كل المنتجات
  // المرتبطة بها — وهو نوع من إعادة التعيين رفضه المستخدم صراحة سابقًا لدالة
  // consolidateDuplicateCategories(). طبّقنا نفس المبدأ هنا: حذف صِرف للفئة فقط،
  // بلا أي لمس لحقل category في المنتجات.
  await deleteDoc(doc(db,"categories",key));await loadCategories();window.bazarRefreshSeoAfterDelete&&window.bazarRefreshSeoAfterDelete()}catch(e){console.error(e);alert("تعذر حذف الفئة: "+(e.message||"خطأ غير معروف"))}};



const homeSectionDefaults=[
  {key:"hero",name:"البانر الرئيسي",desc:"عرض البانر والعروض الرئيسية في واجهة المتجر",enabled:true},
  {key:"categories",name:"التصنيفات",desc:"عرض تصنيفات المنتجات للزوار",enabled:true},
  {key:"featured",name:"منتجات مميزة",desc:"إظهار المنتجات التي تختارها كمنتجات مميزة",enabled:true},
  {key:"latest",name:"أحدث المنتجات",desc:"عرض آخر المنتجات المضافة",enabled:true},
  {key:"footer",name:"تذييل المتجر",desc:"عرض معلومات وروابط التذييل",enabled:true}
];
async function loadHomeSections(){
  const box=document.getElementById("sectionsAdmin"); if(!box)return;
  let data={}; try{data=await getRemoteSetting("homeSections");}catch(e){}
  const saved=Array.isArray(data.sections)?data.sections:[];
  const map=Object.fromEntries(saved.map(x=>[x.key,x]));
  box.innerHTML=homeSectionDefaults.map(s=>{
    const x=map[s.key]||s;
    const icon=s.key==="hero"?"🖼":s.key==="categories"?"▦":s.key==="featured"?"⭐":s.key==="latest"?"🛍":"▤";
    return `<div class="section-admin-row"><div class="section-admin-icon">${icon}</div><div class="section-admin-text"><b>${s.name}</b><small>${s.desc}</small></div><label class="switch"><input type="checkbox" data-section="${s.key}" ${x.enabled!==false?"checked":""}><span></span></label></div>`;
  }).join("");
}
async function saveHomeSections(){
  const sections=[...document.querySelectorAll("#sectionsAdmin [data-section]")].map(el=>{
    const base=homeSectionDefaults.find(x=>x.key===el.dataset.section);
    return {key:base.key,name:base.name,desc:base.desc,enabled:el.checked};
  });
  try{await setDoc(doc(db,"settings","homeSections"),{sections,updatedAt:serverTimestamp()},{merge:true});show("تم حفظ أقسام المتجر بنجاح ✅","ok");}
  catch(e){show("تعذر حفظ الأقسام: "+(e.message||"خطأ غير معروف"),"err");}
}
window.loadHomeSections=loadHomeSections; window.saveHomeSections=saveHomeSections;

function renderCurrentUser(u){
  const email=u?.email||"غير متوفر", uid=u?.uid||"", box=document.getElementById("userProfileCard"); if(!box)return;
  box.innerHTML=`<div class="user-profile-head"><div class="user-avatar">${esc((email[0]||"A").toUpperCase())}</div><div><h3>${esc(email)}</h3><span>حساب مسؤول اللوحة</span></div></div><div class="user-info-grid"><div><small>البريد الإلكتروني</small><b dir="ltr">${esc(email)}</b></div><div><small>معرّف الحساب</small><b dir="ltr">${esc(uid)}</b></div><div><small>الحالة</small><b class="user-online">● متصل الآن</b></div></div>`;
}

function appPage(){
  appBox.classList.remove("hidden");
  let view="dashboard";
  try{
    const params=new URLSearchParams(window.location.search);
    view=params.get("view")||sessionStorage.getItem("bazarAdminView")||"dashboard";
  }catch(e){}
  const valid=["dashboard","orders","product","products","categories","shipping-rates","sections","footer","users","settings","addons","order-detail","blocked","fraud","messages"];
  if(!valid.includes(view)) view="dashboard";
  const nav=[...document.querySelectorAll(".nav-item")];
  const ordersNavItem=document.querySelector('.nav-item[onclick*="orders"]');
  // إعادة تحميل الصفحة وهي على "تفاصيل الطلبية" (مثلاً بعد نسخ الرابط أو تحديث المتصفح):
  // نفس منطق popstate — نعرض تفاصيل الطلبية إن كانت محمّلة، وإلا نرجع لقائمة الطلبات
  // بدل السقوط الصامت إلى لوحة التحكم وفقدان السياق.
  if(view==="order-detail"){
    const oid=new URLSearchParams(window.location.search).get("order");
    const o=findDetailRecord(oid);
    if(o){ renderOrderDetail(o); showView("order-detail",ordersNavItem,false,false); }
    else { showView("orders",ordersNavItem,false,false); }
    return;
  }
  const navItem=document.querySelector('.nav-item[data-view="'+view+'"]');
  // صفحة إنشاء/تعديل المنتج: إن لم يوجد معرّف منتج (لا في الرابط ولا في الجلسة)
  // فهذه صفحة "إنشاء منتج جديد" ويجب أن تبدأ فارغة تمامًا.
  let createNew=false;
  if(view==="product"){
    try{
      const hasId=!!new URLSearchParams(window.location.search).get("id")||!!sessionStorage.getItem("bazarEditingProduct");
      createNew=!hasId;
    }catch(e){createNew=true;}
  }
  showView(view,navItem||nav[0],createNew,false);
}
let productsLoaded=false;
let productsLoading=null;
let ordersLoaded=false;
let ordersLoading=null;
let addonsLoaded=false;

// يحوّل صور المنتجات القديمة إلى صور مرفوعة على Cloudinary (مجاني، بدون اشتراك)،
// تلقائيًا وبدون إعادة رفع يدوي. يشمل هذا نوعين من الصور «القديمة»:
// 1) صور مخزّنة كـ base64 داخل Firestore مباشرة.
// 2) صور برابط خارجي ليس من Cloudinary (مثلاً i.ibb.co من خدمة رفع قديمة) —
//    كانت هذه الحالة تُعتبر خطأً "رابطًا جاهزًا" ولا تُمس أبدًا، وهو السبب الجذري
//    في بقاء بعض صور صفحات التصنيف موزّعة بين ibb.co و Cloudinary إلى الأبد.
// توحيد كل صور المنتجات على Cloudinary وحده يتيح لاحقًا تفعيل التحويل التلقائي
// لأخف صيغة يدعمها المتصفح (WebP/AVIF) وبالحجم المناسب، وهو غير ممكن مع ibb.co.
// لا يمس أي منتج صوره أصلاً روابط Cloudinary جاهزة.
window.migrateBase64Images=async function(){
  const statusEl=document.getElementById("migrateStatus");
  const setStatus=(t,c)=>{if(statusEl){statusEl.textContent=t;statusEl.style.color=c==="err"?"#dc2626":c==="ok"?"#16a34a":"#374151"}};
  if(!confirm("سيتم فحص كل المنتجات وتحويل الصور القديمة (base64 أو روابط من خدمات أخرى مثل ibb.co) إلى روابط Cloudinary موحّدة. لن يتم المساس بالصور المرفوعة أصلاً على Cloudinary. بعض الروابط الخارجية قد يفشل جلبها تلقائيًا بسبب حماية الموقع المصدر (CORS)، وستظهر في تقرير النتيجة دون التأثير على بقية المنتجات. متابعة؟"))return;
  setStatus("⏳ جاري فحص المنتجات...","");
  let snap;
  try{ snap=await getDocs(collection(db,"products")); }
  catch(e){ setStatus("تعذر تحميل المنتجات: "+(e?.message||"خطأ غير معروف"),"err"); return; }

  let fixedProducts=0, fixedImages=0, failed=0, consecutiveFailures=0;
  for(const d of snap.docs){
    const p=d.data();
    const imgs=Array.isArray(p.images)&&p.images.length?p.images.slice():(p.image?[p.image]:[]);
    if(!imgs.length) continue;
    const isBase64=s=>typeof s==="string"&&s.startsWith("data:");
    const isCloudinaryUrl=s=>typeof s==="string"&&/^https?:\/\/res\.cloudinary\.com\//i.test(s);
    const needsMigration=s=>isBase64(s)||(typeof s==="string"&&/^https?:\/\//i.test(s)&&!isCloudinaryUrl(s));
    if(!imgs.some(needsMigration)) continue; // كل الصور مرفوعة أصلاً على Cloudinary

    setStatus(`⏳ جاري إصلاح: ${p.name||p.product||d.id}...`,"");
    const newImgs=imgs.slice();
    let anyFailedHere=false;
    for(let i=0;i<newImgs.length;i++){
      if(!needsMigration(newImgs[i])) continue;
      try{
        const blob=await (await fetch(newImgs[i])).blob();
        newImgs[i]=await uploadToCloudinary(blob);
        fixedImages++;
        consecutiveFailures=0;
      }catch(e){
        console.error("migrate image failed",d.id,i,e);
        anyFailedHere=true;
        consecutiveFailures++;
        setStatus(`⚠️ فشل في "${p.name||p.product||d.id}": ${e?.message||"خطأ غير معروف"}`,"err");
        if(consecutiveFailures>=3){
          setStatus(`⚠️ توقف الإصلاح: 3 محاولات رفع فشلت تباعًا (${e?.message||"خطأ غير معروف"}). تحقق من إعدادات Cloudinary ثم أعد المحاولة.`,"err");
          return;
        }
      }
    }
    if(anyFailedHere)failed++;
    try{
      await updateDoc(doc(db,"products",d.id),{images:newImgs,image:newImgs[0]||"",updatedAt:serverTimestamp()});
      fixedProducts++;
    }catch(e){
      console.error("update product failed",d.id,e);
      failed++;
    }
  }
  productsLoaded=false;
  await window.bazarLoadProducts(true);
  if(failed) setStatus(`تم إصلاح ${fixedProducts} منتج (${fixedImages} صورة). فشل جزء من العملية في ${failed} حالة — السبب الغالب هو حماية الموقع المصدر (CORS) لبعض الروابط الخارجية؛ أعد المحاولة، أو استبدل صورة هذا المنتج يدويًا من نافذة تعديل المنتج.`,"err");
  else if(fixedProducts) setStatus(`✅ تم إصلاح ${fixedProducts} منتج (${fixedImages} صورة) بنجاح — كل صور المنتجات موحّدة الآن على Cloudinary. الآن شغّل GitHub Action لإعادة توليد صفحات SEO.`,"ok");
  else setStatus("✅ لا توجد صور قديمة — كل الصور موحّدة أصلاً على Cloudinary.","ok");
};

// يضيف حقل "slug" لكل منتج قديم لا يملكه بعد (أو كان غير مطابق للاسم الحالي)،
// حتى تتمكن صفحة المنتج (product.html) من جلب المنتج بقراءة وثيقة واحدة مباشرة
// عبر استعلام على slug، بدل تحميل مجموعة products كاملة عند كل زيارة. عملية تُشغَّل
// مرة واحدة (أو كلما رغبت)؛ لا تمس أي حقل آخر في المنتج.
window.migrateProductSlugs=async function(){
  const statusEl=document.getElementById("migrateStatus");
  const setStatus=(t,c)=>{if(statusEl){statusEl.textContent=t;statusEl.style.color=c==="err"?"#dc2626":c==="ok"?"#16a34a":"#374151"}};
  if(!confirm("سيتم فحص كل المنتجات وإضافة/تصحيح حقل الرابط المباشر (slug) للمنتجات التي لا تملكه. لن يتم المساس بأي بيانات أخرى للمنتج. متابعة؟"))return;
  setStatus("⏳ جاري فحص المنتجات...","");
  let snap;
  try{ snap=await getDocs(collection(db,"products")); }
  catch(e){ setStatus("تعذر تحميل المنتجات: "+(e?.message||"خطأ غير معروف"),"err"); return; }

  let fixed=0, failed=0;
  for(const d of snap.docs){
    const p=d.data();
    const correctSlug=productSlugOf({...p,id:d.id});
    if(p.slug===correctSlug) continue; // محدَّث أصلاً
    setStatus(`⏳ جاري إصلاح: ${p.name||p.product||d.id}...`,"");
    try{
      await updateDoc(doc(db,"products",d.id),{slug:correctSlug,updatedAt:serverTimestamp()});
      fixed++;
    }catch(e){
      console.error("slug migration failed",d.id,e);
      failed++;
    }
  }
  productsLoaded=false;
  await window.bazarLoadProducts(true);
  if(failed) setStatus(`تم إصلاح رابط ${fixed} منتج. فشل جزء من العملية في ${failed} حالة — أعد المحاولة.`,"err");
  else if(fixed) setStatus(`✅ تم إصلاح رابط ${fixed} منتج بنجاح. الآن كل زيارة لصفحة منتج تقرأ وثيقته مباشرة بدل المجموعة كاملة.`,"ok");
  else setStatus("✅ كل المنتجات تملك رابطًا (slug) صحيحًا أصلاً.","ok");
};

window.bazarLoadProducts=async function(force=false){
  if(productsLoading)return productsLoading;
  if(productsLoaded&&!force){ render(); return; }
  const box=listBox;
  if(box && !productsLoaded){box.innerHTML='<div class="empty-card"><span class="empty-icon">⏳</span><b>جاري تحميل المنتجات...</b><span>يتم تحميل البيانات عند فتح قسم المنتجات فقط.</span></div>';}
  productsLoading=(async()=>{
    try{
      const snap=await getDocs(collection(db,"products"));
      products=snap.docs.map(d=>({id:d.id,...d.data()}));
      productsLoaded=true;
      const productCounter=document.getElementById("statProducts");
      if(productCounter)productCounter.textContent=snap.size.toLocaleString("ar-DZ");
      render();updateStats();
      try{
        localStorage.setItem("bazarProductsCount",String(snap.size));
      }catch(e){}
      try{
        const editId=sessionStorage.getItem("bazarEditingProduct");
        const view=sessionStorage.getItem("bazarAdminView");
        if(editId && view==="product" && !editing){
          const p=products.find(x=>x.id===editId);
          if(p)window.editProduct(editId); else sessionStorage.removeItem("bazarEditingProduct");
        }
      }catch(e){}
    }catch(e){
      console.error("products load",e);
      if(box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل المنتجات. تحقق من اتصال Firebase والصلاحيات.</div>';
    }finally{productsLoading=null;}
  })();
  return productsLoading;
};

window.bazarLoadOrders=async function(force=false){
  if(ordersLoading)return ordersLoading;
  if(ordersLoaded&&!force){renderOrders();if(window.bazarLoadAbandoned)window.bazarLoadAbandoned(true);return;}
  const box=document.getElementById("orders");
  if(!box)return;
  box.innerHTML='<div class="empty-card">⏳ جاري تحميل الطلبات...</div>';
  ordersLoading=(async()=>{
    try{
      const snap=await getDocs(collection(db,"orders"));
      updateOrderStats(snap.size);
      window.adminOrders=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
      const ascByDate=[...window.adminOrders].sort((a,b)=>{const ta=a.createdAt?.seconds||0,tb=b.createdAt?.seconds||0;return ta-tb;});
      ascByDate.forEach((o,i)=>{o.orderSeq=i+1;});
      window.adminOrders.sort((a,b)=>{const ta=a.createdAt?.seconds||0,tb=b.createdAt?.seconds||0;return tb-ta;});
      ordersLoaded=true;
      refreshBell();
      ordersPage=1; selectedOrders.clear(); renderOrders();
      loadTrash(true).catch(e=>console.warn("trash",e));
      if(window.bazarLoadAbandoned&&!abandonedLoaded)window.bazarLoadAbandoned(true);
      if(window.bazarLoadBlockedIps && !blockedIpsLoaded) window.bazarLoadBlockedIps().then(()=>{ if(document.getElementById("view-orders")&&!document.getElementById("view-orders").classList.contains("hidden")) renderOrders(); }).catch(()=>{});
      if(window.bazarLoadProducts && !productsLoaded){
        window.bazarLoadProducts().then(()=>{ if(document.getElementById("view-orders")&&!document.getElementById("view-orders").classList.contains("hidden")) renderOrders(); }).catch(()=>{});
      }
    }catch(e){console.error(e);updateOrderStats(0);box.innerHTML='<div class="empty-card">❌ تعذر قراءة الطلبات من Firestore. تحقق من Firestore Rules.</div>';
    }finally{ordersLoading=null;}
  })();
  return ordersLoading;
};

function getFilteredOrders(){
  const q=String(orderSearchQuery||"").trim().toLowerCase();
  const rows=Array.isArray(window.adminOrders)?window.adminOrders:[];
  return rows.filter(o=>{
    if(orderStatusFilter!=="all"){
      const s=String(o.status||"جديد").trim();
      if(s!==orderStatusFilter) return false;
    }
    if(!q) return true;
    const hay=[orderDisplayId(o),o.id,o.customerName,o.name,o.customerPhone,o.customerPhone2,o.phone,o.product].map(v=>String(v||"").toLowerCase()).join(" ");
    return hay.includes(q);
  });
}
// الطلبات غير المكتملة المفتوحة (لم يُعلَّم «تم التواصل» ولم يُكمل الزبون طلبه) تظهر داخل قائمة الطلبات بعلامة حمراء.
function abandonedAsOrderRows(){
  if(!Array.isArray(abandonedList)||!abandonedList.length)return[];
  // تظهر في: «كل الطلبات» و«جديدة» (التبويب الافتراضي) و«غير مكتملة»
  if(orderStatusFilter!=="all"&&orderStatusFilter!=="جديد"&&orderStatusFilter!=="غير مكتملة")return[];
  const q=String(orderSearchQuery||"").trim().toLowerCase();
  return abandonedList.filter(a=>!abandonedCompleted(a)).filter(a=>{
    if(!q)return true;
    return [a.customerName,a.customerPhone,a.product].map(v=>String(v||"").toLowerCase()).join(" ").includes(q);
  }).map(a=>({...a,__abandoned:true}));
}
function ordersListRows(){
  const orders=orderStatusFilter==="غير مكتملة"?[]:getFilteredOrders();
  const ab=abandonedAsOrderRows();
  if(!ab.length)return orders;
  return [...orders,...ab].sort((x,y)=>tsMs(y.createdAt)-tsMs(x.createdAt));
}
function abandonedBadgeHtml(a){
  return a.status==="done"
    ?'<span class="order-status-badge bd-badge st-abandoned" style="background:#e8f5e9;color:#2e7d32;border:1px solid #c8e6c9;font-weight:800">غير مكتملة · تم التواصل</span>'
    :'<span class="order-status-badge bd-badge st-abandoned" style="background:#fdecea;color:#c62828;border:1px solid #f5c2c0;font-weight:800">طلبية غير مكتملة</span>';
}
function abandonedOrderRowHtml(a){
  const img=findOrderProductImage(a.product);
  const id=escJs(a.id);
  const phone=String(a.customerPhone||"");
  const done=a.status==="done";
  return `<div class="order-row-pro" style="cursor:pointer;background:${done?"#f6fbf6":"#fff5f5"};border-inline-start:4px solid ${done?"#2e7d32":"#dc2626"}" onclick="window.openOrderDetail('${id}')">
      <div class="order-cell oc-select" onclick="event.stopPropagation()"></div>
      <div class="order-cell oc-num">—</div>
      <div class="order-cell oc-customer">${esc(a.customerName||"غير متوفر")}<br><small dir="ltr" style="color:#8a93a0">${esc(phone)}</small>${a.wilaya?`<br><small style="color:#8a93a0">${esc(a.wilaya)}</small>`:""}</div>
      <div class="order-cell oc-product"><div class="order-product-cell">${img?`<img class="order-product-img" src="${esc(img)}" onerror="this.style.display='none'">`:`<span class="order-product-img ph">📦</span>`}<div><span class="order-product-name">${esc(a.product||"منتج غير محدد")}</span>${a.variant?`<br><small>${esc(a.variant)}</small>`:""}${a.addons?`<br><small>➕ ${esc(a.addons)}</small>`:""}${a.identityVerified?`<br><button type="button" onclick="event.stopPropagation();bazarShowIdentity('${esc(a.id)}')" style="margin-top:4px;padding:5px 10px;border-radius:8px;border:1px solid #0f766e;background:#f0fdfa;color:#0f766e;font-weight:700;cursor:pointer">🪪 صور الهوية</button>`:""}</div></div></div>
      <div class="order-cell oc-qty">${Number(a.quantity||1)}</div>
      <div class="order-cell oc-total">${Number(a.total)>0?money(a.total):"—"}</div>
      <div class="order-cell oc-status">${abandonedBadgeHtml(a)}</div>
      <div class="order-cell oc-date"><div class="order-date-cell"><b>${orderListDate(a)}</b><span>${orderListTime(a)}</span></div></div>
      <div class="order-cell oc-actions" onclick="event.stopPropagation()"><div class="order-actions-cell">
        <button class="icon-action-btn view-icon" title="عرض الطلبية" type="button" onclick="window.openOrderDetail('${id}')">👁</button>
        ${phone?`<a class="icon-action-btn" title="اتصال" href="tel:${esc(phone)}" style="text-decoration:none">📞</a>`:""}
        <button class="icon-action-btn" title="${done?"إعادة فتح":"تم التواصل"}" type="button" onclick="window.abandonedAct('${done?"reopen":"done"}','${id}')">${done?"↩":"✔"}</button>
        <button class="icon-action-btn delete-icon" title="حذف" type="button" onclick="window.abandonedAct('delete','${id}')">🗑</button>
      </div></div>
    </div>`;
}
function renderOrdersStats(all){
  const set=(id,v)=>{const el=document.getElementById(id); if(el) el.textContent=Number(v).toLocaleString("ar-DZ");};
  const stOf=o=>String(o.status||"جديد").trim();
  let ab=0; try{ ab=(Array.isArray(abandonedList)?abandonedList:[]).filter(a=>!abandonedCompleted(a)).length; }catch(_e){}
  set("ordersStatTotal",all.length);
  set("ordersStatNew",all.filter(o=>stOf(o)==="جديد").length);
  set("ordersStatProcessing",all.filter(o=>stOf(o)==="قيد المعالجة").length);
  set("ordersStatCompleted",all.filter(o=>stOf(o)==="مكتملة").length);
  set("ordersStatCancelled",all.filter(o=>stOf(o)==="ملغية").length);
  set("ordersStatBlocked",all.filter(o=>stOf(o)==="محظورة").length);
  set("ordersStatDelivery",all.filter(o=>stOf(o)==="قيد التسليم").length);
  set("ordersStatAbandoned",ab);
  // حصة كل دائرة من الإجمالي (تُرسم كحلقة تقدّم)
  {const tot=all.length||0;document.querySelectorAll("#ordersStats .os-dot").forEach(b=>{const s=b.dataset.status;const cnt=s==="all"?tot:(s==="غير مكتملة"?ab:all.filter(o=>stOf(o)===s).length);const v=s==="all"?100:(tot?Math.round(cnt/tot*100):0);const r=b.querySelector(".os-ring");if(r)r.style.setProperty("--p",v);if(s==="غير مكتملة")b.dataset.alert=ab>0?"1":"0";});}
  document.querySelectorAll("#ordersStats .ostat").forEach(b=>{
    const on=b.dataset.status===orderStatusFilter;
    b.classList.toggle("active",on); b.setAttribute("aria-pressed",on?"true":"false");
    if(b.dataset.status==="غير مكتملة") b.dataset.alert=ab>0?"1":"0";
  });
}
function renderOrders(){
  const box=document.getElementById("orders"); if(!box)return;
  const all=Array.isArray(window.adminOrders)?window.adminOrders:[];
  renderOrdersStats(all);
  const rows=ordersListRows();
  const totalPages=Math.max(1,Math.ceil(rows.length/ITEMS_PER_PAGE));
  if(ordersPage>totalPages)ordersPage=totalPages;
  if(!rows.length){
    const searching=String(orderSearchQuery||"").trim()!=="";
    box.innerHTML = searching
      ? '<div class="empty-card">🔎<b>لا توجد نتائج مطابقة</b><span>جرّب تعديل البحث.</span></div>'
      : orderStatusFilter==="جديد" ? '<div class="empty-card">🎉<b>لا توجد طلبيات جديدة</b><span>كل الطلبات الجديدة تمت معالجتها. عند وصول طلب سيظهر هنا.</span></div>'
      : orderStatusFilter==="غير مكتملة" ? '<div class="empty-card">📞<b>لا توجد طلبيات متروكة</b><span>تظهر هنا طلبات زبائن كتبوا اسمهم ورقمهم ثم غادروا دون تأكيد الطلب.</span></div>'
      : all.length ? '<div class="empty-card">🔎<b>لا توجد طلبات في هذه الحالة</b><span>اختر حالة أخرى من البطاقات أعلاه.</span></div>'
      : '<div class="empty-card">🛒<b>لا توجد طلبات</b><span>عند وصول طلب جديد سيظهر هنا.</span></div>';
    renderPagination("ordersPagination",1,0,"ordersPage"); updateBulkUi("orders"); return;
  }
  const start=(ordersPage-1)*ITEMS_PER_PAGE, pageRows=rows.slice(start,start+ITEMS_PER_PAGE);
  const ipCounts=orderIpCounts(all);
  box.innerHTML=pageRows.map(o=>{
    if(o.__abandoned)return abandonedOrderRowHtml(o);
    const img=findOrderProductImage(o.product);
    const statusTxt=String(o.status||"جديد");
    const ipN=o.ip?normalizeIp(o.ip):null;
    const ipCnt=ipN?(ipCounts[ipN.key]||1):0;
    const ipBlocked=!!(ipN&&blockedIpKeys.has(ipN.key));
    const ipBtn=ipN?`<button class="icon-action-btn" title="${ipBlocked?"هذا الـ IP محظور":esc("حظر IP الزبون ("+ipN.display+")"+(ipCnt>1?" — "+ipCnt+" طلبات من نفس الـ IP":""))}" type="button" ${ipBlocked?'style="opacity:.45"':""} onclick="window.blockOrderIp('${esc(o.id)}')">🌐${ipCnt>1?`<sup style="color:#c62828;font-weight:800">${ipCnt}</sup>`:""}</button>`:"";
    return `<div class="order-row-pro" style="cursor:pointer" onclick="window.openOrderDetail('${esc(o.id)}')">
      <div class="order-cell oc-select" onclick="event.stopPropagation()"><label class="item-check"><input type="checkbox" ${selectedOrders.has(o.id)?"checked":""} onchange="window.toggleOrderSelection('${esc(o.id)}',this.checked)"></label></div>
      <div class="order-cell oc-num">${esc(orderDisplayId(o))}</div>
      <div class="order-cell oc-customer">${esc(o.customerName||o.name||"غير متوفر")}${riskBadgeHtml(o)}</div>
      <div class="order-cell oc-product"><div class="order-product-cell">${img?`<img class="order-product-img" src="${esc(img)}" onerror="this.style.display='none'">`:`<span class="order-product-img ph">📦</span>`}<div><span class="order-product-name">${esc(o.product||"منتج غير محدد")}</span>${o.variant?`<br><small style="color:#7c8798">🎨 ${esc(o.variant)}</small>`:""}</div></div></div>
      <div class="order-cell oc-qty">${Number(o.quantity||1)}</div>
      <div class="order-cell oc-total">${money(o.total)}</div>
      <div class="order-cell oc-status"><span class="order-status-badge bd-badge ${orderStatusClass(statusTxt)}">${esc(statusTxt)}</span></div>
      <div class="order-cell oc-date"><div class="order-date-cell"><b>${orderListDate(o)}</b><span>${orderListTime(o)}</span></div></div>
      <div class="order-cell oc-actions" onclick="event.stopPropagation()"><div class="order-actions-cell">
        <button class="icon-action-btn view-icon" title="عرض الطلبية" type="button" onclick="window.openOrderDetail('${esc(o.id)}')">👁</button>
        <button class="icon-action-btn" title="حظر رقم الزبون + عنوان IP" type="button" onclick="window.blockOrderPhoneAndIp('${esc(o.id)}')">🚫</button>
        ${ipBtn}
        <button class="icon-action-btn delete-icon" title="حذف" type="button" onclick="deleteOrder('${esc(o.id)}')">🗑</button>
      </div></div>
    </div>`;
  }).join("");
  renderPagination("ordersPagination",ordersPage,totalPages,"ordersPage"); updateBulkUi("orders");
}
window.__ordersSearchInput=function(v){ orderSearchQuery=v; ordersPage=1; renderOrders(); };
window.toggleOrdersFilterMenu=function(){ document.getElementById("ordersFilterMenu")?.classList.toggle("hidden"); };
window.setOrderStatusFilter=function(status){
  orderStatusFilter=status; ordersPage=1;
  document.querySelectorAll("#ordersFilterMenu button").forEach(b=>b.classList.toggle("active",b.dataset.status===status));
  document.getElementById("ordersFilterMenu")?.classList.add("hidden");
  const btn=document.getElementById("ordersFilterBtn"); if(btn) btn.classList.toggle("active",status!=="all");
  renderOrders();
};
document.addEventListener("click",(e)=>{
  const menu=document.getElementById("ordersFilterMenu");
  if(menu && !menu.classList.contains("hidden") && !e.target.closest(".orders-filter-wrap")) menu.classList.add("hidden");
});
window.applyBulkStatus=async function(){
  const sel=document.getElementById("bulkStatusSelect");
  const status=sel?.value; if(!status){toast("اختر الحالة الجديدة أولاً","err");return;}
  const ids=[...selectedOrders]; if(!ids.length){toast("اختر طلبية واحدة على الأقل","err");return;}
  if(!confirm(`تغيير حالة ${ids.length} طلبية إلى "${status}"؟`))return;
  try{
    const tokens={};
    await Promise.all(ids.map(id=>{
      const cur=(window.adminOrders||[]).find(o=>o.id===id);
      const extra=bazarReviewTokenFields(cur,status);
      if(extra.reviewToken) tokens[id]=extra.reviewToken;
      return updateDoc(doc(db,"orders",id),{status,updatedAt:serverTimestamp(),...extra});
    }));
    window.adminOrders=(window.adminOrders||[]).map(o=>selectedOrders.has(o.id)?{...o,status,...(tokens[o.id]?{reviewToken:tokens[o.id],reviewUsed:false}:{})}:o);
    toast(`تم تحديث حالة ${ids.length} طلبية ✅`,"ok");
    renderOrders();
  }catch(e){console.error(e);toast("تعذر تحديث الحالة: "+(e.message||"خطأ غير معروف"),"err");}
  finally{ if(sel) sel.value=""; }
};
function findDetailRecord(id){
  const o=(window.adminOrders||[]).find(x=>x.id===id);
  if(o)return o;
  const a=(abandonedList||[]).find(x=>x.id===id);
  return a?{...a,__abandoned:true}:null;
}
window.__findDetailRecord=findDetailRecord;
window.openOrderDetail=function(id){
  const o=findDetailRecord(id);
  if(!o){toast("تعذر العثور على الطلبية","err");return;}
  markOrderSeen(o);
  renderOrderDetail(o);
  showView("order-detail",document.querySelector('.nav-item[onclick*="orders"]'));
  try{
    const url=new URL(window.location.href);
    url.searchParams.set("view","order-detail"); url.searchParams.set("order",id);
    window.history.pushState({adminView:"order-detail",orderId:id},"",url.pathname+url.search+url.hash);
  }catch(e){}
};
window.backToOrders=function(){ showView("orders",document.querySelector('.nav-item[onclick*="orders"]')); };
function renderAbandonedDetail(o){
  window.__detailOrderId=o.id;
  const id=escJs(o.id);
  const phone=String(o.customerPhone||"");
  const done=o.status==="done";
  const infoBox=document.getElementById("orderDetailInfo");
  const custBox=document.getElementById("orderDetailCustomer");
  const prodBox=document.getElementById("orderDetailProducts");
  const notesBox=document.getElementById("orderDetailNotes");
  const wa=(()=>{let ph=phone.replace(/\D/g,"");if(/^0[5-7]\d{8}$/.test(ph))ph="213"+ph.slice(1);else return"";return"https://wa.me/"+ph+"?text="+encodeURIComponent((o.customerName?"مرحبًا "+o.customerName+"،\n":"")+"معك Bazar Dzair 👋 لاحظنا أنك لم تُكمل طلبك لـ ("+String(o.product||"").slice(0,80)+"). هل تريد تأكيده؟");})();
  if(infoBox) infoBox.innerHTML=`
    <div class="order-detail-row"><span>رقم الطلب</span><span>—</span></div>
    <div class="order-detail-row"><span>تاريخ المحاولة</span><span>${orderDetailDateTime(o)}</span></div>
    <div class="order-detail-row"><span>الحالة</span><span><select class="order-status-select-detail" onchange="window.abandonedSetStatus('${id}',this.value)">
      <option value="" selected>${done?"غير مكتملة · تم التواصل":"غير مكتملة"}</option>
      ${["جديد","قيد المعالجة","قيد التسليم","مكتملة","ملغية","محظورة"].map(st=>`<option value="${esc(st)}">${esc(st)}</option>`).join("")}
    </select></span></div>
    <div class="order-detail-row"><span>طريقة الدفع</span><span>الدفع عند الاستلام</span></div>
    <div class="order-detail-row"><span>المجموع الكلي</span><span style="color:var(--green)">${Number(o.total)>0?money(o.total):"—"}</span></div>
    <div class="act-bar">
      ${phone?`<a class="act-btn act-call" href="tel:${esc(phone)}"><i>📞</i><span>اتصال</span></a>`:""}
      ${wa?`<a class="act-btn act-wa" href="${esc(wa)}" target="_blank" rel="noopener"><i>💬</i><span>واتساب</span></a>`:""}${wa?`<a class="act-btn" style="text-decoration:none" href="${esc(bazarSmsUrl(wa))}"><i>✉️</i><span>SMS</span></a>`:""}
      <button class="act-btn ${done?"act-info":"act-ok"}" type="button" onclick="window.abandonedAct('${done?"reopen":"done"}','${id}')"><i>${done?"↩":"✔"}</i><span>${done?"إعادة فتح":"تم التواصل"}</span></button>
      ${phone?`<button class="act-btn act-block" type="button" onclick="window.blockOrderPhoneAndIp('${id}')"><i>🚫</i><span>حظر الرقم</span></button>`:""}
      <button class="act-btn act-del" type="button" onclick="window.abandonedAct('delete','${id}')"><i>🗑</i><span>حذف</span></button>
    </div>
  `;
  if(custBox) custBox.innerHTML=`
    <div class="order-detail-row"><span>الاسم الكامل</span><span>${esc(o.customerName||"غير متوفر")}</span></div>
    <div class="order-detail-row"><span>رقم الهاتف</span><span dir="ltr">${esc(phone||"غير متوفر")}</span></div>
    ${o.wilaya?`<div class="order-detail-row"><span>الولاية</span><span>${esc(o.wilaya)}</span></div>`:""}
    ${o.commune?`<div class="order-detail-row"><span>البلدية</span><span>${esc(o.commune)}</span></div>`:""}
    ${o.address?`<div class="order-detail-row"><span>العنوان</span><span>${esc(o.address)}</span></div>`:""}
  `;
  const img=findOrderProductImage(o.product);
  const qty=Number(o.quantity||1);
  if(prodBox) prodBox.innerHTML=`
    <table class="order-products-table"><thead><tr><th>المنتج</th><th>الكمية</th><th>المجموع</th></tr></thead>
    <tbody><tr>
      <td><div class="order-product-line">${img?`<img class="order-product-img" src="${esc(img)}" onerror="this.style.display='none'">`:`<span class="order-product-img ph">📦</span>`}<div><span class="order-product-name">${esc(o.product||"منتج غير محدد")}</span>${o.variant?`<br><small style="color:#7c8798">🎨 ${esc(o.variant)}</small>`:""}</div></div></td>
      <td>${qty}</td>
      <td>${Number(o.total)>0?money(o.total):"—"}</td>
    </tr></tbody></table>
  `;
  if(notesBox) notesBox.textContent="⚠ الزبون أدخل معلوماته ولم يضغط «تأكيد الطلب». اتصل به لإتمام الطلب.";
}
function renderOrderDetail(o){
  if(o&&o.__abandoned)return renderAbandonedDetail(o);
  window.__detailOrderId=o.id;
  const ipN=o.ip?normalizeIp(o.ip):null;
  if(ipN&&!blockedIpsLoaded&&!blockedIpsTried){
    blockedIpsTried=true;
    window.bazarLoadBlockedIps().then(()=>{ if(window.__detailOrderId===o.id) renderOrderDetail(o); }).catch(()=>{});
  }
  const ipRows=ipN?(()=>{
    const cnt=orderIpCounts(window.adminOrders||[])[ipN.key]||1;
    const blocked=blockedIpKeys.has(ipN.key);
    return `<div class="order-detail-row"><span>عنوان IP</span><span dir="ltr">${esc(ipN.display)}${o.country?` · ${esc(o.country)}`:""} ${blocked?'<b style="color:#c62828">محظور ✅</b>':`<button class="edit-cat" type="button" style="margin-inline-start:8px" onclick="window.blockOrderIp('${esc(o.id)}')">🚫 حظر</button>`}</span></div>`
      +(cnt>1?`<div class="order-detail-row"><span>طلبات من نفس الـ IP</span><span style="color:#c62828">${cnt}</span></div>`:"");
  })():"";
  const infoBox=document.getElementById("orderDetailInfo");
  const custBox=document.getElementById("orderDetailCustomer");
  const prodBox=document.getElementById("orderDetailProducts");
  const notesBox=document.getElementById("orderDetailNotes");
  if(infoBox) infoBox.innerHTML=`
    <div class="order-detail-row"><span>رقم الطلب</span><span>${esc(orderDisplayId(o))}</span></div>
    <div class="order-detail-row"><span>تاريخ الطلب</span><span>${orderDetailDateTime(o)}</span></div>
    <div class="order-detail-row"><span>الحالة</span><span><select class="order-status-select-detail" onchange="window.setOrderStatus('${esc(o.id)}',this.value)">
      ${["جديد","قيد المعالجة","قيد التسليم","مكتملة","ملغية","محظورة"].map(s=>`<option value="${esc(s)}" ${String(o.status||"جديد")===s?"selected":""}>${esc(s)}</option>`).join("")}
    </select></span></div>
    ${(()=>{
      if(String(o.status||"")!=="مكتملة") return "";
      if(!o.productId) return `<div class="order-detail-row"><span>تقييم الزبون</span><span style="color:#8a93a3">غير متاح (الطلب بدون معرّف منتج)</span></div>`;
      if(o.reviewUsed===true) return `<div class="order-detail-row"><span>تقييم الزبون</span><b style="color:#16a34a">تم إرسال التقييم ✅</b></div>`;
      if(!o.reviewToken) return `<div class="order-detail-row"><span>تقييم الزبون</span><button class="edit-cat" type="button" onclick="window.setOrderStatus('${esc(o.id)}','مكتملة')">⭐ توليد رابط التقييم</button></div>`;
      const wa=bazarReviewWaUrl(o);
      return `<div class="order-detail-row"><span>رابط التقييم</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="edit-cat" type="button" onclick="window.copyReviewLink('${esc(o.id)}')">📋 نسخ الرابط</button>${wa?`<a class="edit-cat" style="text-decoration:none" href="${esc(wa)}" target="_blank" rel="noopener">💬 واتساب</a>`:""}${wa?`<a class="edit-cat" style="text-decoration:none" href="${esc(bazarSmsUrl(wa))}">✉️ SMS</a>`:""}</span></div>`;
    })()}
    <div class="order-detail-row"><span>طريقة الدفع</span><span>الدفع عند الاستلام</span></div>
    <div class="order-detail-row"><span>المجموع الكلي</span><span style="color:var(--green)">${money(o.total)}</span></div>
    ${(()=>{
      const ph=String(o.customerPhone||o.phone||"");
      let w=ph.replace(/\D/g,"");
      w=/^0[5-7]\d{8}$/.test(w)?"https://wa.me/213"+w.slice(1)+"?text="+encodeURIComponent((o.customerName?"مرحبًا "+o.customerName+"،\n":"")+"معك Bazar Dzair 👋 بخصوص طلبك ("+String(o.product||"").slice(0,80)+")."):"";
      const oid=esc(o.id);
      return `<div class="act-bar">
        ${ph?`<a class="act-btn act-call" href="tel:${esc(ph)}"><i>📞</i><span>اتصال</span></a>`:""}${o.customerPhone2?`<a class="act-btn act-call" href="tel:${esc(o.customerPhone2)}"><i>📞</i><span>رقم 2</span></a>`:""}
        ${w?`<a class="act-btn act-wa" href="${esc(w)}" target="_blank" rel="noopener"><i>💬</i><span>واتساب</span></a>`:""}${w?`<a class="act-btn" style="text-decoration:none" href="${esc(bazarSmsUrl(w))}"><i>✉️</i><span>SMS</span></a>`:""}
        <button class="act-btn act-block" type="button" onclick="window.blockOrderPhoneAndIp('${oid}')"><i>🚫</i><span>حظر الرقم${o.ip?" + IP":""}</span></button>
        <button class="act-btn act-del" type="button" onclick="deleteOrder('${oid}')"><i>🗑</i><span>حذف</span></button>
      </div>`;
    })()}
  `;
  if(custBox) custBox.innerHTML=`
    <div class="order-detail-row"><span>الاسم الكامل</span><span>${esc(o.customerName||o.name||"غير متوفر")}</span></div>
    <div class="order-detail-row"><span>رقم الهاتف</span><span dir="ltr">${esc(o.customerPhone||o.phone||"غير متوفر")}</span></div>${o.customerPhone2?`<div class="order-detail-row"><span>رقم ثانٍ</span><a dir="ltr" href="tel:${esc(o.customerPhone2)}">📞 ${esc(o.customerPhone2)}</a></div>`:""}
    ${o.wilaya?`<div class="order-detail-row"><span>الولاية</span><span>${esc(o.wilaya)}</span></div>`:""}
    ${o.address?`<div class="order-detail-row"><span>العنوان</span><span>${esc(o.address)}</span></div>`:""}
    ${ipRows}
    ${riskDetailRows(o)}
  `;
  if(window.bazarRenderIdentityCard) window.bazarRenderIdentityCard(o);
  const img=findOrderProductImage(o.product);
  const lineTotal=Number(o.price||0)*Number(o.quantity||1);
  if(prodBox) prodBox.innerHTML=`
    <table class="order-products-table"><thead><tr><th>المنتج</th><th>السعر</th><th>الكمية</th><th>المجموع</th></tr></thead>
    <tbody><tr>
      <td><div class="order-product-line">${img?`<img class="order-product-img" src="${esc(img)}" onerror="this.style.display='none'">`:`<span class="order-product-img ph">📦</span>`}<div><span class="order-product-name">${esc(o.product||"منتج غير محدد")}</span>${o.variant?`<br><small style="color:#7c8798">🎨 ${esc(o.variant)}</small>`:""}</div></div></td>
      <td>${money(o.price)}</td>
      <td>${Number(o.quantity||1)}</td>
      <td>${money(lineTotal)}</td>
    </tr></tbody></table>
    <div class="order-products-total"><span>مصاريف التوصيل</span><span>${money(o.shipping)}</span></div>
    <div class="order-products-total"><span>المجموع الكلي</span><b>${money(o.total)}</b></div>
  `;
  if(notesBox) notesBox.textContent = o.notes ? String(o.notes) : "لا توجد ملاحظات على هذا الطلب";
}
// ===== رابط تقييم المشتري الموثّق =====
// عند اكتمال الطلب يُولَّد رمز عشوائي (128 بت) لمرة واحدة ويُخزَّن داخل وثيقة الطلب (orders يقرؤها الأدمن وحده).
// الرابط يُرسَل للزبون؛ الـ Worker (/submit-review) هو من يتحقق من الرمز ويستهلكه، ولا يقدر أحد تخمينه.
function bazarNewReviewToken(){
  const a=new Uint8Array(16); crypto.getRandomValues(a);
  return [...a].map(b=>b.toString(16).padStart(2,"0")).join("");
}
// يُرجع الحقول الإضافية التي يجب حفظها مع تغيير الحالة (رمز جديد فقط إن لم يوجد ولديه productId).
function bazarReviewTokenFields(o,status){
  if(status!=="مكتملة"||!o||!o.productId||o.reviewToken) return {};
  return {reviewToken:bazarNewReviewToken(),reviewUsed:false,reviewTokenAt:serverTimestamp()};
}
function bazarReviewLink(o){
  if(!o||!o.reviewToken||!o.productId) return "";
  return location.origin+"/product.html?id="+encodeURIComponent(o.productId)+"&review="+encodeURIComponent(o.reviewToken);
}
function bazarSmsUrl(wa){const m=String(wa).match(/wa\.me\/(\d+)\?text=(.*)$/);return m?"sms:+"+m[1]+"?body="+m[2]:"";}
function bazarReviewWaUrl(o){
  const link=bazarReviewLink(o); if(!link) return "";
  let ph=String(o.customerPhone||o.phone||"").replace(/\D/g,"");
  if(/^0[5-7]\d{8}$/.test(ph)) ph="213"+ph.slice(1); else return "";
  const name=String(o.customerName||"").trim();
  const msg=(name?"مرحبًا "+name+"،\n":"")+"شكرًا لثقتك في Bazar Dzair 🙏\nيسعدنا رأيك في المنتج الذي استلمته ("+String(o.product||"").slice(0,80)+"):\n"+link;
  return "https://wa.me/"+ph+"?text="+encodeURIComponent(msg);
}
window.copyReviewLink=async function(id){
  const o=(window.adminOrders||[]).find(x=>x.id===id); const link=bazarReviewLink(o);
  if(!link){toast("لا يوجد رابط تقييم لهذه الطلبية","err");return;}
  try{await navigator.clipboard.writeText(link);toast("تم نسخ رابط التقييم ✅","ok");}
  catch(e){window.prompt("انسخ الرابط:",link);}
};
window.setOrderStatus=async function(id,status){
  try{
    const cur=(window.adminOrders||[]).find(o=>o.id===id);
    const extra=bazarReviewTokenFields(cur,status);
    await updateDoc(doc(db,"orders",id),{status,updatedAt:serverTimestamp(),...extra});
    const localExtra=extra.reviewToken?{reviewToken:extra.reviewToken,reviewUsed:false}:{};
    window.adminOrders=(window.adminOrders||[]).map(o=>o.id===id?{...o,status,...localExtra}:o);
    toast("تم تحديث حالة الطلبية ✅","ok");
    if(window.__detailOrderId===id){const u=(window.adminOrders||[]).find(o=>o.id===id); if(u) renderOrderDetail(u);}
  }catch(e){console.error(e);toast("تعذر تحديث الحالة: "+(e.message||"خطأ غير معروف"),"err");}
};

window.__adminGoPage=function(type,page){
  const n=Math.max(1,Number(page)||1);
  if(type==="products"){productsPage=n;render();return;}
  if(type==="orders"){ordersPage=n;renderOrders();return;}
};

// ===== حذف التقييمات اليدوية القديمة من كل المنتجات دفعة واحدة =====
// تحذف من وثائق products الحقول: reviewRating, reviewCount (الأرقام اليدوية) وأي تقييم/مراجعة قديمة مخزّنة داخل المنتج
// (aggregateRating, rating, ratingValue, ratingCount, reviews). لا تمسّ مجموعة reviews (تقييمات الزبائن الحقيقية) ولا خيار showReviews.
const LEGACY_RATING_KEYS=["reviewRating","reviewCount","aggregateRating","rating","ratingValue","ratingCount","reviews"];
window.wipeOldManualRatings=async function(){
  if(!confirm("سيتم حذف كل التقييمات اليدوية القديمة (الرقم والعدد وأي مراجعة قديمة) من كل المنتجات نهائيًا. لن تتأثر تقييمات الزبائن الحقيقية ولا ميزة التقييمات الجديدة. متابعة؟")) return;
  try{
    const snap=await getDocs(collection(db,"products"));
    const targets=snap.docs.filter(d=>{const x=d.data()||{}; return LEGACY_RATING_KEYS.some(k=>x[k]!==undefined);});
    if(!targets.length){ toast("لا توجد تقييمات يدوية قديمة لحذفها ✅","ok"); return; }
    const upd={}; LEGACY_RATING_KEYS.forEach(k=>{upd[k]=deleteField();});
    const chunkSize=400; // حد أقصى آمن لكل دفعة Firestore (500)
    for(let i=0;i<targets.length;i+=chunkSize){
      const batch=writeBatch(db);
      targets.slice(i,i+chunkSize).forEach(d=>batch.update(doc(db,"products",d.id),upd));
      await batch.commit();
    }
    toast(`تم حذف التقييمات اليدوية من ${targets.length} منتج ✅`,"ok");
    productsLoaded=false; // لإجبار إعادة تحميل قائمة المنتجات بالأرقام المحدثة
  }catch(e){console.error(e);toast("تعذر حذف التقييمات اليدوية: "+(e.message||"خطأ غير معروف"),"err");}
};

// ===== الرسائل: رسائل "تواصل معنا" من الزبائن (collection: messages) =====
// الزبون يكتب بريده + رسالته من نافذة contact-widget.js؛ هنا نقرأها، نعلّمها كمقروءة،
// ونرد عبر Gmail (نافذة كتابة جاهزة موجهة لبريد الزبون).
let messagesAll=[], messagesLoaded=false, messagesLoading=null;
let messagesPage=1, messagesStatusFilter="new", messagesSearchQuery="";
window.bazarLoadMessages=async function(force=false){
  if(messagesLoading) return messagesLoading;
  if(messagesLoaded && !force){ renderMessages(); return; }
  messagesLoading=(async()=>{
    try{
      const snap=await getDocs(collection(db,"messages"));
      messagesAll=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
      messagesAll.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
      messagesLoaded=true;
      renderMessages();
    }catch(e){
      console.error(e);
      const box=document.getElementById("messagesList");
      if(box) box.innerHTML='<div class="empty-card">⚠️<b>تعذر تحميل الرسائل</b><span>'+esc(e.message||"تأكد من نشر قواعد Firestore الجديدة (collection messages).")+'</span></div>';
    }finally{ messagesLoading=null; }
  })();
  return messagesLoading;
};
function messageDateStr(m){ return m.createdAt?.seconds ? new Date(m.createdAt.seconds*1000).toLocaleString("ar-DZ",{dateStyle:"medium",timeStyle:"short"}) : ""; }
function getFilteredMessages(){
  const q=String(messagesSearchQuery||"").trim().toLowerCase();
  return messagesAll.filter(m=>{
    const isNew=m.status!=="read";
    if(messagesStatusFilter==="new" && !isNew) return false;
    if(messagesStatusFilter==="read" && isNew) return false;
    if(!q) return true;
    return [m.name,m.email,m.message].some(v=>String(v||"").toLowerCase().includes(q));
  });
}
function renderMessagesStats(){
  const total=messagesAll.length, fresh=messagesAll.filter(m=>m.status!=="read").length;
  const set=(id,v)=>{const el=document.getElementById(id); if(el) el.textContent=v;};
  set("messagesStatTotal",total); set("messagesStatNew",fresh); set("messagesStatRead",total-fresh);
  const badge=document.getElementById("messagesNewBadge");
  if(badge){ badge.textContent=fresh; badge.classList.toggle("hidden",fresh===0); }
}
function gmailReplyUrl(m){
  const subject="Re: رسالتك إلى Bazar Dzair";
  const quoted="\n\n---\n"+String(m.message||"");
  return "https://mail.google.com/mail/?view=cm&fs=1&to="+encodeURIComponent(m.email||"")+"&su="+encodeURIComponent(subject)+"&body="+encodeURIComponent(quoted);
}
function renderMessages(){
  const box=document.getElementById("messagesList"); if(!box) return;
  renderMessagesStats();
  const rows=getFilteredMessages();
  const totalPages=Math.max(1,Math.ceil(rows.length/ITEMS_PER_PAGE));
  if(messagesPage>totalPages) messagesPage=totalPages;
  if(!rows.length){
    box.innerHTML = messagesAll.length
      ? '<div class="empty-card">🔎<b>لا توجد رسائل مطابقة</b><span>جرّب تعديل البحث أو الفلتر.</span></div>'
      : '<div class="empty-card">✉️<b>لا توجد رسائل بعد</b><span>عندما يراسلك زبون من زر «تواصل معنا» ستظهر رسالته هنا.</span></div>';
    renderMessagesPagination(1,0); return;
  }
  const start=(messagesPage-1)*ITEMS_PER_PAGE, pageRows=rows.slice(start,start+ITEMS_PER_PAGE);
  box.innerHTML='<div class="reviews-list">'+pageRows.map(m=>{
    const isNew=m.status!=="read", id=escJs(m.id);
    return `<div class="review-row">
      <div class="review-row-top">
        <div class="review-row-who">
          <span class="review-row-name">${esc(String(m.name||"زبون"))}</span>
          <span class="review-row-product" dir="ltr">${esc(String(m.email||""))}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="review-row-status ${isNew?'pending':'approved'}">${isNew?'جديدة 🆕':'مقروءة ✅'}</span>
          <span class="review-row-date">${esc(messageDateStr(m))}</span>
        </div>
      </div>
      <div class="review-row-text">${esc(String(m.message||""))}</div>
      <div class="review-row-actions">
        <a class="review-approve" style="text-decoration:none;border-radius:9px;padding:9px 14px;font-weight:800;font-size:12.5px" href="${esc(gmailReplyUrl(m))}" target="_blank" rel="noopener" onclick="window.markMessageRead('${id}',true)">✉️ رد عبر Gmail</a>
        <button type="button" class="review-unapprove" onclick="window.copyMessageEmail('${id}')">📋 نسخ البريد</button>
        ${isNew
          ?`<button type="button" class="review-unapprove" onclick="window.markMessageRead('${id}')">✅ تمت القراءة</button>`
          :`<button type="button" class="review-unapprove" onclick="window.markMessageUnread('${id}')">↩ إرجاعها كجديدة</button>`}
        <button type="button" class="review-delete" onclick="window.deleteMessage('${id}')">🗑 حذف</button>
      </div>
    </div>`;
  }).join("")+'</div>';
  renderMessagesPagination(messagesPage,totalPages);
}
function renderMessagesPagination(current,totalPages){
  const box=document.getElementById("messagesPagination"); if(!box)return;
  if(!totalPages||totalPages<=1){box.innerHTML="";return;}
  let html=`<button class="page-btn" type="button" ${current<=1?"disabled":""} onclick="window.__messagesGoPage(${Math.max(1,current-1)})">‹</button>`;
  for(let n=1;n<=totalPages;n++){ if(n===1||n===totalPages||Math.abs(n-current)<=2) html+=`<button class="page-btn ${n===current?'active':''}" type="button" onclick="window.__messagesGoPage(${n})">${n}</button>`; }
  html+=`<button class="page-btn" type="button" ${current>=totalPages?"disabled":""} onclick="window.__messagesGoPage(${Math.min(totalPages,current+1)})">›</button><span class="page-info">صفحة ${current} من ${totalPages}</span>`;
  box.innerHTML=html;
}
window.__messagesGoPage=function(n){ messagesPage=Math.max(1,Number(n)||1); renderMessages(); };
window.__messagesSearchInput=function(v){ messagesSearchQuery=v; messagesPage=1; renderMessages(); };
window.toggleMessagesFilterMenu=function(){ document.getElementById("messagesFilterMenu")?.classList.toggle("hidden"); };
window.setMessageStatusFilter=function(status){
  messagesStatusFilter=status; messagesPage=1;
  document.querySelectorAll("#messagesFilterMenu button").forEach(b=>b.classList.toggle("active",b.dataset.status===status));
  document.getElementById("messagesFilterMenu")?.classList.add("hidden");
  renderMessages();
};
document.addEventListener("click",(e)=>{
  const menu=document.getElementById("messagesFilterMenu");
  if(menu && !menu.classList.contains("hidden") && !e.target.closest(".orders-filter-wrap")) menu.classList.add("hidden");
});
async function setMessageStatus(id,status,silent){
  const cur=messagesAll.find(m=>m.id===id);
  if(cur && (cur.status==="read")===(status==="read")) return;
  try{
    await updateDoc(doc(db,"messages",id),{status,...(status==="read"?{readAt:serverTimestamp()}:{})});
    messagesAll=messagesAll.map(m=>m.id===id?{...m,status}:m);
    if(!silent) toast(status==="read"?"تم تعليم الرسالة كمقروءة ✅":"أُرجعت الرسالة كجديدة","ok");
    // عند الرد عبر Gmail نترك الرسالة ظاهرة لحظة قبل أن تنتقل لقائمة "مقروءة"
    setTimeout(renderMessages, silent?600:0);
  }catch(e){console.error(e);toast("تعذر تحديث الرسالة: "+(e.message||"خطأ غير معروف"),"err");}
}
// عند الرد عبر Gmail (silent=true) تُعلَّم الرسالة كمقروءة بصمت
window.markMessageRead=function(id,silent){ return setMessageStatus(id,"read",!!silent); };
window.markMessageUnread=function(id){ return setMessageStatus(id,"new"); };
window.copyMessageEmail=async function(id){
  const m=messagesAll.find(x=>x.id===id); if(!m) return;
  try{ await navigator.clipboard.writeText(m.email||""); toast("تم نسخ البريد: "+m.email,"ok"); }
  catch(e){ toast(m.email||"","ok"); }
};
window.deleteMessage=async function(id){
  if(!confirm("حذف هذه الرسالة نهائيًا؟ لا يمكن التراجع.")) return;
  try{
    await deleteDoc(doc(db,"messages",id));
    messagesAll=messagesAll.filter(m=>m.id!==id);
    toast("تم حذف الرسالة ✅","ok");
    renderMessages();
  }catch(e){console.error(e);toast("تعذر حذف الرسالة: "+(e.message||"خطأ غير معروف"),"err");}
};

// ===== التقييمات: تقييمات حقيقية فقط، كل تقييم جديد من الزبون يصل بحالة =====
// "قيد المراجعة" (approved:false) ولا يظهر فصفحة المنتج إلا بعد الموافقة هنا.
let reviewsAll=[], reviewsLoaded=false, reviewsLoading=null;
let reviewsPage=1, reviewsStatusFilter="pending", reviewsSearchQuery="";
window.bazarLoadReviews=async function(force=false){
  if(reviewsLoading) return reviewsLoading;
  if(reviewsLoaded && !force){ renderReviews(); return; }
  reviewsLoading=(async()=>{
    try{
      const snap=await getDocs(collection(db,"reviews"));
      reviewsAll=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
      reviewsAll.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
      reviewsLoaded=true;
      renderReviews();
    }catch(e){
      console.error(e);
      const box=document.getElementById("reviewsList");
      if(box) box.innerHTML='<div class="empty-card">❌ تعذر قراءة التقييمات من Firestore. تحقق من Firestore Rules.</div>';
    }finally{ reviewsLoading=null; }
  })();
  return reviewsLoading;
};
function getFilteredReviews(){
  const q=String(reviewsSearchQuery||"").trim().toLowerCase();
  return reviewsAll.filter(r=>{
    if(reviewsStatusFilter==="pending" && r.approved===true) return false;
    if(reviewsStatusFilter==="approved" && r.approved!==true) return false;
    if(!q) return true;
    const hay=[r.authorName,r.productName,r.text].map(v=>String(v||"").toLowerCase()).join(" ");
    return hay.includes(q);
  });
}
function renderReviewsStats(){
  const total=reviewsAll.length;
  const pending=reviewsAll.filter(r=>r.approved!==true).length;
  const approved=total-pending;
  const set=(id,v)=>{const el=document.getElementById(id); if(el) el.textContent=Number(v).toLocaleString("ar-DZ");};
  set("reviewsStatTotal",total); set("reviewsStatPending",pending); set("reviewsStatApproved",approved);
  const badge=document.getElementById("reviewsPendingBadge");
  if(badge){ if(pending>0){ badge.textContent=pending>99?"99+":String(pending); badge.classList.remove("hidden"); } else badge.classList.add("hidden"); }
}
function reviewStarsHtml(v){const n=Math.max(0,Math.min(5,Math.round(Number(v)||0)));return "★".repeat(n)+"☆".repeat(5-n);}
function reviewDateStr(r){ return r.createdAt?.seconds ? new Date(r.createdAt.seconds*1000).toLocaleDateString("ar-DZ") : ""; }
function renderReviews(){
  const box=document.getElementById("reviewsList"); if(!box)return;
  renderReviewsStats();
  const rows=getFilteredReviews();
  const totalPages=Math.max(1,Math.ceil(rows.length/ITEMS_PER_PAGE));
  if(reviewsPage>totalPages) reviewsPage=totalPages;
  if(!rows.length){
    box.innerHTML = reviewsAll.length
      ? '<div class="empty-card">🔎<b>لا توجد نتائج مطابقة</b><span>جرّب تعديل البحث أو الفلتر.</span></div>'
      : '<div class="empty-card">⭐<b>لا توجد تقييمات بعد</b><span>عند إضافة زبون لتقييم جديد سيظهر هنا.</span></div>';
    renderReviewsPagination(1,0); return;
  }
  const start=(reviewsPage-1)*ITEMS_PER_PAGE, pageRows=rows.slice(start,start+ITEMS_PER_PAGE);
  box.innerHTML='<div class="reviews-list">'+pageRows.map(r=>{
    const approved=r.approved===true;
    return `<div class="review-row">
      <div class="review-row-top">
        <div class="review-row-who">
          <span class="review-row-name">${esc(String(r.authorName||"زبون"))}</span>
          <span class="review-row-stars">${reviewStarsHtml(r.ratingValue)}</span>
          ${r.productName?`<span class="review-row-product">— ${esc(String(r.productName))}</span>`:""}
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="review-row-status ${approved?'approved':'pending'}">${approved?'منشور ✅':'قيد المراجعة ⏳'}</span>
          <span class="review-row-date">${esc(reviewDateStr(r))}</span>
        </div>
      </div>
      <div class="review-row-text">${esc(String(r.text||""))}</div>
      <div class="review-row-actions">
        ${approved
          ?`<button type="button" class="review-unapprove" onclick="window.unapproveReview('${esc(r.id)}')">↩ إخفاء عن الموقع</button>`
          :`<button type="button" class="review-approve" onclick="window.approveReview('${esc(r.id)}')">✅ نشر هذا التقييم</button>`}
        <button type="button" class="review-delete" onclick="window.deleteReview('${esc(r.id)}')">🗑 حذف نهائي</button>
      </div>
    </div>`;
  }).join("")+'</div>';
  renderReviewsPagination(reviewsPage,totalPages);
}
function renderReviewsPagination(current,totalPages){
  const box=document.getElementById("reviewsPagination"); if(!box)return;
  if(!totalPages||totalPages<=1){box.innerHTML="";return;}
  let html=`<button class="page-btn" type="button" ${current<=1?"disabled":""} onclick="window.__reviewsGoPage(${Math.max(1,current-1)})">‹</button>`;
  const pages=[]; for(let i=1;i<=totalPages;i++){ if(i===1||i===totalPages||Math.abs(i-current)<=2) pages.push(i); else if(pages[pages.length-1]!=="…") pages.push("…"); }
  pages.forEach(n=>{if(n==="…") html+='<span class="page-info">…</span>'; else html+=`<button class="page-btn ${n===current?'active':''}" type="button" onclick="window.__reviewsGoPage(${n})">${n}</button>`;});
  html+=`<button class="page-btn" type="button" ${current>=totalPages?"disabled":""} onclick="window.__reviewsGoPage(${Math.min(totalPages,current+1)})">›</button>`;
  html+=`<span class="page-info">صفحة ${current} من ${totalPages}</span>`; box.innerHTML=html;
}
window.__reviewsGoPage=function(n){ reviewsPage=Math.max(1,Number(n)||1); renderReviews(); };
window.__reviewsSearchInput=function(v){ reviewsSearchQuery=v; reviewsPage=1; renderReviews(); };
window.toggleReviewsFilterMenu=function(){ document.getElementById("reviewsFilterMenu")?.classList.toggle("hidden"); };
window.setReviewStatusFilter=function(status){
  reviewsStatusFilter=status; reviewsPage=1;
  document.querySelectorAll("#reviewsFilterMenu button").forEach(b=>b.classList.toggle("active",b.dataset.status===status));
  document.getElementById("reviewsFilterMenu")?.classList.add("hidden");
  const btn=document.getElementById("reviewsFilterBtn"); if(btn) btn.classList.toggle("active",status!=="pending");
  renderReviews();
};
document.addEventListener("click",(e)=>{
  const menu=document.getElementById("reviewsFilterMenu");
  if(menu && !menu.classList.contains("hidden") && !e.target.closest(".orders-filter-wrap")) menu.classList.add("hidden");
});
window.approveReview=async function(id){
  try{
    await updateDoc(doc(db,"reviews",id),{approved:true,approvedAt:serverTimestamp()});
    reviewsAll=reviewsAll.map(r=>r.id===id?{...r,approved:true}:r);
    toast("تم نشر التقييم فصفحة المنتج ✅","ok");
    renderReviews();
  }catch(e){console.error(e);toast("تعذر نشر التقييم: "+(e.message||"خطأ غير معروف"),"err");}
};
window.unapproveReview=async function(id){
  try{
    await updateDoc(doc(db,"reviews",id),{approved:false});
    reviewsAll=reviewsAll.map(r=>r.id===id?{...r,approved:false}:r);
    toast("تم إخفاء التقييم عن صفحة المنتج","ok");
    renderReviews();
  }catch(e){console.error(e);toast("تعذر إخفاء التقييم: "+(e.message||"خطأ غير معروف"),"err");}
};
window.deleteReview=async function(id){
  if(!confirm("حذف هذا التقييم نهائيًا؟ لا يمكن التراجع.")) return;
  try{
    await deleteDoc(doc(db,"reviews",id));
    reviewsAll=reviewsAll.filter(r=>r.id!==id);
    toast("تم حذف التقييم ✅","ok");
    renderReviews();
  }catch(e){console.error(e);toast("تعذر حذف التقييم: "+(e.message||"خطأ غير معروف"),"err");}
};
function renderPagination(id,current,totalPages,stateName){
  const box=document.getElementById(id); if(!box)return;
  if(!totalPages || totalPages<=1){box.innerHTML="";return;}
  const type=stateName==="ordersPage"?"orders":"products";
  let html=`<button class="page-btn" type="button" ${current<=1?"disabled":""} onclick="window.__adminGoPage('${type}',${Math.max(1,current-1)})">‹</button>`;
  const pages=[]; for(let i=1;i<=totalPages;i++){ if(i===1||i===totalPages||Math.abs(i-current)<=2) pages.push(i); else if(pages[pages.length-1]!=="…") pages.push("…"); }
  pages.forEach(n=>{if(n==="…") html+='<span class="page-info">…</span>'; else html+=`<button class="page-btn ${n===current?'active':''}" type="button" onclick="window.__adminGoPage('${type}',${n})">${n}</button>`;});
  html+=`<button class="page-btn" type="button" ${current>=totalPages?"disabled":""} onclick="window.__adminGoPage('${type}',${Math.min(totalPages,current+1)})">›</button>`;
  html+=`<span class="page-info">صفحة ${current} من ${totalPages}</span>`; box.innerHTML=html;
}
function updateBulkUi(type){
  const isProducts=type==="products";
  const set=isProducts?selectedProducts:selectedOrders;
  const page=isProducts?productsPage:ordersPage;
  const filtered=isProducts?getFilteredProducts():ordersListRows();
  const start=(page-1)*ITEMS_PER_PAGE, pageRows=filtered.slice(start,start+ITEMS_PER_PAGE);
  const ids=pageRows.filter(x=>!x.__abandoned).map(x=>x.id); const count=ids.filter(id=>set.has(id)).length;
  const all=ids.length>0&&count===ids.length;
  const cb=document.getElementById(isProducts?"selectAllProducts":"selectAllOrders"); if(cb)cb.checked=all;
  const countBox=document.getElementById(isProducts?"productsSelectedCount":"ordersSelectedCount"); if(countBox)countBox.textContent=`${set.size} محدد`;
  const btn=document.getElementById(isProducts?"bulkDeleteProducts":"bulkDeleteOrders"); if(btn)btn.disabled=set.size===0;
}
function normalizeSearch(v){return String(v||"").toLowerCase().replace(/\u0153/g,"oe").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();}
let categoryFilter="";
window.setCategoryFilter=function(key){ categoryFilter=key; productsPage=1; render(); };
function updateCategoryFilter(){
  const el=document.getElementById("productsCategoryFilter");if(!el)return;
  const count={};products.forEach(p=>{const k=String(p.category||"");count[k]=(count[k]||0)+1;});
  const items=[{key:"",label:`🗂️ كل التصنيفات (${products.length})`},...categories.map(c=>({key:String(c.key),label:`${c.icon} ${c.name} (${count[c.key]||0})`}))];
  const html=items.map(o=>{const x=document.createElement("option");x.value=o.key;x.textContent=o.label;return x.outerHTML;}).join("");
  if(el.dataset.html!==html){el.innerHTML=html;el.dataset.html=html;}
  if(categoryFilter&&categories.length&&!categories.some(c=>String(c.key)===categoryFilter))categoryFilter="";
  el.value=categoryFilter;
}
function getFilteredProducts(){
  const words=normalizeSearch(searchInput?.value).split(" ").filter(Boolean);
  return products.filter(p=>{
    const hay=normalizeSearch([p.name,p.name_fr,p.sku,p.category,p.description,p.description_fr,p.id].join(" "));
    if(!words.every(w=>hay.includes(w)))return false;
    if(categoryFilter && String(p.category||"")!==categoryFilter)return false;
    if(lowStockFilter && Number(p.stock||0)>5)return false;
    if(availFilter==="available" && !isProductAvailable(p))return false;
    if(availFilter==="unavailable" && isProductAvailable(p))return false;
    return true;
  }).sort((a,b)=>(b.createdAt?.seconds||b._localCreatedAtSeconds||0)-(a.createdAt?.seconds||a._localCreatedAtSeconds||0));
}
// المنتج «متوفر» = منشور في المتجر (published!==false) وفيه مخزون (>0)؛ وإلا فهو «غير متوفر» (نفد المخزون أو غير منشور)
function isProductAvailable(p){return p.published!==false && Number(p.stock||0)>0;}
function updateAvailCounts(){
  const list=Array.isArray(products)?products:[];
  const a=list.filter(isProductAvailable).length;
  const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=Number(v).toLocaleString("ar-DZ");};
  set("availCountAll",list.length);set("availCountYes",a);set("availCountNo",list.length-a);
  document.querySelectorAll("#availFilterBar [data-avail]").forEach(b=>b.classList.toggle("active",b.dataset.avail===availFilter));
}
window.setAvailFilter=function(mode){
  availFilter=(mode==="available"||mode==="unavailable")?mode:"all";
  productsPage=1; render();
};
window.toggleLowStockFilter=function(){
  lowStockFilter=!lowStockFilter;
  const btn=document.getElementById("lowStockFilterBtn");
  if(btn)btn.classList.toggle("active",lowStockFilter);
  productsPage=1; render();
};
window.toggleAllProducts=function(checked){
  const rows=getFilteredProducts(), start=(productsPage-1)*ITEMS_PER_PAGE, pageRows=rows.slice(start,start+ITEMS_PER_PAGE);
  pageRows.forEach(p=>checked?selectedProducts.add(p.id):selectedProducts.delete(p.id));
  updateBulkUi("products"); render();
};
window.toggleProductSelection=function(id,checked){
  if(checked)selectedProducts.add(id);else selectedProducts.delete(id);
  updateBulkUi("products");
};
window.toggleAllOrders=function(checked){
  const rows=ordersListRows(), start=(ordersPage-1)*ITEMS_PER_PAGE, pageRows=rows.slice(start,start+ITEMS_PER_PAGE).filter(o=>!o.__abandoned);
  pageRows.forEach(o=>checked?selectedOrders.add(o.id):selectedOrders.delete(o.id));
  updateBulkUi("orders"); renderOrders();
};
window.toggleOrderSelection=function(id,checked){
  if(checked)selectedOrders.add(id);else selectedOrders.delete(id);
  updateBulkUi("orders");
};

window.bulkDeleteProducts=async()=>{
  const ids=[...selectedProducts]; if(!ids.length)return;
  if(!confirm(`هل تريد حذف ${ids.length} منتج${ids.length>1?'ات':''} نهائيًا؟`))return;
  const btn=document.getElementById("bulkDeleteProducts"); if(btn)btn.disabled=true;
  try{await Promise.all(ids.map(id=>deleteDoc(doc(db,"products",id)))); products=products.filter(p=>!selectedProducts.has(p.id)); selectedProducts.clear();
    const total=Math.max(1,Math.ceil(getFilteredProducts().length/ITEMS_PER_PAGE)); if(productsPage>total)productsPage=total; render();updateStats();show(`تم حذف ${ids.length} منتج بنجاح ✅`,"ok");
    window.bazarQueueFresh(ids.map(id=>({op:"remove",id:String(id)})));
    window.bazarRefreshSeoAfterDelete();
  }catch(e){console.error(e);show("تعذر حذف بعض المنتجات: "+(e.message||"خطأ غير معروف"),"err");}
  finally{updateBulkUi("products");}
};

// ===== 🗑 سلة محذوفات الطلبات (حذف آمن: تبقى الطلبية 30 يومًا ثم تُمسح تلقائيًا) =====
// «حذف» طلبية = نقلها (batch ذرّي) من collection "orders" إلى "deletedOrders" مع deletedAt و expiresAt.
// الـ batch ذرّي: إن فشل النقل (مثلاً لم تُنشر firestore.rules الجديدة) لا يُحذف شيء من الطلبات.
// من السلة: استرجاع (يعيد الطلبية بنفس المعرّف والبيانات) أو حذف نهائي أو تفريغ كامل.
// التنظيف التلقائي: كل طلبية انتهت مدتها تُمسح عند فتح لوحة التحكم / فتح السلة.
const TRASH_COL="deletedOrders", TRASH_DAYS=30, TRASH_DAY_MS=86400000;
let trashItems=[], trashLoaded=false, trashLoading=null;
const trashSelected=new Set();
(function injectTrashCss(){
  if(document.getElementById("trashCss"))return;
  const st=document.createElement("style"); st.id="trashCss";
  st.textContent=`
.funnel-btn.trash-open-btn{width:auto;padding:0 14px;font-size:14px;font-weight:700;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.trash-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#dc2626;color:#fff;font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}
.trash-badge.hidden{display:none}
#trashModal{position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;direction:rtl}
#trashModal .tr-box{background:#fff;width:100%;max-width:760px;max-height:92vh;border-radius:18px 18px 0 0;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 -10px 40px rgba(0,0,0,.25)}
@media(min-width:700px){#trashModal{align-items:center}#trashModal .tr-box{border-radius:18px;max-height:88vh}}
#trashModal .tr-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #eef0f3}
#trashModal .tr-head h3{margin:0;font-size:18px}
#trashModal .tr-x{border:0;background:#f3f4f6;width:36px;height:36px;border-radius:10px;font-size:18px;cursor:pointer}
#trashModal .tr-note{margin:10px 16px 0;padding:9px 12px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:10px;font-size:13px;line-height:1.6}
#trashModal .tr-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 16px}
#trashModal .tr-tools label{display:flex;align-items:center;gap:6px;font-size:13px;margin-inline-end:auto}
#trashModal .tr-btn{border:1px solid #dfe3e8;background:#fff;border-radius:10px;padding:8px 12px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit}
#trashModal .tr-btn:disabled{opacity:.45;cursor:not-allowed}
#trashModal .tr-btn.ok{background:#16a34a;border-color:#16a34a;color:#fff}
#trashModal .tr-btn.bad{background:#fee2e2;border-color:#fecaca;color:#b91c1c}
#trashModal .tr-list{overflow:auto;padding:0 16px 16px;display:flex;flex-direction:column;gap:10px}
#trashModal .tr-item{display:flex;gap:10px;align-items:flex-start;border:1px solid #eef0f3;border-radius:14px;padding:12px;background:#fafbfc}
#trashModal .tr-item input{margin-top:4px;width:18px;height:18px;flex:none}
#trashModal .tr-main{flex:1;min-width:0}
#trashModal .tr-top{display:flex;justify-content:space-between;gap:8px;font-weight:800;font-size:14px}
#trashModal .tr-sub{color:#64748b;font-size:12.5px;margin-top:3px;line-height:1.7;word-break:break-word}
#trashModal .tr-left{display:inline-block;margin-top:6px;padding:2px 9px;border-radius:20px;font-size:12px;font-weight:700;background:#e0f2fe;color:#075985}
#trashModal .tr-left.soon{background:#fee2e2;color:#b91c1c}
#trashModal .tr-acts{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}
#trashModal .tr-empty{text-align:center;color:#94a3b8;padding:36px 10px;font-size:14px}`;
  document.head.appendChild(st);
})();
function trashClean(o){const d={...o};["id","orderSeq","__abandoned"].forEach(k=>delete d[k]);return d}
function trashRestoreData(t){const d={...t};["id","originalId","orderNumber","deletedAt","expiresAt","orderSeq"].forEach(k=>delete d[k]);return d}
function trashDaysLeft(t){return Math.max(0,Math.ceil((tsMs(t.expiresAt)-Date.now())/TRASH_DAY_MS))}
function trashIsExpired(t){return tsMs(t.expiresAt)<=Date.now()}
function trashSort(){trashItems.sort((a,b)=>tsMs(b.deletedAt)-tsMs(a.deletedAt))}
function trashUpdateBadge(){
  const el=document.getElementById("ordersTrashCount"); if(!el)return;
  const n=trashItems.length; el.textContent=n>99?"99+":String(n); el.classList.toggle("hidden",!n);
}
function reseqOrders(){
  const a=window.adminOrders||[];
  [...a].sort((x,y)=>(x.createdAt?.seconds||0)-(y.createdAt?.seconds||0)).forEach((o,i)=>{o.orderSeq=i+1;});
  a.sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));
}
function refreshOrdersAfterChange(){
  const total=Math.max(1,Math.ceil((window.adminOrders||[]).length/ITEMS_PER_PAGE)); if(ordersPage>total)ordersPage=total;
  updateOrderStats((window.adminOrders||[]).length); renderOrders(); trashUpdateBadge();
}
async function trashDeleteDocs(ids){
  for(let i=0;i<ids.length;i+=400){
    const b=writeBatch(db); ids.slice(i,i+400).forEach(id=>b.delete(doc(db,TRASH_COL,id))); await b.commit();
  }
}
// تحميل السلة + مسح المنتهية تلقائيًا (الاستعلام على حقل واحد فقط: لا يحتاج index مركّب)
async function loadTrash(force){
  if(trashLoading)return trashLoading;
  if(trashLoaded&&!force)return;
  trashLoading=(async()=>{
    try{
      const snap=await getDocs(collection(db,TRASH_COL));
      let items=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
      const expired=items.filter(trashIsExpired);
      if(expired.length){ try{await trashDeleteDocs(expired.map(x=>x.id));}catch(e){console.warn("trash purge",e);} const gone=new Set(expired.map(x=>x.id)); items=items.filter(x=>!gone.has(x.id)); }
      trashItems=items; trashSort(); trashLoaded=true; trashUpdateBadge();
    }finally{trashLoading=null;}
  })();
  return trashLoading;
}
// نقل طلبات إلى السلة. يرجع عدد ما نُقل فعلاً.
async function trashOrdersByIds(ids){
  const list=(window.adminOrders||[]).filter(o=>ids.includes(o.id));
  if(!list.length)return 0;
  const expiresAt=new Date(Date.now()+TRASH_DAYS*TRASH_DAY_MS);
  let moved=0;
  for(let i=0;i<list.length;i+=200){
    const chunk=list.slice(i,i+200), b=writeBatch(db);
    chunk.forEach(o=>{
      b.set(doc(db,TRASH_COL,o.id),{...trashClean(o),originalId:o.id,orderNumber:orderDisplayId(o),deletedAt:serverTimestamp(),expiresAt});
      b.delete(doc(db,"orders",o.id));
    });
    await b.commit(); moved+=chunk.length;
    const gone=new Set(chunk.map(o=>o.id));
    chunk.forEach(o=>{trashItems=trashItems.filter(t=>t.id!==o.id); trashItems.push({...trashClean(o),id:o.id,originalId:o.id,orderNumber:orderDisplayId(o),deletedAt:new Date(),expiresAt});});
    window.adminOrders=(window.adminOrders||[]).filter(o=>!gone.has(o.id)); gone.forEach(id=>selectedOrders.delete(id));
  }
  trashSort(); reseqOrders(); refreshOrdersAfterChange();
  return moved;
}
function trashErrMsg(e){
  const m=String(e&&e.message||e||"");
  return /permission|insufficient/i.test(m)?"لم تُنشر قواعد Firestore الجديدة (deletedOrders) — انشر firestore.rules ثم أعد المحاولة. لم يُحذف أي شيء.":m||"خطأ غير معروف";
}
async function trashRestoreIds(ids){
  const items=trashItems.filter(t=>ids.includes(t.id)&&!trashIsExpired(t));
  for(let i=0;i<items.length;i+=200){
    const chunk=items.slice(i,i+200), b=writeBatch(db);
    chunk.forEach(t=>{b.set(doc(db,"orders",t.id),trashRestoreData(t)); b.delete(doc(db,TRASH_COL,t.id));});
    await b.commit();
    const back=new Set(chunk.map(t=>t.id));
    chunk.forEach(t=>{window.adminOrders=(window.adminOrders||[]).filter(o=>o.id!==t.id); window.adminOrders.push({...trashRestoreData(t),id:t.id});});
    trashItems=trashItems.filter(t=>!back.has(t.id)); back.forEach(id=>trashSelected.delete(id));
  }
  reseqOrders(); refreshOrdersAfterChange();
  return items.length;
}
function trashItemHtml(t){
  const left=trashDaysLeft(t), id=esc(t.id), name=t.customerName||t.name||"غير متوفر", ph=t.customerPhone||t.phone||"";
  const dd=new Date(tsMs(t.deletedAt)||Date.now());
  const dtxt=dd.getFullYear()+"-"+pad2(dd.getMonth()+1)+"-"+pad2(dd.getDate())+" "+pad2(dd.getHours())+":"+pad2(dd.getMinutes());
  return `<div class="tr-item">
    <input type="checkbox" ${trashSelected.has(t.id)?"checked":""} onchange="window.trashToggle('${id}',this.checked)">
    <div class="tr-main">
      <div class="tr-top"><span>${esc(t.orderNumber||"#"+String(t.id).slice(-6).toUpperCase())} · ${esc(name)}</span><span>${money(t.total)}</span></div>
      <div class="tr-sub">${esc(t.product||"منتج غير محدد")}${t.variant?" — "+esc(t.variant):""}${ph?`<br><span dir="ltr">${esc(ph)}</span>`:""}<br>الحالة: ${esc(t.status||"جديد")} · حُذفت: ${dtxt}</div>
      <span class="tr-left ${left<=3?"soon":""}">⏳ تُمسح تلقائيًا بعد ${left} ${left===1?"يوم":"أيام"}</span>
      <div class="tr-acts">
        <button class="tr-btn ok" type="button" onclick="window.trashRestoreOne('${id}')">♻ استرجاع</button>
        <button class="tr-btn bad" type="button" onclick="window.trashDeleteOne('${id}')">❌ حذف نهائي</button>
      </div>
    </div></div>`;
}
function renderTrash(){
  const box=document.getElementById("trashList"); if(!box)return;
  box.innerHTML=trashItems.length?trashItems.map(trashItemHtml).join(""):'<div class="tr-empty">🗑<br>سلة المحذوفات فارغة</div>';
  const n=trashSelected.size;
  const set=(id,dis)=>{const el=document.getElementById(id); if(el)el.disabled=dis;};
  set("trashRestoreSel",!n); set("trashDeleteSel",!n); set("trashEmptyAll",!trashItems.length);
  const c=document.getElementById("trashSelCount"); if(c)c.textContent=n?`${n} محدد`:"تحديد الكل";
  const all=document.getElementById("trashSelAll"); if(all)all.checked=!!trashItems.length&&n===trashItems.length;
  trashUpdateBadge();
}
window.trashToggle=(id,on)=>{on?trashSelected.add(id):trashSelected.delete(id); renderTrash();};
window.trashToggleAll=on=>{trashSelected.clear(); if(on)trashItems.forEach(t=>trashSelected.add(t.id)); renderTrash();};
window.trashRestoreOne=async id=>{
  try{const n=await trashRestoreIds([id]); renderTrash(); show(n?"تم استرجاع الطلبية ✅":"انتهت مدة هذه الطلبية","ok");}
  catch(e){console.error(e);show("تعذر الاسترجاع: "+trashErrMsg(e),"err");}
};
window.trashRestoreSelected=async()=>{
  const ids=[...trashSelected]; if(!ids.length)return;
  try{const n=await trashRestoreIds(ids); renderTrash(); show(`تم استرجاع ${n} طلبية ✅`,"ok");}
  catch(e){console.error(e);show("تعذر الاسترجاع: "+trashErrMsg(e),"err");}
};
async function trashPermanent(ids,msg){
  if(!ids.length||!confirm(msg))return;
  try{await trashDeleteDocs(ids); const gone=new Set(ids); trashItems=trashItems.filter(t=>!gone.has(t.id)); ids.forEach(id=>trashSelected.delete(id)); renderTrash(); show(`تم حذف ${ids.length} طلبية نهائيًا ✅`,"ok");}
  catch(e){console.error(e);show("تعذر الحذف النهائي: "+trashErrMsg(e),"err");}
}
window.trashDeleteOne=id=>trashPermanent([id],"حذف هذه الطلبية نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.");
window.trashDeleteSelected=()=>trashPermanent([...trashSelected],`حذف ${trashSelected.size} طلبية نهائيًا؟ لا يمكن التراجع.`);
window.trashEmpty=()=>trashPermanent(trashItems.map(t=>t.id),`تفريغ السلة؟ سيتم حذف ${trashItems.length} طلبية نهائيًا ولا يمكن استرجاعها.`);
window.closeOrdersTrash=()=>{document.getElementById("trashModal")?.remove(); document.body.style.overflow="";};
window.openOrdersTrash=async()=>{
  if(document.getElementById("trashModal"))return;
  const m=document.createElement("div"); m.id="trashModal";
  m.onclick=e=>{if(e.target===m)window.closeOrdersTrash();};
  m.innerHTML=`<div class="tr-box">
    <div class="tr-head"><h3>🗑 سلة المحذوفات</h3><button class="tr-x" type="button" onclick="window.closeOrdersTrash()">✕</button></div>
    <div class="tr-note">الطلبات المحذوفة تبقى هنا ${TRASH_DAYS} يومًا ثم تُمسح نهائيًا بشكل تلقائي. يمكنك استرجاعها أو حذفها نهائيًا في أي وقت.</div>
    <div class="tr-tools">
      <label><input type="checkbox" id="trashSelAll" onchange="window.trashToggleAll(this.checked)"><span id="trashSelCount">تحديد الكل</span></label>
      <button class="tr-btn ok" id="trashRestoreSel" type="button" onclick="window.trashRestoreSelected()" disabled>♻ استرجاع المحدد</button>
      <button class="tr-btn bad" id="trashDeleteSel" type="button" onclick="window.trashDeleteSelected()" disabled>❌ حذف المحدد</button>
      <button class="tr-btn bad" id="trashEmptyAll" type="button" onclick="window.trashEmpty()" disabled>تفريغ السلة</button>
    </div>
    <div class="tr-list" id="trashList"><div class="tr-empty">⏳ جاري التحميل...</div></div></div>`;
  document.body.appendChild(m); document.body.style.overflow="hidden";
  try{await loadTrash(true);}catch(e){console.error(e); const l=document.getElementById("trashList"); if(l)l.innerHTML='<div class="tr-empty">❌ تعذر قراءة السلة: '+esc(trashErrMsg(e))+'</div>'; return;}
  trashSelected.clear(); renderTrash();
};
window.bulkDeleteOrders=async()=>{
  const ids=[...selectedOrders]; if(!ids.length)return;
  if(!confirm(`نقل ${ids.length} طلبية إلى سلة المحذوفات؟ (تبقى ${TRASH_DAYS} يومًا ويمكنك استرجاعها)`))return;
  const btn=document.getElementById("bulkDeleteOrders"); if(btn)btn.disabled=true;
  try{const n=await trashOrdersByIds(ids); show(`تم نقل ${n} طلبية إلى سلة المحذوفات ✅`,"ok");}
  catch(e){console.error(e);show("تعذر الحذف: "+trashErrMsg(e),"err");}
  finally{updateBulkUi("orders");}
};

window.bazarLoadAddons=function(){
  if(addonsLoaded)return;
  addonsLoaded=true;
  if(window.bazarSyncAddons)window.bazarSyncAddons();
  onSnapshot(doc(db,"settings","addons"),function(snap){
    if(snap&&snap.exists&&snap.exists()&&window.bazarOnRemoteAddon)window.bazarOnRemoteAddon(snap.data());
  },function(e){console.warn("addons realtime",e);});
};

window.deleteOrder=async id=>{if(!confirm("نقل هذه الطلبية إلى سلة المحذوفات؟ (تبقى "+TRASH_DAYS+" يومًا ويمكنك استرجاعها)"))return;try{await trashOrdersByIds([id]);show("تم نقل الطلبية إلى سلة المحذوفات ✅","ok");if(window.__detailOrderId===id)window.backToOrders()}catch(e){console.error(e);alert("تعذر الحذف: "+trashErrMsg(e))}};

// ===== سجل الحظر المتقدم: مشترك بين أرقام الهاتف وعناوين IP =====
// كل وثيقة فـ collection "blockedPhones" (المعرّف = رقم الهاتف) أو "blockedIps" (المعرّف = ipKey) تحمل:
//   reason (سبب الحظر)، blockedBy (من حظر)، blockedAt (تاريخ الحظر)، expiresAt (غيابه = حظر دائم)،
//   status ("lifted" = مرفوع مع بقاء السجل)، liftedAt / liftedBy،
//   attempts (عدد محاولات الطلب بعد الحظر) + lastAttemptAt / lastAttemptIp / lastAttemptPhone (يكتبها الـ Worker وحده).
// السجلات القديمة التي لا تحمل هذه الحقول تبقى حظرًا دائمًا فعّالًا.
// ⚠️ منطق blockState() هنا يجب أن يبقى مطابقًا لـ isBlockActive() في worker/create-order.js.
function tsMs(v){
  if(!v)return 0;
  if(typeof v.toMillis==="function")return v.toMillis();
  if(v instanceof Date)return v.getTime();
  if(typeof v.seconds==="number")return v.seconds*1000;
  if(typeof v==="number")return v;
  return 0;
}
function fmtDT(ms){
  if(!ms)return"—";
  const d=new Date(ms);
  return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate())+" "+pad2(d.getHours())+":"+pad2(d.getMinutes());
}
function blockState(b){
  if(!b||b.status==="lifted")return"lifted";
  const e=tsMs(b.expiresAt);
  if(e&&e<=Date.now())return"expired";
  return"active";
}
function blockLeftTxt(e){
  const h=Math.ceil((e-Date.now())/36e5);
  if(h<=0)return"";
  return h<48?("باقي "+h+" ساعة"):("باقي "+Math.ceil(h/24)+" يومًا");
}
function sortBlocks(arr){
  const rank=b=>blockState(b)==="active"?0:1;
  return arr.slice().sort((a,b)=>rank(a)-rank(b)||tsMs(b.blockedAt)-tsMs(a.blockedAt));
}
function adminActor(){return(auth.currentUser&&auth.currentUser.email)||"admin";}
function cleanBlockBase(base){
  const o={};
  Object.keys(base||{}).forEach(k=>{const v=base[k];if(v!==""&&v!=null)o[k]=v;});
  return o;
}
// يكتب/يجدّد سجل الحظر (merge: يحتفظ بعدّاد المحاولات والتاريخ القديم) ثم يحدّث الحالة المحلية.
// keepDate=true عند تعديل حظر قائم (لا يتغيّر تاريخ الحظر ولا من حظر).
async function bkApply(kind,id,base,res,keepDate){
  const isIp=kind==="ip";
  const coll=isIp?"blockedIps":"blockedPhones";
  const kf=isIp?"key":"phone";
  base=cleanBlockBase(base);
  const data={...base,status:"active",reason:res.reason||"",expiresAt:res.expiresAt||deleteField(),liftedAt:deleteField(),liftedBy:deleteField(),updatedAt:serverTimestamp()};
  if(!keepDate){data.blockedAt=serverTimestamp();data.blockedBy=adminActor();}
  await setDoc(doc(db,coll,id),data,{merge:true});
  const list=isIp?blockedIps:blockedPhones;
  const old=list.find(x=>x[kf]===id)||{};
  const rec={...old,...base,[kf]:id,status:"active",reason:res.reason||""};
  delete rec.liftedAt;delete rec.liftedBy;
  if(res.expiresAt)rec.expiresAt=res.expiresAt;else delete rec.expiresAt;
  if(!keepDate){rec.blockedAt={seconds:Math.floor(Date.now()/1000)};rec.blockedBy=adminActor();}
  const next=sortBlocks([rec,...list.filter(x=>x[kf]!==id)]);
  if(isIp){blockedIps=next;blockedIpKeys=activeIpKeys();renderBlockedIps();}
  else{blockedPhones=next;renderBlockedPhones();}
}

// ----- نافذة الحظر: السبب + المدة (دائم أو مؤقت) -----
const BK_REASONS=["طلبات وهمية / احتيال","رفض استلام الطلبيات المتكرر","طلبات مزعجة أو مكررة","سلوك مشبوه (إنذار النظام)"];
const BK_DURATIONS=[["perm","دائم"],["24h","24 ساعة"],["3d","3 أيام"],["7d","7 أيام"],["30d","30 يومًا"]];
const BK_MS={"24h":864e5,"3d":3*864e5,"7d":7*864e5,"30d":30*864e5};
function bkParseReason(r){
  r=String(r||"").trim();
  for(const L of BK_REASONS){
    if(r===L)return{sel:L,txt:""};
    if(r.startsWith(L+" — "))return{sel:L,txt:r.slice(L.length+3)};
  }
  return{sel:r?"":BK_REASONS[0],txt:r};
}
function bkDialog(o){
  o=o||{};
  return new Promise(resolve=>{
    const m=document.getElementById("blockDialog");
    if(!m){resolve(null);return}
    if(window.__bkDone)window.__bkDone(null);
    const set=(id,html)=>{const el=document.getElementById(id);if(el)el.innerHTML=html;};
    document.getElementById("bkDlgTitle").textContent=o.title||"حظر";
    set("bkDlgTargets",(o.targets||[]).map(t=>`<div>${esc(t)}</div>`).join(""));
    const w=document.getElementById("bkDlgWarn");
    const warn=String(o.warn||"").trim();
    w.textContent=warn;w.classList.toggle("hidden",!warn);
    const pr=bkParseReason(o.reason);
    set("bkReasonSel",BK_REASONS.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join("")+'<option value="">سبب آخر (اكتبه أدناه)</option>');
    document.getElementById("bkReasonSel").value=pr.sel;
    document.getElementById("bkReasonTxt").value=pr.txt;
    set("bkDurSel",(o.edit?[["keep","إبقاء المدة الحالية ("+(o.curDur||"")+")"]]:[]).concat(BK_DURATIONS).map(d=>`<option value="${d[0]}">${esc(d[1])}</option>`).join(""));
    document.getElementById("bkDurSel").value=o.edit?"keep":"perm";
    document.getElementById("bkDlgOk").textContent=o.okText||"🚫 تأكيد الحظر";
    m.classList.remove("hidden");
    window.__bkDone=v=>{m.classList.add("hidden");window.__bkDone=null;resolve(v);};
  });
}
window.bkDialogSubmit=function(){
  const sel=document.getElementById("bkReasonSel").value;
  const txt=document.getElementById("bkReasonTxt").value.trim();
  const dur=document.getElementById("bkDurSel").value;
  if(!sel&&!txt){alert("اكتب سبب الحظر");return}
  const reason=sel?(sel+(txt?" — "+txt:"")):txt;
  const out={reason,expiresAt:BK_MS[dur]?new Date(Date.now()+BK_MS[dur]):null,keep:dur==="keep"};
  if(window.__bkDone)window.__bkDone(out);
};
window.bkDialogCancel=function(){if(window.__bkDone)window.__bkDone(null);};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&window.__bkDone)window.bkDialogCancel();});

// ----- بطاقة سجل حظر (هاتف أو IP) -----
function bkCard(kind,b){
  const isIp=kind==="ip";
  const id=isIp?b.key:b.phone;
  const st=blockState(b);
  const exp=tsMs(b.expiresAt);
  const stTxt={active:"محظور",expired:"انتهت مدة الحظر",lifted:"مرفوع"}[st];
  const dur=exp?("مؤقت حتى "+fmtDT(exp)+(st==="active"?" · "+blockLeftTxt(exp):"")):"دائم";
  const who=[b.customerName,isIp?b.customerPhone:"",b.country].filter(Boolean).map(esc).join(" · ");
  const att=Number(b.attempts||0);
  const lastExtra=isIp?b.lastAttemptPhone:b.lastAttemptIp;
  const arg=`'${escJs(kind)}','${escJs(id)}'`;
  const btn=(cls,fn,txt)=>`<button class="bk-btn ${cls}" type="button" onclick="window.${fn}(${arg})">${txt}</button>`;
  const actions=st==="active"
    ?btn("ok","bkLift","✅ رفع الحظر")+btn("info","bkEdit","✏️ تعديل")
    :btn("warn","bkReblock","🚫 إعادة الحظر")+btn("danger","bkDelete","🗑 حذف السجل");
  const rows=[
    `<div>📝 السبب: ${b.reason?esc(b.reason):"<i>غير مسجّل</i>"}</div>`,
    b.blockedAt?`<div>📅 تاريخ الحظر: ${fmtDT(tsMs(b.blockedAt))}${b.blockedBy?` · 👤 ${esc(b.blockedBy)}`:""}</div>`:"",
    `<div>🔁 محاولات الطلب بعد الحظر: <b class="${att?"bk-att":""}">${att.toLocaleString("ar-DZ")}</b>${att&&b.lastAttemptAt?` (آخرها ${fmtDT(tsMs(b.lastAttemptAt))}${lastExtra?` · <span dir="ltr">${esc(lastExtra)}</span>`:""})`:""}</div>`,
    b.status==="lifted"?`<div>✅ رُفع الحظر: ${fmtDT(tsMs(b.liftedAt))}${b.liftedBy?` · 👤 ${esc(b.liftedBy)}`:""}</div>`:""
  ].join("");
  return `<div class="bk-card ${st==="active"?"":"bk-inactive"}"><div class="bk-main"><span class="bk-ico">${isIp?"🌐":"🚫"}</span><div class="bk-body"><div class="bk-title"><b dir="ltr">${esc(isIp?(b.ip||b.key):b.phone)}</b><span class="bk-state bk-st-${st}">${stTxt}</span><span class="bk-tag">${esc(dur)}</span></div>${who?`<div class="bk-meta">${who}</div>`:""}<div class="bk-details">${rows}</div></div></div><div class="bk-actions">${actions}</div></div>`;
}
function bkList(kind){return kind==="ip"?blockedIps:blockedPhones;}
function bkFind(kind,id){return bkList(kind).find(x=>x[kind==="ip"?"key":"phone"]===id);}
function bkLabel(kind,b,id){return kind==="ip"?((b&&b.ip)||id):id;}
function bkRerender(kind){
  if(kind==="ip"){blockedIps=sortBlocks(blockedIps);blockedIpKeys=activeIpKeys();renderBlockedIps();if(ordersLoaded)renderOrders();}
  else{blockedPhones=sortBlocks(blockedPhones);renderBlockedPhones();}
}
window.bkLift=async function(kind,id){
  const b=bkFind(kind,id);
  if(!confirm(`رفع الحظر عن ${kind==="ip"?"عنوان IP":"الرقم"} ${bkLabel(kind,b,id)}؟\nيبقى سجل الحظر (السبب والمحاولات) محفوظًا ويمكنك إعادة الحظر لاحقًا.`))return;
  try{
    await updateDoc(doc(db,kind==="ip"?"blockedIps":"blockedPhones",id),{status:"lifted",liftedAt:serverTimestamp(),liftedBy:adminActor()});
    if(b){b.status="lifted";b.liftedAt={seconds:Math.floor(Date.now()/1000)};b.liftedBy=adminActor();}
    bkRerender(kind);
    show("تم رفع الحظر ✅","ok");
  }catch(e){alert("تعذر رفع الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.bkEdit=async function(kind,id){
  const b=bkFind(kind,id);
  if(!b)return;
  const e0=tsMs(b.expiresAt);
  const res=await bkDialog({title:"تعديل الحظر",targets:[bkLabel(kind,b,id)],reason:b.reason||"",edit:true,curDur:e0?("حتى "+fmtDT(e0)):"دائم",okText:"💾 حفظ التعديل"});
  if(!res)return;
  if(res.keep)res.expiresAt=e0?new Date(e0):null;
  try{await bkApply(kind,id,{},res,true);show("تم تحديث الحظر ✅","ok");}
  catch(e){alert("تعذر تحديث الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.bkReblock=async function(kind,id){
  const b=bkFind(kind,id);
  if(!b)return;
  const res=await bkDialog({title:"إعادة الحظر",targets:[bkLabel(kind,b,id)],warn:kind==="ip"?ipRiskNote({key:id}):"",reason:b.reason||"",okText:"🚫 إعادة الحظر"});
  if(!res)return;
  try{await bkApply(kind,id,{},res,false);show("تمت إعادة الحظر ✅","ok");}
  catch(e){alert("تعذر إعادة الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.bkDelete=async function(kind,id){
  const b=bkFind(kind,id);
  if(!confirm(`حذف سجل الحظر الخاص بـ ${bkLabel(kind,b,id)} نهائيًا؟\nسيُفقد سببه وتاريخه وعدّاد محاولاته.`))return;
  try{
    await deleteDoc(doc(db,kind==="ip"?"blockedIps":"blockedPhones",id));
    const kf=kind==="ip"?"key":"phone";
    if(kind==="ip")blockedIps=blockedIps.filter(x=>x[kf]!==id);else blockedPhones=blockedPhones.filter(x=>x[kf]!==id);
    bkRerender(kind);
    show("تم حذف السجل ✅","ok");
  }catch(e){alert("تعذر حذف السجل: "+(e.message||"خطأ غير معروف"))}
};

// ===== الأرقام المحظورة: منع رقم هاتف من تسجيل أي طلب جديد =====
// كل رقم محظور = وثيقة فـ collection "blockedPhones" معرّفها هو رقم الهاتف نفسه.
// الـ Worker (worker/create-order.js) يتحقق من هذا الـ collection قبل قبول أي طلب.
let blockedPhones=[];
let blockedPhonesLoaded=false;
function normalizePhone(p){return String(p||"").replace(/\s+/g,"").trim();}
window.bazarLoadBlockedPhones=async function(){
  const box=document.getElementById("blockedList");
  try{
    const snap=await getDocs(collection(db,"blockedPhones"));
    blockedPhones=sortBlocks(snap.docs.map(d=>({phone:d.id,...(d.data()||{})})));
    blockedPhonesLoaded=true;
    renderBlockedPhones();
  }catch(e){
    console.error("blockedPhones load",e);
    if(box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل الأرقام المحظورة. تحقق من اتصال Firebase والصلاحيات.</div>';
  }
};
function renderBlockedPhones(){
  const box=document.getElementById("blockedList");
  if(!box)return;
  if(!blockedPhones.length){box.innerHTML='<div class="empty-card">لا توجد أرقام محظورة حاليًا.</div>';return}
  box.innerHTML=blockedPhones.map(b=>bkCard("phone",b)).join("");
}
function phoneBlockedNow(p){const r=blockedPhones.find(x=>x.phone===p);return !!r&&blockState(r)==="active";}
window.blockPhone=async function(phone,customerName){
  const p=normalizePhone(phone);
  if(!p){alert("رقم هاتف غير صالح");return false}
  if(!blockedPhonesLoaded)await window.bazarLoadBlockedPhones();
  if(phoneBlockedNow(p)){show("هذا الرقم محظور مسبقًا","ok");return false}
  const cur=blockedPhones.find(x=>x.phone===p);
  const res=await bkDialog({title:"حظر رقم هاتف",targets:[p],reason:cur?cur.reason:"",okText:"🚫 حظر الرقم"});
  if(!res)return false;
  try{
    await bkApply("phone",p,{phone:p,customerName:customerName||""},res,false);
    show("تم حظر الرقم ✅","ok");
    return true;
  }catch(e){alert("تعذر حظر الرقم: "+(e.message||"خطأ غير معروف"));return false}
};
// حظر رقم هاتف الزبون + عنوان IP متاع نفس الطلب بضغطة واحدة (زر 🚫 في صفحة الطلبات).
window.blockOrderPhoneAndIp=async function(orderId){
  const o=(window.adminOrders||[]).find(x=>x.id===orderId)||(abandonedList||[]).find(x=>x.id===orderId)||{};
  const p=normalizePhone(o.customerPhone||o.phone||"");
  const n=o.ip?normalizeIp(o.ip):null;
  if(!p&&!n){alert("لا يوجد رقم هاتف أو عنوان IP صالح لهذا الطلب");return}
  if(p&&!blockedPhonesLoaded)await window.bazarLoadBlockedPhones();
  if(n&&!blockedIpsLoaded){try{await window.bazarLoadBlockedIps()}catch(e){}}
  const doPhone=!!p&&!phoneBlockedNow(p);
  const doIp=!!n&&!blockedIpKeys.has(n.key);
  const nm=String(o.customerName||o.name||"").trim().replace(/\s+/g," ");
  const nk=bnKey(nm);
  if(nk&&!blockedNamesLoaded){try{await window.bazarLoadBlockedNames()}catch(e){}}
  const doName=!!nk&&!blockedNames.some(x=>x.key===nk&&blockState(x)==="active");
  if(!doPhone&&!doIp&&!doName){show("محظور مسبقًا ✅","ok");return}
  const targets=[doPhone?`📞 ${p}`:"",doIp?`🌐 ${n.display}`:"",doName?`👤 ${nm}`:""].filter(Boolean);
  const cur=doPhone?blockedPhones.find(x=>x.phone===p):null;
  const res=await bkDialog({title:"حظر الزبون",targets,warn:[doIp?ipRiskNote(n):"",doName?BN_WARN:""].filter(Boolean).join(" — "),reason:cur?cur.reason:"",okText:"🚫 تأكيد الحظر"});
  if(!res)return;
  try{
    const name=o.customerName||o.name||"";
    if(doPhone)await bkApply("phone",p,{phone:p,customerName:name},res,false);
    if(doIp)await saveBlockedIp(n,{customerName:name,customerPhone:p,country:o.country||""},res);
    if(doName)await bnApply(nk,nm,res);
    // الطلبية نفسها تنتقل إلى حالة "محظورة"
    const ord=(window.adminOrders||[]).find(x=>x.id===orderId);
    if(ord&&String(ord.status||"")!=="محظورة") await window.setOrderStatus(orderId,"محظورة");
    show("تم الحظر ✅","ok");
  }catch(e){alert("تعذر الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.unblockPhone=function(phone){return window.bkLift("phone",phone);};
// ترحيل الطلبات القديمة: كل طلبية "ملغية" لزبون محظور حاليًا تنتقل إلى "محظورة"
window.reclassifyBlockedCancelled=async function(){
  if(!blockedPhonesLoaded)await window.bazarLoadBlockedPhones();
  const list=(window.adminOrders||[]).filter(o=>String(o.status||"").trim()==="ملغية"&&phoneBlockedNow(normalizePhone(o.customerPhone||o.phone||"")));
  if(!list.length){toast("لا توجد طلبات ملغاة لزبائن محظورين","ok");return;}
  if(!confirm(`نقل ${list.length} طلبية من "ملغية" إلى "محظورة"؟`))return;
  try{
    for(const o of list) await updateDoc(doc(db,"orders",o.id),{status:"محظورة",updatedAt:serverTimestamp()});
    const ids=new Set(list.map(o=>o.id));
    window.adminOrders=(window.adminOrders||[]).map(o=>ids.has(o.id)?{...o,status:"محظورة"}:o);
    toast(`تم نقل ${list.length} طلبية إلى محظورة ✅`,"ok");
    renderOrders();
  }catch(e){console.error(e);toast("تعذر الترحيل: "+(e.message||"خطأ"),"err");}
};
window.blockPhoneManual=function(){
  const input=document.getElementById("blockPhoneInput");
  const p=normalizePhone(input?.value);
  if(!/^0[5-7][0-9]{8}$/.test(p)){alert("أدخل رقم هاتف جزائري صحيح (مثال: 0551234567)");return}
  window.blockPhone(p,"").then(ok=>{if(ok&&input)input.value=""});
};

// ===== الأسماء المحظورة: منع اسم (كلمتان فأكثر) من تسجيل أي طلب جديد =====
// كل اسم محظور = وثيقة فـ collection "blockedNames" معرّفها = bnKey(الاسم). الـ Worker يتحقق منها مع كل طلب ويعرض للزبون سبب الحظر.
function bnKey(raw) {
  // مفتاح حظر الاسم: بلا حركات/تطويل/مد، توحيد ا/ي/ه، كلمات مرتّبة أبجديًا (فلا ينفع تبديل ترتيب الاسم واللقب).
  // يُشترط اسم من كلمتين فأكثر (6 أحرف فأكثر) حتى لا يُحظر اسم مفرد شائع كـ «محمد». ⚠️ مطابق حرفيًا لـ blockNameKey() في worker.js.
  const s = String(raw || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u0623\u0625\u0622]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647");
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length < 2 || words.join("").length < 6) return "";
  return words.sort().join("_").slice(0, 200);
}
let blockedNames=[];
let blockedNamesLoaded=false;
window.bazarLoadBlockedNames=async function(){
  const box=document.getElementById("blockedNamesList");
  try{
    const snap=await getDocs(collection(db,"blockedNames"));
    blockedNames=sortBlocks(snap.docs.map(d=>({key:d.id,...(d.data()||{})})));
    blockedNamesLoaded=true;
    renderBlockedNames();
  }catch(e){
    console.error("blockedNames load",e);
    if(box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل الأسماء المحظورة'+((e&&e.code==="permission-denied")?" — انشر قواعد Firestore (blockedNames)":"")+'</div>';
  }
};
function bnCard(b){
  const st=blockState(b);
  const exp=tsMs(b.expiresAt);
  const stTxt={active:"محظور",expired:"انتهت مدة الحظر",lifted:"مرفوع"}[st];
  const dur=exp?("مؤقت حتى "+fmtDT(exp)+(st==="active"?" · "+blockLeftTxt(exp):"")):"دائم";
  const att=Number(b.attempts||0);
  const arg=`'${escJs(b.key)}'`;
  const btn=(cls,fn,txt)=>`<button class="bk-btn ${cls}" type="button" onclick="window.${fn}(${arg})">${txt}</button>`;
  const actions=st==="active"?btn("ok","bnLift","✅ رفع الحظر"):btn("warn","bnReblock","🚫 إعادة الحظر")+btn("danger","bnDelete","🗑 حذف السجل");
  const rows=[
    `<div>📝 السبب: ${b.reason?esc(b.reason):"<i>غير مسجّل</i>"}</div>`,
    b.blockedAt?`<div>📅 تاريخ الحظر: ${fmtDT(tsMs(b.blockedAt))}${b.blockedBy?` · 👤 ${esc(b.blockedBy)}`:""}</div>`:"",
    `<div>🔁 محاولات الطلب بعد الحظر: <b class="${att?"bk-att":""}">${att.toLocaleString("ar-DZ")}</b>${att&&b.lastAttemptAt?` (آخرها ${fmtDT(tsMs(b.lastAttemptAt))}${b.lastAttemptPhone?` · <span dir="ltr">${esc(b.lastAttemptPhone)}</span>`:""})`:""}</div>`,
    b.status==="lifted"?`<div>✅ رُفع الحظر: ${fmtDT(tsMs(b.liftedAt))}${b.liftedBy?` · 👤 ${esc(b.liftedBy)}`:""}</div>`:""
  ].join("");
  return `<div class="bk-card ${st==="active"?"":"bk-inactive"}"><div class="bk-main"><span class="bk-ico">👤</span><div class="bk-body"><div class="bk-title"><b>${esc(b.name||b.key)}</b><span class="bk-state bk-st-${st}">${stTxt}</span><span class="bk-dur">${dur}</span></div><div class="bk-rows">${rows}</div></div></div><div class="bk-actions">${actions}</div></div>`;
}
function renderBlockedNames(){
  const box=document.getElementById("blockedNamesList");
  if(!box)return;
  if(!blockedNames.length){box.innerHTML='<div class="empty-card">لا توجد أسماء محظورة حاليًا.</div>';return}
  box.innerHTML=blockedNames.map(bnCard).join("");
}
async function bnApply(key,name,res){
  await setDoc(doc(db,"blockedNames",key),{name,status:"active",reason:res.reason||"",expiresAt:res.expiresAt||deleteField(),liftedAt:deleteField(),liftedBy:deleteField(),updatedAt:serverTimestamp(),blockedAt:serverTimestamp(),blockedBy:adminActor()},{merge:true});
  const old=blockedNames.find(x=>x.key===key)||{};
  const rec={...old,key,name,status:"active",reason:res.reason||"",blockedAt:{seconds:Math.floor(Date.now()/1000)},blockedBy:adminActor()};
  delete rec.liftedAt;delete rec.liftedBy;
  if(res.expiresAt)rec.expiresAt=res.expiresAt;else delete rec.expiresAt;
  blockedNames=sortBlocks([rec,...blockedNames.filter(x=>x.key!==key)]);
  renderBlockedNames();
}
const BN_WARN="⚠️ الأسماء الشائعة قد تمنع زبائن آخرين يحملون نفس الاسم. يُطابَق الاسم بعد توحيد الحروف وبغضّ النظر عن ترتيب الكلمات، ويمكنك رفع الحظر لاحقًا من «المحظورون».";
window.bnAdd=async function(rawName){
  const name=String(rawName||"").trim().replace(/\s+/g," ");
  const key=bnKey(name);
  if(!key){alert("أدخل الاسم الكامل (كلمتان فأكثر)، فالأسماء المفردة لا تُحظر حتى لا يتضرر زبائن حقيقيون.");return false}
  if(!blockedNamesLoaded)await window.bazarLoadBlockedNames();
  const cur=blockedNames.find(x=>x.key===key);
  if(cur&&blockState(cur)==="active"){show("هذا الاسم محظور مسبقًا","ok");return false}
  const res=await bkDialog({title:"حظر اسم",targets:["👤 "+name],warn:BN_WARN,reason:cur?cur.reason:BK_REASONS[1],okText:"🚫 حظر الاسم"});
  if(!res)return false;
  try{await bnApply(key,name,res);show("تم حظر الاسم ✅","ok");return true;}
  catch(e){alert("تعذر حظر الاسم: "+(e.message||"خطأ غير معروف"));return false}
};
window.blockNameManual=function(){
  const input=document.getElementById("blockNameInput");
  window.bnAdd(input?.value).then(ok=>{if(ok&&input)input.value=""});
};
window.bnLift=async function(key){
  const b=blockedNames.find(x=>x.key===key);
  if(!confirm(`رفع الحظر عن الاسم ${b?b.name:key}؟\nيبقى السجل محفوظًا ويمكنك إعادة الحظر لاحقًا.`))return;
  try{
    await updateDoc(doc(db,"blockedNames",key),{status:"lifted",liftedAt:serverTimestamp(),liftedBy:adminActor()});
    if(b){b.status="lifted";b.liftedAt={seconds:Math.floor(Date.now()/1000)};b.liftedBy=adminActor();}
    blockedNames=sortBlocks(blockedNames);renderBlockedNames();
    show("تم رفع الحظر ✅","ok");
  }catch(e){alert("تعذر رفع الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.bnReblock=async function(key){
  const b=blockedNames.find(x=>x.key===key);
  if(!b)return;
  const res=await bkDialog({title:"إعادة الحظر",targets:["👤 "+(b.name||key)],warn:BN_WARN,reason:b.reason||"",okText:"🚫 إعادة الحظر"});
  if(!res)return;
  try{await bnApply(key,b.name||key,res);show("تمت إعادة الحظر ✅","ok");}
  catch(e){alert("تعذر إعادة الحظر: "+(e.message||"خطأ غير معروف"))}
};
window.bnDelete=async function(key){
  const b=blockedNames.find(x=>x.key===key);
  if(!confirm(`حذف سجل الاسم ${b?b.name:key} نهائيًا؟`))return;
  try{
    await deleteDoc(doc(db,"blockedNames",key));
    blockedNames=blockedNames.filter(x=>x.key!==key);renderBlockedNames();
    show("تم حذف السجل ✅","ok");
  }catch(e){alert("تعذر الحذف: "+(e.message||"خطأ غير معروف"))}
};

// ===== عناوين IP المحظورة: منع عنوان IP من تسجيل أي طلب جديد =====
// كل IP محظور = وثيقة فـ collection "blockedIps" معرّفها هو مفتاح الـ IP (ipKey).
// عنوان IP لا يعرفه إلا الـ Worker (worker/create-order.js) الذي يحفظه مع كل طلب
// (الحقل ip) ويرفض أي طلب قادم من IP محظور.
// ⚠️ دوال التطبيع التالية منسوخة حرفيًا من normalizeIp() في worker/create-order.js:
// يجب أن تبقى متطابقة، وإلا لن يتطابق مفتاح الحظر هنا مع ما يفحصه الـ Worker.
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
    // ::ffff:a.b.c.d (IPv4 داخل IPv6) → نعامله كـ IPv4 عادي
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      const v4 = [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join(".");
      return { raw: v4, key: v4, display: v4 };
    }
    const prefix = g.slice(0, 4).map((x) => x.toString(16));
    return { raw: ip, key: "v6-" + prefix.join("-"), display: prefix.join(":") + "::/64" };
  }
  return null;
}

let blockedIps=[];
let blockedIpKeys=new Set();
let blockedIpsLoaded=false;
let blockedIpsTried=false;
function orderIpCounts(orders){
  const c={};
  (orders||[]).forEach(o=>{const n=o.ip?normalizeIp(o.ip):null; if(n)c[n.key]=(c[n.key]||0)+1;});
  return c;
}
window.bazarLoadBlockedIps=async function(){
  const box=document.getElementById("blockedIpList");
  try{
    const snap=await getDocs(collection(db,"blockedIps"));
    blockedIps=sortBlocks(snap.docs.map(d=>({key:d.id,...(d.data()||{})})));
    blockedIpKeys=activeIpKeys();
    blockedIpsLoaded=true;
    renderBlockedIps();
  }catch(e){
    console.error("blockedIps load",e);
    if(box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل عناوين IP المحظورة. تحقق من نشر Firestore Rules (يجب أن تحتوي على blockedIps).</div>';
    throw e;
  }
};
function activeIpKeys(){return new Set(blockedIps.filter(b=>blockState(b)==="active").map(b=>b.key));}
function renderBlockedIps(){
  const box=document.getElementById("blockedIpList");
  if(!box)return;
  blockedIpKeys=activeIpKeys();
  if(!blockedIps.length){box.innerHTML='<div class="empty-card">لا توجد عناوين IP محظورة حاليًا.</div>';return}
  box.innerHTML=blockedIps.map(b=>bkCard("ip",b)).join("");
}
async function saveBlockedIp(n,meta,res){
  meta=meta||{};
  res=res||{reason:"",expiresAt:null};
  await bkApply("ip",n.key,{ip:n.display,ipKey:n.key,customerName:meta.customerName||"",customerPhone:meta.customerPhone||"",country:meta.country||""},res,false);
}
function ipRiskNote(n){
  return n.key.startsWith("v6-")
    ? "\n(عنوان IPv6: سيُحظر كل نطاق الشبكة /64 الذي ينتمي إليه.)"
    : "\n⚠️ قد يشترك زبائن آخرون في نفس العنوان (خاصة عبر شبكات الهاتف).";
}
// حظر IP الطلب: يحظر عنوانه ثم يعرض حذف كل الطلبات القادمة من نفس العنوان
window.blockOrderIp=async function(orderId){
  const o=(window.adminOrders||[]).find(x=>x.id===orderId);
  const n=o&&o.ip?normalizeIp(o.ip):null;
  if(!n){alert("لا يوجد عنوان IP محفوظ لهذا الطلب (الطلبات القديمة لا تحمله).");return}
  const related=(window.adminOrders||[]).filter(x=>{const m=x.ip?normalizeIp(x.ip):null;return m&&m.key===n.key;});
  const already=blockedIpKeys.has(n.key);
  if(!already){
    if(!blockedIpsLoaded){try{await window.bazarLoadBlockedIps()}catch(e){}}
    const cur=blockedIps.find(x=>x.key===n.key);
    const res=await bkDialog({title:"حظر عنوان IP",targets:[n.display],warn:ipRiskNote(n),reason:cur?cur.reason:"",okText:"🚫 حظر الـ IP"});
    if(!res)return;
    try{
      await saveBlockedIp(n,{customerName:o.customerName||o.name||"",customerPhone:o.customerPhone||o.phone||"",country:o.country||""},res);
      show("تم حظر عنوان IP ✅","ok");
    }catch(e){alert("تعذر حظر عنوان IP: "+(e.message||"خطأ غير معروف"));return}
  }else if(related.length<1){
    show("هذا العنوان محظور مسبقًا","ok");return;
  }
  if(related.length>0&&confirm(`يوجد ${related.length} طلب${related.length>1?"ات":""} من عنوان IP ‏${n.display}.\nهل تريد نقلها إلى سلة المحذوفات (إن كانت طلبات وهمية)؟`)){
    try{
      const gone=new Set(related.map(x=>x.id));
      await trashOrdersByIds(related.map(x=>x.id));
      show(`تم نقل ${related.length} طلب إلى سلة المحذوفات ✅`,"ok");
      if(gone.has(window.__detailOrderId)){window.backToOrders();return}
    }catch(e){console.error(e);show("تعذر الحذف: "+trashErrMsg(e),"err")}
  }
  renderOrders();
  if(window.__detailOrderId&&(window.adminOrders||[]).some(x=>x.id===window.__detailOrderId)){
    const cur=window.adminOrders.find(x=>x.id===window.__detailOrderId);
    const dv=document.getElementById("view-order-detail");
    if(cur&&dv&&!dv.classList.contains("hidden"))renderOrderDetail(cur);
  }
};
window.unblockIp=function(key){return window.bkLift("ip",key);};
// ===== حالة الـ Worker =====
// لا يوجد أي مسار احتياطي: firestore.rules تمنع أي إنشاء مباشر للطلبات دائمًا (orders:
// allow create فقط للأدمن)، فالـ Worker هو الطريق الوحيد لتسجيل طلب زبون. هذا الفحص
// تشخيصي فقط ليتأكد الأدمن أن النسخة المنشورة سليمة ومُعدّة بكل الأسرار اللازمة.
const BAZAR_WORKER_BASE="https://noisy-lake-ace8.a-bazar-dzair-pro.workers.dev";
let workerReady=false;
window.bazarCheckWorker=async function(){
  const box=document.getElementById("workerHealthBox");
  if(box)box.innerHTML="⏳ جاري فحص الـ Worker...";
  workerReady=false;
  try{
    const r=await fetch(BAZAR_WORKER_BASE+"/health",{cache:"no-store"});
    const j=await r.json();
    if(!j||!j.version)throw new Error("not-new-worker");
    workerReady=j.ready===true;
    const yn=v=>v?"✅":"❌";
    const cfg=j.configured||{};
    const lines=[
      `${yn(true)} الـ Worker الجديد منشور (${esc(j.version)})`,
      `${yn(cfg.FIREBASE_PROJECT_ID)} FIREBASE_PROJECT_ID`,
      `${yn(cfg.FIREBASE_CLIENT_EMAIL)} FIREBASE_CLIENT_EMAIL`,
      `${yn(cfg.FIREBASE_PRIVATE_KEY)} FIREBASE_PRIVATE_KEY`,
      `${yn(j.auth==="ok")} اتصال Google: ${esc(j.auth)}`,
      `${yn(j.firestore==="ok")} صلاحية Firestore: ${esc(j.firestore)}`,
      `${j.telegram?"✅":"⚪"} إشعارات Telegram ${j.telegram?"مفعّلة":"غير مُعدّة (اختياري)"}`,
      `${j.seoTrigger?"✅":"❌"} تحديث صفحات المتجر بعد الحذف (GITHUB_TOKEN) ${j.seoTrigger?"مُعدّ":"غير مُعدّ — ستبقى منتجات محذوفة ظاهرة في الصفحة الرئيسية حتى 6 ساعات"}`
    ];
    if(box)box.innerHTML=`<div style="text-align:right;line-height:2">${lines.join("<br>")}<br><b>${workerReady?"🎉 الـ Worker جاهز — حظر IP وكشف الإساءة يعملان.":"⚠️ الـ Worker غير جاهز بعد: أصلح العناصر ❌ أعلاه. الطلبات ستفشل (لا يوجد مسار احتياطي) حتى تُصلَح."}</b></div>`;
  }catch(e){
    console.error("worker health",e);
    if(box)box.innerHTML='<div style="text-align:right;line-height:2">❌ تعذر الوصول إلى نسخة الـ Worker الجديدة (غير منشورة، أو ما زالت النسخة القديمة، أو الرابط خاطئ).<br><b>الطلبات ستفشل حتى يُنشر create-order.js بشكل سليم — لا يوجد مسار احتياطي.</b></div>';
  }
};
// ===== تشغيل تحديث صفحات SEO بعد تغيير البانر =====
// POST /trigger-seo على الـ Worker: يتحقق من توكن الأدمن ثم يشغّل GitHub Action. لا يرمي خطأ أبدًا،
// بل يرجع {ok, message} حتى لا يُفسد مسار حفظ الإعدادات. توكن GitHub يبقى داخل الـ Worker فقط.
// ===== نشر المنتج فورًا بلا قراءة Firestore =====
// كل حفظ/حذف/نشر يُسجَّل هنا ثم يُرسَل مع طلب /trigger-seo؛ الـ workflow يكتبه في fresh.json (ملف ثابت)
// فتقرؤه الصفحة الرئيسية فوق catalog.json خلال دقيقة أو اثنتين بدل انتظار الـ cron (6 ساعات).
// نُرسل آخر العمليات كلها في كل مرة (غير مؤذٍ إن تكرّرت) لأن GitHub يُسقط الطلبات المنتظرة المتتالية.
window.__bazarFreshOps=[];
window.bazarQueueFresh=function(ops){
  const q=window.__bazarFreshOps;
  (ops||[]).forEach(o=>{
    if(!o||!o.id)return;
    const i=q.findIndex(x=>x.id===o.id);
    if(i>=0)q.splice(i,1);
    q.push(o);
  });
  while(q.length>24)q.shift();
};
window.bazarFreshPayload=function(){
  const q=window.__bazarFreshOps,out=[];let size=0;
  for(let i=q.length-1;i>=0;i--){
    const n=JSON.stringify(q[i]).length+1;
    if(size+n>52000)break;
    size+=n;out.unshift(q[i]);
  }
  return out.length?{ops:out}:null;
};
window.bazarFreshOpFrom=function(id,p){
  if(!id||!p)return null;
  const f={};
  ["name","name_fr","slug","sku","price","oldPrice","category","stock","published","featured","showReviews","description","description_fr","image","images","shippingHome","shippingOffice","deliveryMethod"].forEach(k=>{if(p[k]!==undefined)f[k]=p[k];});
  if(f.images&&!Array.isArray(f.images))delete f.images;
  return{op:"upsert",id:String(id),f};
};
window.bazarTriggerSeo=async function(){
  const user=window.bazarAuth&&window.bazarAuth.currentUser;
  if(!user)return{ok:false,message:"جلسة الدخول انتهت، سجّل الدخول من جديد"};
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),15000);
  try{
    let idToken;
    try{idToken=await user.getIdToken(true);}
    catch(e){console.error("trigger-seo token",e);return{ok:false,message:"تعذر تجديد جلسة الدخول، سجّل الدخول من جديد"};}
    const r=await fetch(BAZAR_WORKER_BASE+"/trigger-seo",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(Object.assign({idToken},(function(){const f=window.bazarFreshPayload&&window.bazarFreshPayload();return f?{fresh:f}:{};})())),
      signal:ctrl.signal
    });
    let j=null;
    try{j=await r.json();}catch(e){}
    if(r.ok&&j&&j.ok===true)return{ok:true,message:""};
    const byStatus={
      401:"انتهت صلاحية الجلسة، سجّل الدخول من جديد",
      403:"هذا الحساب غير مصرّح له بالتشغيل",
      404:"نسخة الـ Worker المنشورة قديمة وليس فيها /trigger-seo",
      503:"سرّ GITHUB_TOKEN غير مضبوط في الـ Worker",
      502:"تعذر الاتصال بـ GitHub، تحقق من صلاحية التوكن"
    };
    return{ok:false,message:byStatus[r.status]||("رد غير متوقع من الـ Worker: "+r.status)};
  }catch(e){
    console.error("trigger-seo",e);
    return{ok:false,message:e&&e.name==="AbortError"?"انتهت مهلة الاتصال بالـ Worker":"تعذر الوصول إلى الـ Worker"};
  }finally{
    clearTimeout(timer);
  }
};
// بعد حذف منتجات: نُعيد توليد الصفحات الثابتة (الرئيسية + /product/ + خرائط الموقع) عبر نفس الـ Worker،
// حتى لا تبقى نسخة قديمة فيها منتجات محذوفة حتى الـ cron القادم (6 ساعات). تأخير قصير يجمع حذفات متتالية
// في تشغيل واحد. لا يرمي خطأ ولا يعطّل الحذف؛ عند الفشل يظهر تنبيه فقط.
window.bazarRefreshSeoAfterDelete=function(){
  clearTimeout(window.__bazarSeoDeleteTimer);
  window.__bazarSeoDeleteTimer=setTimeout(async function(){
    let r;
    try{r=await window.bazarTriggerSeo();}catch(e){r={ok:false,message:"خطأ غير متوقع"};}
    if(!r||!r.ok)console.warn("SEO static refresh failed (products are live via Firestore):",r&&r.message);
  },4000);
};
window.blockIpManual=async function(){
  const input=document.getElementById("blockIpInput");
  const n=normalizeIp(input?.value);
  if(!n){alert("أدخل عنوان IP صحيحًا (IPv4 مثل 41.111.22.33 أو IPv6)");return}
  if(!blockedIpsLoaded){try{await window.bazarLoadBlockedIps()}catch(e){}}
  if(blockedIpKeys.has(n.key)){show("هذا العنوان محظور مسبقًا","ok");return}
  const cur=blockedIps.find(x=>x.key===n.key);
  const res=await bkDialog({title:"حظر عنوان IP",targets:[n.display],warn:ipRiskNote(n),reason:cur?cur.reason:"",okText:"🚫 حظر الـ IP"});
  if(!res)return;
  try{
    await saveBlockedIp(n,{},res);
    if(input)input.value="";
    show("تم حظر عنوان IP ✅","ok");
    if(ordersLoaded)renderOrders();
  }catch(e){alert("تعذر حظر عنوان IP: "+(e.message||"خطأ غير معروف"))}
};

// ===== إنذارات الإساءة (Fraud / Abuse) =====
// يكتب الـ Worker الإنذارات في collection "fraudAlerts" (الكتابة له وحده)، والأدمن يقرأها ويغيّر حالتها.
// ⚠️ نصوص الأسباب هنا منسوخة من FLAG_INFO في worker/create-order.js — أي تعديل هناك يُعدَّل هنا أيضًا.
const FRAUD_FLAG_AR={
  ip_burst:"عدد كبير من الطلبات من نفس الـ IP في وقت قصير",
  ip_many_phones:"نفس الـ IP استعمل عدة أرقام هاتف مختلفة",
  phone_repeat:"نفس رقم الهاتف أرسل عدة طلبات متتالية",
  device_many_phones:"نفس الجهاز جرّب أرقام هاتف مختلفة",
  device_burst:"نفس الجهاز أرسل عدد كبير من الطلبات في وقت قصير",
  address_repeat:"عدد كبير من الطلبات لنفس العنوان",
  device_evading_block:"جهاز سبق أن حاول الطلب برقم/IP محظور عاد الآن بمعطيات مختلفة",
  blocked_attempt:"محاولة طلب من رقم أو IP محظور"
};
const FRAUD_SEV={high:"خطر عالٍ",medium:"خطر متوسط",low:"خطر منخفض"};
const FRAUD_KEY_AR={ip:"IP",phone:"الهاتف",device:"الجهاز",addr:"العنوان"};
let fraudAlerts=[];
let fraudLoaded=false;
let fraudStatusFilter="open";
let fraudSevFilter="all";
function alertIpNorm(ip){return normalizeIp(String(ip||"").replace(/\/\d+$/,""));}
function updateFraudBadge(){
  const el=document.getElementById("fraudNavBadge");
  if(!el)return;
  const n=fraudAlerts.filter(a=>!a.resolved&&!a.seen).length;
  el.textContent=n>99?"99+":String(n);
  el.classList.toggle("hidden",n===0);
}
async function ensureBlocksLoaded(){
  const jobs=[];
  if(!blockedPhonesLoaded)jobs.push(window.bazarLoadBlockedPhones());
  if(!blockedIpsLoaded)jobs.push(window.bazarLoadBlockedIps());
  if(!blockedNamesLoaded)jobs.push(window.bazarLoadBlockedNames());
  await Promise.allSettled(jobs);
}
window.bazarLoadFraudAlerts=async function(quiet){
  const box=document.getElementById("fraudList");
  if(!quiet&&box&&!fraudLoaded)box.innerHTML='<div class="empty-card">⏳ جاري تحميل الإنذارات...</div>';
  try{
    const snap=await getDocs(query(collection(db,"fraudAlerts"),orderBy("createdAt","desc"),limit(300)));
    fraudAlerts=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
    fraudLoaded=true;
    updateFraudBadge();
    if(!quiet)await ensureBlocksLoaded();
    renderFraudAlerts();
  }catch(e){
    console.error("fraudAlerts load",e);
    if(!quiet&&box)box.innerHTML='<div class="empty-card">❌ تعذر تحميل الإنذارات. تحقق من نشر Firestore Rules (يجب أن تحتوي على fraudAlerts).</div>';
  }
};
window.fraudSetFilter=function(kind,v){
  if(kind==="status")fraudStatusFilter=v;else fraudSevFilter=v;
  renderFraudAlerts();
};
function fraudRow(a){
  const sev=FRAUD_SEV[a.severity]?a.severity:"low";
  const cls=a.resolved?"fr-resolved":(a.seen?"":"fr-new");
  const phone=a.phone?normalizePhone(a.phone):"";
  const ipN=alertIpNorm(a.ip);
  const phoneBlocked=!!phone&&phoneBlockedNow(phone);
  const ipBlocked=!!ipN&&blockedIpKeys.has(ipN.key);
  const id=escJs(a.id);
  const btn=(c,fn,arg,txt)=>`<button class="bk-btn ${c}" type="button" onclick="window.${fn}(${arg})">${txt}</button>`;
  const chips=[
    a.keyType&&FRAUD_KEY_AR[a.keyType]?`<span class="fr-chip">🔑 ${FRAUD_KEY_AR[a.keyType]}</span>`:"",
    Number(a.count)>1?`<span class="fr-chip">×${Number(a.count).toLocaleString("ar-DZ")}</span>`:"",
    a.blockedAttempt?'<span class="fr-chip fr-chip-red">🚫 محاولة بعد الحظر</span>':"",
    phone?`<span class="fr-chip">📞 <span dir="ltr">${esc(phone)}</span></span>`:"",
    a.ip?`<span class="fr-chip">🌐 <span dir="ltr">${esc(a.ip)}</span>${a.country?` · ${esc(a.country)}`:""}</span>`:""
  ].join("");
  const actions=[
    a.orderId?btn("info","fraudOpenOrder",`'${id}'`,"👁 عرض الطلب"):"",
    phone?(phoneBlocked?'<span class="fr-done">📞 الرقم محظور ✅</span>':btn("warn","fraudBlock",`'phone','${id}'`,"🚫 حظر الرقم")):"",
    ipN?(ipBlocked?'<span class="fr-done">🌐 الـ IP محظور ✅</span>':btn("warn","fraudBlock",`'ip','${id}'`,"🌐 حظر الـ IP")):"",
    !a.seen&&!a.resolved?btn("info","fraudAct",`'seen','${id}'`,"👁 مقروء"):"",
    a.resolved?btn("info","fraudAct",`'reopen','${id}'`,"↩ إعادة فتح"):btn("ok","fraudAct",`'resolve','${id}'`,"✔ تمت المعالجة"),
    btn("danger","fraudAct",`'delete','${id}'`,"🗑")
  ].join("");
  return `<div class="fr-item fr-sev-${sev} ${cls}"><div class="fr-head"><span class="risk-badge risk-${sev}">⚠ ${FRAUD_SEV[sev]}</span><b class="fr-msg">${esc(a.message||FRAUD_FLAG_AR[a.type]||a.type||"إنذار")}</b><span class="fr-time">${fmtDT(tsMs(a.createdAt))}</span></div><div class="fr-chips">${chips}</div><div class="bk-actions">${actions}</div></div>`;
}
function renderFraudAlerts(){
  const box=document.getElementById("fraudList");
  if(!box)return;
  const open=fraudAlerts.filter(a=>!a.resolved);
  const st=document.getElementById("fraudStats");
  if(st){
    const cell=(n,l,c)=>`<div class="fr-stat ${c||""}"><b>${Number(n).toLocaleString("ar-DZ")}</b><span>${l}</span></div>`;
    st.innerHTML=cell(open.length,"إنذارات مفتوحة")+cell(open.filter(a=>a.severity==="high").length,"خطر عالٍ","fr-high")+cell(open.filter(a=>a.blockedAttempt).length,"محاولات بعد الحظر","fr-med")+cell(open.filter(a=>!a.seen).length,"غير مقروءة","fr-new");
  }
  const rows=fraudAlerts.filter(a=>{
    if(fraudStatusFilter==="open"&&a.resolved)return false;
    if(fraudStatusFilter==="new"&&(a.resolved||a.seen))return false;
    if(fraudStatusFilter==="resolved"&&!a.resolved)return false;
    if(fraudSevFilter!=="all"&&a.severity!==fraudSevFilter)return false;
    return true;
  });
  box.innerHTML=rows.length?rows.map(fraudRow).join(""):'<div class="empty-card">✅ لا توجد إنذارات مطابقة.</div>';
}
window.fraudAct=async function(action,id){
  const a=fraudAlerts.find(x=>x.id===id);
  if(!a)return;
  const ref=doc(db,"fraudAlerts",id);
  try{
    if(action==="seen"){await updateDoc(ref,{seen:true});a.seen=true;}
    else if(action==="resolve"){await updateDoc(ref,{resolved:true,seen:true,resolvedAt:serverTimestamp(),resolvedBy:adminActor()});a.resolved=true;a.seen=true;}
    else if(action==="reopen"){await updateDoc(ref,{resolved:false,resolvedAt:deleteField(),resolvedBy:deleteField()});a.resolved=false;}
    else if(action==="delete"){
      if(!confirm("حذف هذا الإنذار؟"))return;
      await deleteDoc(ref);
      fraudAlerts=fraudAlerts.filter(x=>x.id!==id);
    }
    updateFraudBadge();
    renderFraudAlerts();
  }catch(e){alert("تعذر تنفيذ العملية: "+(e.message||"خطأ غير معروف"))}
};
window.fraudMarkAllSeen=async function(){
  const ids=fraudAlerts.filter(a=>!a.seen&&!a.resolved).map(a=>a.id);
  if(!ids.length){show("لا توجد إنذارات غير مقروءة","ok");return}
  try{
    const b=writeBatch(db);
    ids.forEach(id=>b.update(doc(db,"fraudAlerts",id),{seen:true}));
    await b.commit();
    fraudAlerts.forEach(a=>{if(ids.includes(a.id))a.seen=true;});
    updateFraudBadge();renderFraudAlerts();
    show("تم تعليم "+ids.length+" إنذار كمقروء ✅","ok");
  }catch(e){alert("تعذر التحديث: "+(e.message||"خطأ غير معروف"))}
};
window.fraudDeleteResolved=async function(){
  const ids=fraudAlerts.filter(a=>a.resolved).map(a=>a.id);
  if(!ids.length){show("لا توجد إنذارات معالجة للحذف","ok");return}
  if(!confirm("حذف "+ids.length+" إنذار معالج نهائيًا؟"))return;
  try{
    const b=writeBatch(db);
    ids.forEach(id=>b.delete(doc(db,"fraudAlerts",id)));
    await b.commit();
    fraudAlerts=fraudAlerts.filter(a=>!a.resolved);
    updateFraudBadge();renderFraudAlerts();
    show("تم حذف "+ids.length+" إنذار ✅","ok");
  }catch(e){alert("تعذر الحذف: "+(e.message||"خطأ غير معروف"))}
};
window.fraudOpenOrder=async function(orderId){
  try{if(!ordersLoaded)await window.bazarLoadOrders();}catch(e){}
  if(!(window.adminOrders||[]).some(x=>x.id===orderId)){show("لم يُعثر على الطلب (ربما حُذف)","err");return}
  window.openOrderDetail(orderId);
};
window.fraudBlock=async function(kind,alertId){
  const a=fraudAlerts.find(x=>x.id===alertId);
  if(!a)return;
  await ensureBlocksLoaded();
  const reason="سلوك مشبوه (إنذار النظام)"+(a.message?" — "+a.message:"");
  try{
    if(kind==="phone"){
      const p=normalizePhone(a.phone);
      if(!p)return;
      if(phoneBlockedNow(p)){show("هذا الرقم محظور مسبقًا","ok");renderFraudAlerts();return}
      const res=await bkDialog({title:"حظر رقم هاتف",targets:[p],reason,okText:"🚫 حظر الرقم"});
      if(!res)return;
      await bkApply("phone",p,{phone:p},res,false);
    }else{
      const n=alertIpNorm(a.ip);
      if(!n)return;
      if(blockedIpKeys.has(n.key)){show("هذا العنوان محظور مسبقًا","ok");renderFraudAlerts();return}
      const res=await bkDialog({title:"حظر عنوان IP",targets:[n.display],warn:ipRiskNote(n),reason,okText:"🚫 حظر الـ IP"});
      if(!res)return;
      await saveBlockedIp(n,{customerPhone:a.phone||"",country:a.country||""},res);
    }
    show("تم الحظر ✅","ok");
    renderFraudAlerts();
  }catch(e){alert("تعذر الحظر: "+(e.message||"خطأ غير معروف"))}
};

// ===== الطلبات غير المكتملة =====
// يكتبها الـ Worker (مسار /abandoned-order) في collection "abandonedOrders"؛ الأدمن يقرأها ويغيّر حالتها (new/done) ويحذفها.
let abandonedList=[];
let abandonedLoaded=false;
function abandonedCompleted(a){
  const t=tsMs(a.createdAt)-5*60*1000;
  return(window.adminOrders||[]).some(o=>o&&o.customerPhone===a.customerPhone&&(!a.productId||!o.productId||o.productId===a.productId)&&tsMs(o.createdAt)>=t);
}
function updateAbandonedBadge(){}
window.bazarLoadAbandoned=async function(){
  try{
    const snap=await getDocs(query(collection(db,"abandonedOrders"),orderBy("createdAt","desc"),limit(300)));
    abandonedList=snap.docs.map(d=>({id:d.id,...(d.data()||{})}));
    abandonedLoaded=true;
    if(ordersLoaded)renderOrders();
  }catch(e){
    console.error("abandonedOrders load",e);
    try{ toast("تعذر تحميل الطلبات غير المكتملة: "+((e&&e.code)||(e&&e.message)||"خطأ")+((e&&e.code==="permission-denied")?" — تحقق من نشر قواعد Firestore (abandonedOrders)":((e&&e.code==="failed-precondition")?" — يلزم إنشاء فهرس (Index) لحقل createdAt":"")),"err"); }catch(_e){}
  }
};
// تحويل طلبية غير مكتملة إلى طلبية عادية بالحالة المختارة (بعد التواصل مع الزبون)
window.abandonedSetStatus=async function(id,status){
  if(!status)return;
  const a=abandonedList.find(x=>x.id===id);
  if(!a)return;
  if(!confirm(`تحويل هذه الطلبية إلى طلبية عادية بحالة "${status}"؟`)){renderAbandonedDetail({...a,__abandoned:true});return;}
  try{
    const qty=Number(a.quantity||1)||1, total=Number(a.total)||0;
    const data={
      customerName:a.customerName||"",customerPhone:a.customerPhone||"",wilaya:a.wilaya||"",address:a.address||"",
      product:a.product||"",productId:a.productId||"",quantity:qty,price:total>0?Math.round(total/qty):0,shipping:0,total,
      ...(a.variant?{variant:a.variant}:{}),
      status,createdAt:a.createdAt||serverTimestamp(),updatedAt:serverTimestamp(),
      notes:"طلبية كانت غير مكتملة — تم التواصل مع الزبون وتحويلها يدويًا.",source:"abandoned"
    };
    Object.assign(data,bazarReviewTokenFields(data,status));
    const ref=await addDoc(collection(db,"orders"),data);
    await deleteDoc(doc(db,"abandonedOrders",id));
    abandonedList=abandonedList.filter(x=>x.id!==id);
    toast("تم تحويلها إلى طلبية عادية ✅","ok");
    await window.bazarLoadOrders(true);
    window.openOrderDetail(ref.id);
  }catch(e){console.error(e);toast("تعذر التحويل: "+(e.message||"خطأ غير معروف"),"err");renderAbandonedDetail({...a,__abandoned:true});}
};
window.abandonedAct=async function(action,id){
  const a=abandonedList.find(x=>x.id===id);
  if(!a)return;
  const ref=doc(db,"abandonedOrders",id);
  try{
    if(action==="delete"){
      if(!confirm("حذف هذا الطلب غير المكتمل؟"))return;
      await deleteDoc(ref);
      abandonedList=abandonedList.filter(x=>x.id!==id);
      renderOrders();
      if(window.__detailOrderId===id){window.backToOrders();}
    }else{
      const status=action==="done"?"done":"new";
      await updateDoc(ref,{status});
      a.status=status;
      renderOrders();
      if(window.__detailOrderId===id)renderAbandonedDetail({...a,__abandoned:true});
    }
  }catch(e){alert("تعذر تنفيذ العملية: "+(e.message||"خطأ غير معروف"));}
};

// ===== علامة الخطر على الطلبات (الحقول riskLevel / riskFlags يضيفها الـ Worker عند وجود إشارة) =====
function riskBadgeHtml(o){
  const lv=o&&o.riskLevel;
  if(!FRAUD_SEV[lv])return"";
  const flags=Array.isArray(o.riskFlags)?o.riskFlags.map(c=>FRAUD_FLAG_AR[c]||c).join(" — "):"";
  return`<span class="risk-badge risk-${lv}" title="${esc(flags)}">⚠ ${FRAUD_SEV[lv]}</span>`;
}
function orderFieldCount(field,value){
  if(!value)return 0;
  return(window.adminOrders||[]).filter(x=>x&&x[field]===value).length;
}
function riskDetailRows(o){
  const rows=[];
  if(FRAUD_SEV[o.riskLevel]){
    rows.push(`<div class="order-detail-row"><span>درجة الخطر</span><span>${riskBadgeHtml(o)}</span></div>`);
    if(Array.isArray(o.riskFlags)&&o.riskFlags.length){
      rows.push(`<div class="order-detail-row"><span>أسباب الإنذار</span><span style="font-weight:600;line-height:1.8;text-align:right">${o.riskFlags.map(c=>esc(FRAUD_FLAG_AR[c]||c)).join("<br>")}</span></div>`);
    }
  }
  const ph=normalizePhone(o.customerPhone||o.phone||"");
  const cP=ph?(window.adminOrders||[]).filter(x=>normalizePhone(x.customerPhone||x.phone||"")===ph).length:0;
  const cD=orderFieldCount("deviceId",o.deviceId);
  const cA=orderFieldCount("addrKey",o.addrKey);
  if(cP>1)rows.push(`<div class="order-detail-row"><span>طلبات من نفس الهاتف</span><span style="color:#c62828">${cP}</span></div>`);
  if(cD>1)rows.push(`<div class="order-detail-row"><span>طلبات من نفس الجهاز</span><span style="color:#c62828">${cD}</span></div>`);
  if(cA>1)rows.push(`<div class="order-detail-row"><span>طلبات لنفس العنوان</span><span style="color:#c62828">${cA}</span></div>`);
  return rows.join("");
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
// productSlug: الصيغة القديمة (من الاسم العربي) — لم تعد تُستعمل في الروابط الجديدة.
function productSlug(name){
  return String(name||"product").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-+|-+$/g,"")||"product";
}
function getProductStoreUrl(p){
  const slug=productSlugOf(p);
  return new URL("product/"+encodeURIComponent(slug)+"/",window.location.origin+window.location.pathname.replace(/[^/]*$/,"")).href;
}
window.openProductStore=function(id){
  const p=products.find(x=>x.id===id);
  if(!p)return;
  const url=getProductStoreUrl(p);
  window.open(url,"_blank","noopener");
};
window.copyProductLink=async function(id){
  const p=products.find(x=>x.id===id);
  if(!p)return;
  const url=getProductStoreUrl(p);
  try{
    await navigator.clipboard.writeText(url);
    show("تم نسخ رابط المنتج ✅","ok");
  }catch(e){
    const ta=document.createElement("textarea");ta.value=url;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();
    show("تم نسخ رابط المنتج ✅","ok");
  }
};

// تجهيز بيانات المنتج لإعلان Marketplace مع إبقاء النشر النهائي يدويًا داخل Facebook.
const BD_MP_USERSCRIPT="// ==UserScript==\n// @name         Bazar Dzair - تعبئة Marketplace\n// @namespace    bazar-dzair\n// @version      4.1\n// @description  يملأ الفئة والحالة والعلامة والعنوان والسعر (0) والموقع والوصف في Marketplace. الباقي يدويًا.\n// @match        https://*.facebook.com/*\n// @match        https://bazar-dzair.github.io/*\n// @run-at       document-start\n// @grant        GM_getValue\n// @grant        GM_setValue\n// @grant        GM_deleteValue\n// @grant        unsafeWindow\n// @updateURL    https://bazar-dzair.github.io/bazar-marketplace-fill.user.js\n// @downloadURL  https://bazar-dzair.github.io/bazar-marketplace-fill.user.js\n// ==/UserScript==\n(function () {\n  \"use strict\";\n  var VER = \"4.1\", KEY = \"bdmp4_data\";\n\n  /* ===== القيم الثابتة (عدّلها هنا فقط عند الحاجة) ===== */\n  var CFG = {\n    category: \"أدوات\",\n    condition: \"جديد\",\n    price: \"0\",\n    location: \"باب الزوار\",\n    locationAliases: [\"باب الزوار\", \"باب زوار\", \"باب الزوّار\", \"bab ezzouar\", \"bab ezouar\", \"bab-ezzouar\"],\n    locationSearchAlt: \"Bab Ezzouar\",\n    brandFallback: \"Bazar Dzair\"\n  };\n\n  var W = (typeof unsafeWindow !== \"undefined\" && unsafeWindow) || window;\n\n  /* ===== تخزين البيانات: GM (مشترك بين كل النطاقات) + localStorage احتياطًا ===== */\n  var hasGM = typeof GM_getValue === \"function\" && typeof GM_setValue === \"function\";\n  function store(d) {\n    var s = JSON.stringify({ t: Date.now(), d: d });\n    if (hasGM) { try { GM_setValue(KEY, s); } catch (e) {} }\n    try { localStorage.setItem(KEY, s); } catch (e) {}\n  }\n  function wipe() {\n    if (hasGM && typeof GM_deleteValue === \"function\") { try { GM_deleteValue(KEY); } catch (e) {} }\n    try { localStorage.removeItem(KEY); } catch (e) {}\n  }\n  function read() {\n    var raw = null;\n    if (hasGM) { try { raw = GM_getValue(KEY, null); } catch (e) {} }\n    if (!raw) { try { raw = localStorage.getItem(KEY); } catch (e) {} }\n    if (!raw || typeof raw !== \"string\") return null;\n    try {\n      var o = JSON.parse(raw);\n      if (!o || !o.d || Date.now() - o.t > 15 * 60 * 1000) { wipe(); return null; }\n      return o;\n    } catch (e) { return null; }\n  }\n  // يقبل JSON مباشرة أو نصًا يبدأ بـ BDMP: (نسخ الحافظة من اللوحة)\n  function ingest(text) {\n    try {\n      var s = String(text || \"\").trim().replace(/^BDMP:/i, \"\");\n      if (!s) return false;\n      var o = JSON.parse(s);\n      if (!o || typeof o !== \"object\" || (!o.title && !o.description)) return false;\n      store(o);\n      return true;\n    } catch (e) { return false; }\n  }\n\n  /* ===== على لوحة التحكم: علامة التثبيت + استلام البيانات ===== */\n  if (location.hostname.indexOf(\"facebook.com\") === -1) {\n    var de = document.documentElement;\n    var lastRaw = \"\";\n    var mark = function () {\n      try { document.documentElement.setAttribute(\"data-bdmp\", VER); return true; } catch (e) { return false; }\n    };\n    if (!mark()) document.addEventListener(\"DOMContentLoaded\", mark);\n    // تستلم اللوحة البيانات بثلاث طرق متزامنة؛ الأولى تعمل فورًا قبل فتح فيسبوك\n    var take = function (raw) {\n      try {\n        if (typeof raw !== \"string\" || !raw || raw === lastRaw) return;\n        var o = JSON.parse(raw);\n        if (!o || typeof o !== \"object\") return;\n        lastRaw = raw;\n        store(o);\n        document.documentElement.setAttribute(\"data-bdmp-ack\", String(Date.now()));\n      } catch (e) {}\n    };\n    var pull = function () {\n      try { take(document.documentElement.getAttribute(\"data-bdmp-payload\")); } catch (e) {}\n    };\n    document.addEventListener(\"bdmp-data\", function (e) { try { take(e && e.detail); } catch (x) {} }, true);\n    window.addEventListener(\"message\", function (e) {\n      try {\n        if (e.origin !== location.origin || !e.data) return;\n        take(typeof e.data.bdmp3 === \"string\" ? e.data.bdmp3 : (typeof e.data.bdmp4 === \"string\" ? e.data.bdmp4 : \"\"));\n      } catch (x) {}\n    });\n    try { new MutationObserver(pull).observe(de, { attributes: true, attributeFilter: [\"data-bdmp-payload\"] }); } catch (e) {}\n    setInterval(pull, 500);\n    return;\n  }\n\n  /* ===== على Facebook: الاستلام الاحتياطي من رابط الصفحة ===== */\n  try {\n    var m = (location.hash + \"&\" + location.search).match(/bdmp[234]=([^&]+)/);\n    if (m) {\n      var json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));\n      store(JSON.parse(json));\n      history.replaceState(null, \"\", location.pathname + (location.search || \"\").replace(/[?&]bdmp[234]=[^&]*/g, \"\"));\n    }\n  } catch (e) {}\n\n  /* ===== أدوات ===== */\n  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }\n  function visible(e) {\n    if (!e || e.disabled) return false;\n    var r = e.getBoundingClientRect();\n    return r.width > 0 && r.height > 0;\n  }\n  function digits(s) { return String(s || \"\").replace(/[^\\d]/g, \"\"); }\n  // تطبيع النص (عربي/لاتيني) للمقارنة\n  function nz(s) {\n    return String(s || \"\").toLowerCase()\n      .replace(/[ً-ٰٟـ]/g, \"\")\n      .replace(/[أإآ]/g, \"ا\").replace(/ى/g, \"ي\")\n      .replace(/\\s+/g, \" \").trim();\n  }\n  function ev(name, extra) {\n    try {\n      var C = name === \"input\" && W.InputEvent ? W.InputEvent : W.Event;\n      return new C(name, extra);\n    } catch (e) { return new Event(name, { bubbles: true }); }\n  }\n  function fire(el, names) {\n    names.forEach(function (n) { el.dispatchEvent(ev(n, { bubbles: true })); });\n  }\n  // يضبط القيمة بالطريقة التي يلتقطها React\n  function setNative(el, v) {\n    var P = el.tagName === \"TEXTAREA\" ? W.HTMLTextAreaElement : el.tagName === \"SELECT\" ? W.HTMLSelectElement : W.HTMLInputElement;\n    var d = Object.getOwnPropertyDescriptor(P.prototype, \"value\");\n    try { el.focus({ preventScroll: true }); } catch (e) {}\n    if (d && d.set) d.set.call(el, v); else el.value = v;\n    fire(el, [\"input\", \"change\"]);\n  }\n  function tap(el) {\n    try {\n      [\"pointerdown\", \"mousedown\", \"pointerup\", \"mouseup\"].forEach(function (n) {\n        try { el.dispatchEvent(new W.MouseEvent(n, { bubbles: true, cancelable: true, view: W })); } catch (e) {}\n      });\n      el.click();\n    } catch (e) {}\n  }\n\n  // نص العنوان الظاهر للحقل (بدون خيارات القوائم)\n  function ownText(node) {\n    var c = node.cloneNode(true);\n    qa(\"select,option,textarea,script,style,input\", c).forEach(function (x) { x.remove(); });\n    return (c.textContent || \"\").replace(/\\s+/g, \" \").trim();\n  }\n  function labelOf(e) {\n    var t = (e.getAttribute(\"aria-label\") || \"\") + \" \" + (e.getAttribute(\"placeholder\") || \"\");\n    var lab = e.closest(\"label\");\n    if (lab) t += \" \" + ownText(lab);\n    if (e.id) { var f = document.querySelector('label[for=\"' + e.id + '\"]'); if (f) t += \" \" + ownText(f); }\n    var p = e.parentElement;\n    for (var i = 0; i < 4 && p; i++, p = p.parentElement) {\n      var tx = ownText(p);\n      if (tx && tx.length < 70) { t += \" \" + tx; break; }\n    }\n    return nz(t);\n  }\n  var RE = {\n    title: /ماذا تبيع|العنوان|\\btitle\\b|titre|what are you selling|quoi vendez/,\n    price: /السعر|\\bprice\\b|prix|\\(da\\)/,\n    brand: /العلامه التجاريه|العلامة التجارية|العلامه|\\bbrand\\b|marque/,\n    description: /الوصف|description/,\n    location: /الموقع|\\blocation\\b|emplacement|localisation/,\n    category: /الفئه|الفئة|\\bcategory\\b|categorie|catégorie/,\n    condition: /الحاله|الحالة|\\bcondition\\b|\\betat\\b|état/\n  };\n  function isTextInput(e) {\n    return e.tagName === \"TEXTAREA\" || (e.tagName === \"INPUT\" && [\"text\", \"number\", \"tel\", \"search\", \"\"].indexOf(e.type || \"\") !== -1);\n  }\n  // يجد الحقل النصي الذي عنوانه يطابق النوع (ويستثني ما استُخدم لأنواع أخرى)\n  function findText(kind, tag, allowReadonly) {\n    var list = qa(\"input,textarea\").filter(function (e) {\n      return visible(e) && isTextInput(e) && (allowReadonly || !e.readOnly) && (!tag || e.tagName === tag);\n    });\n    return list.filter(function (e) { return RE[kind].test(labelOf(e)); })[0] || null;\n  }\n  function findSelect(kind) {\n    return qa(\"select\").filter(function (e) { return visible(e) && RE[kind].test(labelOf(e)); })[0] || null;\n  }\n  // عنوان صارم للقوائم المخصصة: لا يصعد لعناصر الأب الكبيرة حتى لا نخلط بين الحقول\n  var EXCL = /التوفر|availab|disponib|الشحن|shipping|livraison|اخفاء|hide|التعليق|comment|الاصدقاء|friends/;\n  function strictLabel(e) {\n    var t = e.getAttribute(\"aria-label\") || \"\";\n    var ids = e.getAttribute(\"aria-labelledby\");\n    if (ids) ids.split(/\\s+/).forEach(function (i) { var n = document.getElementById(i); if (n) t += \" \" + ownText(n); });\n    var lab = e.closest(\"label\");\n    if (lab) t += \" \" + ownText(lab).slice(0, 60);\n    var p = e, hops = 0;\n    while (p && hops < 3) {\n      var sib = p.previousElementSibling;\n      if (sib) { var tx = ownText(sib); if (tx && tx.length < 40) { t += \" \" + tx; break; } }\n      p = p.parentElement; hops++;\n    }\n    return nz(t);\n  }\n  function findCombo(kind) {\n    return qa('[role=\"combobox\"],[aria-haspopup=\"listbox\"],[aria-haspopup=\"true\"]').filter(function (e) {\n      if (!visible(e) || e.tagName === \"INPUT\") return false;\n      var l = strictLabel(e);\n      return RE[kind].test(l) && !EXCL.test(l);\n    })[0] || null;\n  }\n  // هل توجد نافذة/قائمة منبثقة مفتوحة لا نملكها (مثل التوفّر أو إضافة صور)؟\n  function foreignDialog() {\n    return qa('[role=\"dialog\"],[role=\"listbox\"],[aria-modal=\"true\"]').some(function (d) {\n      return visible(d) && !(bar && bar.contains(d));\n    });\n  }\n  // نقرة محدودة: لا أكثر من مرتين لكل حقل، وليس أثناء وجود نافذة أخرى\n  function safeTap(key, el) {\n    st.tapN = st.tapN || {};\n    if ((st.tapN[key] || 0) >= 2) return false;\n    if (Date.now() - (st[\"tapT_\" + key] || 0) < 2500) return false;\n    if (foreignDialog()) return false;\n    st.tapN[key] = (st.tapN[key] || 0) + 1;\n    st[\"tapT_\" + key] = Date.now();\n    tap(el);\n    return true;\n  }\n\n  /* ===== مطابقة الخيارات ===== */\n  function isTarget(kind, text) {\n    var t = nz(text);\n    if (kind === \"category\") return t === \"ادوات\" || t === \"tools\" || t === \"outils\";\n    if (kind === \"condition\") return t === \"جديد\" || t === \"new\" || t === \"neuf\";\n    return false;\n  }\n  function hasLoc(text) {\n    var t = nz(text);\n    return CFG.locationAliases.some(function (a) { return t.indexOf(nz(a)) !== -1; });\n  }\n  function visibleOptions() {\n    return qa('[role=\"option\"],[role=\"listbox\"] li,[role=\"menuitem\"],[role=\"menuitemradio\"]').filter(visible);\n  }\n\n  /* ===== الواجهة ===== */\n  var bar = null, barMsg = null, hideT = null, dismissed = false;\n  function ui() {\n    if (bar && document.documentElement.contains(bar)) return bar;\n    bar = document.createElement(\"div\");\n    bar.id = \"bdmp-banner\";\n    bar.style.cssText = \"position:fixed;z-index:2147483647;top:8px;left:50%;transform:translateX(-50%);width:92%;max-width:420px;background:#182536;color:#fff;padding:10px 12px;opacity:.97;border-radius:14px;font:14px/1.6 sans-serif;direction:rtl;box-shadow:0 8px 28px rgba(0,0,0,.35);pointer-events:auto\";\n    barMsg = document.createElement(\"div\");\n    barMsg.style.cssText = \"padding-left:26px\";\n    var x = document.createElement(\"button\");\n    x.textContent = \"✕\";\n    x.setAttribute(\"aria-label\", \"إغلاق\");\n    x.style.cssText = \"position:absolute;left:8px;top:6px;background:none;border:0;color:#fff;font-size:16px;padding:4px 8px\";\n    x.onclick = function () { dismissed = true; bar.remove(); wipe(); };\n    bar.appendChild(x); bar.appendChild(barMsg);\n    (document.body || document.documentElement).appendChild(bar);\n    return bar;\n  }\n  function say(text, hideMs) {\n    if (dismissed) return;\n    clearTimeout(hideT); ui(); barMsg.textContent = text;\n    if (hideMs) hideT = setTimeout(function () { if (bar && bar.parentNode) bar.remove(); }, hideMs);\n  }\n  // صندوق اللصق اليدوي: يعمل حتى لو تعذّر نقل البيانات تلقائيًا (مثل فتح اللوحة من التطبيق)\n  var pasteWrap = null;\n  function showPaste() {\n    ui();\n    if (pasteWrap && pasteWrap.parentNode) return;\n    pasteWrap = document.createElement(\"div\");\n    pasteWrap.style.cssText = \"margin-top:8px\";\n    var ta = document.createElement(\"textarea\");\n    ta.setAttribute(\"placeholder\", \"الصق هنا بيانات المنتج (تُنسخ تلقائيًا عند الضغط على «نشر»)\");\n    ta.style.cssText = \"width:100%;box-sizing:border-box;height:56px;border-radius:8px;border:0;padding:6px;font:13px sans-serif;direction:ltr;color:#000;background:#fff\";\n    var go = document.createElement(\"button\");\n    go.textContent = \"📋 لصق من الحافظة وتعبئة\";\n    go.style.cssText = \"margin-top:6px;width:100%;padding:8px;border:0;border-radius:8px;background:#1877f2;color:#fff;font:bold 14px sans-serif\";\n    var done = function () {\n      if (ingest(ta.value)) {\n        if (pasteWrap && pasteWrap.parentNode) pasteWrap.remove();\n        if (st) { st.noDataShown = false; st.start = Date.now(); st.dataT = 0; }\n        say(\"تم استلام البيانات، جارٍ التعبئة…\");\n      } else if (ta.value.trim()) {\n        say(\"النص الملصوق غير صالح. ارجع للوحة التحكم واضغط «نشر» أو «نسخ للماركيت» ثم الصق مجددًا.\");\n      }\n    };\n    ta.addEventListener(\"input\", done);\n    ta.addEventListener(\"paste\", function () { setTimeout(done, 50); });\n    go.onclick = function () {\n      try {\n        navigator.clipboard.readText().then(function (t) { ta.value = t || \"\"; done(); }, function () { ta.focus(); });\n      } catch (e) { ta.focus(); }\n    };\n    pasteWrap.appendChild(ta); pasteWrap.appendChild(go);\n    bar.appendChild(pasteWrap);\n  }\n\n  /* ===== التعبئة ===== */\n  var LABELS = {\n    category: \"الفئة\", condition: \"الحالة\", brand: \"العلامة التجارية\", title: \"العنوان\",\n    price: \"السعر\", location: \"الموقع\", description: \"الوصف\"\n  };\n  var ORDER = [\"category\", \"condition\", \"brand\", \"title\", \"price\", \"location\", \"description\"];\n  var st = null; // حالة الزيارة الحالية لصفحة إنشاء الإعلان\n\n  function newState() {\n    return { start: Date.now(), done: {}, tries: {}, finished: false, noDataShown: false, dataT: 0, locTapAt: 0, locAltUsed: false, locTypedAt: 0 };\n  }\n\n  // حقول نصية بسيطة: عنوان/علامة/سعر/وصف\n  function fillText(kind, want) {\n    var el = findText(kind, kind === \"description\" ? \"TEXTAREA\" : null);\n    if (!el && kind === \"description\") {\n      // احتياط: أول textarea ظاهر\n      el = qa(\"textarea\").filter(function (e) { return visible(e) && !e.readOnly; })[0] || null;\n    }\n    if (!el) return;\n    var cur = kind === \"price\" ? digits(el.value) : el.value.replace(/\\s+/g, \" \").trim();\n    var w = kind === \"price\" ? digits(want) : String(want).replace(/\\s+/g, \" \").trim();\n    if (cur === w) { st.done[kind] = true; return; }\n    if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.done[kind] = false; st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }\n    setNative(el, String(want));\n  }\n\n  // قوائم (select أصلي أو قائمة مخصصة)\n  function fillChoice(kind) {\n    var sel = findSelect(kind);\n    if (sel) {\n      var opts = Array.prototype.slice.call(sel.options);\n      var cur = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;\n      if (cur && isTarget(kind, cur.textContent)) { st.done[kind] = true; return; }\n      var hit = opts.filter(function (o) { return isTarget(kind, o.textContent); })[0];\n      if (!hit) return; // الخيارات لم تُحمَّل بعد\n      if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }\n      setNative(sel, hit.value);\n      return;\n    }\n    var combo = findCombo(kind);\n    if (combo) {\n      if (isTarget(kind, combo.textContent)) { st.done[kind] = true; return; }\n      var o = visibleOptions().filter(function (x) { return isTarget(kind, x.textContent); })[0];\n      if (o) {\n        if ((st.tries[kind] = (st.tries[kind] || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp[kind] = true; return; }\n        tap(o);\n        return;\n      }\n      safeTap(\"c_\" + kind, combo);\n      return;\n    }\n    // حقل نصي يشبه القائمة (للقراءة فقط)، الفئة/الحالة تُعرض كقيمة جاهزة\n    var ro = findText(kind, null, true);\n    if (ro && isTarget(kind, ro.value)) st.done[kind] = true;\n  }\n\n  // الموقع: حقل اقتراحات\n  function fillLocation() {\n    var el = findText(\"location\", null, true);\n    var combo = el ? null : findCombo(\"location\");\n    var ctl = el || combo;\n    if (!ctl) return;\n    var curTxt = el ? el.value : combo.textContent;\n    if (hasLoc(curTxt)) { st.done.location = true; return; }\n\n    // 1) اضغط على اقتراح مطابق إن ظهر\n    var o = visibleOptions().filter(function (x) { return hasLoc(x.textContent); })[0];\n    if (o) {\n      if ((st.tries.locClick = (st.tries.locClick || 0) + 1) > 6) { st.gaveUp = st.gaveUp || {}; st.gaveUp.location = true; return; }\n      tap(o);\n      return;\n    }\n    // 2) اكتب اسم المكان في حقل البحث\n    var box = null;\n    if (el && !el.readOnly) box = el;\n    else {\n      box = qa('[role=\"dialog\"] input,[role=\"search\"] input,input[type=\"search\"]').filter(function (x) {\n        return visible(x) && !x.readOnly && x !== el;\n      })[0] || null;\n      if (!box) safeTap(\"loc\", ctl);\n    }\n    if (!box) return;\n    var want = st.locAltUsed ? CFG.locationSearchAlt : CFG.location;\n    if (nz(box.value) !== nz(want)) {\n      if ((st.tries.locType = (st.tries.locType || 0) + 1) > 8) { st.gaveUp = st.gaveUp || {}; st.gaveUp.location = true; return; }\n      st.locTypedAt = Date.now();\n      setNative(box, want);\n    } else if (!st.locAltUsed && Date.now() - st.locTypedAt > 6000) {\n      st.locAltUsed = true; // لم تظهر اقتراحات بالعربية: جرّب الاسم اللاتيني مرة واحدة\n    }\n  }\n\n  function summarize(timeout) {\n    var ok = [], bad = [];\n    ORDER.forEach(function (k) { (st.done[k] ? ok : bad).push(LABELS[k]); });\n    if (!bad.length) {\n      say(\"تمت تعبئة: \" + ok.join(\"، \") + \" ✅ اختر الباقي يدويًا (الصور...) ثم انشر.\", 14000);\n    } else {\n      say(\"تمت تعبئة: \" + (ok.join(\"، \") || \"—\") + \". تعذّرت: \" + bad.join(\"، \") + \" — أكملها يدويًا.\", 20000);\n    }\n    st.finished = true;\n    wipe();\n  }\n\n  // أي لمسة حقيقية من المستخدم بعد بدء التعبئة توقف السكربت فورًا حتى لا يعرقل رفع الصور\n  var userTook = false;\n  [\"touchstart\", \"pointerdown\", \"keydown\"].forEach(function (n) {\n    document.addEventListener(n, function (e) {\n      if (e && e.isTrusted && st && st.dataT && Date.now() - st.dataT > 1500) userTook = true;\n    }, true);\n  });\n  var lastStamp = 0;\n\n  function tick() {\n    var onForm = /\\/marketplace\\/(create|selling|you)/.test(location.pathname);\n    if (!onForm) return;\n    var o = read();\n    // بيانات جديدة بعد انتهاء عملية سابقة = عملية جديدة\n    if (o && st && st.finished && o.t !== lastStamp) { st = null; userTook = false; }\n    if (!st) st = newState();\n    if (st.finished) return;\n    var age = Date.now() - st.start;\n    if (age > 100000) { st.finished = true; wipe(); return; }\n\n    if (!o) {\n      if (!st.noDataShown && age > 4000) {\n        st.noDataShown = true;\n        say(\"لم تصل بيانات المنتج تلقائيًا. الصقها هنا (تم نسخها عند الضغط على «نشر»)، أو ارجع للوحة التحكم واضغط «نشر» مجددًا.\");\n        showPaste();\n      }\n      return;\n    }\n    if (st.noDataShown) { st.noDataShown = false; if (pasteWrap && pasteWrap.parentNode) pasteWrap.remove(); say(\"تم استلام البيانات، جارٍ التعبئة…\"); }\n    var d = o.d;\n    if (!st.dataT) st.dataT = Date.now();\n    lastStamp = o.t;\n\n    if (userTook) { summarize(true); return; }\n\n    var since = Date.now() - st.dataT;\n    var brand = String(d.brand || \"\").trim() || CFG.brandFallback;\n    var jobs = {\n      category: function () { fillChoice(\"category\"); },\n      condition: function () { fillChoice(\"condition\"); },\n      brand: function () { fillText(\"brand\", brand); },\n      title: function () { fillText(\"title\", String(d.title || \"\")); },\n      price: function () { fillText(\"price\", digits(d.price) || CFG.price); },\n      location: function () { fillLocation(); },\n      description: function () { fillText(\"description\", String(d.description || \"\")); }\n    };\n    ORDER.forEach(function (k) {\n      if (st.done[k] || (st.gaveUp && st.gaveUp[k])) return;\n      try { jobs[k](); } catch (e) {}\n    });\n    // حقول قد لا توجد في هذه الصفحة: نتوقف عنها بعد 10 ثوانٍ، والموقع بعد 25\n    st.gaveUp = st.gaveUp || {};\n    if (since > 10000) [\"category\", \"condition\", \"brand\"].forEach(function (k) { if (!st.done[k]) st.gaveUp[k] = true; });\n    if (since > 25000 && !st.done.location) st.gaveUp.location = true;\n\n    var all = ORDER.every(function (k) { return st.done[k]; });\n    var settled = ORDER.every(function (k) { return st.done[k] || st.gaveUp[k]; });\n    if (all || settled || since > 40000) {\n      try { document.activeElement && document.activeElement.blur(); } catch (e) {}\n      summarize(!all);\n    }\n  }\n\n  setInterval(function () { try { tick(); } catch (e) {} }, 800);\n})();\n";
const BD_MP_BOOKMARKLET='javascript:(async()=>{try{const t=await navigator.clipboard.readText();if(t.indexOf("BDMP:")!==0){alert("انسخ المنتج أولاً من لوحة التحكم (زر نسخ للماركيت)");return;}const d=JSON.parse(t.slice(5));const set=(el,v)=>{const pr=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(pr,"value").set.call(el,v);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));};const find=(keys,tag)=>[...document.querySelectorAll(tag)].find(e=>{const l=((e.getAttribute("aria-label")||"")+" "+(e.closest("label")?e.closest("label").innerText:"")).toLowerCase();return keys.some(k=>l.includes(k));});const rows=[[["title","العنوان","titre"],"input",d.title],[["price","السعر","prix"],"input",d.price],[["description","الوصف"],"textarea",d.description]];let n=0;for(const r of rows){const e=find(r[0],r[1]);if(e){e.focus();set(e,r[2]);n++;}}alert(n===3?"تمت تعبئة الحقول ✅ أضف الصورة ثم انشر":"تمت تعبئة "+n+" من 3 حقول فقط، أكمل الباقي يدويًا");}catch(e){alert("تعذر التعبئة: "+e.message);}})();';
function bdMpBuild(p){
  const clean=v=>{const b=document.createElement("div");b.innerHTML=String(v||"");return (b.textContent||b.innerText||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();};
  const raw=(Array.isArray(p.images)&&p.images.length?p.images:[p.image||p.imageUrl||p.photo||""]).filter(Boolean).slice(0,10);
  const images=raw.map(u=>{try{let a=new URL(u,location.href).href;if(/^https:\/\/res\.cloudinary\.com\//i.test(a)&&/\/upload\/v\d+\//.test(a))a=a.replace("/upload/","/upload/f_jpg,q_auto,w_1600/");return a;}catch(e){return "";}}).filter(Boolean);
  const description=[clean(p.description||p.description_fr||""),"التوصيل متوفر إلى 58 ولاية.","الدفع عند الاستلام.","للمزيد من التفاصيل أو الطلب:",getProductStoreUrl(p)].filter(Boolean).join("\n\n");
  return {title:String(p.name||"منتج من Bazar Dzair").trim().slice(0,100),price:"0",brand:String(p.brand||p.marque||"").trim().slice(0,100),description,images};
}
window.bdMpOpen=function(d){
  const data={title:d.title||"",price:d.price||"0",brand:d.brand||"",description:d.description||"",_n:Date.now()};
  const json=JSON.stringify(data);
  const de=document.documentElement;
  // القناة 1 (متزامنة وقبل فتح فيسبوك): تسليم البيانات لسكربت Tampermonkey عبر حدث + خاصية + رسالة
  try{de.removeAttribute("data-bdmp-ack");de.setAttribute("data-bdmp-payload",json);}catch(e){}
  try{document.dispatchEvent(new CustomEvent("bdmp-data",{detail:json}));}catch(e){}
  try{window.postMessage({bdmp4:json},location.origin);}catch(e){}
  // القناة 2: نسخ البيانات للحافظة ليلصقها المستخدم في فيسبوك إن لزم (تعمل حتى بدون سكربت)
  const clip="BDMP:"+json;
  let copied=false;
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(clip).catch(()=>{});copied=true;}
  }catch(e){}
  if(!copied){
    try{const ta=document.createElement("textarea");ta.value=clip;ta.style.cssText="position:fixed;opacity:0;top:0;left:0";document.body.appendChild(ta);ta.focus();ta.select();document.execCommand("copy");ta.remove();}catch(e){}
  }
  // القناة 3: رابط الصفحة (احتياطي)
  const b64=btoa(unescape(encodeURIComponent(json)));
  window.open("https://www.facebook.com/marketplace/create/item/#bdmp4="+encodeURIComponent(b64),"_blank","noopener");
  // تحقق من أن السكربت استلم البيانات
  setTimeout(()=>{
    const ver=parseFloat(de.getAttribute("data-bdmp")||"0");
    if(ver>=4&&!de.getAttribute("data-bdmp-ack")){
      show("لم يؤكد السكربت استلام البيانات. الصقها من الحافظة في الصندوق الذي يظهر في فيسبوك","err");
    }
  },1500);
};
// لوحة مساعدة بدون أي إضافة: أزرار نسخ العنوان والسعر والوصف ثم فتح Marketplace
window.bdMpAssist=function(d){
  const old=document.getElementById("bdMpAssist");if(old)old.remove();
  const copy=async text=>{
    try{await navigator.clipboard.writeText(text);return true;}catch(e){}
    try{const ta=document.createElement("textarea");ta.value=text;ta.style.cssText="position:fixed;opacity:0;top:0;left:0";document.body.appendChild(ta);ta.focus();ta.select();const ok=document.execCommand("copy");ta.remove();return ok;}catch(e){return false;}
  };
  const box=document.createElement("div");
  box.id="bdMpAssist";
  box.setAttribute("dir","rtl");
  box.style.cssText="position:fixed;z-index:2147483000;left:0;right:0;bottom:0;background:#fff;color:#111;border-radius:18px 18px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.3);padding:14px 14px calc(14px + env(safe-area-inset-bottom,0px));font:15px/1.6 sans-serif;max-height:85vh;overflow:auto";
  const btn="border:0;border-radius:10px;padding:10px 14px;font:bold 14px sans-serif;cursor:pointer;";
  const rows=[["العنوان",d.title||""],["السعر","0"],["الوصف",d.description||""]];
  box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>تجهيز إعلان Marketplace</b><button type="button" data-x style="'+btn+'background:#eee">✕</button></div>'+
    '<p style="margin:0 0 10px;color:#555;font-size:13px">1) افتح Marketplace. 2) انسخ كل حقل من هنا والصقه في مكانه. 3) أضف الصور واختر الباقي ثم انشر.</p>'+
    '<button type="button" data-go style="'+btn+'background:#1877f2;color:#fff;width:100%;margin-bottom:12px">🚀 فتح Marketplace</button>'+
    '<button type="button" data-script style="'+btn+'background:#fff4e5;color:#a35a00;width:100%;margin-bottom:6px">⚡ تفعيل التعبئة التلقائية: نسخ كود السكربت</button>'+
    '<p style="margin:0 0 12px;color:#555;font-size:12px">مرة واحدة فقط: ثبّت إضافة Tampermonkey في Firefox (القائمة ⋮ ← الإضافات)، ثم سكربت جديد والصق الكود واحفظ. بعدها يُملأ كل شيء تلقائيًا بضغطة 📢.</p>'+
    rows.map((r,k)=>'<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><span>'+r[0]+'</span><button type="button" data-c="'+k+'" style="'+btn+'background:#e7f0ff;color:#1558c0">نسخ</button></div><div data-v="'+k+'" style="background:#f3f4f6;border-radius:8px;padding:8px;max-height:'+(k===2?'110px':'60px')+';overflow:auto;white-space:pre-wrap;word-break:break-word;font-size:13px"></div></div>').join("");
  rows.forEach((r,k)=>{box.querySelector('[data-v="'+k+'"]').textContent=r[1];});
  box.addEventListener("click",async e=>{
    if(e.target.closest("[data-x]")){box.remove();return;}
    if(e.target.closest("[data-script]")){const ok=await copy(BD_MP_USERSCRIPT);show(ok?"تم نسخ كود السكربت (الإصدار 4.1)":"تعذر النسخ",ok?"ok":"err");return;}
    if(e.target.closest("[data-go]")){window.open("https://www.facebook.com/marketplace/create/item/","_blank","noopener");return;}
    const c=e.target.closest("[data-c]");
    if(c){const ok=await copy(rows[+c.dataset.c][1]);c.textContent=ok?"✓ تم النسخ":"تعذر النسخ";setTimeout(()=>{c.textContent="نسخ";},1800);}
  });
  document.body.appendChild(box);
};
window.publishToMarketplace=function(id){
  const p=products.find(x=>x.id===id);
  if(!p){show("تعذر العثور على المنتج","err");return;}
  const mpVer=parseFloat(document.documentElement.getAttribute("data-bdmp")||"0");
  const data=bdMpBuild(p);
  if(mpVer<4){
    // لا يوجد سكربت تعبئة حديث: لوحة النسخ تعمل بدون أي إضافة
    window.bdMpAssist(data);
    return;
  }
  window.bdMpOpen(data);
};
// بطاقتان مربعتان 1:1 لنفس المنتج، وكل صورة تفتح صفحته
function bdFbSquareCards(p){
  const list=[...(Array.isArray(p.images)?p.images:[]),p.image].filter(Boolean);
  const pics=[list[0],list.find(x=>x!==list[0])||list[0]];
  return pics.map(src=>{
    let picture=new URL(src,location.href).href;
    if(/^https:\/\/res\.cloudinary\.com\//i.test(picture)&&/\/upload\/v\d+\//.test(picture))picture=picture.replace("/upload/","/upload/c_pad,b_auto,w_1080,h_1080,f_jpg,q_auto/");
    return {link:getProductStoreUrl(p),picture,name:"اطلبها الآن 🛒",description:"الدفع عند الاستلام"};
  });
}
// ===== نشر المنتج على صفحة Facebook بعد المراجعة =====
function bdFbAskPage(){
  return new Promise(done=>{
    const bg=document.createElement("div");
    bg.dir="rtl";
    bg.style.cssText="position:fixed;inset:0;z-index:100000;background:rgba(7,27,51,.6);display:flex;align-items:center;justify-content:center;padding:20px";
    const box=document.createElement("div");
    box.style.cssText="background:#fff;border-radius:18px;padding:18px;width:100%;max-width:340px;display:flex;flex-direction:column;gap:10px";
    const title=document.createElement("strong");
    title.textContent="وين تحب تنشر؟";
    title.style.cssText="text-align:center;font-size:18px;color:#071b33";
    box.appendChild(title);
    [["1","الصفحة الأولى","#1877f2"],["2","الصفحة الثانية","#ff6a00"],["3","الصفحتين مع بعض","#071b33"],["","إلغاء","#64748b"]].forEach(([value,label,color])=>{
      const b=document.createElement("button");
      b.type="button";b.textContent=label;
      b.style.cssText="border:0;border-radius:12px;padding:14px;font:inherit;font-weight:700;color:#fff;background:"+color;
      b.onclick=()=>{bg.remove();done(value);};
      box.appendChild(b);
    });
    bg.appendChild(box);
    document.body.appendChild(bg);
  });
}
async function bdFbSend(choice,payload){
  const pages=choice==="3"?["1","2"]:[choice==="2"?"2":"1"];
  const out=[];let ok=true;
  for(const n of pages){
    let msg;
    try{
      const r=await fetch(BAZAR_WORKER_BASE+"/facebook-publish"+(n==="2"?"-2":""),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const j=await r.json().catch(()=>({}));
      if(r.ok&&j.ok)msg="✅ تم النشر";
      else{ok=false;msg=j.uncertain?"⚠️ لم يصل رد، تحقق من الصفحة قبل الإعادة":"❌ "+(j.detail||j.error||"فشل النشر");}
    }catch(e){ok=false;msg="⚠️ انقطع الاتصال، تحقق من الصفحة قبل الإعادة";}
    out.push("الصفحة "+n+": "+msg);
  }
  return {ok,text:out.join(" | ")};
}
window.publishToFacebookPage=function(id){
  const p=products.find(x=>x.id===id);
  if(!p){show("تعذر العثور على المنتج","err");return;}
  if(p.published===false){show("المنتج غير متوفر في المتجر، فعّله أولاً","err");return;}
  let image=(Array.isArray(p.images)&&p.images[0])||p.image||"";
  if(!image){show("لا توجد صورة لهذا المنتج","err");return;}
  image=new URL(image,location.href).href;
  if(/^https:\/\/res\.cloudinary\.com\//i.test(image)&&/\/upload\/v\d+\//.test(image))image=image.replace("/upload/","/upload/f_jpg,q_auto,w_1600/");
  const text=["👇 اضغط على الصورة للطلب، الدفع عند الاستلام",String(p.name||"").trim()].filter(Boolean).join("\n\n");

  document.getElementById("bdFbModal")?.remove();
  const modal=document.createElement("div");
  modal.id="bdFbModal";
  modal.className="bd-marketplace-backdrop is-open";
  modal.innerHTML=`<section class="bd-marketplace-dialog" role="dialog" aria-modal="true">
    <h2>نشر على صفحة Facebook</h2>
    <img alt="" style="width:100%;max-height:260px;object-fit:contain;border-radius:10px">
    <label>نص المنشور (راجعه قبل النشر)<textarea rows="8"></textarea></label>
    <p data-status>${Number(p.stock||0)<=0?"⚠️ المخزون نفد.":""}</p>
    <label>الصفحة <select data-page><option value="1">الصفحة الأولى</option><option value="2">الصفحة الثانية</option><option value="3">الصفحتين</option></select></label>
    <div class="bd-marketplace-actions"><button type="button" data-cancel>إغلاق</button><button type="button" class="primary" data-send>نشر</button></div>
  </section>`;
  modal.querySelector("img").src=image;
  const box=modal.querySelector("textarea"),status=modal.querySelector("[data-status]"),send=modal.querySelector("[data-send]");
  box.value=text;
  modal.querySelector("[data-cancel]").onclick=()=>modal.remove();
  send.onclick=async()=>{
    const user=window.bazarAuth&&window.bazarAuth.currentUser;
    if(!user){status.textContent="انتهت الجلسة، سجّل الدخول من جديد";return;}
    send.disabled=true;status.textContent="⏳ جاري النشر...";
    let sent=false;
    try{
      const idToken=await user.getIdToken(true);
      sent=true;
      const res=await bdFbSend(modal.querySelector("[data-page]").value,{idToken,message:box.value,items:bdFbSquareCards(p)});
      status.textContent=res.text;
      if(res.ok){show("تم النشر ✅","ok");return;}
    }catch(e){
      status.textContent=sent?"⚠️ انقطع الاتصال. تحقق من الصفحة قبل إعادة المحاولة.":"❌ تعذر تجديد جلسة الدخول";
    }
    send.disabled=false;
  };
  document.body.appendChild(modal);
};
// ===== منشور كاروسيل: كل صورة تفتح صفحة منتجها =====
window.publishFacebookCarousel=async function(){
  const list=[...selectedProducts].map(id=>products.find(x=>x.id===id)).filter(Boolean);
  if(list.length<2||list.length>5){show("حدد من 2 إلى 5 منتجات","err");return;}
  const items=[];
  for(const p of list){
    let picture=(Array.isArray(p.images)&&p.images[0])||p.image||"";
    if(p.published===false||!picture){show("منتج غير متوفر أو بلا صورة: "+(p.name||""),"err");return;}
    picture=new URL(picture,location.href).href;
    if(/^https:\/\/res\.cloudinary\.com\//i.test(picture)&&/\/upload\/v\d+\//.test(picture))picture=picture.replace("/upload/","/upload/c_pad,b_white,w_1080,h_1080,f_jpg,q_auto/");
    items.push({link:getProductStoreUrl(p),picture,name:String(p.name||"").trim(),description:"الدفع عند الاستلام"});
  }
  const message=prompt(`نص منشور الكاروسيل (${items.length} منتجات):`,"🛒 اطلب الآن، الدفع عند الاستلام");
  if(!message||!message.trim())return;
  const user=window.bazarAuth&&window.bazarAuth.currentUser;
  if(!user){show("انتهت الجلسة، سجّل الدخول من جديد","err");return;}
  const choice=await bdFbAskPage();
  if(!choice)return;
  show("⏳ جاري النشر...","ok");
  try{
    const idToken=await user.getIdToken(true);
    const res=await bdFbSend(choice,{idToken,message,items});
    if(res.ok)show("تم نشر الكاروسيل ✅","ok");else alert(res.text);
  }catch(e){alert("⚠️ انقطع الاتصال. تحقق من الصفحة قبل إعادة المحاولة.");}
};
window.prepareMarketplaceListing=function(id,openSetup){
  const p=products.find(x=>x.id===id);
  if(!p){show("تعذر العثور على المنتج","err");return;}
  const image=(Array.isArray(p.images)&&p.images.length?p.images[0]:"")||p.image||p.imageUrl||p.photo||"";
  const productUrl=getProductStoreUrl(p);
  const cleanText=value=>{
    const box=document.createElement("div");
    box.innerHTML=String(value||"");
    return (box.textContent||box.innerText||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
  };
  const title=String(p.name||"منتج من Bazar Dzair").trim().slice(0,100);
  const price="0";
  const brand=String(p.brand||p.marque||"").trim().slice(0,100);
  const details=cleanText(p.description||p.description_fr||"");
  const description=[
    details,
    "التوصيل متوفر إلى 58 ولاية.",
    "الدفع عند الاستلام.",
    "للمزيد من التفاصيل أو الطلب:",
    productUrl
  ].filter(Boolean).join("\n\n");
  let modal=document.getElementById("bdMarketplaceModal");
  if(!modal){
    modal=document.createElement("div");
    modal.id="bdMarketplaceModal";
    modal.className="bd-marketplace-backdrop";
    modal.innerHTML=`<section class="bd-marketplace-dialog" role="dialog" aria-modal="true" aria-labelledby="bdMarketplaceHeading">
      <button type="button" class="bd-marketplace-close" aria-label="إغلاق">×</button>
      <h2 id="bdMarketplaceHeading">تجهيز إعلان Facebook Marketplace</h2>
      <p class="bd-marketplace-note">راجع المعلومات ثم اضغط «فتح Marketplace مع تعبئة تلقائية». تُملأ تلقائيًا: الفئة (أدوات) والحالة (جديد) والعلامة والعنوان والسعر (0) والموقع (باب الزوار) والوصف. أضف الصور واختر الباقي يدويًا ثم انشر بنفسك.</p>
      <label>عنوان الإعلان<input id="bdMarketplaceTitle" maxlength="100"></label>
      <label>العلامة التجارية<input id="bdMarketplaceBrand" maxlength="100" placeholder="Bazar Dzair"></label>
      <label>السعر بالدينار الجزائري<input id="bdMarketplacePrice" inputmode="numeric"></label>
      <label>الوصف<textarea id="bdMarketplaceDescription" rows="8"></textarea></label>
      <div class="bd-marketplace-actions">
        <button type="button" data-open="auto" class="bd-marketplace-facebook" style="grid-column:1/-1">🚀 فتح Marketplace مع تعبئة تلقائية</button>
        <button type="button" data-copy="mp" class="bd-marketplace-secondary" style="grid-column:1/-1">⚡ نسخ للماركيت</button>
        <button type="button" data-copy="all">نسخ العنوان والسعر والوصف</button>
        <button type="button" data-copy="title">نسخ العنوان</button>
        <button type="button" data-copy="description">نسخ الوصف</button>
        <button type="button" data-copy="price">نسخ السعر</button>
        <button type="button" data-open="facebook" class="bd-marketplace-secondary">فتح Marketplace (قد يفتح التطبيق)</button>
        <button type="button" data-open="image" class="bd-marketplace-secondary">فتح صورة المنتج</button>
        <button type="button" data-open="download" class="bd-marketplace-secondary">⬇️ تنزيل صور المنتج</button>
      </div>
      <details id="bdMpSetup" class="bd-marketplace-foot"><summary>إعداد التعبئة التلقائية (مرة واحدة فقط — الإصدار 4.1)</summary><p>1) ثبّت Firefox ثم إضافة Tampermonkey. 2) احذف من Tampermonkey كل سكربتات Bazar Dzair القديمة (تعبئة Marketplace وتحميل الصور)، ثم أنشئ سكربتًا واحدًا جديدًا، وامسح المحتوى الافتراضي، والصق الكود واحفظ. هذا السكربت الواحد يكفي.</p><button type="button" data-copy="userscript">نسخ كود السكربت (الإصدار 4.1)</button><hr><p>بديل: المفضلة (للتعبئة بعد «نسخ للماركيت»)</p><ol><li>اضغط «نسخ كود المفضلة».</li><li>في Chrome أضف أي صفحة إلى المفضلة وسمّها <b>ماركيت</b>.</li><li>عدّل المفضلة: امسح الرابط والصق الكود (إن حُذفت كلمة javascript: في أوله اكتبها بيدك).</li><li>في صفحة إنشاء الإعلان اكتب <b>ماركيت</b> في شريط العنوان واختر المفضلة من الاقتراحات.</li></ol><button type="button" data-copy="bookmarklet">نسخ كود المفضلة</button></details>
      <small class="bd-marketplace-foot">في Facebook أضف الصور واختر الباقي (التوفّر، الشحن...) ثم راجع الإعلان واضغط نشر بنفسك.</small>
    </section>`;
    document.body.appendChild(modal);
    modal.addEventListener("click",async event=>{
      if(event.target===modal||event.target.closest(".bd-marketplace-close")){modal.remove();return;}
      const copyBtn=event.target.closest("[data-copy]");
      const openBtn=event.target.closest("[data-open]");
      const getValues=()=>({
        title:document.getElementById("bdMarketplaceTitle").value.trim(),
        brand:document.getElementById("bdMarketplaceBrand").value.trim(),
        price:document.getElementById("bdMarketplacePrice").value.trim(),
        description:document.getElementById("bdMarketplaceDescription").value.trim()
      });
      if(copyBtn){
        const v=getValues();
        const text=copyBtn.dataset.copy==="mp"?"BDMP:"+JSON.stringify({title:v.title,price:v.price,brand:v.brand,description:v.description}):
          copyBtn.dataset.copy==="userscript"?BD_MP_USERSCRIPT:copyBtn.dataset.copy==="bookmarklet"?BD_MP_BOOKMARKLET:copyBtn.dataset.copy==="all"?`${v.title}\nالسعر: ${v.price} دج\n\n${v.description}`:
          copyBtn.dataset.copy==="title"?v.title:
          copyBtn.dataset.copy==="price"?v.price:v.description;
        try{await navigator.clipboard.writeText(text);show("تم نسخ البيانات","ok");}
        catch(e){const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();show("تم نسخ البيانات","ok");}
      }
      if(openBtn?.dataset.open==="download"){
        let list=[];try{list=JSON.parse(modal.dataset.images||"[]");}catch(e){}
        if(!list.length){show("لا توجد صور لهذا المنتج","err");return;}
        list.forEach((u,i)=>setTimeout(()=>{
          const a=document.createElement("a");
          a.href=u.replace("/upload/f_jpg,q_auto,w_1600/","/upload/f_jpg,q_auto,w_1600,fl_attachment/");
          a.download="bazar-"+(i+1)+".jpg";a.rel="noopener";
          document.body.appendChild(a);a.click();a.remove();
        },i*900));
        show("جارٍ تنزيل "+list.length+" صورة...","ok");
      }
      if(openBtn?.dataset.open==="auto"){window.bdMpOpen(getValues());}
      if(openBtn?.dataset.open==="facebook")window.open("https://www.facebook.com/marketplace/create/item/","_blank","noopener");
      if(openBtn?.dataset.open==="image"){
        const src=modal.dataset.image||"";
        if(src)window.open(src,"_blank","noopener");else show("لا توجد صورة لهذا المنتج","err");
      }
    });
  }
  const imgList=(Array.isArray(p.images)&&p.images.length?p.images:[image]).filter(Boolean).slice(0,10).map(u=>{
    try{
      let abs=new URL(u,location.href).href;
      if(/^https:\/\/res\.cloudinary\.com\//i.test(abs)&&/\/upload\/v\d+\//.test(abs))abs=abs.replace("/upload/","/upload/f_jpg,q_auto,w_1600/");
      return abs;
    }catch(e){return "";}
  }).filter(Boolean);
  modal.dataset.images=JSON.stringify(imgList);
  modal.dataset.image=image;
  document.getElementById("bdMarketplaceTitle").value=title;
  document.getElementById("bdMarketplaceBrand").value=brand;
  document.getElementById("bdMarketplacePrice").value=price;
  document.getElementById("bdMarketplaceDescription").value=description;
  const setup=document.getElementById("bdMpSetup");if(setup)setup.open=!!openSetup;
  modal.classList.add("is-open");
};

window.render=()=>{
  if(!listBox||!searchInput)return;
  updateAvailCounts();
  updateCategoryFilter();
  const filtered=getFilteredProducts();
  const totalPages=Math.max(1,Math.ceil(filtered.length/ITEMS_PER_PAGE));
  if(productsPage>totalPages)productsPage=totalPages;
  if(!filtered.length){
    listBox.innerHTML=`<div class="empty-card"><span class="empty-icon">📦</span><b>لا توجد منتجات</b><span>${searchInput.value.trim()?"لم نجد منتجًا مطابقًا لبحثك.":"أضف أول منتج ليظهر هنا."}</span><button class="orange-btn" type="button" onclick="showView('product',null,true)">＋ إضافة منتج</button></div>`;
    renderPagination("productsPagination",1,0,"productsPage");updateBulkUi("products");return;
  }
  const start=(productsPage-1)*ITEMS_PER_PAGE, pageRows=filtered.slice(start,start+ITEMS_PER_PAGE);
  const totalBadge=document.getElementById("productsTotalCount"); if(totalBadge)totalBadge.textContent=Number(filtered.length).toLocaleString("ar-DZ");
  listBox.innerHTML=pageRows.map(p=>{
    const img=Array.isArray(p.images)&&p.images.length?p.images[0]:p.image;
    const published=p.published!==false;
    const stock=Number(p.stock||0);
    const stockClass=stock<=0?"danger":stock<=5?"warning":"good";
    const stockText=stock<=0?"نفد المخزون":stock<=5?"منخفض":"متوفر";
    const sku=esc(p.sku||String(p.id||"").slice(0,9).toUpperCase());
    return `<article class="product-row">
      <div class="product-image-wrap">
        <label class="product-select-overlay" title="تحديد المنتج"><input type="checkbox" ${selectedProducts.has(p.id)?"checked":""} onchange="window.toggleProductSelection('${esc(p.id)}',this.checked)"></label>
        <img class="product-image" src="${esc(img||"")}" alt="${esc(p.name||"منتج")}" onerror="this.style.display='none'">
      </div>
      <div class="product-details">
        <h3>${esc(p.name||"بدون اسم")}</h3>
        <div class="product-meta" dir="ltr"><b>${sku}</b></div>
      </div>
      <div class="price-stock-col">
        <strong class="product-price">${Number(p.price||0).toLocaleString("ar-DZ")} دج</strong>
        <div class="pills-row">
          <span class="stock-pill ${stockClass}"><i></i>${stock} ${stockText}</span>
          <span class="publish-badge ${published?"is-published":"is-hidden"}" title="اضغط لتبديل حالة توفّر المنتج في المتجر" onclick="toggleProductPublish('${esc(p.id)}')">${published?"● نشط":"● غير متوفر"}</span>
        </div>
      </div>
      <div class="product-actions">
        <details class="product-menu"><summary title="خيارات إضافية">⋮</summary><div class="menu-popover">
          <button type="button" onclick="window.openProductStore('${esc(p.id)}')">👁️ عرض المنتج</button>
          <button type="button" onclick="window.copyProductLink('${esc(p.id)}')">🔗 نسخ الرابط</button>
        </div></details>
        <div class="action-main">
          <button class="icon-action-btn mp-icon bd-btn" type="button" title="نشر في Marketplace" aria-label="نشر في Marketplace" onclick="window.publishToMarketplace('${esc(p.id)}')">📢</button>
          <button class="icon-action-btn bd-btn" type="button" title="نشر على صفحة Facebook" aria-label="نشر على صفحة Facebook" onclick="window.publishToFacebookPage('${esc(p.id)}')">📘</button>
          <button class="icon-action-btn edit-icon bd-btn" type="button" title="تعديل" onclick="editProduct('${esc(p.id)}')">✏️</button>
          <button class="icon-action-btn delete-icon bd-btn" type="button" title="حذف" onclick="removeProduct('${esc(p.id)}')">🗑️</button>
        </div>
      </div>
    </article>`;
  }).join("");
  renderPagination("productsPagination",productsPage,totalPages,"productsPage");updateBulkUi("products");
};

async function compressImageToBlob(file,maxSide=900,quality=0.62){
  if(!file || !file.type.startsWith("image/")) throw new Error("ملف صورة غير صالح");
  if(file.type==="image/gif"){
    // GIFs are converted to a normal JPEG frame to keep Firestore usage small.
  }
  const img=await new Promise((resolve,reject)=>{
    const u=URL.createObjectURL(file);
    const im=new Image();
    im.onload=()=>{URL.revokeObjectURL(u);resolve(im)};
    im.onerror=()=>{URL.revokeObjectURL(u);reject(new Error("تعذر قراءة الصورة"))};
    im.src=u;
  });
  const scale=Math.min(1,maxSide/Math.max(img.naturalWidth||img.width,img.naturalHeight||img.height));
  const w=Math.max(1,Math.round((img.naturalWidth||img.width)*scale));
  const h=Math.max(1,Math.round((img.naturalHeight||img.height)*scale));
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{alpha:false});
  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h);
  ctx.drawImage(img,0,0,w,h);
  return new Promise(resolve=>canvas.toBlob(b=>resolve(b),"image/jpeg",quality));
}

function setBtnSaving(on){
  if(!saveBtn)return;
  saveBtn.disabled=on||saving;
  saveBtn.innerHTML=on?"⏳ جاري الحفظ...":"💾 حفظ المنتج";
}

// ===== الألوان والقياسات (اختياري): تُحفظ مع المنتج (colors/sizes/shoeSizes) ليختارها
// الزبون في صفحة المنتج قبل الطلب. قياسات الملابس/الأحذية تُعرض كخيارات جاهزة قابلة
// للتفعيل بالنقر، مع إمكانية إضافة قياس مخصّص غير موجود في القائمة الجاهزة. =====
const CLOTHING_SIZE_PRESETS=["XS","S","M","L","XL","XXL","XXXL"];
const SHOE_SIZE_PRESETS=["35","36","37","38","39","40","41","42","43","44","45","46"];
let productColors=[];
// ===== الإضافات/الاكسسوارات الاختيارية (تظهر فقط عند اختيار Guepex ou Kazi Tour) =====
let productAddons=[];
// ===== الضمان والوثائق المطلوبة (لشركة Transport خاص فقط) =====
let productTransportInfo={ar:"",fr:""};
function renderTransportInfoEditor(){
  const wrap=document.getElementById("transportInfoWrap");
  if(!wrap) return;
  if(currentDeliveryMethod()!=="transport"){ wrap.style.display="none"; wrap.innerHTML=""; return; }
  wrap.style.display="block";
  wrap.innerHTML='<div style="font-weight:800;margin:10px 0 4px">📄 الضمان والوثائق المطلوبة للمنتج</div>'
    +'<small class="hint" style="display:block;line-height:1.8;margin-bottom:8px">هذا النص يظهر للزبون عند ضغطه على زر «الضمان والوثائق المطلوبة». اكتب كل بند في سطر جديد.</small>'
    +'<label>بالعربية</label><textarea id="transportInfoAr" rows="5" style="width:100%">'+escAddon(productTransportInfo.ar)+'</textarea>'
    +'<label style="display:block;margin-top:8px">Français</label><textarea id="transportInfoFr" rows="5" style="width:100%">'+escAddon(productTransportInfo.fr)+'</textarea>';
  wrap.querySelector("#transportInfoAr").addEventListener("input",e=>{ productTransportInfo.ar=e.target.value; });
  wrap.querySelector("#transportInfoFr").addEventListener("input",e=>{ productTransportInfo.fr=e.target.value; });
}
function newAddonId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function addonsEditorVisible(){ return ["guepexkazi","transport","sapex"].includes(currentDeliveryMethod()); }
function escAddon(s){ return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function renderAddonsEditor(){
  const wrap=document.getElementById("addonsEditorWrap");
  if(!wrap) return;
  if(!addonsEditorVisible()){ wrap.style.display="none"; wrap.innerHTML=""; return; }
  wrap.style.display="block";
  const rows=productAddons.map((x,i)=>
    '<div class="addon-row" data-i="'+i+'" style="display:grid;grid-template-columns:1fr 1fr 110px auto;gap:6px;margin-bottom:6px">'
    +'<input data-f="nameAr" placeholder="الاسم بالعربية" value="'+escAddon(x.nameAr)+'">'
    +'<input data-f="nameFr" placeholder="Nom en français" value="'+escAddon(x.nameFr)+'">'
    +'<input data-f="price" type="number" min="0" step="50" placeholder="السعر دج" value="'+escAddon(x.price)+'">'
    +'<button type="button" data-del="'+i+'" style="padding:0 10px">🗑️</button></div>'
  ).join("");
  wrap.innerHTML='<div style="font-weight:800;margin:10px 0 4px">🧩 الإضافات والاكسسوارات (اختيارية للزبون)</div>'
    +'<small class="hint" style="display:block;line-height:1.8;margin-bottom:8px">يختار الزبون ما يريد، ويُضاف سعر كل إضافة إلى سعر المنتج. مثال: زوج مجاذف 12500 دج.</small>'
    +rows
    +'<button type="button" id="addAddonBtn" style="margin-top:4px">+ إضافة اكسسوار</button>';
  wrap.querySelector("#addAddonBtn").onclick=()=>{ productAddons.push({id:newAddonId(),nameAr:"",nameFr:"",price:0}); renderAddonsEditor(); };
  wrap.querySelectorAll(".addon-row input").forEach(inp=>inp.addEventListener("input",()=>{
    const a=productAddons[Number(inp.closest(".addon-row").dataset.i)];
    if(!a) return;
    a[inp.dataset.f]= inp.dataset.f==="price" ? (Number(inp.value)||0) : inp.value;
  }));
  wrap.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{ productAddons.splice(Number(b.dataset.del),1); renderAddonsEditor(); });
}
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("button");
  if(b&&b.textContent.includes("مسح النموذج")){ productAddons=[]; renderAddonsEditor(); productTransportInfo={ar:"",fr:""}; renderTransportInfoEditor(); }
},true);
     // [{name,hexes:[...]}] — hexes قد يحمل لونًا واحدًا أو عدة ألوان مدموجة (كحذاء أبيض×أحمر×أزرق)
let pendingColorHexes=[]; // الألوان المُضافة للخيار الحالي، قبل تأكيده باسم
let productSizes=[];      // ["M","L",...] قياسات ملابس
let productShoeSizes=[];  // ["40","41",...] قياسات أحذية

// دائرة اللون في القائمة: لون واحد = دائرة بلون واحد، عدة ألوان = دائرة مقسّمة (conic-gradient)
// بعدد الألوان بالتساوي، لعرض المزيج (أبيض×أحمر×أزرق مثلاً) بدل الاكتفاء بلون واحد فقط.
function colorDotHtml(hexes){
  const list=(Array.isArray(hexes)?hexes:[hexes]).filter(Boolean);
  if(!list.length) return `<span class="dot" style="background:#cccccc"></span>`;
  if(list.length===1) return `<span class="dot" style="background:${esc(list[0])}"></span>`;
  const step=100/list.length;
  const stops=list.map((h,i)=>`${esc(h)} ${Math.round(i*step)}% ${Math.round((i+1)*step)}%`).join(",");
  return `<span class="dot" style="background:conic-gradient(${stops})"></span>`;
}
function renderColorChips(){
  const box=document.getElementById("colorChips");
  if(!box) return;
  box.innerHTML=productColors.length
    ? productColors.map((c,i)=>`<span class="variant-chip-color">${colorDotHtml(c.hexes)}${esc(c.name)}<button type="button" class="variant-chip-remove" onclick="removeColorEntry(${i})" aria-label="حذف اللون">×</button></span>`).join("")
    : '<small class="hint" style="margin:0">لم تُضف ألوان بعد</small>';
}
function renderPendingColorChips(){
  const box=document.getElementById("pendingColorChips");
  const row=document.getElementById("pendingColorRow");
  if(!box||!row) return;
  row.style.display=pendingColorHexes.length?"flex":"none";
  box.innerHTML=pendingColorHexes.map((h,i)=>`<span class="variant-chip-color"><span class="dot" style="background:${esc(h)}"></span><button type="button" class="variant-chip-remove" onclick="removePendingColorHex(${i})" aria-label="حذف">×</button></span>`).join("");
}
window.addPendingColorHex=()=>{
  const hex=document.getElementById("colorHexInput")?.value||"";
  if(!hex) return;
  pendingColorHexes.push(hex);
  renderPendingColorChips();
};
window.removePendingColorHex=i=>{ pendingColorHexes.splice(i,1); renderPendingColorChips(); };
window.addColorEntry=()=>{
  const nameEl=document.getElementById("colorNameInput");
  const hexEl=document.getElementById("colorHexInput");
  const name=(nameEl?.value||"").trim();
  if(!name) return;
  if(productColors.some(c=>c.name.toLowerCase()===name.toLowerCase())){ if(nameEl)nameEl.value=""; return; }
  // إن لم يُضف أي لون عبر "+ إضافة لهذا الخيار"، نستعمل اللون الحالي في المنتقي كلون وحيد (سلوك بسيط كالسابق).
  const hexes=pendingColorHexes.length?pendingColorHexes.slice():(hexEl?.value?[hexEl.value]:[]);
  productColors.push({name,hexes});
  pendingColorHexes=[];
  if(nameEl) nameEl.value="";
  renderPendingColorChips();
  renderColorChips();
};
window.removeColorEntry=i=>{ productColors.splice(i,1); renderColorChips(); };

function renderPresetSizeChips(boxId,presets,selected,toggleFn,removeFn){
  const box=document.getElementById(boxId);
  if(!box) return;
  const custom=selected.filter(s=>!presets.includes(s));
  const presetHtml=presets.map(s=>`<button type="button" class="variant-chip${selected.includes(s)?" active":""}" onclick="${toggleFn}('${esc(s)}')">${esc(s)}</button>`).join("");
  const customHtml=custom.map(s=>`<span class="variant-chip-color">${esc(s)}<button type="button" class="variant-chip-remove" onclick="${removeFn}('${esc(s)}')" aria-label="حذف القياس">×</button></span>`).join("");
  box.innerHTML=presetHtml+customHtml;
}
function renderClothingSizeChips(){ renderPresetSizeChips("clothingSizeChips",CLOTHING_SIZE_PRESETS,productSizes,"toggleClothingSize","removeClothingSize"); }
function renderShoeSizeChips(){ renderPresetSizeChips("shoeSizeChips",SHOE_SIZE_PRESETS,productShoeSizes,"toggleShoeSize","removeShoeSize"); }

window.toggleClothingSize=size=>{
  const i=productSizes.indexOf(size);
  if(i>=0) productSizes.splice(i,1); else productSizes.push(size);
  renderClothingSizeChips();
};
window.removeClothingSize=size=>{ productSizes=productSizes.filter(s=>s!==size); renderClothingSizeChips(); };
window.addClothingSizeFromInput=()=>{
  const el=document.getElementById("clothingSizeInput");
  const v=(el?.value||"").trim();
  if(!v) return;
  if(!productSizes.includes(v)) productSizes.push(v);
  if(el) el.value="";
  renderClothingSizeChips();
};
window.toggleShoeSize=size=>{
  const i=productShoeSizes.indexOf(size);
  if(i>=0) productShoeSizes.splice(i,1); else productShoeSizes.push(size);
  renderShoeSizeChips();
};
window.removeShoeSize=size=>{ productShoeSizes=productShoeSizes.filter(s=>s!==size); renderShoeSizeChips(); };
window.addShoeSizeFromInput=()=>{
  const el=document.getElementById("shoeSizeInput");
  const v=(el?.value||"").trim();
  if(!v) return;
  if(!productShoeSizes.includes(v)) productShoeSizes.push(v);
  if(el) el.value="";
  renderShoeSizeChips();
};

window.save=async()=>{
 if(saving) return;
 saving=true;
 setBtnSaving(true);
 try{
  const currentPrice=Number(priceInput?.value||0);
  const enteredOldPrice=Number(oldPriceInput?.value||0);
  let data={
    name:nameInput?.value.trim()||"",
    name_fr:nameFrInput?.value.trim()||"",
    // يُحفظ مع كل إضافة/تعديل حتى تتمكن صفحة المنتج من جلب الوثيقة مباشرة
    // (استعلام على حقل slug) بدل تحميل مجموعة products كاملة عند كل زيارة.
    slug:productSlugOf({name:nameInput?.value.trim()||"",name_fr:nameFrInput?.value.trim()||"",id:editing||""}),
    sku:skuInput?.value.trim()||"",
    price:currentPrice,
    oldPrice:enteredOldPrice>currentPrice?enteredOldPrice:0,
    category:categoryInput?.value||"tools",
    stock:Number(stockInput?.value),
    published:publishedInput?.checked!==false,
    featured:featuredInput?.checked===true,
    showOldPrice:showOldPriceInput?.checked!==false,
    showReviews:showReviewsInput?.checked!==false,
    description:descriptionInput?.value.trim()||"",
    description_fr:descriptionFrInput?.value.trim()||"",
    colors:productColors.slice(),
     identityCheck:!!(document.getElementById("identityCheckToggle")&&document.getElementById("identityCheckToggle").checked),
     transportInfo:(currentDeliveryMethod()==="transport")?{ar:String(productTransportInfo.ar||"").trim(),fr:String(productTransportInfo.fr||"").trim()}:{ar:"",fr:""},
     addons:(["guepexkazi","transport","sapex"].includes(currentDeliveryMethod()))?productAddons.filter(x=>String(x.nameAr||"").trim()).map(x=>({id:String(x.id),nameAr:String(x.nameAr).trim(),nameFr:String(x.nameFr||"").trim(),price:Number(x.price)||0})):[],
    sizes:productSizes.slice(),
    shoeSizes:productShoeSizes.slice(),
    deliveryMethod:currentDeliveryMethod(),
    shippingHome:(!isSpecialDeliverySelected()&&currentDeliveryMethod()==="home")?(shippingHomeSelect?.dataset.value||""):"",
    shippingOffice:(!isSpecialDeliverySelected()&&currentDeliveryMethod()==="office")?(shippingOfficeSelect?.dataset.value||""):"",
    image:"",
    images:[],
    updatedAt:serverTimestamp()
  };

  if(!data.name||data.price<0||data.stock<0||!selectedImages.length){
    show("أكمل بيانات المنتج المطلوبة وأضف صورة واحدة على الأقل.","err");return;
  }
  if(enteredOldPrice>0 && enteredOldPrice<=currentPrice){
    show("السعر القديم يجب أن يكون أكبر من السعر الحالي حتى يظهر التخفيض.","err");return;
  }

  show("⏳ جاري رفع الصور...","ok");
  // رفع حقيقي إلى Cloudinary (مجاني، بلا اشتراك): كل صورة تُضغط ثم تُرفع وتُرجع رابط https حقيقي
  // (بدل تخزين base64 داخل Firestore) — هذا ما يتطلبه Google Merchant/Product schema.
  const uploaded=new Array(selectedImages.length);
  const tasks=[];
  for(let i=0;i<selectedImages.length && i<10;i++){
    const item=selectedImages[i];
    if(item.existing){ uploaded[i]=item.url; continue; }
    tasks.push({i,file:item.file});
  }
  try{
    // الرفع بالتتابع (وليس بالتوازي) لتفادي رفض Cloudinary للطلبات الكثيرة دفعة واحدة.
    for(const t of tasks){
      const blob=await compressImageToBlob(t.file,1000,0.7);
      uploaded[t.i]=await uploadToCloudinary(blob);
    }
  }catch(e){
    show("فشل رفع الصور: "+(e?.message||"خطأ غير معروف"),"err");
    return;
  }

  data.images=uploaded.filter(Boolean).slice(0,10);
  data.image=data.images[0]||"";

  if(!data.images.length){
    show("أضف صورة واحدة على الأقل للمنتج.","err");return;
  }

  data.updatedAt=serverTimestamp();
  const wasEditing=!!editing;
  let freshId=editing||"";
  if(editing) {
    await updateDoc(doc(db,"products",editing),data);
    const idx=products.findIndex(x=>x.id===editing);
    if(idx>=0) products[idx]={...products[idx],...data};
    // نُبقي المستخدم داخل صفحة تعديل نفس المنتج بعد الحفظ، ونحدّث الصور المرفوعة
    // حديثًا لتصبح "موجودة" حتى لا تُرفع من جديد عند حفظ لاحق لنفس الجلسة.
    selectedImages=data.images.map(u=>({url:u,existing:true,file:null}));
    renderSelectedImages();
  } else {
    // إضافة واحدة فقط مهما ضغط المستخدم على الزر بسرعة.
    data.createdAt=serverTimestamp();
    const newRef=await addDoc(collection(db,"products"),data);
    freshId=newRef.id;
    // المنتج بلا اسم فرنسي واسمه عربي: الرابط يحتاج معرّف الوثيقة (produit-xxxxxx) الذي لا يتوفر إلا بعد الإضافة.
    const finalSlug=productSlugOf({name:data.name,name_fr:data.name_fr,id:newRef.id});
    if(finalSlug!==data.slug){ try{ await updateDoc(newRef,{slug:finalSlug}); data.slug=finalSlug; }catch(_e){} }
    products.push({id:newRef.id,...data,_localCreatedAtSeconds:Math.floor(Date.now()/1000)});
  }

  render();
  updateStats();
  show("تم الحفظ بنجاح ✅","ok");
  // إضافة/تعديل منتج (سعر، تصنيف، نشر...) يُغيّر أيضًا ما يجب أن يظهر في صفحات SEO الثابتة
  // (الرئيسية + /product-category/ + /product/)، تمامًا كما يفعل الحذف. نستخدم نفس الآلية
  // المُجرَّبة أصلاً لحذف المنتجات (بها تأخير قصير يُجمّع حفظات متتالية في تشغيل واحد، ولا
  // ترمي خطأ عند الفشل) بدل الانتظار حتى الـ cron القادم (حتى 6 ساعات).
  window.bazarQueueFresh([window.bazarFreshOpFrom(freshId,data)]);
  window.bazarRefreshSeoAfterDelete();
  if(!wasEditing) resetForm();
 }catch(e){
  console.error(e);
  show("تعذر حفظ المنتج: "+(e.message||"خطأ غير معروف"),"err");
 }finally{
  saving=false;
  setBtnSaving(false);
 }
};
window.editProduct=id=>{
 const p=products.find(x=>x.id===id);
 if(!p)return;
 editing=id;
 titleBox.textContent="✏️ تعديل المنتج";
 nameInput.value=p.name||"";
 if(nameFrInput)nameFrInput.value=p.name_fr||"";
 if(skuInput)skuInput.value=p.sku||"";
 priceInput.value=p.price??"";
 if(oldPriceInput)oldPriceInput.value=p.oldPrice??p.compareAtPrice??"";
 renderCategorySelect(p.category||categories[0]?.key||"tools");
 stockInput.value=p.stock??"";
 if(showOldPriceInput)showOldPriceInput.checked=p.showOldPrice!==false;
 if(showReviewsInput)showReviewsInput.checked=p.showReviews!==false;
 if(featuredInput)featuredInput.checked=p.featured===true;
 descriptionInput.value=p.description||"";
 if(descriptionFrInput)descriptionFrInput.value=p.description_fr||"";
 // متوافق مع المنتجات القديمة (حقل hex بلون وحيد) والجديدة (حقل hexes بعدة ألوان مدموجة).
 const idToggle=document.getElementById("identityCheckToggle"); if(idToggle) idToggle.checked=(p.identityCheck===true);
  productTransportInfo={ar:String((p.transportInfo&&p.transportInfo.ar)||""),fr:String((p.transportInfo&&p.transportInfo.fr)||"")};
  setTimeout(renderTransportInfoEditor,0);
  productAddons=Array.isArray(p.addons)?p.addons.filter(x=>x&&x.nameAr).map(x=>({id:String(x.id||newAddonId()),nameAr:String(x.nameAr),nameFr:String(x.nameFr||""),price:Number(x.price)||0})):[];
  setTimeout(renderAddonsEditor,0);
  productColors=Array.isArray(p.colors)?p.colors.filter(c=>c&&c.name).map(c=>({name:String(c.name),hexes:Array.isArray(c.hexes)?c.hexes.filter(Boolean).map(String):(c.hex?[String(c.hex)]:[])})):[];
 productSizes=Array.isArray(p.sizes)?p.sizes.filter(Boolean).map(String):[];
 productShoeSizes=Array.isArray(p.shoeSizes)?p.shoeSizes.filter(Boolean).map(String):[];
 renderColorChips();renderClothingSizeChips();renderShoeSizeChips();
 const imgs=Array.isArray(p.images)&&p.images.length?p.images:[p.image].filter(Boolean);
 selectedImages=imgs.slice(0,10).map(u=>({url:u,existing:true,file:null}));
 renderSelectedImages();
 setMultiSelectValue(shippingHomeSelect,p.shippingHome||"");
 setMultiSelectValue(shippingOfficeSelect,p.shippingOffice||"");
 // منتجات قديمة بدون طريقة توصيل محفوظة: نخمّن الطريقة من البيانات الموجودة حتى لا تتعطل عند التعديل.
 setDeliveryMethod(p.deliveryMethod||((!p.shippingHome&&p.shippingOffice)?"office":"home"));
 document.getElementById("backToProductsBtn")?.classList.remove("hidden");
 try{sessionStorage.setItem("bazarAdminView","product");sessionStorage.setItem("bazarEditingProduct",id);}catch(e){}
 showView("product",document.querySelector('.nav-item[data-view="product"]'),false);
 try{
   const url=new URL(window.location.href);
   url.searchParams.set("view","product");
   url.searchParams.set("id",id);
   window.history.replaceState({adminView:"product",productId:id},"",url.pathname+url.search+url.hash);
 }catch(e){}
 scrollTo({top:0,behavior:"smooth"});
};

window.toggleProductPublish=async id=>{
  const p=products.find(x=>x.id===id);
  if(!p)return;
  const next=p.published===false;
  try{
    await updateDoc(doc(db,"products",id),{published:next,updatedAt:serverTimestamp()});
    p.published=next; render(); updateStats();
    show(next?"تم نشر المنتج في المتجر ✅":"تم إيقاف نشر المنتج ✅","ok");
    // نشر/إخفاء منتج يُغيّر أيضًا صفحات SEO الثابتة (نفس منطق التعليق أعلاه في حفظ المنتج).
    window.bazarQueueFresh([window.bazarFreshOpFrom(id,p)]);
    window.bazarRefreshSeoAfterDelete();
  }catch(e){show("تعذر تغيير حالة النشر: "+(e.message||"خطأ غير معروف"),"err");}
};
window.removeProduct=async id=>{
 let p=products.find(x=>x.id===id);
 if(p&&confirm("حذف "+p.name+"؟"))try{
   await deleteDoc(doc(db,"products",id));
   products=products.filter(x=>x.id!==id);
   selectedProducts.delete(id);
   render();
   updateStats();
   show("تم الحذف ✅","ok");
   window.bazarQueueFresh([{op:"remove",id:String(id)}]);
   window.bazarRefreshSeoAfterDelete();
 }catch(e){show("تعذر الحذف.","err")}
};

window.resetForm=()=>{
 editing=null;
 titleBox.textContent="➕ إضافة منتج";
 nameInput.value="";if(nameFrInput)nameFrInput.value="";if(skuInput)skuInput.value="";priceInput.value="";if(oldPriceInput)oldPriceInput.value="";
 renderCategorySelect(categories[0]?.key||"tools");stockInput.value="";
 if(showOldPriceInput)showOldPriceInput.checked=true;
 if(showReviewsInput)showReviewsInput.checked=true;
 if(publishedInput)publishedInput.checked=true;if(featuredInput)featuredInput.checked=false;descriptionInput.value="";if(descriptionFrInput)descriptionFrInput.value="";
 productColors=[];pendingColorHexes=[];productSizes=[];productShoeSizes=[];renderPendingColorChips();
 renderColorChips();renderClothingSizeChips();renderShoeSizeChips();
 selectedImages=[];
 setMultiSelectValue(shippingHomeSelect,"");
 setMultiSelectValue(shippingOfficeSelect,"");
 setDeliveryMethod("home");
 document.getElementById("backToProductsBtn")?.classList.add("hidden");
 try{sessionStorage.removeItem("bazarEditingProduct");}catch(e){}
 renderSelectedImages();
};
window.backToProductsList=function(){
 showView("products",document.querySelector('.nav-item[data-view="products"]'),false,true);
};

window.renderSelectedImages=()=>{
  if(!imagePreviewBox||!imageCountBox)return;
  imageCountBox.textContent=`${selectedImages.length} / 10 صور`;
  imagePreviewBox.innerHTML=selectedImages.map((x,i)=>`
    <div class="image-item">
      <div class="image-wrap">
        <img class="image-thumb" src="${esc(x.url)}" onerror="this.style.opacity=.35">
        <button type="button" class="image-remove" onclick="removeSelectedImage(${i})">×</button>
        ${i===0?'<span class="cover-badge">واجهة</span>':''}
      </div>
      <small>${i===0?"الصورة الرئيسية":"صورة "+(i+1)}</small>
    </div>`).join("");
};
window.removeSelectedImage=i=>{
  const item=selectedImages[i];
  if(item?.file && item.url?.startsWith("blob:")) URL.revokeObjectURL(item.url);
  selectedImages.splice(i,1);
  renderSelectedImages();
};
renderSelectedImages();

function show(t,c){statusBox.textContent=t;statusBox.className="status "+c;setTimeout(()=>statusBox.className="status hidden",3500)}
function timeAgoAr(ms){
  const diff=Math.max(0,Date.now()-ms);
  const m=Math.floor(diff/60000),h=Math.floor(diff/3600000),d=Math.floor(diff/86400000);
  if(m<1)return"الآن";
  if(m<60)return"قبل "+m+" د";
  if(h<24)return"قبل "+h+" سا";
  if(d<7)return"قبل "+d+" ي";
  return new Date(ms).toLocaleDateString("ar-DZ",{timeZone:"Africa/Algiers",day:"2-digit",month:"2-digit"});
}
function esc(v){return String(v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;")}
// ⚠️ esc() وحدها غير كافية لقيم تُمرَّر كوسيط JS بين علامتي اقتباس أحاديتين ' '
// داخل onclick="..." (مثل اسم الزبون الحر النص): المتصفح يفكّ ترميز &#039; إلى
// ' فعليًا قبل تنفيذ كود onclick، فيكسر السلسلة النصية إذا كان الاسم يحتوي على
// فاصلة عليا (مثال: اسم فيه ' أو Apostrophe). هذه الدالة تُنتج نصًا يبقى سليمًا
// داخل onclick="...('...')" حتى لو احتوت القيمة على ' أو \.
function escJs(v){return String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("\\","\\\\").replaceAll("'","\\'")}

// إعادة رسم محرر الإضافات عند تغيير طريقة التوصيل
(function(){
  const _u=window.updateDeliveryMethodUI;
  if(typeof _u==="function"){
    window.updateDeliveryMethodUI=function(){ _u.apply(this,arguments); try{ renderAddonsEditor(); }catch(e){} };
  }
})();

// نص توضيحي مختلف لشركة Transport خاص (الخانة الفارغة = اتصال، لا = غير متوفر)
(function(){
  const _u2=window.updateDeliveryMethodUI;
  if(typeof _u2!=="function") return;
  window.updateDeliveryMethodUI=function(){
    _u2.apply(this,arguments);
    try{
      const box=document.getElementById("deliveryMethodCarrierFields");
      const hint=box&&box.querySelector("small");
      if(hint){
        if(!hint.dataset.orig) hint.dataset.orig=hint.textContent;
        hint.textContent = currentDeliveryMethod()==="transport"
          ? "🚐 Transport خاص: السعر يُحدَّد حسب الولاية من جدول «أسعار التوصيل ← Transport خاص». الخانة الفارغة تعني أن الزبون يُتصل به لتحديد السعر."
          : hint.dataset.orig;
      }
    }catch(e){}
  };
})();

// إظهار محرر الضمان والوثائق عند اختيار Transport خاص
(function(){
  const _u3=window.updateDeliveryMethodUI;
  if(typeof _u3==="function"){
    window.updateDeliveryMethodUI=function(){ _u3.apply(this,arguments); try{ renderTransportInfoEditor(); }catch(e){} };
  }
})();

// ===== صورة الهوية داخل صفحة «تفاصيل الطلب» (تُجلب مباشرة من identity_docs بمعرّف الطلب) =====
window.bazarFetchIdentity=async function(orderId){
  const snap=await getDocs(query(collection(db,"identity_docs"),where("orderId","==",String(orderId))));
  const items=[]; snap.forEach(d=>items.push(d.data()));
  const order=["id_front","id_back","warranty"];
  items.sort((x,y)=>order.indexOf(x.slot)-order.indexOf(y.slot));
  return items;
};
window.bazarRenderIdentityCard=async function(o){
  const card=document.getElementById("orderDetailIdentityCard");
  const box=document.getElementById("orderDetailIdentity");
  if(!card||!box||!o||!o.id) return;
  card.classList.add("hidden"); box.innerHTML="";
  const labels={id_front:"بطاقة التعريف (الوجه الأمامي)",id_back:"بطاقة التعريف (الوجه الخلفي)",warranty:"بطاقة الضمان"};
  try{
    const items=await window.bazarFetchIdentity(o.id);
    if(window.__detailOrderId!==o.id) return;
    if(!items.length){
      if(o.identityVerified){
        box.innerHTML='<div style="padding:12px;color:#b42318">⚠️ الطلب موسوم بالتوثيق لكن لا توجد صورة محفوظة له.</div>';
        card.classList.remove("hidden");
      }
      return;
    }
    box.innerHTML='<div style="font-size:12px;color:#b42318;margin-bottom:10px">⚠️ بيانات حساسة: للاطلاع فقط ولا تُنشر أو تُشارك.</div>'
      +items.map(it=>'<div style="margin-bottom:14px"><div style="font-weight:700;margin-bottom:6px">'+esc(labels[it.slot]||it.slot)+'</div>'
        +'<img src="'+esc(it.data)+'" alt="" style="width:100%;max-width:520px;border-radius:12px;border:1px solid #e5e7eb;display:block">'
        +'<a href="'+esc(it.data)+'" download="id-'+esc(String(o.id).slice(0,8))+'-'+esc(it.slot)+'.jpg" class="edit-cat" style="display:inline-block;margin-top:8px;text-decoration:none">⬇️ تحميل الصورة</a></div>').join("");
    card.classList.remove("hidden");
  }catch(e){
    if(window.__detailOrderId!==o.id) return;
    const code=(e&&e.code)||(e&&e.message)||String(e);
    box.innerHTML='<div style="padding:12px;color:#b42318;line-height:1.8">⚠️ تعذر قراءة صورة الهوية ('+esc(code)+').<br>إن كان الخطأ <b>permission-denied</b> فقواعد Firestore لم تُنشر بعد: انشر محتوى <code>firestore.rules</code> من Firebase Console ← Firestore ← Rules.</div>';
    card.classList.remove("hidden");
  }
};

// ===== عرض صور الهوية وبطاقة الضمان لطلب معيّن (قراءة فقط) =====
window.bazarShowIdentity=async function(orderId){
  let items=[];
  try{
    const snap=await getDocs(query(collection(db,"identity_docs"),where("orderId","==",String(orderId))));
    snap.forEach(d=>items.push(d.data()));
  }catch(e){
    alert("تعذر تحميل صور الهوية: "+((e&&e.code)||(e&&e.message)||e));
    return;
  }
  const order=["id_front","id_back","warranty"];
  const labels={id_front:"بطاقة التعريف (الوجه الأمامي)",id_back:"بطاقة التعريف (خلفي)",warranty:"بطاقة الضمان"};
  items.sort((x,y)=>order.indexOf(x.slot)-order.indexOf(y.slot));
  let m=document.getElementById("bazarIdViewer");
  if(m) m.remove();
  m=document.createElement("div");
  m.id="bazarIdViewer";
  m.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.7);display:flex;align-items:center;justify-content:center;padding:14px";
  const body=items.length?items.map(it=>'<div style="margin-bottom:14px"><div style="font-weight:700;margin-bottom:6px">'+escAddon(labels[it.slot]||it.slot)+'</div><img src="'+escAddon(it.data)+'" alt="" style="width:100%;border-radius:12px;border:1px solid #e5e7eb"></div>').join(""):'<div style="padding:20px;text-align:center;color:#667085">لا توجد صور مسجّلة لهذا الطلب.</div>';
  m.innerHTML='<div style="background:#fff;border-radius:16px;max-width:560px;width:100%;max-height:92vh;overflow:auto;padding:18px;direction:rtl">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b style="font-size:16px">🪪 صور التحقق من الهوية</b><button type="button" id="bazarIdClose" style="border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer">✕</button></div>'
    +'<div style="font-size:12px;color:#b42318;margin-bottom:12px">⚠️ بيانات حساسة: للاطلاع فقط ولا تُنشر أو تُشارك.</div>'
    +body+'</div>';
  document.body.appendChild(m);
  m.querySelector("#bazarIdClose").onclick=()=>m.remove();
  m.addEventListener("click",e=>{ if(e.target===m) m.remove(); });
};
