(function (global) {
  "use strict";

  var LANG_KEY = "bazarLang";

  var UI_DICT = {
    topbar_service:   { ar: "خدمة عملاء مميزة",              fr: "Service client de qualité" },
    topbar_delivery:  { ar: "توصيل إلى جميع الولايات",        fr: "Livraison dans toutes les wilayas" },
    topbar_cod:       { ar: "الدفع عند الاستلام",             fr: "Paiement à la livraison" },

    nav_home:         { ar: "الرئيسية",                       fr: "Accueil" },
    nav_products:     { ar: "المنتجات",                       fr: "Produits" },

    aria_cart:        { ar: "السلة",                          fr: "Panier" },
    aria_menu:        { ar: "القائمة",                        fr: "Menu" },

    brand_subtitle:   { ar: "متجر إلكتروني",                  fr: "Boutique en ligne" },

    drawer_title:     { ar: "🗂️ الفئات",                      fr: "🗂️ Catégories" },
    drawer_all:       { ar: "جميع الفئات",                    fr: "Toutes les catégories" },
    drawer_loading:   { ar: "جاري تحميل الفئات...",           fr: "Chargement des catégories..." },
    drawer_none:      { ar: "لا توجد فئات",                   fr: "Aucune catégorie" },
    drawer_error:     { ar: "تعذر تحميل الفئات",              fr: "Échec du chargement des catégories" },

    products_title:    { ar: "جميع المنتجات",                fr: "Tous les produits" },
    products_subtitle: { ar: "تصفح تشكيلتنا الكاملة",           fr: "Parcourez toute notre gamme de produits" },
    view_all:          { ar: "عرض الكل ←",                    fr: "Voir tout →" },
    featured_products_title:    { ar: "عروض مختارة ⭐",                 fr: "Offres sélectionnées ⭐" },
    featured_products_subtitle: { ar: "اختيارنا الخاص لكم",               fr: "Notre sélection pour vous" },
    latest_products_title:      { ar: "وصل حديثًا",                      fr: "Nouveautés" },
    latest_products_subtitle:   { ar: "اكتشف آخر المنتجات المضافة إلى متجرنا", fr: "Découvrez les derniers articles ajoutés à notre boutique" },
    badge_new:                  { ar: "جديد",                              fr: "NOUVEAU" },
    wish_add:                   { ar: "إضافة إلى المفضلة",                 fr: "Ajouter aux favoris" },
    wish_remove:                { ar: "إزالة من المفضلة",                  fr: "Retirer des favoris" },
    toast_wish_added:           { ar: "أُضيف إلى المفضلة ❤️",              fr: "Ajouté aux favoris ❤️" },
    toast_wish_removed:         { ar: "أُزيل من المفضلة",                  fr: "Retiré des favoris" },
    carousel_prev:              { ar: "السابق",                            fr: "Précédent" },
    carousel_next:              { ar: "التالي",                            fr: "Suivant" },
    carousel_page:              { ar: "الانتقال إلى المجموعة",             fr: "Aller à la page" },

    home_why_title:         { ar: "لماذا تختار Bazar Dzair؟", fr: "Pourquoi choisir Bazar Dzair ?" },
    benefit_service_title: { ar: "خدمة العملاء",     fr: "Service client" },
    benefit_service_desc:  { ar: "نحن في خدمتك قبل وبعد الطلب.", fr: "À votre service avant et après la commande." },
    benefit_genuine_title: { ar: "منتجات مختارة",   fr: "Produits sélectionnés" },
    benefit_genuine_desc:  { ar: "نختار المنتجات بعناية قبل عرضها.",     fr: "Nous sélectionnons chaque produit avec soin avant de le proposer." },
    benefit_delivery_title:{ ar: "توصيل 58 ولاية",      fr: "Livraison dans les 58 wilayas" },
    benefit_delivery_desc: { ar: "نوصل طلبك لباب دارك حسب منطقة التوصيل.", fr: "Nous livrons votre commande jusqu'à votre porte selon la zone de livraison." },
    benefit_cod_title:     { ar: "الدفع عند الاستلام", fr: "Paiement à la livraison" },
    benefit_cod_desc:      { ar: "تدفع عند استلام طلبك.", fr: "Vous payez à la réception de votre commande." },

    trust_title:            { ar: "لماذا يثق بنا الزبائن؟ 🤝", fr: "Pourquoi nos clients nous font confiance ? 🤝" },
    trust_subtitle:         { ar: "شفافية كاملة في كل خطوة من طلبك", fr: "Une transparence totale à chaque étape de votre commande" },
    trust_reviews_title:    { ar: "تقييمات زبائننا", fr: "Avis de nos clients" },
    trust_reviews_desc:     { ar: "[ضعي هنا تقييمات حقيقية من زبائنك — مثلاً منسوخة من محادثات واتساب بعد وصول الطلب]", fr: "[Ajoutez ici de vrais avis de vos clients — par exemple copiés depuis WhatsApp après la livraison]" },
    trust_orders_title:     { ar: "طلبات تم توصيلها بنجاح", fr: "Commandes livrées avec succès" },
    trust_orders_placeholder:{ ar: "[ضعي هنا رقمًا حقيقيًا]", fr: "[Indiquez ici un chiffre réel]" },
    trust_carriers_title:   { ar: "شركاء التوصيل", fr: "Partenaires de livraison" },
    trust_carriers_desc:    { ar: "نعمل مع Noest وDHD لتوصيل طلباتك بأمان إلى جميع الولايات", fr: "Nous travaillons avec Noest et DHD pour livrer vos commandes en toute sécurité dans toutes les wilayas" },
    trust_returns_title:    { ar: "استبدال واسترجاع واضح", fr: "Échange et retour clairs" },
    trust_returns_desc:     { ar: "يمكنك إلغاء طلبك قبل شحنه، والتواصل معنا لاسترجاع أو استبدال أي منتج غير مطابق", fr: "Vous pouvez annuler votre commande avant expédition, et nous contacter pour retourner ou échanger tout produit non conforme" },
    trust_contact_title:    { ar: "تواصل مباشر معنا", fr: "Contactez-nous directement" },
    trust_whatsapp:         { ar: "واتساب", fr: "WhatsApp" },

    footer_description: { ar: "متجر إلكتروني جزائري يوفر منتجات متنوعة، أسعار مناسبة وخدمة توصيل سريعة وآمنة.",
                           fr: "Boutique en ligne algérienne proposant des produits variés, des prix avantageux et une livraison rapide et sécurisée." },
    footer_links_title:   { ar: "روابط مهمة",     fr: "Liens utiles" },
    footer_about:         { ar: "من نحن",         fr: "Qui sommes-nous" },
    footer_privacy:       { ar: "سياسة الخصوصية", fr: "Politique de confidentialité" },
    footer_terms:         { ar: "الشروط والأحكام", fr: "Conditions générales" },
    footer_customer_title:{ ar: "خدمة الزبائن",   fr: "Service client" },
    footer_faq:           { ar: "❓ أسئلة شائعة",   fr: "❓ Questions fréquentes" },
    footer_track:         { ar: "📦 تتبع طلبي",     fr: "📦 Suivre ma commande" },
    footer_delivery_policy:{ ar: "🚚 سياسة التوصيل", fr: "🚚 Politique de livraison" },
    footer_return_policy: { ar: "↩️ سياسة الإرجاع والاسترجاع", fr: "↩️ Politique de retour" },
    footer_policies:      { ar: "📋 جميع السياسات والمساعدة", fr: "📋 Toutes les politiques et l'aide" },
    footer_facebook:      { ar: "📘 صفحتنا على فيسبوك", fr: "📘 Notre page Facebook" },
    footer_whatsapp:      { ar: "💬 واتساب متوفر للطلبات", fr: "💬 WhatsApp disponible pour les commandes" },
    footer_copyright:     { ar: "© 2026 Bazar Dzair ❤️ — جميع الحقوق محفوظة", fr: "© 2026 Bazar Dzair ❤️ — Tous droits réservés" },

    about_text: {
      ar: "Bazar Dzair متجر إلكتروني جزائري يهدف لتوفير منتجات متنوعة وأصلية بأسعار مناسبة، مع خدمة توصيل لمختلف ولايات الوطن ودفع آمن عند الاستلام.",
      fr: "Bazar Dzair est une boutique en ligne algérienne qui propose des produits variés et authentiques à des prix avantageux, avec une livraison dans toutes les wilayas et un paiement sécurisé à la livraison."
    },
    privacy_text: {
      ar: "نجمع فقط المعلومات الضرورية لإتمام طلبك: الاسم، رقم الهاتف، الولاية والعنوان. تُستخدم هذه المعلومات لتنفيذ طلبك وتوصيله والتواصل معك بشأنه، وتُشارك مع شركات التوصيل المعتمدة (Noest، DHD) بالقدر اللازم لإيصال الطلب إليك فقط.\n\nلحماية المتجر من الطلبات الوهمية والإساءة، قد نسجّل مع كل طلب عنوان IP والبلد ومعرّفًا مجهولًا للجهاز، ونستخدم أداة التحقق Cloudflare Turnstile. تُحفظ بيانات الطلبات في قاعدة بيانات Google Firebase، ويصلنا إشعار بكل طلب عبر Telegram.\n\nقد يستخدم الموقع أدوات قياس وإعلانات مثل Google Analytics وMeta Pixel وTikTok Pixel لفهم الزيارات وتحسين الإعلانات، وقد تضع هذه الأدوات ملفات تعريف ارتباط (كوكيز) على جهازك ويمكنك تعطيلها من إعدادات متصفحك. كما يحفظ الموقع في متصفحك تفضيلات بسيطة مثل اللغة المختارة.\n\nلا يقوم المتجر بتخزين أي معلومات دفع بنكية، لأن الدفع يتم عند الاستلام نقدًا فقط، ولا نبيع بياناتك لأي طرف.\n\nلأي استفسار حول بياناتك الشخصية، أو لطلب تصحيحها أو حذفها، تواصل معنا عبر الهاتف أو واتساب.",
      fr: "Nous ne collectons que les informations nécessaires pour traiter votre commande : nom, numéro de téléphone, wilaya et adresse. Ces informations servent à exécuter et livrer votre commande et à vous contacter à ce sujet ; elles sont partagées avec les sociétés de livraison agréées (Noest, DHD) uniquement dans la mesure nécessaire à la livraison.\n\nPour protéger la boutique contre les fausses commandes et les abus, nous pouvons enregistrer avec chaque commande l'adresse IP, le pays et un identifiant anonyme de l'appareil, et nous utilisons l'outil de vérification Cloudflare Turnstile. Les données des commandes sont conservées dans la base de données Google Firebase, et nous recevons une notification pour chaque commande via Telegram.\n\nLe site peut utiliser des outils de mesure et de publicité tels que Google Analytics, Meta Pixel et TikTok Pixel pour comprendre les visites et améliorer les annonces ; ces outils peuvent déposer des cookies sur votre appareil, que vous pouvez désactiver dans les paramètres de votre navigateur. Le site enregistre aussi dans votre navigateur de simples préférences, comme la langue choisie.\n\nLa boutique ne stocke aucune information de paiement bancaire, car le paiement se fait en espèces à la livraison uniquement, et nous ne vendons vos données à aucun tiers.\n\nPour toute question concernant vos données personnelles, ou pour demander leur correction ou leur suppression, contactez-nous par téléphone ou WhatsApp."
    },
    terms_text: {
      ar: "الأسعار المعروضة بالدينار الجزائري (دج) وقابلة للتغيير دون إشعار مسبق.\n\nطريقة الدفع الوحيدة المتاحة حاليًا هي الدفع عند الاستلام (COD).\n\nصور المنتجات تقريبية وقد تختلف بعض التفاصيل البسيطة (كاللون) عن المنتج الفعلي.\n\nيحق للزبون إلغاء الطلب قبل شحنه بالتواصل معنا مباشرة.\n\nباستخدامك لهذا الموقع وإتمام طلب، فإنك توافق على هذه الشروط.",
      fr: "Les prix affichés sont en dinars algériens (DA) et peuvent être modifiés sans préavis.\n\nLe seul mode de paiement disponible actuellement est le paiement à la livraison (COD).\n\nLes photos des produits sont indicatives et certains détails mineurs (comme la couleur) peuvent différer du produit réel.\n\nLe client a le droit d'annuler sa commande avant son expédition en nous contactant directement.\n\nEn utilisant ce site et en passant une commande, vous acceptez ces conditions."
    },
    faq_text: {
      ar: "🛒 كيف أطلب؟\nاختر المنتج، ثم اضغط \"اطلب الآن\" وأدخل معلوماتك (الاسم، الهاتف، الولاية، العنوان).\n\n💵 ما هي طريقة الدفع؟\nالدفع عند الاستلام فقط — تدفع نقدًا عند وصول الطلب لبابك، بلا حاجة لبطاقة بنكية أو دفع مسبق.\n\n🚚 كم يستغرق التوصيل؟\nيختلف حسب الولاية، عادة بين 2 إلى 4 أيام عمل.\n\n↩️ هل أقدر أرجع المنتج؟\nنعم، تواصل معنا عبر الهاتف أو واتساب قبل استلام الطلب أو خلال مدة قصيرة بعده، وسنوضح لك خطوات الإرجاع.",
      fr: "🛒 Comment commander ?\nChoisissez le produit, puis cliquez sur \"Commander\" et entrez vos informations (nom, téléphone, wilaya, adresse).\n\n💵 Quel est le mode de paiement ?\nPaiement à la livraison uniquement — vous payez en espèces à la réception de votre commande, sans carte bancaire ni paiement anticipé.\n\n🚚 Combien de temps prend la livraison ?\nCela varie selon la wilaya, généralement entre 2 et 4 jours ouvrables.\n\n↩️ Puis-je retourner le produit ?\nOui, contactez-nous par téléphone ou WhatsApp avant la réception de la commande ou peu après, et nous vous expliquerons les étapes du retour."
    },
    track_text: {
      ar: "لمتابعة حالة طلبك، تواصل معنا مباشرة عبر الهاتف أو واتساب مع ذكر اسمك ورقم هاتفك المسجل في الطلب، وسنعطيك آخر تحديث عن حالة التوصيل.",
      fr: "Pour suivre l'état de votre commande, contactez-nous directement par téléphone ou WhatsApp en indiquant votre nom et le numéro de téléphone utilisé lors de la commande, et nous vous donnerons la dernière mise à jour sur la livraison."
    },
    delivery_policy_text: {
      ar: "نوفر التوصيل إلى مختلف ولايات الجزائر عبر Noest وDHD، سواء إلى المنزل أو إلى المكتب حسب توفر الخدمة.\n\nتختلف تكلفة التوصيل حسب الولاية وطريقة الاستلام، وتظهر للزبون عند تأكيد الطلب.\n\nمدة التوصيل تقديرية وقد تختلف حسب الولاية وشركة التوصيل.\n\nفي حالة رفض أو عدم استلام الطلب، قد تُطبق رسوم الإرجاع حسب شركة التوصيل.",
      fr: "Nous livrons dans les différentes wilayas d'Algérie via Noest et DHD, à domicile ou au bureau selon la disponibilité du service.\n\nLe coût de la livraison varie selon la wilaya et le mode de réception, et il est indiqué au client lors de la confirmation de la commande.\n\nLe délai de livraison est estimatif et peut varier selon la wilaya et la société de livraison.\n\nEn cas de refus ou de non-réception de la commande, des frais de retour peuvent s'appliquer selon la société de livraison."
    },
    return_policy_text: {
      ar: "🔁 مدة الإرجاع\nيحق للزبون رفض الطلب أو طلب استرجاعه عند الاستلام مباشرة إذا كان المنتج تالفًا أو مختلفًا عمّا تم طلبه، أو خلال 48 ساعة من الاستلام بالتواصل معنا.\n\n✅ شروط قبول الإرجاع\nيكون المنتج بحالته الأصلية، غير مستعمل، وبكامل ملحقاته وتغليفه الأصلي.\n\n📞 كيفاش ندير الإرجاع؟\nتواصل معنا عبر الهاتف أو واتساب مع ذكر رقم الطلب وسبب الإرجاع، وسنرشدك لأقرب خطوة لاسترجاع المنتج أو استبداله.\n\n💵 الاسترجاع المالي\nبما أن الدفع يتم عند الاستلام (COD)، لا يوجد مبلغ مدفوع مسبقًا نرجعه؛ في حالة رفض المنتج قبل الدفع فلا تُطلب منك أي أموال.\n\n🚚 من يتحمل مصاريف الإرجاع؟\nإذا كان الإرجاع بسبب خطأ من المتجر (منتج تالف أو مختلف)، نتحمل نحن مصاريف الإرجاع. أما إذا كان الإرجاع برغبة الزبون فقط، فقد تُطبَّق رسوم إرجاع حسب شركة التوصيل.",
      fr: "🔁 Délai de retour\nLe client peut refuser la commande ou demander un retour dès la réception si le produit est endommagé ou différent de celui commandé, ou dans les 48 heures suivant la réception en nous contactant.\n\n✅ Conditions d'acceptation du retour\nLe produit doit être dans son état d'origine, non utilisé, avec tous ses accessoires et son emballage d'origine.\n\n📞 Comment faire un retour ?\nContactez-nous par téléphone ou WhatsApp en précisant le numéro de commande et le motif du retour, et nous vous guiderons vers la meilleure solution (retour ou échange).\n\n💵 Remboursement\nLe paiement se faisant à la livraison (COD), aucun montant n'est prépayé à rembourser ; en cas de refus du produit avant paiement, aucune somme ne vous est demandée.\n\n🚚 Qui prend en charge les frais de retour ?\nSi le retour est dû à une erreur du magasin (produit endommagé ou différent), nous prenons en charge les frais de retour. Si le retour est à la seule demande du client, des frais de retour peuvent s'appliquer selon la société de livraison."
    },

    detail_alt:        { ar: "تفاصيل المنتج",              fr: "Détails du produit" },
    detail_buy_now:    { ar: "⚡ اطلب الآن",               fr: "⚡ Commander" },
    detail_add_cart:   { ar: "🛒 أضف إلى السلة",           fr: "🛒 Ajouter au panier" },

    cart_title:            { ar: "🛒 سلة المشتريات",        fr: "🛒 Panier" },
    order_info_title:      { ar: "📦 معلومات الطلب",        fr: "📦 Informations de commande" },
    placeholder_name:      { ar: "الاسم واللقب *",          fr: "Nom et prénom *" },
    placeholder_phone:     { ar: "رقم الهاتف *",            fr: "Numéro de téléphone *" },
    placeholder_wilaya:    { ar: "اختر الولاية *",          fr: "Choisir la wilaya *" },
    placeholder_address:   { ar: "العنوان / البلدية *",     fr: "Adresse / Commune *" },
    delivery_method_label: { ar: "طريقة الاستلام",          fr: "Mode de réception" },
    ship_note_default:     { ar: "اختر الولاية لمعرفة سعر التوصيل.", fr: "Choisissez la wilaya pour connaître le prix de livraison." },
    confirm_button:        { ar: "✅ تأكيد الطلب", fr: "✅ Confirmer la commande" },

    cart_empty_title: { ar: "السلة فارغة 🛒",                         fr: "Votre panier est vide 🛒" },
    cart_empty_sub:   { ar: "اضغط على أي منتج لمشاهدة التفاصيل.",     fr: "Cliquez sur un produit pour voir les détails." },
    cart_per_unit:    { ar: "للقطعة",                                 fr: "l'unité" },

    summary_products: { ar: "مجموع المنتجات",  fr: "Sous-total produits" },
    summary_delivery: { ar: "التوصيل",         fr: "Livraison" },
    summary_total:    { ar: "المجموع النهائي", fr: "Total à payer" },

    // مفاتيح صفحة إتمام الطلب (تُكرَّر هنا حتى لا يظهر اسم المفتاح الخام إن لم يُطبَّق قاموس الصفحة)
    checkout_help_title: { ar: "تحتاج مساعدة؟", fr: "Besoin d\'aide ?" },
    show_more_products:    { ar: "إظهار المزيد ↓", fr: "Afficher plus ↓" },
    checkout_delivery_time:{ ar: "🚚 التوصيل خلال 2 إلى 4 أيام حسب الولاية", fr: "🚚 Livraison sous 2 à 4 jours selon la wilaya" },
    checkout_qty_label:    { ar: "الكمية", fr: "Quantité" },
    checkout_policy_link:  { ar: "↩️ سياسة الإرجاع والتوصيل", fr: "↩️ Politique de retour et de livraison" },
    checkout_trust_note:   { ar: "💵 الدفع عند الاستلام — لا تدفع شيئًا الآن", fr: "💵 Paiement à la livraison — rien à payer maintenant" },
    checkout_summary_title:{ ar: "ملخص الطلب", fr: "Résumé de la commande" },
    summary_price_label:   { ar: "سعر المنتج", fr: "Prix du produit" },
    summary_shipping_label:{ ar: "تكلفة التوصيل", fr: "Frais de livraison" },
    checkout_total_label:  { ar: "💰 المجموع الكلي", fr: "💰 Total à payer" },

    delivery_home_label:   { ar: "🏠 توصيل إلى المنزل",  fr: "🏠 Livraison à domicile" },
    delivery_office_label: { ar: "🏤 استلام من المكتب",  fr: "🏤 Retrait au bureau" },
    delivery_special_label: { ar: "🚚 توصيل خاص", fr: "🚚 Livraison spéciale" },
    delivery_special_note:  { ar: "طريقة توصيل خاصة بهذا المنتج", fr: "Mode de livraison spécial pour ce produit" },

    toast_added_cart:          { ar: "تمت إضافة المنتج إلى السلة ✅",              fr: "Produit ajouté au panier ✅" },
    toast_cart_empty:          { ar: "السلة فارغة ❌",                             fr: "Le panier est vide ❌" },
    toast_incomplete:          { ar: "أكمل معلومات الطلب ⚠️",                     fr: "Veuillez compléter les informations ⚠️" },
    toast_invalid_phone:       { ar: "رقم الهاتف غير صحيح ⚠️",                    fr: "Numéro de téléphone invalide ⚠️" },
    toast_delivery_unavailable:{ ar: "التوصيل غير متوفر لهذه الولاية ❌",         fr: "Livraison indisponible pour cette wilaya ❌" },
    toast_order_failed:        { ar: "تعذر إرسال الطلب، تحقق من الاتصال وحاول مجددًا ⚠️", fr: "Échec de l'envoi de la commande, vérifiez votre connexion et réessayez ⚠️" },
    toast_order_blocked:       { ar: "تعذّر تسجيل الطلب. إن كنت زبونًا حقيقيًا تواصل معنا هاتفيًا لإتمام طلبك", fr: "Impossible d'enregistrer la commande. Si vous êtes un vrai client, contactez-nous par téléphone pour finaliser votre commande" },
    toast_product_not_found:   { ar: "المنتج غير موجود",                          fr: "Produit introuvable" },
    toast_category_not_found:  { ar: "التصنيف غير موجود",                        fr: "Catégorie introuvable" },
    empty_products:            { ar: "لم نجد المنتج 🔎",                          fr: "Aucun produit trouvé 🔎" },
    search_placeholder:        { ar: "ابحث عن منتج...",                          fr: "Rechercher un produit..." },
    search_aria:               { ar: "بحث عن منتج",                              fr: "Rechercher un produit" },
    search_no_results:         { ar: "لا توجد نتائج مطابقة لبحثك 🔎",              fr: "Aucun résultat pour votre recherche 🔎" },
    search_results_for:        { ar: "نتائج البحث عن",                          fr: "Résultats pour" },
    search_results_title:      { ar: "نتائج البحث",                             fr: "Résultats de recherche" },
    badge_unavailable:         { ar: "غير متوفر",                                 fr: "Indisponible" },
    button_unavailable:        { ar: "غير متوفر حاليًا",                          fr: "Actuellement indisponible" },
    ship_unavailable_now:      { ar: "❌ التوصيل غير متوفر لهذه الولاية حالياً.", fr: "❌ Livraison actuellement indisponible pour cette wilaya." },
    ship_price_prefix:         { ar: "🚚 سعر التوصيل: ",                          fr: "🚚 Prix de livraison : " },
    alert_order_success:       { ar: "✅ تم تسجيل طلبك بنجاح",                    fr: "✅ Votre commande a été enregistrée avec succès" },

    aria_add_to_cart: { ar: "إضافة إلى السلة", fr: "Ajouter au panier" },
    buy_button:       { ar: "شراء",            fr: "Acheter" },
    order_now:          { ar: "⚡ اطلب الآن",       fr: "⚡ Commander" },
    delivery_available: { ar: "متوفر للتوصيل",     fr: "Livraison disponible" },
    back_to_store:    { ar: "← العودة للمتجر", fr: "← Retour à la boutique" },
    default_product_name: { ar: "منتج بدون اسم", fr: "Produit sans nom" },
    default_product_desc: { ar: "منتج متوفر في متجر Bazar Dzair.", fr: "Produit disponible sur Bazar Dzair." },

    lang_toggle_to_fr: { ar: "Français", fr: "Français" },
    lang_toggle_to_ar: { ar: "العربية",  fr: "العربية" },

    cat_back_to_store:   { ar: "العودة للمتجر",            fr: "Retour à la boutique" },
    cat_all:            { ar: "الكل",                    fr: "Tous" },
    cat_price_asc:       { ar: "السعر: الأقل أولاً",       fr: "Prix croissant" },
    cat_price_desc:      { ar: "السعر: الأعلى أولاً",       fr: "Prix décroissant" },
    cat_filter:          { ar: "تصفية",                    fr: "Filtrer" },
    cat_available_only:  { ar: "المتوفر فقط",               fr: "Disponibles uniquement" },
    cat_products_count:  { ar: "منتج",                     fr: "produits" },
    cat_empty:           { ar: "لا توجد منتجات مطابقة",      fr: "Aucun produit ne correspond" },
    cat_search_placeholder: { ar: "ابحث في هذا التصنيف...", fr: "Rechercher dans cette catégorie..." },

    currency_suffix: { ar: "دج", fr: "DA" }
  };

  var WILAYAS = [
    { code: "01", ar: "أدرار",          fr: "Adrar" },
    { code: "02", ar: "الشلف",          fr: "Chlef" },
    { code: "03", ar: "الأغواط",        fr: "Laghouat" },
    { code: "04", ar: "أم البواقي",     fr: "Oum El Bouaghi" },
    { code: "05", ar: "باتنة",          fr: "Batna" },
    { code: "06", ar: "بجاية",          fr: "Béjaïa" },
    { code: "07", ar: "بسكرة",          fr: "Biskra" },
    { code: "08", ar: "بشار",           fr: "Béchar" },
    { code: "09", ar: "البليدة",        fr: "Blida" },
    { code: "10", ar: "البويرة",        fr: "Bouira" },
    { code: "11", ar: "تمنراست",        fr: "Tamanrasset" },
    { code: "12", ar: "تبسة",           fr: "Tébessa" },
    { code: "13", ar: "تلمسان",         fr: "Tlemcen" },
    { code: "14", ar: "تيارت",          fr: "Tiaret" },
    { code: "15", ar: "تيزي وزو",       fr: "Tizi Ouzou" },
    { code: "16", ar: "الجزائر",        fr: "Alger" },
    { code: "17", ar: "الجلفة",         fr: "Djelfa" },
    { code: "18", ar: "جيجل",           fr: "Jijel" },
    { code: "19", ar: "سطيف",           fr: "Sétif" },
    { code: "20", ar: "سعيدة",          fr: "Saïda" },
    { code: "21", ar: "سكيكدة",         fr: "Skikda" },
    { code: "22", ar: "سيدي بلعباس",    fr: "Sidi Bel Abbès" },
    { code: "23", ar: "عنابة",          fr: "Annaba" },
    { code: "24", ar: "قالمة",          fr: "Guelma" },
    { code: "25", ar: "قسنطينة",        fr: "Constantine" },
    { code: "26", ar: "المدية",         fr: "Médéa" },
    { code: "27", ar: "مستغانم",        fr: "Mostaganem" },
    { code: "28", ar: "المسيلة",        fr: "M'Sila" },
    { code: "29", ar: "معسكر",          fr: "Mascara" },
    { code: "30", ar: "ورقلة",          fr: "Ouargla" },
    { code: "31", ar: "وهران",          fr: "Oran" },
    { code: "32", ar: "البيض",          fr: "El Bayadh" },
    { code: "33", ar: "إليزي",          fr: "Illizi" },
    { code: "34", ar: "برج بوعريريج",   fr: "Bordj Bou Arréridj" },
    { code: "35", ar: "بومرداس",        fr: "Boumerdès" },
    { code: "36", ar: "الطارف",         fr: "El Tarf" },
    { code: "37", ar: "تندوف",          fr: "Tindouf" },
    { code: "38", ar: "تيسمسيلت",       fr: "Tissemsilt" },
    { code: "39", ar: "الوادي",         fr: "El Oued" },
    { code: "40", ar: "خنشلة",          fr: "Khenchela" },
    { code: "41", ar: "سوق أهراس",      fr: "Souk Ahras" },
    { code: "42", ar: "تيبازة",         fr: "Tipaza" },
    { code: "43", ar: "ميلة",           fr: "Mila" },
    { code: "44", ar: "عين الدفلى",     fr: "Aïn Defla" },
    { code: "45", ar: "النعامة",        fr: "Naâma" },
    { code: "46", ar: "عين تموشنت",     fr: "Aïn Témouchent" },
    { code: "47", ar: "غرداية",         fr: "Ghardaïa" },
    { code: "48", ar: "غليزان",         fr: "Relizane" },
    { code: "49", ar: "تيميمون",        fr: "Timimoun" },
    { code: "50", ar: "برج باجي مختار", fr: "Bordj Badji Mokhtar" },
    { code: "51", ar: "أولاد جلال",     fr: "Ouled Djellal" },
    { code: "52", ar: "بني عباس",       fr: "Béni Abbès" },
    { code: "53", ar: "إن صالح",        fr: "In Salah" },
    { code: "54", ar: "إن قزام",        fr: "In Guezzam" },
    { code: "55", ar: "تقرت",           fr: "Touggourt" },
    { code: "56", ar: "جانت",           fr: "Djanet" },
    { code: "57", ar: "المغير",         fr: "El M'Ghair" },
    { code: "58", ar: "المنيعة",        fr: "El Meniaa" }
  ];

  var FR_PRODUCT_PATH = /^\/fr\/product\//;
  function isFrenchProductPath() {
    try { return FR_PRODUCT_PATH.test(location.pathname); } catch (_e) { return false; }
  }

  function getLang() {
    if (isFrenchProductPath()) return "fr";
    try {
      var v = localStorage.getItem(LANG_KEY);
      return v === "fr" ? "fr" : "ar";
    } catch (_e) { return "ar"; }
  }

  function setLang(lang) {
    lang = lang === "fr" ? "fr" : "ar";
    try { localStorage.setItem(LANG_KEY, lang); } catch (_e) {}

    if (lang === "ar" && isFrenchProductPath()) {
      location.href = location.pathname.replace(FR_PRODUCT_PATH, "/product/") + location.hash;
      return;
    }

    location.reload();
  }

  function toggleLang() {
    setLang(getLang() === "ar" ? "fr" : "ar");
  }

  function t(key) {
    var entry = UI_DICT[key];
    if (!entry) return key;
    var lang = getLang();
    return entry[lang] || entry.ar || key;
  }

  function applyStatic(root) {
    root = root || document;
    var lang = getLang();
    document.documentElement.setAttribute("lang", lang === "fr" ? "fr" : "ar");

    document.documentElement.setAttribute("dir", "rtl");

    root.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    root.querySelectorAll("[data-i18n-ph]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-ph");
      if (key) el.setAttribute("placeholder", t(key));
    });
    root.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-aria");
      if (key) el.setAttribute("aria-label", t(key));
    });
    root.querySelectorAll("[data-i18n-title]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-title");
      if (key) el.setAttribute("title", t(key));
    });
  }

  function translateProduct(p) {
    if (!p) return { name: "", description: "" };
    var lang = getLang();
    var name = p.name || t("default_product_name");
    var description = p.description || t("default_product_desc");
    if (lang === "fr") {
      if (p.name_fr && String(p.name_fr).trim()) name = p.name_fr;
      else if (p.name) {
        // لا يوجد name_fr: نستعمل ترجمة تلقائية مخزّنة، أو نطلبها في الخلفية ونُبقي العربية مؤقتًا
        var auto = autoName(p.name);
        if (auto) name = auto;
      }
      if (p.description_fr && String(p.description_fr).trim()) description = p.description_fr;
    }
    return { name: name, description: description };
  }

  // ===== ترجمة تلقائية احتياطية لعناوين المنتجات (عند غياب name_fr) =====
  // الأولوية دائمًا لـ name_fr اليدوي من الأدمن. النتيجة تُخزَّن في localStorage مرتبطة بالنص العربي،
  // وعند وصول الترجمة نستبدل النص في الصفحة مباشرة دون إعادة بناء الواجهة.
  var NAME_CACHE_PREFIX = "bazarNameFr:";
  var nameQueue = [], nameQueued = {}, nameBusy = false, nameQuotaHit = false, nameFlushTimer = null;
  var nameDone = {};   // ar -> fr (هذه الجلسة)
  var nameMapReady = false;
  var NAME_MAP_KEY = "bazarNameFrMap";
  var FS_PRODUCTS_URL = "https://firestore.googleapis.com/v1/projects/bazar-dzair-33816/databases/(default)/documents/products";

  // خريطة {الاسم العربي: الاسم الفرنسي} من حقل name_fr في Firestore مباشرة (حقلان فقط، خفيفة).
  // السبب: كتالوج الـ Worker قد لا يُرجع name_fr، بينما صفحات المنتج تقرؤه من Firestore.
  (function loadNameMap() {
    if (getLang() !== "fr") return;
    try {
      var cached = JSON.parse(localStorage.getItem(NAME_MAP_KEY) || "null");
      if (cached && typeof cached === "object") {
        for (var k in cached) if (cached.hasOwnProperty(k) && cached[k]) nameDone[k] = cached[k];
      }
    } catch (_e) {}
    var fresh = {};
    function page(token) {
      var url = FS_PRODUCTS_URL + "?pageSize=300&mask.fieldPaths=name&mask.fieldPaths=name_fr" +
        (token ? "&pageToken=" + encodeURIComponent(token) : "");
      return fetch(url).then(function (r) { if (!r.ok) throw new Error("fs " + r.status); return r.json(); })
        .then(function (d) {
          (d.documents || []).forEach(function (doc) {
            var f = doc.fields || {};
            var ar = f.name && f.name.stringValue ? String(f.name.stringValue).trim() : "";
            var fr = f.name_fr && f.name_fr.stringValue ? String(f.name_fr.stringValue).trim() : "";
            if (ar && fr) fresh[ar] = fr;
          });
          return d.nextPageToken ? page(d.nextPageToken) : null;
        });
    }
    page(null).then(function () {
      for (var k in fresh) if (fresh.hasOwnProperty(k)) nameDone[k] = fresh[k];
      try { localStorage.setItem(NAME_MAP_KEY, JSON.stringify(fresh)); } catch (_e) {}
      scheduleNameFlush();
    }).catch(function () {}).then(function () {
      nameMapReady = true;
      pumpNames();
    });
  })();

  function hasArabic(str) { return /[\u0600-\u06FF]/.test(str); }

  function autoName(ar) {
    ar = String(ar || "").trim();
    if (!ar || !hasArabic(ar)) return "";
    if (nameDone[ar]) return nameDone[ar];
    try {
      var c = localStorage.getItem(NAME_CACHE_PREFIX + ar);
      if (c) { nameDone[ar] = c; return c; }
    } catch (_e) {}
    if (!nameQueued[ar] && !nameQuotaHit) {
      nameQueued[ar] = true;
      nameQueue.push(ar);
      pumpNames();
    }
    return "";
  }

  function pumpNames() {
    if (!nameMapReady || nameBusy || !nameQueue.length || nameQuotaHit) return;
    var ar = nameQueue.shift();
    if (nameDone[ar]) { setTimeout(pumpNames, 0); return; }
    nameBusy = true;
    var url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(ar.slice(0, 450)) + "&langpair=ar|fr";
    fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var out = d && d.responseData && d.responseData.translatedText;
      var status = d && Number(d.responseStatus);
      // رسالة الحد اليومي تأتي بحالة 429 أو نص يحتوي MYMEMORY WARNING
      if (!out || (status && status !== 200) || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) {
        if (status === 429 || /MYMEMORY WARNING/i.test(String(out || ""))) nameQuotaHit = true;
        return;
      }
      out = String(out).replace(/\s+/g, " ").trim();
      if (!out || hasArabic(out)) return;
      nameDone[ar] = out;
      try { localStorage.setItem(NAME_CACHE_PREFIX + ar, out); } catch (_e) {}
      scheduleNameFlush();
    }).catch(function () {}).then(function () {
      nameBusy = false;
      setTimeout(pumpNames, 300);
    });
  }

  function scheduleNameFlush() {
    if (nameFlushTimer) return;
    nameFlushTimer = setTimeout(function () { nameFlushTimer = null; flushNames(); }, 150);
  }

  function flushNames() {
    if (getLang() !== "fr" || !document.body) return;
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, hits = [];
    while ((n = w.nextNode())) {
      var tx = n.nodeValue && n.nodeValue.trim();
      if (tx && nameDone[tx]) hits.push([n, tx]);
    }
    hits.forEach(function (h) { h[0].nodeValue = h[0].nodeValue.replace(h[1], nameDone[h[1]]); });
    var imgs = document.querySelectorAll("img[alt]");
    for (var i = 0; i < imgs.length; i++) {
      var a = (imgs[i].getAttribute("alt") || "").trim();
      if (a && nameDone[a]) imgs[i].setAttribute("alt", nameDone[a]);
    }
  }

  // ===== ضمان تذييل فرنسي كامل (روابط مهمة + خدمة الزبائن) =====
  // قد تعيد دالة الصفحة رسم القوائم بالنصوص العربية القادمة من Firestore بعد تحويل اللغة؛
  // نراقب التذييل ونعيد القوائم الفرنسية متى ظهرت عربية.
  function frenchFooter() {
    if (getLang() !== "fr") return;
    var imp = document.getElementById("importantFooterList");
    var cus = document.getElementById("customerFooterList");
    if (!imp || !cus) return;
    function build(type, rows) {
      return rows.map(function (r, i) {
        return '<li><button type="button" class="footer-toggle" data-footer-type="' + type +
          '" data-footer-index="' + i + '">' + esc(t(r[0])) + '</button><div class="footer-link-text">' +
          esc(t(r[1])) + "</div></li>";
      }).join("");
    }
    function esc(x) {
      return String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    var b1 = imp.querySelector(".footer-toggle"), b2 = cus.querySelector(".footer-toggle");
    if (!b1 || b1.textContent !== t("footer_about")) {
      imp.innerHTML = build("important", [["footer_about", "about_text"], ["footer_privacy", "privacy_text"], ["footer_terms", "terms_text"]]);
    }
    if (!b2 || b2.textContent !== t("footer_faq") || cus.children.length !== 4) {
      cus.innerHTML = build("customer", [["footer_faq", "faq_text"], ["footer_track", "track_text"], ["footer_delivery_policy", "delivery_policy_text"], ["footer_return_policy", "return_policy_text"]]);
    }
  }

  function initFrenchGuards() {
    if (getLang() !== "fr") return;
    frenchFooter();
    var f = document.getElementById("footer");
    if (f && window.MutationObserver) {
      new MutationObserver(function () { frenchFooter(); }).observe(f, { childList: true, subtree: true });
    }
    if (document.body && window.MutationObserver) {
      var pend = null;
      new MutationObserver(function () {
        if (pend) return;
        pend = setTimeout(function () { pend = null; flushNames(); }, 200);
      }).observe(document.body, { childList: true, subtree: true });
    }
    flushNames();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initFrenchGuards);
  else initFrenchGuards();

  function wilayaNameFor(code, lang) {
    lang = lang === "fr" ? "fr" : "ar";
    var w = WILAYAS.filter(function (x) { return x.code === code; })[0];
    if (!w) return "";
    return w[lang];
  }

  function wilayaOptionLabel(code, lang) {
    var name = wilayaNameFor(code, lang);
    return name ? (code + " - " + name) : code;
  }

  function formatMoney(n) {
    var lang = getLang();
    var num = Number(n) || 0;

    var localeStr = num.toLocaleString("en-US", { maximumFractionDigits: 2 }).replace(/,/g, " ");
    if (lang === "fr") localeStr = localeStr.replace(".", ",");

    return "\u2066" + localeStr + " " + t("currency_suffix") + "\u2069";
  }

  global.BazarI18n = {
    LANG_KEY: LANG_KEY,
    WILAYAS: WILAYAS,
    getLang: getLang,
    setLang: setLang,
    toggleLang: toggleLang,
    t: t,
    applyStatic: applyStatic,
    translateProduct: translateProduct,
    wilayaNameFor: wilayaNameFor,
    wilayaOptionLabel: wilayaOptionLabel,
    formatMoney: formatMoney
  };
})(window);
