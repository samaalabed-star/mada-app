/* ============================================================================
   مَدى | النواة المشتركة للبيانات والمحاسبة (Shared Store & Accounting Engine)
   تستخدمها نسخة العملاء (/) وبوابة الإدارة والموظفين (/admin/) معاً
   لتتزامن الطلبات والفواتير والقيود والأرصدة فوراً في نفس المتصفح.
   ============================================================================ */

window.MadaStore = (() => {
  'use strict';

  const STORAGE_KEY = 'mada_platform_state_v3';

  const PERMISSIONS = [
    { key: 'view_reports', title: 'عرض التقارير والمؤشرات', desc: 'لوحة القيادة العامة والإحصائيات' },
    { key: 'manage_accounting', title: 'النظام المحاسبي الكامل', desc: 'اليوميات، القيود، الفواتير، الأرصدة، العمولات والأرباح' },
    { key: 'manage_orders', title: 'مراجعة الطلبات والإيصالات', desc: 'اعتماد/رفض الطلبات وتوليد الفواتير تلقائياً' },
    { key: 'manage_users', title: 'إدارة حسابات العملاء', desc: 'تفعيل/إيقاف/حظر العملاء وتعديل باقاتهم وحدودهم' },
    { key: 'manage_store', title: 'إدارة المتجر والأسعار', desc: 'إضافة وتعديل وحذف وتسعير المنتجات الرقمية' },
    { key: 'manage_services', title: 'إدارة بند الخدمات', desc: 'إضافة وتعديل وحذف وتسعير الخدمات' },
    { key: 'manage_plans', title: 'إدارة الباقات والأسعار', desc: 'تعديل الأسعار، الحدود، المساحة، والخصومات' },
    { key: 'manage_categories', title: 'إدارة الأقسام الافتراضية', desc: 'إضافة وتعديل وإعادة ترتيب الأقسام' },
    { key: 'manage_announcements', title: 'الإشعارات والعروض', desc: 'إرسال تنبيهات وعروض لنسخة العملاء' },
    { key: 'manage_settings', title: 'إعدادات النظام والمحافظ', desc: 'العملة، سعر الصرف، واتساب، ونسبة العمولات' },
    { key: 'manage_staff', title: 'الموظفون والصلاحيات', desc: 'إضافة موظفين وتحديد صلاحية ونسبة عمولة كل موظف' }
  ];

  const ALL_PERM_KEYS = PERMISSIONS.map(p => p.key);

  const ROLE_PRESETS = {
    super_admin: { label: 'مديرة عامة', perms: [...ALL_PERM_KEYS] },
    accountant: { label: 'محاسب مالي', perms: ['view_reports', 'manage_accounting', 'manage_orders'] },
    orders_sales: { label: 'مسؤول مبيعات وطلبات', perms: ['view_reports', 'manage_orders', 'manage_store', 'manage_services'] },
    support: { label: 'دعم فني ومتابعة عملاء', perms: ['manage_users', 'manage_orders', 'manage_announcements'] },
    content: { label: 'إدارة محتوى وأقسام', perms: ['manage_store', 'manage_services', 'manage_categories', 'manage_announcements'] }
  };

  const DEFAULT_ACCOUNTS = [
    // الأصول (الخزينة والمحافظ)
    { code: '1010', name: 'الصندوق النقدي', type: 'asset', system: true },
    { code: '1020', name: 'بنك الكريمي (حوالة/ام فلوس)', type: 'asset', pmId: 'pm_kuraimi', system: true },
    { code: '1030', name: 'محفظة ون كاش (OneCash)', type: 'asset', pmId: 'pm_onecash', system: true },
    { code: '1040', name: 'محفظة جيب (Jeeb)', type: 'asset', pmId: 'pm_jeeb', system: true },
    { code: '1100', name: 'ذمم العملاء المدينة', type: 'asset', system: true },
    // الالتزامات
    { code: '2010', name: 'عمولات مستحقة للموظفين', type: 'liability', system: true },
    // حقوق الملكية
    { code: '3010', name: 'رأس المال الافتتاحي', type: 'equity', system: true },
    // الإيرادات
    { code: '4010', name: 'إيرادات اشتراكات الباقات', type: 'revenue', system: true },
    { code: '4020', name: 'إيرادات المتجر الرقمي', type: 'revenue', system: true },
    { code: '4030', name: 'إيرادات الخدمات الرقمية', type: 'revenue', system: true },
    { code: '4090', name: 'إيرادات أخرى', type: 'revenue', system: true },
    // المصروفات
    { code: '5010', name: 'مصروف العمولات', type: 'expense', system: true },
    { code: '5020', name: 'مصروفات الاستضافة والتقنية', type: 'expense', system: true },
    { code: '5030', name: 'مصروفات التسويق والإعلانات', type: 'expense', system: true },
    { code: '5040', name: 'رواتب ومكافآت', type: 'expense', system: true },
    { code: '5090', name: 'مصروفات تشغيلية عامة', type: 'expense', system: true }
  ];

  const ACCOUNT_TYPE_LABELS = {
    asset: 'أصول',
    liability: 'التزامات',
    equity: 'حقوق ملكية',
    revenue: 'إيرادات',
    expense: 'مصروفات'
  };

  const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const esc = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const safeUrl = (url) => {
    const u = String(url || '').trim();
    if (!u) return '';
    if (u.startsWith('data:image/') || u.startsWith('./') || u.startsWith('../') || u.startsWith('/')) return u;
    if (/^https?:\/\//i.test(u)) return u;
    return `https://${u}`;
  };

  function formatArabicCount(n, forms, adjective) {
    const num = Number(n) || 0;
    if (num === 0) return `لا توجد ${forms.plural}`;
    if (num === 1) return `${forms.singular} واحد${adjective ? ' ' + adjective.s : ''}`;
    if (num === 2) return `${forms.dual}${adjective ? ' ' + adjective.d : ''}`;
    if (num >= 3 && num <= 10) return `${num} ${forms.plural}${adjective ? ' ' + adjective.p : ''}`;
    return `${num} ${forms.acc}${adjective ? ' ' + adjective.s : ''}`;
  }

  function formatItemsCount(n) {
    return formatArabicCount(
      n,
      { singular: 'عنصر', dual: 'عنصران', plural: 'عناصر', acc: 'عنصراً' },
      { s: 'محفوظ', d: 'محفوظان', p: 'محفوظة' }
    );
  }

  function formatCatsCount(n) {
    return formatArabicCount(n, { singular: 'قسم', dual: 'قسمان', plural: 'أقسام', acc: 'قسماً' });
  }

  function parseTags(raw) {
    const seen = new Set();
    return String(raw || '')
      .split(/[,،]+/)
      .map(t => t.trim())
      .filter(t => {
        if (!t) return false;
        const k = t.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }

  function formatDate(ts) {
    try {
      return new Intl.DateTimeFormat('ar-YE', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(ts));
    } catch {
      return new Date(ts).toISOString().slice(0, 10);
    }
  }

  function formatDateTime(ts) {
    try {
      return new Intl.DateTimeFormat('ar-YE', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch {
      return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function getDefaultState() {
    const now = Date.now();
    return {
      theme: 'light',
      currentCustomerId: 'u_cust_free',
      currentStaffSessionId: null, // null until logged in on /admin/
      settings: {
        brandName: 'مَدى',
        brandTag: 'مكتبتك الرقمية للجميع',
        currency: 'ر.ي',
        secondaryCurrency: '$',
        exchangeRate: 530,
        showSecondaryPrice: true,
        whatsappNumber: '967770000000',
        defaultCommissionPct: 10,
        invoicePrefix: 'INV-2026-',
        journalPrefix: 'JE-',
        pinCode: '1234',
        taxPct: 0
      },
      paymentMethods: [
        { id: 'pm_kuraimi', accountCode: '1020', name: 'بنك الكريمي (حوالة/ام فلوس)', accountName: 'منصة مَدى الرقمية', accountNumber: '3040506070', active: true },
        { id: 'pm_onecash', accountCode: '1030', name: 'محفظة ون كاش (OneCash)', accountName: 'مَدى للخدمات الرقمية', accountNumber: '770000111', active: true },
        { id: 'pm_jeeb', accountCode: '1040', name: 'محفظة جيب (Jeeb)', accountName: 'مَدى', accountNumber: '770000222', active: true },
        { id: 'pm_cash', accountCode: '1010', name: 'الصندوق النقدي', accountName: 'الإدارة المالية', accountNumber: 'CASH', active: true }
      ],
      plans: [
        {
          id: 'free',
          name: 'الباقة المجانية',
          price: 0,
          cycle: 'مجاناً للأبد',
          maxItems: 25,
          maxStorageMB: 50,
          allowPin: true,
          cloudSync: false,
          storeDiscount: 0,
          badge: 'للبداية',
          featured: false,
          features: ['حفظ حتى 25 عنصراً منظماً', 'تخزين محلي آمن 50 ميجابايت', 'تصدير واستعادة نسخة احتياطية', 'قفل خصوصية للأقسام الحساسة']
        },
        {
          id: 'plus',
          name: 'مَدى بلس',
          price: 2500,
          cycle: 'شهرياً',
          maxItems: 300,
          maxStorageMB: 500,
          allowPin: true,
          cloudSync: true,
          storeDiscount: 10,
          badge: 'الأكثر طلباً',
          featured: true,
          features: ['حفظ حتى 300 عنصر منظم', 'تخزين سحابي 500 ميجابايت ومزامنة', 'نسخ احتياطي تلقائي مستمر', 'خصم 10% على المتجر الرقمي']
        },
        {
          id: 'pro',
          name: 'مَدى برو',
          price: 6000,
          cycle: 'شهرياً',
          maxItems: 2000,
          maxStorageMB: 2048,
          allowPin: true,
          cloudSync: true,
          storeDiscount: 20,
          badge: 'للمحترفين والأعمال',
          featured: false,
          features: ['حفظ حتى 2,000 عنصر', 'تخزين سحابي 2 جيجابايت', 'أولوية في الدعم وتنفيذ الخدمات', 'خصم 20% على القوالب والمجموعات']
        }
      ],
      categories: [
        { id: 'cat_faith', name: 'أدعية ومحتوى ديني', icon: '🤲', sortOrder: 1, isDefault: true, locked: false },
        { id: 'cat_growth', name: 'تطوير الذات والتعلم', icon: '🌱', sortOrder: 2, isDefault: true, locked: false },
        { id: 'cat_work', name: 'عمل ومشاريع', icon: '💼', sortOrder: 3, isDefault: true, locked: false },
        { id: 'cat_cook', name: 'طبخ ووصفات', icon: '🍲', sortOrder: 4, isDefault: true, locked: false },
        { id: 'cat_health', name: 'صحة ومعلومات طبية', icon: '🩺', sortOrder: 5, isDefault: true, locked: true },
        { id: 'cat_tech', name: 'تقنية وأدوات', icon: '💻', sortOrder: 6, isDefault: true, locked: false },
        { id: 'cat_media', name: 'أفلام ومسلسلات', icon: '🎬', sortOrder: 7, isDefault: true, locked: false },
        { id: 'cat_sport', name: 'رياضة ولياقة', icon: '⚽', sortOrder: 8, isDefault: true, locked: false },
        { id: 'cat_style', name: 'أناقة وتنسيق', icon: '✨', sortOrder: 9, isDefault: true, locked: false }
      ],
      items: [
        {
          id: 'item_1',
          type: 'link',
          title: 'دليل تنظيم المهام اليومية بأسلوب بسيط',
          categoryId: 'cat_growth',
          url: 'https://developer.mozilla.org/ar/',
          image: './assets/pack-productivity.jpg',
          description: 'مرجع عملي يساعد على ترتيب الأولويات الأسبوعية ومتابعة الأهداف الشخصية والمهنية بهدوء.',
          tags: ['تنظيم', 'إنتاجية', 'تخطيط'],
          favorite: true,
          sizeKB: 180,
          createdAt: now - 86400000 * 3
        },
        {
          id: 'item_2',
          type: 'note',
          title: 'خطة تطوير مشروعي الرقمي للربع القادم',
          categoryId: 'cat_work',
          url: '',
          image: '',
          description: '1) إطلاق المتجر الرقمي بالمجموعات الجاهزة. 2) تفعيل قسم الخدمات للعملاء. 3) تجهيز نسخة الجوال.',
          tags: ['مشاريع', 'أفكار', 'دخل'],
          favorite: true,
          sizeKB: 12,
          createdAt: now - 86400000 * 2
        },
        {
          id: 'item_3',
          type: 'image',
          title: 'أفكار وجبات متوازنة وسريعة التحضير',
          categoryId: 'cat_cook',
          url: '',
          image: './assets/pack-recipes.jpg',
          description: 'مجموعة صور ووصفات ملهمة لتحضير وجبات صحية ولذيذة بأقل وقت ومجهود.',
          tags: ['طبخ', 'صحي', 'وصفات'],
          favorite: false,
          sizeKB: 420,
          createdAt: now - 86400000 * 1
        },
        {
          id: 'item_4',
          type: 'note',
          title: 'قائمة الفيتامينات والمواعيد الطبية',
          categoryId: 'cat_health',
          url: '',
          image: '',
          description: 'ملاحظة خاصة ومحمية بقفل القسم لحفظ المواعيد والتفاصيل الصحية بعيداً عن التصفح العام.',
          tags: ['صحة', 'مواعيد'],
          favorite: false,
          sizeKB: 8,
          createdAt: now - 3600000 * 8
        }
      ],
      products: [
        {
          id: 'prod_productivity',
          title: 'حقيبة الإنتاجية وتنظيم الوقت 2026',
          category: 'قوالب ومخططات',
          description: 'قوالب جاهزة لتخطيط الأسبوع والأهداف والميزانية الشخصية مع روابط أدوات مجانية مختارة.',
          price: 3500,
          oldPrice: 5000,
          commissionPct: 10,
          fileType: 'PDF + مجموعة روابط',
          cover: './assets/pack-productivity.jpg',
          badge: 'الأكثر مبيعاً',
          active: true,
          salesCount: 28,
          packItems: [
            { title: 'قالب التخطيط الأسبوعي الذكي', type: 'note', categoryId: 'cat_growth', description: 'قسم أسبوعك إلى 3 أولويات رئيسية، مهام يومية، ومراجعة سريعة مساء الجمعة.', tags: ['تخطيط', 'أسبوعي'] },
            { title: 'قائمة أدوات التنظيم المجانية', type: 'link', categoryId: 'cat_tech', url: 'https://www.notion.so', description: 'أفضل الأدوات المجانية لإدارة المهام والملاحظات والمشاريع.', tags: ['أدوات', 'تقنية'] }
          ]
        },
        {
          id: 'prod_recipes',
          title: 'مجموعة الوصفات الصحية وتجهيز الوجبات',
          category: 'أسلوب حياة',
          description: 'أكثر من 35 وصفة عربية وعالمية متوازنة مع جدول مشتريات أسبوعي جاهز للاستخدام.',
          price: 2000,
          oldPrice: 0,
          commissionPct: 10,
          fileType: 'PDF + حزمة للمكتبة',
          cover: './assets/pack-recipes.jpg',
          badge: 'مجموعة جاهزة',
          active: true,
          salesCount: 19,
          packItems: [
            { title: 'جدول الوجبات المتوازن للأسبوع', type: 'note', categoryId: 'cat_cook', description: 'إفطار، غداء، عشاء، ووجبات خفيفة محسوبة لتوفير الوقت والتكلفة.', tags: ['وصفات', 'جدول'] }
          ]
        },
        {
          id: 'prod_business',
          title: 'دليل إطلاق مشروعك الرقمي وصناعة الدخل',
          category: 'أعمال وتسويق',
          description: 'خارطة طريق عملية لتصميم منتج رقمي، تسعيره، التسويق له، وإدارة طلبات العملاء باحتراف.',
          price: 4500,
          oldPrice: 6500,
          commissionPct: 12,
          fileType: 'PDF + قوالب عمل',
          cover: './assets/pack-business.jpg',
          badge: 'عرض خاص',
          active: true,
          salesCount: 14,
          packItems: [
            { title: 'قائمة فحص إطلاق متجر رقمي', type: 'note', categoryId: 'cat_work', description: 'تأكد من الأسعار، وسائل التحويل، رسائل الترحيب، وخطة النشر قبل الإطلاق.', tags: ['مشروع', 'إطلاق'] },
            { title: 'أفكار منتجات رقمية عالية الطلب', type: 'note', categoryId: 'cat_work', description: 'أدلة PDF، مجموعات روابط منظمة، قوالب جداول، واشتراكات شهرية.', tags: ['دخل', 'أفكار'] }
          ]
        }
      ],
      services: [
        {
          id: 'srv_setup',
          title: 'تجهيز وتنظيم مكتبة مَدى خاصة بك',
          icon: '🗂️',
          description: 'نصمم لك هيكل أقسام مخصص، نرتب روابطك وملاحظاتك ومشاريعك بالكامل ونجهزها للاستخدام الفوري.',
          price: 5000,
          commissionPct: 15,
          duration: '24 - 48 ساعة',
          badge: 'شائع',
          active: true,
          ordersCount: 11
        },
        {
          id: 'srv_consult',
          title: 'استشارة إطلاق مشروعك الرقمي',
          icon: '💡',
          description: 'جلسة توجيهية عملية حول فكرتك، التسعير، خطة الربح، وأفضل الأدوات المجانية لإطلاقها.',
          price: 7500,
          commissionPct: 15,
          duration: '60 دقيقة عبر واتساب',
          badge: 'استشارة',
          active: true,
          ordersCount: 7
        },
        {
          id: 'srv_pack',
          title: 'تصميم قالب أو دليل PDF مخصص',
          icon: '📘',
          description: 'ننشئ لك دليلاً رقمياً أو مجموعة قوالب مصممة بهويتك لتستخدمها أو تبيعها مباشرة لعملائك.',
          price: 12000,
          commissionPct: 12,
          duration: '3 - 5 أيام عمل',
          badge: 'احترافي',
          active: true,
          ordersCount: 5
        }
      ],
      users: [
        { id: 'u_cust_free', username: 'tariq', password: '123', name: 'طارق المنصوري', email: 'tariq@example.com', phone: '771112233', planId: 'free', status: 'active', expiresAt: null, customMaxItems: null, storageMB: 14, ordersCount: 1, joinedAt: now - 86400000 * 14 },
        { id: 'u_cust_pro', username: 'noura', password: '123', name: 'نورة العولقي', email: 'noura@example.com', phone: '772223344', planId: 'pro', status: 'active', expiresAt: now + 86400000 * 24, customMaxItems: null, storageMB: 340, ordersCount: 4, joinedAt: now - 86400000 * 42 },
        { id: 'u_3', username: 'khaled', password: '123', name: 'خالد السقاف', email: 'khaled@example.com', phone: '773334455', planId: 'plus', status: 'active', expiresAt: now + 86400000 * 11, customMaxItems: null, storageMB: 128, ordersCount: 2, joinedAt: now - 86400000 * 28 },
        { id: 'u_4', username: 'reem', password: '123', name: 'ريم باوزير', email: 'reem@example.com', phone: '774445566', planId: 'free', status: 'suspended', expiresAt: null, customMaxItems: 50, storageMB: 49, ordersCount: 1, joinedAt: now - 86400000 * 60 }
      ],
      staff: [
        {
          id: 'st_admin',
          username: 'sama',
          password: '123456',
          name: 'سما (المديرة العامة)',
          email: 'sama@mada.app',
          title: 'مالكة المنصة ومديرة عامة',
          preset: 'super_admin',
          commissionPct: 0,
          active: true,
          locked: true,
          permissions: [...ALL_PERM_KEYS]
        },
        {
          id: 'st_orders',
          username: 'ahmed',
          password: '123456',
          name: 'أحمد يحيى',
          email: 'ahmed@mada.app',
          title: 'مسؤول المبيعات والطلبات',
          preset: 'orders_sales',
          commissionPct: 10,
          active: true,
          locked: false,
          permissions: ['view_reports', 'manage_orders', 'manage_store', 'manage_services']
        },
        {
          id: 'st_acc',
          username: 'accountant',
          password: '123456',
          name: 'سالم العطار',
          email: 'finance@mada.app',
          title: 'محاسب مالي',
          preset: 'accountant',
          commissionPct: 0,
          active: true,
          locked: false,
          permissions: ['view_reports', 'manage_accounting', 'manage_orders']
        }
      ],
      orders: [
        {
          id: 'ord_101',
          userId: 'u_cust_free',
          userName: 'طارق المنصوري',
          kind: 'product',
          refId: 'prod_productivity',
          title: 'حقيبة الإنتاجية وتنظيم الوقت 2026',
          amount: 3500,
          paymentMethod: 'محفظة ون كاش (OneCash)',
          paymentMethodId: 'pm_onecash',
          referenceNo: 'OC-984312',
          receiptData: '',
          notes: 'تم التحويل اليوم صباحاً',
          assignedStaffId: 'st_orders',
          status: 'pending',
          rejectReason: '',
          invoiceId: null,
          createdAt: now - 3600000 * 5
        },
        {
          id: 'ord_102',
          userId: 'u_3',
          userName: 'خالد السقاف',
          kind: 'plan',
          refId: 'plus',
          title: 'اشتراك مَدى بلس (شهري)',
          amount: 2500,
          paymentMethod: 'بنك الكريمي (حوالة/ام فلوس)',
          paymentMethodId: 'pm_kuraimi',
          referenceNo: 'KR-551908',
          receiptData: '',
          notes: '',
          assignedStaffId: 'st_orders',
          status: 'approved',
          rejectReason: '',
          invoiceId: 'inv_seed_1',
          createdAt: now - 86400000 * 6
        },
        {
          id: 'ord_103',
          userId: 'u_cust_pro',
          userName: 'نورة العولقي',
          kind: 'service',
          refId: 'srv_setup',
          title: 'تجهيز وتنظيم مكتبة مَدى خاصة بك',
          amount: 5000,
          paymentMethod: 'محفظة جيب (Jeeb)',
          paymentMethodId: 'pm_jeeb',
          referenceNo: 'JB-204119',
          receiptData: '',
          notes: 'أرغب في ترتيب قسم المشاريع والدراسة أولاً.',
          assignedStaffId: 'st_orders',
          status: 'approved',
          rejectReason: '',
          invoiceId: 'inv_seed_2',
          createdAt: now - 86400000 * 3
        }
      ],
      announcements: [
        {
          id: 'ann_1',
          title: 'إطلاق المتجر الرقمي وقسم الخدمات في مَدى',
          body: 'تصفّح الآن المجموعات الجاهزة والقوالب الرقمية، أو اطلب خدمة تجهيز مكتبة خاصة بك مع تفعيل فوري بعد مراجعة التحويل.',
          target: 'all',
          active: true,
          createdAt: now - 86400000 * 2
        },
        {
          id: 'ann_2',
          title: 'خصم 30% على حقيبة الإنتاجية للأعضاء الجدد',
          body: 'استفد من العرض المؤقت لفترة محدودة داخل قسم المتجر الرقمي.',
          target: 'free',
          active: true,
          createdAt: now - 3600000 * 10
        }
      ],
      // ============ النظام المحاسبي الكامل ============
      accounting: {
        accounts: DEFAULT_ACCOUNTS.map(a => ({ ...a })),
        journalSeq: 5,
        invoiceSeq: 3,
        journalEntries: [
          {
            id: 'je_seed_1',
            entryNo: 'JE-0001',
            date: now - 86400000 * 15,
            description: 'إيداع رأس مال افتتاحي في الصندوق النقدي',
            reference: 'INIT',
            source: 'manual',
            lines: [
              { accountCode: '1010', debit: 20000, credit: 0 },
              { accountCode: '3010', debit: 0, credit: 20000 }
            ]
          },
          {
            id: 'je_seed_2',
            entryNo: 'JE-0002',
            date: now - 86400000 * 6,
            description: 'تحصيل فاتورة INV-2026-0001 — اشتراك مَدى بلس (خالد السقاف)',
            reference: 'INV-2026-0001',
            source: 'order',
            lines: [
              { accountCode: '1020', debit: 2500, credit: 0 },
              { accountCode: '4010', debit: 0, credit: 2500 }
            ]
          },
          {
            id: 'je_seed_3',
            entryNo: 'JE-0003',
            date: now - 86400000 * 3,
            description: 'تحصيل فاتورة INV-2026-0002 — خدمة تجهيز مكتبة (نورة العولقي)',
            reference: 'INV-2026-0002',
            source: 'order',
            lines: [
              { accountCode: '1040', debit: 5000, credit: 0 },
              { accountCode: '4030', debit: 0, credit: 5000 }
            ]
          },
          {
            id: 'je_seed_4',
            entryNo: 'JE-0004',
            date: now - 86400000 * 3,
            description: 'استحقاق عمولات مبيعات للموظف أحمد يحيى (INV-2026-0001 و INV-2026-0002)',
            reference: 'COMM-SEED',
            source: 'commission',
            lines: [
              { accountCode: '5010', debit: 1000, credit: 0 },
              { accountCode: '2010', debit: 0, credit: 1000 }
            ]
          },
          {
            id: 'je_seed_5',
            entryNo: 'JE-0005',
            date: now - 86400000 * 2,
            description: 'مصروف إعلان ممول على منصات التواصل',
            reference: 'EXP-01',
            source: 'expense',
            lines: [
              { accountCode: '5030', debit: 1500, credit: 0 },
              { accountCode: '1010', debit: 0, credit: 1500 }
            ]
          }
        ],
        invoices: [
          {
            id: 'inv_seed_1',
            invoiceNo: 'INV-2026-0001',
            orderId: 'ord_102',
            userId: 'u_3',
            customerName: 'خالد السقاف',
            kind: 'plan',
            items: [{ title: 'اشتراك مَدى بلس (شهري)', qty: 1, unitPrice: 2500 }],
            subtotal: 2500,
            discount: 0,
            tax: 0,
            total: 2500,
            paymentMethod: 'بنك الكريمي (حوالة/ام فلوس)',
            referenceNo: 'KR-551908',
            status: 'paid',
            issuedAt: now - 86400000 * 6
          },
          {
            id: 'inv_seed_2',
            invoiceNo: 'INV-2026-0002',
            orderId: 'ord_103',
            userId: 'u_cust_pro',
            customerName: 'نورة العولقي',
            kind: 'service',
            items: [{ title: 'تجهيز وتنظيم مكتبة مَدى خاصة بك', qty: 1, unitPrice: 5000 }],
            subtotal: 5000,
            discount: 0,
            tax: 0,
            total: 5000,
            paymentMethod: 'محفظة جيب (Jeeb)',
            referenceNo: 'JB-204119',
            status: 'paid',
            issuedAt: now - 86400000 * 3
          }
        ],
        commissions: [
          {
            id: 'com_seed_1',
            staffId: 'st_orders',
            staffName: 'أحمد يحيى',
            invoiceNo: 'INV-2026-0001',
            orderTitle: 'اشتراك مَدى بلس (شهري)',
            saleAmount: 2500,
            pct: 10,
            amount: 250,
            status: 'pending', // pending | paid
            paidFromAccount: null,
            createdAt: now - 86400000 * 6,
            paidAt: null
          },
          {
            id: 'com_seed_2',
            staffId: 'st_orders',
            staffName: 'أحمد يحيى',
            invoiceNo: 'INV-2026-0002',
            orderTitle: 'تجهيز وتنظيم مكتبة مَدى خاصة بك',
            saleAmount: 5000,
            pct: 15,
            amount: 750,
            status: 'pending',
            paidFromAccount: null,
            createdAt: now - 86400000 * 3,
            paidAt: null
          }
        ]
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && parsed.accounting) return parsed;
      }
    } catch { /* fallback */ }
    const def = getDefaultState();
    saveState(def);
    return def;
  }

  function saveState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch {
      console.warn('localStorage save failed');
    }
  }

  // ============ ACCOUNTING HELPERS ============
  function getAccount(st, code) {
    return st.accounting.accounts.find(a => a.code === code);
  }

  function getWalletAccountCode(st, paymentMethodId, paymentMethodName) {
    const pm = st.paymentMethods.find(m => m.id === paymentMethodId || m.name === paymentMethodName);
    if (pm && pm.accountCode && getAccount(st, pm.accountCode)) return pm.accountCode;
    return '1010';
  }

  function getRevenueAccountCode(kind) {
    if (kind === 'plan') return '4010';
    if (kind === 'product') return '4020';
    if (kind === 'service') return '4030';
    return '4090';
  }

  function nextJournalNo(st) {
    st.accounting.journalSeq = (st.accounting.journalSeq || 0) + 1;
    return `${st.settings.journalPrefix || 'JE-'}${String(st.accounting.journalSeq).padStart(4, '0')}`;
  }

  function nextInvoiceNo(st) {
    st.accounting.invoiceSeq = (st.accounting.invoiceSeq || 0) + 1;
    return `${st.settings.invoicePrefix || 'INV-2026-'}${String(st.accounting.invoiceSeq).padStart(4, '0')}`;
  }

  function postJournalEntry(st, { description, reference = '', source = 'manual', date = Date.now(), lines = [] }) {
    const totalDebit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const totalCredit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error('القيد المحاسبي غير متوازن: يجب أن يساوي إجمالي المدين إجمالي الدائن.');
    }
    const entry = {
      id: uid('je'),
      entryNo: nextJournalNo(st),
      date,
      description,
      reference,
      source,
      lines: lines.map(l => ({
        accountCode: l.accountCode,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0
      }))
    };
    st.accounting.journalEntries.unshift(entry);
    return entry;
  }

  // Compute exact balances & Trial Balance from journal entries (True Double-Entry!)
  function computeAccountingSnapshot(st) {
    const map = {};
    for (const acc of st.accounting.accounts) {
      map[acc.code] = { ...acc, debit: 0, credit: 0, balance: 0 };
    }
    for (const je of st.accounting.journalEntries) {
      for (const ln of je.lines) {
        if (!map[ln.accountCode]) continue;
        map[ln.accountCode].debit += Number(ln.debit) || 0;
        map[ln.accountCode].credit += Number(ln.credit) || 0;
      }
    }
    let trialDebit = 0;
    let trialCredit = 0;
    let totalAssets = 0;
    let totalRevenue = 0;
    let totalExpenses = 0;
    let totalLiabilities = 0;

    const accounts = Object.values(map).map(a => {
      // Normal balance rules:
      // Asset / Expense => Debit - Credit
      // Liability / Equity / Revenue => Credit - Debit
      if (a.type === 'asset' || a.type === 'expense') a.balance = a.debit - a.credit;
      else a.balance = a.credit - a.debit;

      trialDebit += a.debit;
      trialCredit += a.credit;
      if (a.type === 'asset') totalAssets += a.balance;
      if (a.type === 'revenue') totalRevenue += a.balance;
      if (a.type === 'expense') totalExpenses += a.balance;
      if (a.type === 'liability') totalLiabilities += a.balance;
      return a;
    });

    const walletAccounts = accounts.filter(a => ['1010', '1020', '1030', '1040'].includes(a.code));
    const treasuryTotal = walletAccounts.reduce((s, a) => s + a.balance, 0);
    const pendingCommissionsTotal = st.accounting.commissions
      .filter(c => c.status === 'pending')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const paidCommissionsTotal = st.accounting.commissions
      .filter(c => c.status === 'paid')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const pendingInvoicesTotal = st.accounting.invoices
      .filter(i => i.status === 'unpaid')
      .reduce((s, i) => s + (Number(i.total) || 0), 0);

    return {
      accounts,
      walletAccounts,
      treasuryTotal,
      totalAssets,
      totalRevenue,
      totalExpenses,
      totalLiabilities,
      netProfit: totalRevenue - totalExpenses,
      pendingCommissionsTotal,
      paidCommissionsTotal,
      pendingInvoicesTotal,
      trialDebit,
      trialCredit,
      isBalanced: Math.abs(trialDebit - trialCredit) < 0.01
    };
  }

  // Approve an order + AUTO-generate Invoice + Double-Entry Journal + Commission!
  function approveOrderWithAccounting(st, orderId, staffIdForCommission = null) {
    const o = st.orders.find(x => x.id === orderId);
    if (!o || o.status === 'approved') return null;

    o.status = 'approved';
    o.rejectReason = '';

    // 1) Activate plan / bump counters
    let commPct = Number(st.settings.defaultCommissionPct) || 0;
    if (o.kind === 'plan') {
      const u = st.users.find(x => x.id === o.userId);
      if (u) {
        u.planId = o.refId;
        u.status = 'active';
        u.expiresAt = Date.now() + 86400000 * 30;
      }
    } else if (o.kind === 'product') {
      const p = st.products.find(x => x.id === o.refId);
      if (p) {
        p.salesCount = (p.salesCount || 0) + 1;
        if (p.commissionPct != null) commPct = Number(p.commissionPct);
      }
    } else if (o.kind === 'service') {
      const s = st.services.find(x => x.id === o.refId);
      if (s) {
        s.ordersCount = (s.ordersCount || 0) + 1;
        if (s.commissionPct != null) commPct = Number(s.commissionPct);
      }
    }

    // 2) Generate Invoice
    const taxAmt = Math.round((Number(o.amount) || 0) * ((Number(st.settings.taxPct) || 0) / 100));
    const totalAmt = (Number(o.amount) || 0) + taxAmt;
    const inv = {
      id: uid('inv'),
      invoiceNo: nextInvoiceNo(st),
      orderId: o.id,
      userId: o.userId,
      customerName: o.userName,
      kind: o.kind,
      items: [{ title: o.title, qty: 1, unitPrice: Number(o.amount) || 0 }],
      subtotal: Number(o.amount) || 0,
      discount: 0,
      tax: taxAmt,
      total: totalAmt,
      paymentMethod: o.paymentMethod,
      referenceNo: o.referenceNo || '',
      status: 'paid',
      issuedAt: Date.now()
    };
    st.accounting.invoices.unshift(inv);
    o.invoiceId = inv.id;

    // 3) Auto-post Double-Entry Journal Entry (Debit Wallet / Credit Revenue)
    const walletCode = getWalletAccountCode(st, o.paymentMethodId, o.paymentMethod);
    const revCode = getRevenueAccountCode(o.kind);
    if (totalAmt > 0) {
      postJournalEntry(st, {
        description: `تحصيل فاتورة ${inv.invoiceNo} — ${o.title} (${o.userName})`,
        reference: inv.invoiceNo,
        source: 'order',
        lines: [
          { accountCode: walletCode, debit: totalAmt, credit: 0 },
          { accountCode: revCode, debit: 0, credit: totalAmt }
        ]
      });
    }

    // 4) Auto-calculate Commission if assigned staff exists
    const targetStaffId = staffIdForCommission || o.assignedStaffId || 'st_orders';
    const targetStaff = st.staff.find(x => x.id === targetStaffId && !x.locked);
    const effectivePct = (targetStaff && targetStaff.commissionPct > 0) ? Number(targetStaff.commissionPct) : commPct;
    if (targetStaff && effectivePct > 0 && totalAmt > 0) {
      const commAmt = Math.round(totalAmt * (effectivePct / 100));
      if (commAmt > 0) {
        st.accounting.commissions.unshift({
          id: uid('com'),
          staffId: targetStaff.id,
          staffName: targetStaff.name,
          invoiceNo: inv.invoiceNo,
          orderTitle: o.title,
          saleAmount: totalAmt,
          pct: effectivePct,
          amount: commAmt,
          status: 'pending',
          paidFromAccount: null,
          createdAt: Date.now(),
          paidAt: null
        });
        postJournalEntry(st, {
          description: `استحقاق عمولة ${targetStaff.name} (${effectivePct}%) عن ${inv.invoiceNo}`,
          reference: inv.invoiceNo,
          source: 'commission',
          lines: [
            { accountCode: '5010', debit: commAmt, credit: 0 },
            { accountCode: '2010', debit: 0, credit: commAmt }
          ]
        });
      }
    }

    return inv;
  }

  function payCommission(st, commId, fromAccountCode = '1010') {
    const c = st.accounting.commissions.find(x => x.id === commId);
    if (!c || c.status === 'paid') return null;
    c.status = 'paid';
    c.paidAt = Date.now();
    c.paidFromAccount = fromAccountCode;
    return postJournalEntry(st, {
      description: `صرف عمولة ${c.staffName} عن ${c.invoiceNo}`,
      reference: c.invoiceNo,
      source: 'commission',
      lines: [
        { accountCode: '2010', debit: c.amount, credit: 0 },
        { accountCode: fromAccountCode, debit: 0, credit: c.amount }
      ]
    });
  }

  // Export CSV with UTF-8 BOM so Excel opens Arabic cleanly
  function exportCsv(filename, headers, rows) {
    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(csvEscape).join(',')];
    for (const r of rows) lines.push(r.map(csvEscape).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function formatMoney(st, amount, discountPct = 0, showZeroAsCurrency = false) {
    const val = Number(amount) || 0;
    if (val === 0 && !showZeroAsCurrency) return 'مجاني';
    const finalVal = discountPct > 0 ? Math.round(val * (1 - discountPct / 100)) : val;
    return `${finalVal.toLocaleString('en-US')} ${st.settings.currency}`;
  }

  function formatCurrencyStrict(st, amount) {
    const val = Number(amount) || 0;
    return `${val.toLocaleString('en-US')} ${st.settings.currency}`;
  }

  function formatAltMoney(st, amount, discountPct = 0) {
    const val = Number(amount) || 0;
    if (!st.settings.showSecondaryPrice || val === 0 || !st.settings.exchangeRate) return '';
    const finalVal = discountPct > 0 ? val * (1 - discountPct / 100) : val;
    const converted = (finalVal / Number(st.settings.exchangeRate)).toFixed(2);
    return `≈ ${converted} ${st.settings.secondaryCurrency}`;
  }

  function buildWhatsAppUrl(st, text) {
    const num = String(st.settings.whatsappNumber || '').replace(/[^\d]/g, '');
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  return {
    STORAGE_KEY,
    PERMISSIONS,
    ALL_PERM_KEYS,
    ROLE_PRESETS,
    ACCOUNT_TYPE_LABELS,
    uid,
    esc,
    safeUrl,
    formatItemsCount,
    formatCatsCount,
    parseTags,
    formatDate,
    formatDateTime,
    getDefaultState,
    loadState,
    saveState,
    getAccount,
    getWalletAccountCode,
    postJournalEntry,
    computeAccountingSnapshot,
    approveOrderWithAccounting,
    payCommission,
    nextInvoiceNo,
    exportCsv,
    formatMoney,
    formatCurrencyStrict,
    formatAltMoney,
    buildWhatsAppUrl
  };
})();
