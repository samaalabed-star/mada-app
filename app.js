/* ============================================================================
   مَدى | مكتبتك الرقمية المتكاملة (Customer App + Digital Store + Services + RBAC Admin)
   Zero-dependency vanilla JS — local persistence now, Supabase-ready architecture.
   ============================================================================ */

(() => {
  'use strict';

  const STORAGE_KEY = 'mada_platform_state_v2';

  const PERMISSIONS = [
    { key: 'view_reports', title: 'عرض التقارير والإحصائيات', desc: 'لوحة المؤشرات والإيرادات والرسوم البيانية' },
    { key: 'manage_orders', title: 'مراجعة الطلبات والإيصالات', desc: 'قبول أو رفض الإيصالات وتفعيل الباقات والمنتجات' },
    { key: 'manage_users', title: 'إدارة حسابات العملاء', desc: 'تفعيل/إيقاف/حظر العملاء وتعديل باقاتهم وحدودهم' },
    { key: 'manage_store', title: 'إدارة المتجر الرقمي', desc: 'إضافة وتعديل وحذف المنتجات والمجموعات الرقمية' },
    { key: 'manage_services', title: 'إدارة بند الخدمات', desc: 'إضافة وتعديل وتسعير الخدمات المعروضة للعملاء' },
    { key: 'manage_plans', title: 'إدارة الباقات والأسعار', desc: 'تعديل حدود العناصر والمساحة وميزات كل باقة' },
    { key: 'manage_categories', title: 'إدارة الأقسام الافتراضية', desc: 'إضافة وتعديل وإعادة ترتيب الأقسام الأساسية' },
    { key: 'manage_announcements', title: 'الإشعارات والعروض', desc: 'إرسال تنبيهات وعروض تظهر داخل تطبيق العملاء' },
    { key: 'manage_settings', title: 'إعدادات النظام والدفع', desc: 'العملة، سعر الصرف، واتساب، ومحافظ التحويل' },
    { key: 'manage_staff', title: 'إدارة الموظفين والصلاحيات', desc: 'إضافة موظفين وتحديد صلاحية كل موظف بدقة' }
  ];

  const ALL_PERM_KEYS = PERMISSIONS.map(p => p.key);

  const ROLE_PRESETS = {
    super_admin: { label: 'مدير/ة عام', perms: [...ALL_PERM_KEYS] },
    orders_sales: { label: 'مسؤول طلبات ومبيعات', perms: ['view_reports', 'manage_orders', 'manage_store', 'manage_services'] },
    support: { label: 'دعم فني ومتابعة عملاء', perms: ['manage_users', 'manage_orders', 'manage_announcements'] },
    content: { label: 'إدارة محتوى وأقسام', perms: ['manage_store', 'manage_services', 'manage_categories', 'manage_announcements'] }
  };

  const TYPE_LABELS = {
    link: { label: 'رابط', icon: '🔗' },
    image: { label: 'صورة', icon: '🖼️' },
    note: { label: 'ملاحظة', icon: '📝' }
  };

  const ORDER_STATUS = {
    pending: { label: 'بانتظار المراجعة', cls: 'pill-warning' },
    approved: { label: 'مقبول ومفعّل', cls: 'pill-success' },
    rejected: { label: 'مرفوض', cls: 'pill-danger' }
  };

  const USER_STATUS = {
    active: { label: 'نشط', cls: 'pill-success' },
    suspended: { label: 'موقوف مؤقتاً', cls: 'pill-warning' },
    banned: { label: 'محظور', cls: 'pill-danger' }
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
    if (u.startsWith('data:image/') || u.startsWith('./') || u.startsWith('/')) return u;
    if (/^https?:\/\//i.test(u)) return u;
    return `https://${u}`;
  };

  // Proper Arabic pluralization helper (fixes "1 عنصر محفوظة")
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
    return formatArabicCount(
      n,
      { singular: 'قسم', dual: 'قسمان', plural: 'أقسام', acc: 'قسماً' }
    );
  }

  // Split tags by both English comma (,) and Arabic comma (،)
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

  function getDefaultState() {
    const now = Date.now();
    return {
      theme: 'light',
      settings: {
        brandName: 'مَدى',
        brandTag: 'مكتبتك الرقمية للجميع',
        currency: 'ر.ي',
        secondaryCurrency: '$',
        exchangeRate: 530, // 1 USD = 530 YER (editable from Admin)
        showSecondaryPrice: true,
        whatsappNumber: '967770000000',
        defaultPlanId: 'free',
        pinEnabled: false,
        pinCode: '1234'
      },
      paymentMethods: [
        { id: 'pm_kuraimi', name: 'بنك الكريمي (حوالة/ام فلوس)', accountName: 'منصة مَدى الرقمية', accountNumber: '3040506070', active: true },
        { id: 'pm_onecash', name: 'محفظة ون كاش (OneCash)', accountName: 'مَدى للخدمات الرقمية', accountNumber: '770000111', active: true },
        { id: 'pm_jeeb', name: 'محفظة جيب (Jeeb)', accountName: 'مَدى', accountNumber: '770000222', active: true }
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
          duration: '3 - 5 أيام عمل',
          badge: 'احترافي',
          active: true,
          ordersCount: 5
        }
      ],
      users: [
        { id: 'u_cust_free', name: 'طارق المنصوري', email: 'tariq@example.com', phone: '771112233', planId: 'free', status: 'active', expiresAt: null, customMaxItems: null, storageMB: 14, ordersCount: 1, joinedAt: now - 86400000 * 14 },
        { id: 'u_cust_pro', name: 'نورة العولقي', email: 'noura@example.com', phone: '772223344', planId: 'pro', status: 'active', expiresAt: now + 86400000 * 24, customMaxItems: null, storageMB: 340, ordersCount: 4, joinedAt: now - 86400000 * 42 },
        { id: 'u_3', name: 'خالد السقاف', email: 'khaled@example.com', phone: '773334455', planId: 'plus', status: 'active', expiresAt: now + 86400000 * 11, customMaxItems: null, storageMB: 128, ordersCount: 2, joinedAt: now - 86400000 * 28 },
        { id: 'u_4', name: 'ريم باوزير', email: 'reem@example.com', phone: '774445566', planId: 'free', status: 'suspended', expiresAt: null, customMaxItems: 50, storageMB: 49, ordersCount: 1, joinedAt: now - 86400000 * 60 }
      ],
      staff: [
        {
          id: 'st_admin',
          name: 'سما (المديرة العامة)',
          email: 'sama@mada.app',
          title: 'مالكة المنصة ومديرة عامة',
          preset: 'super_admin',
          active: true,
          locked: true,
          permissions: [...ALL_PERM_KEYS]
        },
        {
          id: 'st_orders',
          name: 'أحمد يحيى',
          email: 'ahmed@mada.app',
          title: 'مسؤول الطلبات والمبيعات',
          preset: 'orders_sales',
          active: true,
          locked: false,
          permissions: ['view_reports', 'manage_orders', 'manage_store', 'manage_services']
        },
        {
          id: 'st_support',
          name: 'مريم صالح',
          email: 'mariam@mada.app',
          title: 'دعم فني ومتابعة عملاء',
          preset: 'support',
          active: true,
          locked: false,
          permissions: ['manage_users', 'manage_orders', 'manage_announcements']
        }
      ],
      orders: [
        {
          id: 'ord_101',
          userId: 'u_cust_free',
          userName: 'طارق المنصوري',
          kind: 'product', // plan | product | service
          refId: 'prod_productivity',
          title: 'حقيبة الإنتاجية وتنظيم الوقت 2026',
          amount: 3500,
          paymentMethod: 'محفظة ون كاش (OneCash)',
          referenceNo: 'OC-984312',
          receiptData: '',
          notes: 'تم التحويل اليوم صباحاً',
          status: 'pending',
          rejectReason: '',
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
          referenceNo: 'KR-551908',
          receiptData: '',
          notes: '',
          status: 'approved',
          rejectReason: '',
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
          referenceNo: 'JB-204119',
          receiptData: '',
          notes: 'أرغب في ترتيب قسم المشاريع والدراسة أولاً.',
          status: 'approved',
          rejectReason: '',
          createdAt: now - 86400000 * 3
        }
      ],
      announcements: [
        {
          id: 'ann_1',
          title: 'إطلاق المتجر الرقمي وقسم الخدمات في مَدى',
          body: 'تصفّح الآن المجموعات الجاهزة والقوالب الرقمية، أو اطلب خدمة تجهيز مكتبة خاصة بك مع تفعيل فوري بعد مراجعة التحويل.',
          target: 'all', // all | free | paid
          active: true,
          createdAt: now - 86400000 * 2
        },
        {
          id: 'ann_2',
          title: 'خصم 30% على حقيبة الإنتاجية للأعضاء الجدد',
          body: 'استفد من العرض المؤقت لفترة محدودة داخل قسم المتجر الرقمي قبل انتهاء الكمية.',
          target: 'free',
          active: true,
          createdAt: now - 3600000 * 10
        }
      ]
    };
  }

  let state = loadState();
  // Runtime UI state (not persisted)
  const ui = {
    mode: 'customer_free', // customer_free | customer_pro | admin | staff_preview
    previewStaffId: 'st_orders',
    page: 'library', // library | favorites | recent | store | services | plans | orders | settings | admin_*
    selectedCategoryId: 'all',
    search: '',
    filterType: 'all',
    sortBy: 'newest',
    viewMode: 'grid', // grid | list
    storeFilter: 'all',
    orderStatusFilter: 'all',
    adminOrderFilter: 'all',
    adminUserFilter: 'all',
    unlockedCategories: new Set(),
    dismissedBanner: false,
    deferredInstallPrompt: null,
    selectedStaffForEdit: null
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.categories)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to load state, using defaults.', e);
    }
    return getDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast('تعذّر حفظ بعض البيانات محلياً (ربما امتلأت مساحة المتصفح).', 'error');
    }
  }

  // Active context helpers
  function isAdminMode() {
    return ui.mode === 'admin' || ui.mode === 'staff_preview';
  }

  function getActiveUser() {
    const id = ui.mode === 'customer_pro' ? 'u_cust_pro' : 'u_cust_free';
    return state.users.find(u => u.id === id) || state.users[0];
  }

  function getActiveStaff() {
    if (ui.mode === 'admin') {
      return state.staff.find(s => s.id === 'st_admin') || state.staff[0];
    }
    return state.staff.find(s => s.id === ui.previewStaffId) || state.staff.find(s => !s.locked) || state.staff[0];
  }

  function hasPerm(permKey) {
    if (!isAdminMode()) return false;
    const st = getActiveStaff();
    if (!st || !st.active) return false;
    if (st.id === 'st_admin') return true;
    return Array.isArray(st.permissions) && st.permissions.includes(permKey);
  }

  function getFirstAllowedAdminPage() {
    const map = [
      ['view_reports', 'admin_overview'],
      ['manage_orders', 'admin_orders'],
      ['manage_users', 'admin_users'],
      ['manage_store', 'admin_store'],
      ['manage_services', 'admin_services'],
      ['manage_plans', 'admin_plans'],
      ['manage_staff', 'admin_staff'],
      ['manage_categories', 'admin_categories'],
      ['manage_announcements', 'admin_announcements'],
      ['manage_settings', 'admin_settings']
    ];
    for (const [perm, page] of map) {
      if (hasPerm(perm)) return page;
    }
    return 'admin_no_access';
  }

  function getPlanById(id) {
    return state.plans.find(p => p.id === id) || state.plans[0];
  }

  function formatMoney(amount, discountPct = 0) {
    const val = Number(amount) || 0;
    if (val === 0) return 'مجاني';
    const finalVal = discountPct > 0 ? Math.round(val * (1 - discountPct / 100)) : val;
    const formatted = finalVal.toLocaleString('en-US');
    return `${formatted} ${state.settings.currency}`;
  }

  function formatAltMoney(amount, discountPct = 0) {
    const val = Number(amount) || 0;
    if (!state.settings.showSecondaryPrice || val === 0 || !state.settings.exchangeRate) return '';
    const finalVal = discountPct > 0 ? val * (1 - discountPct / 100) : val;
    const converted = (finalVal / Number(state.settings.exchangeRate)).toFixed(2);
    return `≈ ${converted} ${state.settings.secondaryCurrency}`;
  }

  function getSortedCategories() {
    return [...state.categories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  }

  function getCategory(id) {
    return state.categories.find(c => c.id === id);
  }

  function toast(msg, type = 'info') {
    const box = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  // Modal helpers
  function openModal({ title, bodyHtml, footerHtml = '', size = '' }) {
    const backdrop = document.getElementById('modalBackdrop');
    const box = document.getElementById('modalBox');
    box.className = `modal ${size}`;
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footerHtml;
    document.getElementById('modalFoot').style.display = footerHtml ? 'flex' : 'none';
    backdrop.classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  function confirmAction(title, message, confirmLabel = 'تأكيد', isDanger = true) {
    return new Promise((resolve) => {
      openModal({
        title,
        size: 'modal-sm',
        bodyHtml: `<p style="margin:0;color:var(--text-soft)">${esc(message)}</p>`,
        footerHtml: `
          <button class="btn btn-secondary btn-sm" id="cfmCancel" type="button">إلغاء</button>
          <button class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm" id="cfmOk" type="button">${esc(confirmLabel)}</button>
        `
      });
      document.getElementById('cfmCancel').onclick = () => { closeModal(); resolve(false); };
      document.getElementById('cfmOk').onclick = () => { closeModal(); resolve(true); };
    });
  }

  function openImageViewer(src, caption = 'معاينة الصورة') {
    if (!src) return;
    document.getElementById('viewerImg').src = src;
    document.getElementById('viewerCaption').textContent = caption;
    document.getElementById('viewerDownload').href = src;
    document.getElementById('imageViewer').classList.add('open');
  }

  function buildWhatsAppUrl(text) {
    const num = String(state.settings.whatsappNumber || '').replace(/[^\d]/g, '');
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  // Theme
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme === 'dark' ? 'dark' : 'light');
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }

  // Drawer helpers
  function closeDrawer() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  }

  // =========================================================================
  // RENDERING SHELL
  // =========================================================================
  function render() {
    applyTheme();
    document.getElementById('sidebarBrandName').textContent = state.settings.brandName;
    document.getElementById('sidebarBrandTag').textContent = state.settings.brandTag;
    renderModeBar();
    renderSidebar();
    renderTopbar();
    renderMobileNav();
    renderPage();
  }

  function renderModeBar() {
    const info = document.getElementById('modeBarText');
    const sw = document.getElementById('modeSwitcher');
    if (ui.mode === 'customer_free') info.textContent = 'معاينة: حساب عميل (باقة مجانية)';
    else if (ui.mode === 'customer_pro') info.textContent = 'معاينة: حساب عميل (مَدى برو - خصم 20%)';
    else if (ui.mode === 'admin') info.textContent = 'لوحة الإدارة: سما (صلاحيات كاملة)';
    else {
      const st = getActiveStaff();
      info.textContent = `معاينة موظف: ${st.name} (${st.permissions.length} من ${PERMISSIONS.length} صلاحيات)`;
    }

    const nonAdminStaff = state.staff.filter(s => !s.locked);
    sw.innerHTML = `
      <button class="mode-btn ${ui.mode === 'customer_free' ? 'active' : ''}" data-mode="customer_free" type="button">عميل مجاني</button>
      <button class="mode-btn ${ui.mode === 'customer_pro' ? 'active' : ''}" data-mode="customer_pro" type="button">عميل برو</button>
      <button class="mode-btn ${ui.mode === 'admin' ? 'active' : ''}" data-mode="admin" type="button">👑 الإدارة</button>
      ${nonAdminStaff.length ? `<button class="mode-btn ${ui.mode === 'staff_preview' ? 'active' : ''}" data-mode="staff_preview" type="button">👤 معاينة موظف</button>` : ''}
    `;
    sw.querySelectorAll('.mode-btn').forEach(btn => {
      btn.onclick = () => {
        ui.mode = btn.dataset.mode;
        ui.search = '';
        document.getElementById('globalSearch').value = '';
        if (isAdminMode()) {
          if (ui.mode === 'staff_preview') {
            const first = state.staff.find(s => !s.locked);
            if (first && !state.staff.some(s => s.id === ui.previewStaffId && !s.locked)) {
              ui.previewStaffId = first.id;
            }
          }
          ui.page = getFirstAllowedAdminPage();
        } else {
          ui.page = 'library';
          ui.selectedCategoryId = 'all';
        }
        render();
      };
    });
  }

  function renderTopbar() {
    const primaryBtn = document.getElementById('topPrimaryBtn');
    const searchEl = document.getElementById('globalSearch');
    if (isAdminMode()) {
      searchEl.placeholder = 'ابحث في الطلبات، العملاء، المنتجات...';
      if (hasPerm('manage_services') && ui.page === 'admin_services') {
        primaryBtn.style.display = 'inline-flex';
        primaryBtn.innerHTML = `<span>＋</span><span class="btn-label">إضافة خدمة</span>`;
        primaryBtn.onclick = () => openServiceModal();
      } else if (hasPerm('manage_store') && ui.page === 'admin_store') {
        primaryBtn.style.display = 'inline-flex';
        primaryBtn.innerHTML = `<span>＋</span><span class="btn-label">إضافة منتج</span>`;
        primaryBtn.onclick = () => openProductModal();
      } else if (hasPerm('manage_staff') && ui.page === 'admin_staff') {
        primaryBtn.style.display = 'inline-flex';
        primaryBtn.innerHTML = `<span>＋</span><span class="btn-label">إضافة موظف</span>`;
        primaryBtn.onclick = () => openStaffModal();
      } else {
        primaryBtn.style.display = 'inline-flex';
        primaryBtn.innerHTML = `<span>👁</span><span class="btn-label">واجهة العملاء</span>`;
        primaryBtn.onclick = () => { ui.mode = 'customer_free'; ui.page = 'library'; render(); };
      }
    } else {
      searchEl.placeholder = 'ابحث في المحتوى، المتجر، الخدمات...';
      primaryBtn.style.display = 'inline-flex';
      primaryBtn.innerHTML = `<span>＋</span><span class="btn-label">إضافة محتوى</span>`;
      primaryBtn.onclick = () => openItemModal();
    }

    // Notifications badge
    const visibleAnns = getVisibleAnnouncements();
    const badge = document.getElementById('notifBadge');
    if (visibleAnns.length > 0 && !isAdminMode()) {
      badge.style.display = 'grid';
      badge.textContent = visibleAnns.length;
    } else if (isAdminMode() && hasPerm('manage_orders')) {
      const pending = state.orders.filter(o => o.status === 'pending').length;
      badge.style.display = pending ? 'grid' : 'none';
      badge.textContent = pending;
    } else {
      badge.style.display = 'none';
    }
  }

  function getVisibleAnnouncements() {
    const user = getActiveUser();
    const isPaid = user.planId !== 'free';
    return state.announcements.filter(a => a.active && (
      a.target === 'all' ||
      (a.target === 'free' && !isPaid) ||
      (a.target === 'paid' && isPaid)
    ));
  }

  function renderSidebar() {
    const wrap = document.getElementById('sidebarContent');

    if (isAdminMode()) {
      const pendingOrders = state.orders.filter(o => o.status === 'pending').length;
      const st = getActiveStaff();
      const adminLinks = [
        { page: 'admin_overview', perm: 'view_reports', icon: '📊', label: 'نظرة عامة والتقارير' },
        { page: 'admin_orders', perm: 'manage_orders', icon: '🧾', label: 'الطلبات والإيصالات', badge: pendingOrders || null, alert: pendingOrders > 0 },
        { page: 'admin_users', perm: 'manage_users', icon: '👥', label: 'إدارة العملاء', badge: state.users.length },
        { page: 'admin_staff', perm: 'manage_staff', icon: '🛡️', label: 'الموظفون والصلاحيات', badge: state.staff.length },
        { page: 'admin_store', perm: 'manage_store', icon: '🛍️', label: 'المتجر الرقمي', badge: state.products.length },
        { page: 'admin_services', perm: 'manage_services', icon: '🧰', label: 'بند إدارة الخدمات', badge: state.services.length },
        { page: 'admin_plans', perm: 'manage_plans', icon: '💎', label: 'الباقات والحدود', badge: state.plans.length },
        { page: 'admin_categories', perm: 'manage_categories', icon: '🗂️', label: 'الأقسام الافتراضية', badge: state.categories.length },
        { page: 'admin_announcements', perm: 'manage_announcements', icon: '📣', label: 'الإشعارات والعروض' },
        { page: 'admin_settings', perm: 'manage_settings', icon: '⚙️', label: 'إعدادات النظام والدفع' }
      ].filter(l => hasPerm(l.perm));

      wrap.innerHTML = `
        <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:14px;">
          <div style="font-size:0.74rem;color:var(--muted)">الدور النشط</div>
          <strong style="font-size:0.88rem;display:block;margin-top:2px;">${esc(st.name)}</strong>
          <span style="font-size:0.74rem;color:var(--primary)">${esc(st.title)}</span>
          ${ui.mode === 'staff_preview' ? `
            <select id="previewStaffSelect" class="select-control" style="width:100%;margin-top:8px;height:34px;font-size:0.78rem;">
              ${state.staff.filter(s => !s.locked).map(s => `<option value="${esc(s.id)}" ${s.id === st.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
          ` : ''}
        </div>
        <div class="nav-section">
          <div class="nav-label">أقسام الإدارة المتاحة</div>
          ${adminLinks.length ? adminLinks.map(l => `
            <button class="nav-item ${ui.page === l.page ? 'active' : ''}" data-page="${l.page}" type="button">
              <span class="nav-item-main"><span class="nav-icon">${l.icon}</span>${esc(l.label)}</span>
              ${l.badge != null ? `<span class="nav-badge ${l.alert ? 'alert' : ''}">${l.badge}</span>` : ''}
            </button>
          `).join('') : `<div style="padding:10px;font-size:0.82rem;color:var(--muted)">لا توجد صلاحيات مفعّلة لهذا الموظف.</div>`}
        </div>
      `;

      wrap.querySelectorAll('[data-page]').forEach(btn => {
        btn.onclick = () => { ui.page = btn.dataset.page; closeDrawer(); render(); };
      });
      const sel = document.getElementById('previewStaffSelect');
      if (sel) sel.onchange = () => { ui.previewStaffId = sel.value; ui.page = getFirstAllowedAdminPage(); render(); };
      return;
    }

    // Customer sidebar
    const user = getActiveUser();
    const plan = getPlanById(user.planId);
    const maxItems = user.customMaxItems || plan.maxItems;
    const itemCount = state.items.length;
    const pct = Math.min(100, Math.round((itemCount / maxItems) * 100));
    const fillClass = pct >= 95 ? 'full' : pct >= 75 ? 'warn' : '';
    const cats = getSortedCategories();
    const favCount = state.items.filter(i => i.favorite).length;
    const myOrdersCount = state.orders.filter(o => o.userId === user.id).length;

    wrap.innerHTML = `
      <div class="nav-section">
        <div class="nav-label">القائمة الرئيسية</div>
        <button class="nav-item ${ui.page === 'library' && ui.selectedCategoryId === 'all' ? 'active' : ''}" data-page="library" data-cat="all" type="button">
          <span class="nav-item-main"><span class="nav-icon">📚</span>كل المحتوى</span>
          <span class="nav-badge">${itemCount}</span>
        </button>
        <button class="nav-item ${ui.page === 'favorites' ? 'active' : ''}" data-page="favorites" type="button">
          <span class="nav-item-main"><span class="nav-icon">❤️</span>المفضلة</span>
          <span class="nav-badge">${favCount}</span>
        </button>
        <button class="nav-item ${ui.page === 'recent' ? 'active' : ''}" data-page="recent" type="button">
          <span class="nav-item-main"><span class="nav-icon">🕒</span>أُضيف حديثاً</span>
        </button>
      </div>

      <div class="nav-section" style="margin-top:12px;">
        <div class="nav-label">التجارة والخدمات</div>
        <button class="nav-item ${ui.page === 'store' ? 'active' : ''}" data-page="store" type="button">
          <span class="nav-item-main"><span class="nav-icon">🛍️</span>المتجر الرقمي</span>
          <span class="nav-badge">${state.products.filter(p => p.active).length}</span>
        </button>
        <button class="nav-item ${ui.page === 'services' ? 'active' : ''}" data-page="services" type="button">
          <span class="nav-item-main"><span class="nav-icon">🧰</span>الخدمات</span>
          <span class="nav-badge">${state.services.filter(s => s.active).length}</span>
        </button>
        <button class="nav-item ${ui.page === 'plans' ? 'active' : ''}" data-page="plans" type="button">
          <span class="nav-item-main"><span class="nav-icon">💎</span>الباقات والترقية</span>
        </button>
        <button class="nav-item ${ui.page === 'orders' ? 'active' : ''}" data-page="orders" type="button">
          <span class="nav-item-main"><span class="nav-icon">📦</span>طلباتي ومشترياتي</span>
          ${myOrdersCount ? `<span class="nav-badge">${myOrdersCount}</span>` : ''}
        </button>
      </div>

      <div class="nav-section" style="margin-top:12px;">
        <div class="nav-label">
          <span>أقسام المكتبة</span>
          <button class="icon-mini-btn" id="sidebarAddCatBtn" type="button" title="إضافة قسم جديد">＋</button>
        </div>
        ${cats.map(cat => {
          const count = state.items.filter(i => i.categoryId === cat.id).length;
          const active = ui.page === 'library' && ui.selectedCategoryId === cat.id;
          return `
            <div class="cat-nav-row">
              <button class="nav-item ${active ? 'active' : ''}" data-page="library" data-cat="${esc(cat.id)}" type="button">
                <span class="nav-item-main">
                  <span class="nav-icon">${esc(cat.icon)}</span>
                  <span style="overflow:hidden;text-overflow:ellipsis">${esc(cat.name)}</span>
                  ${cat.locked ? '<span title="قسم محمي بقفل">🔒</span>' : ''}
                </span>
                <span class="nav-badge">${count}</span>
              </button>
              <button class="icon-mini-btn" data-edit-cat="${esc(cat.id)}" type="button" title="تعديل القسم">⋯</button>
            </div>
          `;
        }).join('')}
      </div>

      <div class="nav-section" style="margin-top:12px;">
        <div class="nav-label">إدارة المكتبة</div>
        <button class="nav-item" id="exportBackupBtn" type="button">
          <span class="nav-item-main"><span class="nav-icon">⬇️</span>نسخة احتياطية (JSON)</span>
        </button>
        <button class="nav-item" id="importBackupBtn" type="button">
          <span class="nav-item-main"><span class="nav-icon">⬆️</span>استعادة نسخة</span>
        </button>
        <button class="nav-item ${ui.page === 'settings' ? 'active' : ''}" data-page="settings" type="button">
          <span class="nav-item-main"><span class="nav-icon">⚙️</span>الإعدادات والخصوصية</span>
        </button>
      </div>

      <div class="sidebar-quota-card">
        <div class="quota-title">
          <span>${esc(plan.name)}</span>
          <span>${pct}%</span>
        </div>
        <div class="quota-bar"><div class="quota-bar-fill ${fillClass}" style="width:${pct}%"></div></div>
        <div class="quota-meta">${itemCount} من ${maxItems} عنصر • ${user.storageMB} / ${plan.maxStorageMB} MB</div>
        ${user.planId === 'free' ? `<button class="btn btn-soft btn-sm" style="width:100%" id="sidebarUpgradeBtn" type="button">ترقية الباقة 💎</button>` : ''}
      </div>
    `;

    wrap.querySelectorAll('[data-page]').forEach(btn => {
      btn.onclick = () => {
        const targetPage = btn.dataset.page;
        const catId = btn.dataset.cat;
        if (targetPage === 'library' && catId && catId !== 'all') {
          selectCategoryWithPin(catId);
        } else {
          ui.page = targetPage;
          if (catId === 'all') ui.selectedCategoryId = 'all';
          closeDrawer();
          render();
        }
      };
    });
    wrap.querySelectorAll('[data-edit-cat]').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); openCategoryModal(btn.dataset.editCat); };
    });
    const addCatBtn = document.getElementById('sidebarAddCatBtn');
    if (addCatBtn) addCatBtn.onclick = () => openCategoryModal();
    document.getElementById('exportBackupBtn').onclick = exportBackup;
    document.getElementById('importBackupBtn').onclick = importBackup;
    const upBtn = document.getElementById('sidebarUpgradeBtn');
    if (upBtn) upBtn.onclick = () => { ui.page = 'plans'; closeDrawer(); render(); };
  }

  function renderMobileNav() {
    const nav = document.getElementById('mobileNav');
    if (isAdminMode()) {
      const items = [
        { page: 'admin_overview', perm: 'view_reports', icon: '📊', label: 'التقارير' },
        { page: 'admin_orders', perm: 'manage_orders', icon: '🧾', label: 'الطلبات' },
        { page: 'admin_users', perm: 'manage_users', icon: '👥', label: 'العملاء' },
        { page: 'admin_services', perm: 'manage_services', icon: '🧰', label: 'الخدمات' }
      ].filter(x => hasPerm(x.perm)).slice(0, 4);

      nav.innerHTML = items.map(x => `
        <button class="${ui.page === x.page ? 'active' : ''}" data-m-page="${x.page}" type="button">
          <span class="m-icon">${x.icon}</span><span>${x.label}</span>
        </button>
      `).join('') + `
        <button id="mMenuTrigger" type="button">
          <span class="m-icon">☰</span><span>المزيد</span>
        </button>
      `;
    } else {
      nav.innerHTML = `
        <button class="${ui.page === 'library' ? 'active' : ''}" data-m-page="library" type="button">
          <span class="m-icon">📚</span><span>مكتبتي</span>
        </button>
        <button class="${ui.page === 'store' ? 'active' : ''}" data-m-page="store" type="button">
          <span class="m-icon">🛍️</span><span>المتجر</span>
        </button>
        <button class="add-fab" id="mAddTrigger" type="button">
          <span class="m-icon">＋</span><span>إضافة</span>
        </button>
        <button class="${ui.page === 'services' ? 'active' : ''}" data-m-page="services" type="button">
          <span class="m-icon">🧰</span><span>الخدمات</span>
        </button>
        <button id="mMenuTrigger" type="button">
          <span class="m-icon">☰</span><span>المزيد</span>
        </button>
      `;
    }

    nav.querySelectorAll('[data-m-page]').forEach(btn => {
      btn.onclick = () => { ui.page = btn.dataset.mPage; render(); };
    });
    const addT = document.getElementById('mAddTrigger');
    if (addT) addT.onclick = () => openItemModal();
    const menuT = document.getElementById('mMenuTrigger');
    if (menuT) menuT.onclick = () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    };
  }

  // =========================================================================
  // PIN LOCK FLOW
  // =========================================================================
  function selectCategoryWithPin(catId) {
    const cat = getCategory(catId);
    if (!cat) return;
    if (cat.locked && !ui.unlockedCategories.has(catId)) {
      openPinModal(`فتح قسم «${cat.name}»`, () => {
        ui.unlockedCategories.add(catId);
        ui.page = 'library';
        ui.selectedCategoryId = catId;
        closeDrawer();
        render();
        toast(`تم فتح قسم «${cat.name}» لهذه الجلسة.`, 'success');
      });
      return;
    }
    ui.page = 'library';
    ui.selectedCategoryId = catId;
    closeDrawer();
    render();
  }

  function openPinModal(title, onSuccess) {
    openModal({
      title: `🔒 ${title}`,
      size: 'modal-sm',
      bodyHtml: `
        <p style="margin:0;font-size:0.86rem;color:var(--muted)">أدخل رمز الخصوصية المكوّن من 4 أرقام للوصول إلى هذا القسم (الرمز التجريبي الافتراضي: <strong>${esc(state.settings.pinCode)}</strong>).</p>
        <div class="form-group">
          <label for="pinInput">الرمز السري (4 أرقام)</label>
          <input id="pinInput" class="form-control" type="password" inputmode="numeric" maxlength="6" dir="ltr" placeholder="••••" autofocus />
        </div>
        <div id="pinErr" style="color:var(--danger);font-size:0.82rem;display:none">الرمز غير صحيح، حاول مرة أخرى.</div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="pinCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="pinSubmit" type="button">فتح القسم</button>
      `
    });
    const input = document.getElementById('pinInput');
    const submit = () => {
      if (input.value.trim() === String(state.settings.pinCode)) {
        closeModal();
        onSuccess();
      } else {
        document.getElementById('pinErr').style.display = 'block';
        input.value = '';
        input.focus();
      }
    };
    document.getElementById('pinCancel').onclick = closeModal;
    document.getElementById('pinSubmit').onclick = submit;
    input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  }

  // =========================================================================
  // MAIN PAGE ROUTER
  // =========================================================================
  function renderPage() {
    const container = document.getElementById('pageContent');
    if (isAdminMode()) {
      switch (ui.page) {
        case 'admin_overview': renderAdminOverview(container); break;
        case 'admin_orders': renderAdminOrders(container); break;
        case 'admin_users': renderAdminUsers(container); break;
        case 'admin_staff': renderAdminStaff(container); break;
        case 'admin_store': renderAdminStore(container); break;
        case 'admin_services': renderAdminServices(container); break;
        case 'admin_plans': renderAdminPlans(container); break;
        case 'admin_categories': renderAdminCategories(container); break;
        case 'admin_announcements': renderAdminAnnouncements(container); break;
        case 'admin_settings': renderAdminSettings(container); break;
        default:
          container.innerHTML = `<div class="empty-state"><div class="empty-icon">🔒</div><h4>لا توجد صلاحيات وصول</h4><p>اطلب من المدير العام تفعيل الصلاحيات المطلوبة لهذا الحساب.</p></div>`;
      }
      return;
    }

    switch (ui.page) {
      case 'library':
      case 'favorites':
      case 'recent':
        renderLibraryPage(container);
        break;
      case 'store': renderStorePage(container); break;
      case 'services': renderServicesPage(container); break;
      case 'plans': renderPlansPage(container); break;
      case 'orders': renderOrdersPage(container); break;
      case 'settings': renderSettingsPage(container); break;
      default: renderLibraryPage(container);
    }
  }

  // =========================================================================
  // CUSTOMER: LIBRARY PAGE
  // =========================================================================
  function renderLibraryPage(container) {
    const user = getActiveUser();
    const plan = getPlanById(user.planId);
    const cats = getSortedCategories();
    const visibleAnns = getVisibleAnnouncements();
    const selectedCat = ui.selectedCategoryId !== 'all' ? getCategory(ui.selectedCategoryId) : null;

    // Filter items
    let items = [...state.items];
    // Hide items inside locked categories unless unlocked
    items = items.filter(it => {
      const cat = getCategory(it.categoryId);
      if (cat && cat.locked && !ui.unlockedCategories.has(cat.id)) return false;
      return true;
    });

    if (ui.page === 'favorites') {
      items = items.filter(it => it.favorite);
    } else if (ui.page === 'library' && ui.selectedCategoryId !== 'all') {
      items = items.filter(it => it.categoryId === ui.selectedCategoryId);
    }

    if (ui.filterType !== 'all') {
      items = items.filter(it => it.type === ui.filterType);
    }

    const q = ui.search.trim().toLowerCase();
    if (q) {
      items = items.filter(it =>
        (it.title || '').toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q) ||
        (it.url || '').toLowerCase().includes(q) ||
        (it.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }

    if (ui.page === 'recent') {
      items.sort((a, b) => b.createdAt - a.createdAt);
      items = items.slice(0, 12);
    } else if (ui.sortBy === 'newest') {
      items.sort((a, b) => b.createdAt - a.createdAt);
    } else if (ui.sortBy === 'oldest') {
      items.sort((a, b) => a.createdAt - b.createdAt);
    } else if (ui.sortBy === 'az') {
      items.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
    } else if (ui.sortBy === 'za') {
      items.sort((a, b) => b.title.localeCompare(a.title, 'ar'));
    }

    const sectionTitle = ui.page === 'favorites'
      ? 'المفضلة'
      : ui.page === 'recent'
        ? 'أُضيف حديثاً'
        : selectedCat ? `${selectedCat.icon} ${selectedCat.name}` : 'كل المحتوى';

    const banner = (visibleAnns.length && !ui.dismissedBanner && ui.page === 'library' && ui.selectedCategoryId === 'all')
      ? `<div class="announcement-banner">
           <div class="announcement-banner-text">
             <span>📣</span>
             <div><strong>${esc(visibleAnns[0].title)}:</strong> ${esc(visibleAnns[0].body)}</div>
           </div>
           <button class="icon-mini-btn" id="dismissBannerBtn" type="button" title="إخفاء">✕</button>
         </div>`
      : '';

    const hero = (ui.page === 'library' && ui.selectedCategoryId === 'all' && !q)
      ? `<section class="hero-card">
           <div class="hero-copy">
             <div class="hero-kicker">أهلاً بك يا ${esc(user.name.split(' ')[0])} في منصة ${esc(state.settings.brandName)}</div>
             <h2>أفكارك، صورك وروابطك... في مكان واحد.</h2>
             <p>احفظ ما يهمك من الإنترنت، رتّبه في أقسام واضحة مع خيار قفل الخصوصية، وارجع إليه بسرعة من أي جهاز.</p>
             <div class="hero-stats">
               <span class="hero-chip">${formatItemsCount(state.items.length)}</span>
               <span class="hero-chip">${formatCatsCount(state.categories.length)}</span>
               <span class="hero-chip">${esc(plan.name)}</span>
             </div>
           </div>
           <div class="hero-actions">
             <button class="btn hero-btn-light" id="heroAddBtn" type="button">＋ إضافة محتوى</button>
             <button class="btn hero-btn-glass" id="heroStoreBtn" type="button">🛍️ تصفّح المتجر</button>
           </div>
         </section>`
      : '';

    const catsSection = (ui.page === 'library' && !q)
      ? `<section>
           <div class="section-head" style="margin-bottom:12px;">
             <div>
               <h3>تصفّح أقسامك</h3>
               <p>يمكنك إضافة قسم جديد، تعديله، حذفه، أو قفله برقم سري من أي جهاز (كمبيوتر أو جوال).</p>
             </div>
             <div style="display:flex;gap:8px;flex-wrap:wrap">
               ${selectedCat ? `<button class="btn btn-secondary btn-sm" id="clearCatBtn" type="button">عرض كل الأقسام</button>` : ''}
               <button class="btn btn-soft btn-sm" id="addCatGridBtn" type="button">＋ إضافة قسم</button>
             </div>
           </div>
           <div class="categories-grid">
             ${cats.map(cat => {
               const count = state.items.filter(i => i.categoryId === cat.id).length;
               const isLocked = cat.locked && !ui.unlockedCategories.has(cat.id);
               return `
                 <div class="category-card ${ui.selectedCategoryId === cat.id ? 'active' : ''}" data-open-cat="${esc(cat.id)}">
                   <div class="category-card-main">
                     <div class="category-emoji">${esc(cat.icon)}</div>
                     <div class="category-info">
                       <strong>${esc(cat.name)} ${cat.locked ? (isLocked ? '🔒' : '🔓') : ''}</strong>
                       <span>${formatItemsCount(count)}</span>
                     </div>
                   </div>
                   <div class="category-actions">
                     <button class="category-more-btn" data-edit-cat-card="${esc(cat.id)}" type="button" title="تعديل أو حذف القسم" aria-label="تعديل ${esc(cat.name)}">⋯</button>
                   </div>
                 </div>
               `;
             }).join('')}
           </div>
         </section>`
      : '';

    container.innerHTML = `
      ${banner}
      ${hero}
      ${catsSection}
      <section>
        <div class="toolbar" style="margin-bottom:14px;">
          <div class="section-head">
            <div>
              <h3>${esc(sectionTitle)}</h3>
              <p>${formatItemsCount(items.length)} في هذه القائمة</p>
            </div>
          </div>
          <div class="toolbar-controls">
            <select id="typeFilterSelect" class="select-control" aria-label="تصفية حسب النوع">
              <option value="all" ${ui.filterType === 'all' ? 'selected' : ''}>كل الأنواع</option>
              <option value="link" ${ui.filterType === 'link' ? 'selected' : ''}>🔗 روابط</option>
              <option value="image" ${ui.filterType === 'image' ? 'selected' : ''}>🖼️ صور</option>
              <option value="note" ${ui.filterType === 'note' ? 'selected' : ''}>📝 ملاحظات</option>
            </select>
            <select id="sortSelect" class="select-control" aria-label="ترتيب المحتوى">
              <option value="newest" ${ui.sortBy === 'newest' ? 'selected' : ''}>الأحدث أولاً</option>
              <option value="oldest" ${ui.sortBy === 'oldest' ? 'selected' : ''}>الأقدم أولاً</option>
              <option value="az" ${ui.sortBy === 'az' ? 'selected' : ''}>أ إلى ي</option>
              <option value="za" ${ui.sortBy === 'za' ? 'selected' : ''}>ي إلى أ</option>
            </select>
            <div class="view-toggle">
              <button class="${ui.viewMode === 'grid' ? 'active' : ''}" id="viewGridBtn" type="button" title="عرض شبكة">▦</button>
              <button class="${ui.viewMode === 'list' ? 'active' : ''}" id="viewListBtn" type="button" title="عرض قائمة">☷</button>
            </div>
          </div>
        </div>

        ${items.length ? `
          <div class="items-grid ${ui.viewMode === 'list' ? 'list-view' : ''}">
            ${items.map(it => {
              const cat = getCategory(it.categoryId);
              const tMeta = TYPE_LABELS[it.type] || TYPE_LABELS.note;
              return `
                <article class="item-card">
                  <div class="item-cover" data-preview-item="${esc(it.id)}">
                    ${it.image
                      ? `<img src="${esc(safeUrl(it.image))}" alt="${esc(it.title)}" loading="lazy" />`
                      : `<span class="item-cover-placeholder">${tMeta.icon}</span>`}
                    <span class="item-type-badge">${tMeta.icon} ${tMeta.label}</span>
                    <button class="fav-btn ${it.favorite ? 'active' : ''}" data-fav-item="${esc(it.id)}" type="button" aria-label="مفضلة">${it.favorite ? '♥' : '♡'}</button>
                  </div>
                  <div class="item-body">
                    <div class="item-meta-top">
                      <span>${cat ? `${esc(cat.icon)} ${esc(cat.name)}` : 'بدون قسم'}</span>
                      <span>${formatDate(it.createdAt)}</span>
                    </div>
                    <h4 class="item-title">${esc(it.title)}</h4>
                    ${it.description ? `<p class="item-desc">${esc(it.description)}</p>` : ''}
                    ${(it.tags && it.tags.length) ? `<div class="tags-row">${it.tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>` : ''}
                    <div class="item-footer">
                      <div class="item-footer-actions">
                        <button class="btn btn-secondary btn-sm" data-edit-item="${esc(it.id)}" type="button">تعديل</button>
                        <button class="btn btn-danger btn-sm" data-del-item="${esc(it.id)}" type="button">حذف</button>
                      </div>
                      ${it.url ? `<a class="item-link-btn" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener noreferrer">فتح ↗</a>` : ''}
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="empty-state">
            <div class="empty-icon">📭</div>
            <h4>لا توجد عناصر مطابقة حالياً</h4>
            <p>${q ? 'جرّب البحث بكلمة أخرى أو أزل التصفية.' : 'ابدأ بإضافة رابط أو صورة أو ملاحظة لتنظيم مكتبتك.'}</p>
            <button class="btn btn-primary" id="emptyAddBtn" type="button">＋ إضافة أول عنصر</button>
          </div>
        `}
      </section>
    `;

    // Bind events
    const dis = document.getElementById('dismissBannerBtn');
    if (dis) dis.onclick = () => { ui.dismissedBanner = true; renderPage(); };
    const heroAdd = document.getElementById('heroAddBtn');
    if (heroAdd) heroAdd.onclick = () => openItemModal();
    const heroStore = document.getElementById('heroStoreBtn');
    if (heroStore) heroStore.onclick = () => { ui.page = 'store'; render(); };
    const addCatG = document.getElementById('addCatGridBtn');
    if (addCatG) addCatG.onclick = () => openCategoryModal();
    const clearCat = document.getElementById('clearCatBtn');
    if (clearCat) clearCat.onclick = () => { ui.selectedCategoryId = 'all'; render(); };
    const emptyAdd = document.getElementById('emptyAddBtn');
    if (emptyAdd) emptyAdd.onclick = () => openItemModal();

    container.querySelectorAll('[data-open-cat]').forEach(el => {
      el.onclick = () => selectCategoryWithPin(el.dataset.openCat);
    });
    container.querySelectorAll('[data-edit-cat-card]').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); openCategoryModal(btn.dataset.editCatCard); };
    });

    document.getElementById('typeFilterSelect').onchange = (e) => { ui.filterType = e.target.value; renderPage(); };
    document.getElementById('sortSelect').onchange = (e) => { ui.sortBy = e.target.value; renderPage(); };
    document.getElementById('viewGridBtn').onclick = () => { ui.viewMode = 'grid'; renderPage(); };
    document.getElementById('viewListBtn').onclick = () => { ui.viewMode = 'list'; renderPage(); };

    container.querySelectorAll('[data-fav-item]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const it = state.items.find(x => x.id === btn.dataset.favItem);
        if (it) {
          it.favorite = !it.favorite;
          saveState();
          renderSidebar();
          renderPage();
        }
      };
    });
    container.querySelectorAll('[data-edit-item]').forEach(btn => {
      btn.onclick = () => openItemModal(btn.dataset.editItem);
    });
    container.querySelectorAll('[data-del-item]').forEach(btn => {
      btn.onclick = async () => {
        const ok = await confirmAction('حذف العنصر', 'هل أنت متأكد من حذف هذا العنصر من مكتبتك؟', 'حذف');
        if (ok) {
          state.items = state.items.filter(x => x.id !== btn.dataset.delItem);
          saveState();
          render();
          toast('تم حذف العنصر.', 'success');
        }
      };
    });
    container.querySelectorAll('[data-preview-item]').forEach(el => {
      el.onclick = () => {
        const it = state.items.find(x => x.id === el.dataset.previewItem);
        if (it && it.image) openImageViewer(safeUrl(it.image), it.title);
      };
    });
  }

  // =========================================================================
  // CUSTOMER: DIGITAL STORE
  // =========================================================================
  function renderStorePage(container) {
    const user = getActiveUser();
    const plan = getPlanById(user.planId);
    const discountPct = plan.storeDiscount || 0;
    const activeProducts = state.products.filter(p => p.active);
    const cats = ['all', ...new Set(activeProducts.map(p => p.category))];
    const q = ui.search.trim().toLowerCase();
    const list = activeProducts.filter(p =>
      (ui.storeFilter === 'all' || p.category === ui.storeFilter) &&
      (!q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
    );

    const ownedIds = new Set(state.orders.filter(o => o.userId === user.id && o.kind === 'product' && o.status === 'approved').map(o => o.refId));

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🛍️ المتجر الرقمي والمجموعات الجاهزة</h3>
          <p>قوالب منظمة، أدلة PDF، وحزم روابط جاهزة للاستيراد مباشرة إلى مكتبتك.${discountPct ? ` (باقتك تمنحك خصم <strong>${discountPct}%</strong>)` : ''}</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="goMyOrdersBtn" type="button">📦 طلباتي ومشترياتي</button>
      </div>

      <div class="filter-pills">
        ${cats.map(c => `<button class="filter-pill ${ui.storeFilter === c ? 'active' : ''}" data-sfilter="${esc(c)}" type="button">${c === 'all' ? 'الكل' : esc(c)}</button>`).join('')}
      </div>

      ${list.length ? `
        <div class="store-grid">
          ${list.map(p => {
            const owned = ownedIds.has(p.id);
            const effectiveOld = discountPct ? p.price : p.oldPrice;
            const alt = formatAltMoney(p.price, discountPct);
            return `
              <article class="product-card">
                <div class="product-cover">
                  ${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy" />` : `<span class="product-cover-emoji">📦</span>`}
                  ${p.badge ? `<span class="product-badge">${esc(p.badge)}</span>` : ''}
                </div>
                <div class="product-body">
                  <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--muted)">
                    <span>${esc(p.category)}</span>
                    <span>${esc(p.fileType)}</span>
                  </div>
                  <h4>${esc(p.title)}</h4>
                  <p>${esc(p.description)}</p>
                  <div class="price-row">
                    <span class="price-main">${formatMoney(p.price, discountPct)}</span>
                    ${effectiveOld > 0 ? `<span class="price-old">${formatMoney(effectiveOld)}</span>` : ''}
                    ${alt ? `<span class="price-alt">${alt}</span>` : ''}
                  </div>
                  <div style="display:flex;gap:8px;margin-top:auto;padding-top:6px;">
                    ${owned
                      ? `<button class="btn btn-success" style="flex:1" data-import-pack="${esc(p.id)}" type="button">✓ استيراد لمكتبتي</button>`
                      : `<button class="btn btn-primary" style="flex:1" data-buy-product="${esc(p.id)}" type="button">شراء وطلب الآن</button>`}
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : `<div class="empty-state"><div class="empty-icon">🛍️</div><h4>لا توجد منتجات مطابقة</h4><p>جرّب اختيار تصنيف آخر.</p></div>`}
    `;

    document.getElementById('goMyOrdersBtn').onclick = () => { ui.page = 'orders'; render(); };
    container.querySelectorAll('[data-sfilter]').forEach(btn => {
      btn.onclick = () => { ui.storeFilter = btn.dataset.sfilter; renderPage(); };
    });
    container.querySelectorAll('[data-buy-product]').forEach(btn => {
      btn.onclick = () => {
        const p = state.products.find(x => x.id === btn.dataset.buyProduct);
        if (p) openCheckoutModal({ kind: 'product', refId: p.id, title: p.title, amount: discountPct ? Math.round(p.price * (1 - discountPct / 100)) : p.price });
      };
    });
    container.querySelectorAll('[data-import-pack]').forEach(btn => {
      btn.onclick = () => importProductPack(btn.dataset.importPack);
    });
  }

  function importProductPack(productId) {
    const p = state.products.find(x => x.id === productId);
    if (!p || !p.packItems || !p.packItems.length) {
      toast('تم فتح المنتج الرقمي بنجاح (لا توجد عناصر إضافية للاستيراد).', 'success');
      return;
    }
    let added = 0;
    for (const pi of p.packItems) {
      state.items.unshift({
        id: uid('item'),
        type: pi.type || 'note',
        title: pi.title,
        categoryId: getCategory(pi.categoryId) ? pi.categoryId : state.categories[0]?.id,
        url: pi.url || '',
        image: '',
        description: pi.description || '',
        tags: [...(pi.tags || []), 'مشتريات'],
        favorite: false,
        sizeKB: 15,
        createdAt: Date.now()
      });
      added++;
    }
    saveState();
    toast(`تم استيراد ${formatItemsCount(added)} من «${p.title}» إلى مكتبتك!`, 'success');
    ui.page = 'library';
    ui.selectedCategoryId = 'all';
    render();
  }

  // =========================================================================
  // CUSTOMER: SERVICES
  // =========================================================================
  function renderServicesPage(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.services.filter(s => s.active && (!q || s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)));

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🧰 الخدمات الرقمية</h3>
          <p>خدمات مخصصة تدار مباشرة من لوحة الإدارة — اختر الخدمة المطلوبة وأرسل طلبك عبر التحويل المحلي أو واتساب.</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="srvGoOrders" type="button">📦 متابعة طلباتي</button>
      </div>
      ${list.length ? `
        <div class="services-grid">
          ${list.map(s => {
            const alt = formatAltMoney(s.price);
            return `
              <article class="service-card">
                <div class="service-top">
                  <div class="service-icon">${esc(s.icon || '🧰')}</div>
                  ${s.badge ? `<span class="pill pill-info">${esc(s.badge)}</span>` : ''}
                </div>
                <h4>${esc(s.title)}</h4>
                <p>${esc(s.description)}</p>
                <div class="service-meta">
                  <span>⏱️ مدة التنفيذ: <strong>${esc(s.duration)}</strong></span>
                  <span>✅ ${s.ordersCount || 0} طلب</span>
                </div>
                <div class="price-row">
                  <span class="price-main">${formatMoney(s.price)}</span>
                  ${alt ? `<span class="price-alt">${alt}</span>` : ''}
                </div>
                <div style="display:flex;gap:8px;margin-top:auto;">
                  <button class="btn btn-primary" style="flex:1" data-req-service="${esc(s.id)}" type="button">طلب الخدمة</button>
                  <a class="btn btn-whatsapp btn-sm" href="${buildWhatsAppUrl(`السلام عليكم، أستفسر عن خدمة: ${s.title} (${formatMoney(s.price)})`)}" target="_blank" rel="noopener noreferrer">واتساب</a>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : `<div class="empty-state"><div class="empty-icon">🧰</div><h4>لا توجد خدمات مضافة حالياً</h4><p>يمكن للإدارة إضافة خدمات جديدة من بند «إدارة الخدمات».</p></div>`}
    `;

    document.getElementById('srvGoOrders').onclick = () => { ui.page = 'orders'; render(); };
    container.querySelectorAll('[data-req-service]').forEach(btn => {
      btn.onclick = () => {
        const s = state.services.find(x => x.id === btn.dataset.reqService);
        if (s) openCheckoutModal({ kind: 'service', refId: s.id, title: s.title, amount: s.price });
      };
    });
  }

  // =========================================================================
  // CUSTOMER: PLANS
  // =========================================================================
  function renderPlansPage(container) {
    const user = getActiveUser();
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>💎 الباقات والترقية</h3>
          <p>اختر الباقة المناسبة لاستخدامك — الأسعار والحدود تدار بالكامل من لوحة الإدارة.</p>
        </div>
      </div>
      <div class="plans-grid">
        ${state.plans.map(pl => {
          const isCurrent = user.planId === pl.id;
          const alt = formatAltMoney(pl.price);
          return `
            <article class="plan-card ${pl.featured ? 'featured' : ''}">
              ${pl.badge ? `<span class="plan-tag">${esc(pl.badge)}</span>` : ''}
              <div>
                <h4 style="margin:0 0 6px;font-size:1.15rem;">${esc(pl.name)}</h4>
                <div class="price-row">
                  <span class="price-main">${formatMoney(pl.price)}</span>
                  <span style="font-size:0.84rem;color:var(--muted)">/ ${esc(pl.cycle)}</span>
                </div>
                ${alt ? `<div class="price-alt" style="margin-top:2px">${alt}</div>` : ''}
              </div>
              <ul class="plan-features">
                <li>✅ حتى <strong>${pl.maxItems.toLocaleString('en-US')}</strong> عنصر محفوظ</li>
                <li>✅ مساحة تخزين <strong>${pl.maxStorageMB} MB</strong></li>
                <li>${pl.cloudSync ? '✅ مزامنة سحابية بين الأجهزة' : 'ℹ️ حفظ محلي على الجهاز'}</li>
                <li>${pl.allowPin ? '✅ قفل خصوصية للأقسام الحساسة' : '❌ بدون قفل خصوصية'}</li>
                ${pl.storeDiscount > 0 ? `<li>🎁 خصم <strong>${pl.storeDiscount}%</strong> على المتجر الرقمي</li>` : ''}
                ${(pl.features || []).slice(0, 2).map(f => `<li>• ${esc(f)}</li>`).join('')}
              </ul>
              <button class="btn ${isCurrent ? 'btn-secondary' : pl.featured ? 'btn-primary' : 'btn-soft'}" style="margin-top:auto" ${isCurrent ? 'disabled' : ''} data-pick-plan="${esc(pl.id)}" type="button">
                ${isCurrent ? 'باقتك الحالية ✓' : pl.price === 0 ? 'التحويل للمجانية' : 'ترقية الآن'}
              </button>
            </article>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-pick-plan]').forEach(btn => {
      btn.onclick = () => {
        const pl = getPlanById(btn.dataset.pickPlan);
        if (pl.price === 0) {
          user.planId = pl.id;
          saveState();
          render();
          toast('تم التحويل إلى الباقة المجانية.', 'success');
          return;
        }
        openCheckoutModal({ kind: 'plan', refId: pl.id, title: `اشتراك ${pl.name} (${pl.cycle})`, amount: pl.price });
      };
    });
  }

  // =========================================================================
  // CUSTOMER: CHECKOUT MODAL (Local Transfer + Receipt + WhatsApp)
  // =========================================================================
  function openCheckoutModal({ kind, refId, title, amount }) {
    const activeMethods = state.paymentMethods.filter(m => m.active);
    const kindLabel = kind === 'plan' ? 'ترقية باقة' : kind === 'product' ? 'منتج رقمي' : 'طلب خدمة';
    let receiptDataUrl = '';

    openModal({
      title: `إتمام ${kindLabel}`,
      size: 'modal-lg',
      bodyHtml: `
        <div style="background:var(--primary-soft);border:1px solid var(--border-strong);border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:0.78rem;color:var(--muted)">${esc(kindLabel)}</div>
            <strong>${esc(title)}</strong>
          </div>
          <div style="text-align:left">
            <div class="price-main" style="font-size:1.15rem">${formatMoney(amount)}</div>
            ${formatAltMoney(amount) ? `<div class="price-alt">${formatAltMoney(amount)}</div>` : ''}
          </div>
        </div>

        <div class="form-group">
          <label>بيانات التحويل المتاحة (اختر الطريقة المناسبة):</label>
          <div style="display:grid;gap:8px;">
            ${activeMethods.map(m => `
              <div class="payment-method-card">
                <div>
                  <strong style="font-size:0.88rem">${esc(m.name)}</strong>
                  <div style="font-size:0.8rem;color:var(--muted)">باسم: ${esc(m.accountName)}</div>
                </div>
                <span class="pill pill-info" dir="ltr">${esc(m.accountNumber)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label for="coMethod">طريقة الدفع المستخدمة</label>
            <select id="coMethod" class="form-control">
              ${activeMethods.map(m => `<option value="${esc(m.name)}">${esc(m.name)}</option>`).join('')}
              <option value="تنسيق عبر واتساب">تنسيق عبر واتساب</option>
            </select>
          </div>
          <div class="form-group">
            <label for="coRef">رقم الحوالة / المرجع</label>
            <input id="coRef" class="form-control" dir="ltr" placeholder="مثال: KR-882410" />
          </div>
          <div class="form-group full">
            <label for="coReceipt">إرفاق صورة إيصال التحويل (اختياري)</label>
            <input id="coReceipt" class="form-control" type="file" accept="image/*" />
            <img id="coReceiptPreview" class="receipt-preview" style="display:none;margin-top:8px" alt="معاينة الإيصال" />
          </div>
          <div class="form-group full">
            <label for="coNotes">ملاحظات إضافية</label>
            <textarea id="coNotes" class="form-control" placeholder="اكتب أي تفاصيل أو متطلبات خاصة بالطلب..."></textarea>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-whatsapp btn-sm" id="coWhatsapp" type="button">إرسال عبر واتساب</button>
        <button class="btn btn-secondary btn-sm" id="coCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="coSubmit" type="button">تأكيد وإرسال للمراجعة</button>
      `
    });

    document.getElementById('coCancel').onclick = closeModal;
    document.getElementById('coReceipt').onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        receiptDataUrl = String(reader.result || '');
        const img = document.getElementById('coReceiptPreview');
        img.src = receiptDataUrl;
        img.style.display = 'block';
      };
      reader.readAsDataURL(file);
    };

    const createOrder = () => {
      const user = getActiveUser();
      const order = {
        id: uid('ord'),
        userId: user.id,
        userName: user.name,
        kind,
        refId,
        title,
        amount,
        paymentMethod: document.getElementById('coMethod').value,
        referenceNo: document.getElementById('coRef').value.trim(),
        receiptData: receiptDataUrl,
        notes: document.getElementById('coNotes').value.trim(),
        status: 'pending',
        rejectReason: '',
        createdAt: Date.now()
      };
      state.orders.unshift(order);
      user.ordersCount = (user.ordersCount || 0) + 1;
      saveState();
      return order;
    };

    document.getElementById('coSubmit').onclick = () => {
      createOrder();
      closeModal();
      toast('تم إرسال طلبك بنجاح وهو الآن بانتظار مراجعة الإدارة!', 'success');
      ui.page = 'orders';
      render();
    };

    document.getElementById('coWhatsapp').onclick = () => {
      const order = createOrder();
      const msg = `السلام عليكم، أرسلت طلباً في منصة ${state.settings.brandName}:\n• رقم الطلب: ${order.id}\n• ${kindLabel}: ${title}\n• المبلغ: ${formatMoney(amount)}\n• طريقة الدفع: ${order.paymentMethod}\n• رقم المرجع: ${order.referenceNo || 'سيتم إرساله الآن'}\n${order.notes ? '• ملاحظات: ' + order.notes : ''}`;
      window.open(buildWhatsAppUrl(msg), '_blank', 'noopener,noreferrer');
      closeModal();
      ui.page = 'orders';
      render();
    };
  }

  // =========================================================================
  // CUSTOMER: MY ORDERS
  // =========================================================================
  function renderOrdersPage(container) {
    const user = getActiveUser();
    const myOrders = state.orders.filter(o => o.userId === user.id);

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>📦 طلباتي ومشترياتي</h3>
          <p>تابع حالة ترقياتك ومشترياتك الرقمية وطلبات الخدمات. جرّب قبول الطلب من وضع «الإدارة» لترى التفعيل الفوري هنا!</p>
        </div>
      </div>

      ${myOrders.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>الطلب</th>
                <th>النوع</th>
                <th>المبلغ</th>
                <th>الدفع / المرجع</th>
                <th>التاريخ</th>
                <th>الحالة</th>
                <th>الإجراء</th>
              </tr>
            </thead>
            <tbody>
              ${myOrders.map(o => {
                const st = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
                const kText = o.kind === 'plan' ? 'باقة' : o.kind === 'product' ? 'منتج رقمي' : 'خدمة';
                return `
                  <tr>
                    <td>
                      <strong>${esc(o.title)}</strong>
                      ${o.rejectReason ? `<div style="font-size:0.75rem;color:var(--danger)">سبب الرفض: ${esc(o.rejectReason)}</div>` : ''}
                    </td>
                    <td><span class="pill pill-muted">${kText}</span></td>
                    <td><strong>${formatMoney(o.amount)}</strong></td>
                    <td>
                      <div>${esc(o.paymentMethod)}</div>
                      <div style="font-size:0.74rem;color:var(--muted)" dir="ltr">${esc(o.referenceNo || '—')}</div>
                    </td>
                    <td>${formatDate(o.createdAt)}</td>
                    <td><span class="pill ${st.cls}">${st.label}</span></td>
                    <td>
                      ${o.status === 'approved' && o.kind === 'product'
                        ? `<button class="btn btn-success btn-sm" data-o-import="${esc(o.refId)}" type="button">استيراد للمكتبة</button>`
                        : `<a class="btn btn-secondary btn-sm" href="${buildWhatsAppUrl(`أتابع حالة طلبي رقم ${o.id} - ${o.title}`)}" target="_blank" rel="noopener noreferrer">متابعة</a>`}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="empty-state">
          <div class="empty-icon">📦</div>
          <h4>لا توجد طلبات حتى الآن</h4>
          <p>تصفّح المتجر الرقمي أو الخدمات أو الباقات لتقديم أول طلب.</p>
          <button class="btn btn-primary" id="ordGoStore" type="button">تصفّح المتجر</button>
        </div>
      `}
    `;

    const gs = document.getElementById('ordGoStore');
    if (gs) gs.onclick = () => { ui.page = 'store'; render(); };
    container.querySelectorAll('[data-o-import]').forEach(btn => {
      btn.onclick = () => importProductPack(btn.dataset.oImport);
    });
  }

  // =========================================================================
  // CUSTOMER: SETTINGS & PRIVACY
  // =========================================================================
  function renderSettingsPage(container) {
    const user = getActiveUser();
    const plan = getPlanById(user.planId);

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>⚙️ الإعدادات والخصوصية والمساعدة</h3>
          <p>تحكم في مظهر التطبيق، قفل الأقسام الحساسة، والنسخ الاحتياطي.</p>
        </div>
      </div>

      <div class="privacy-box">
        <span>🛡️</span>
        <div><strong>خصوصية محتواك مضمونة:</strong> لوحة الإدارة تتحكم فقط في الحسابات، الباقات، الصلاحيات، المتجر، والطلبات — ولا تطلع على الروابط أو الملاحظات الشخصية داخل مكتبتك.</div>
      </div>

      <div class="settings-grid">
        <div class="panel-card">
          <h4 style="margin:0">المظهر والتطبيق</h4>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <strong>الوضع الليلي (Dark Mode)</strong>
              <div class="form-hint">مريح للعين في الإضاءة المنخفضة</div>
            </div>
            <label class="switch">
              <input id="setDarkMode" type="checkbox" ${state.theme === 'dark' ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          <button class="btn btn-secondary" id="setInstallGuide" type="button">📲 طريقة تثبيت التطبيق على الجوال</button>
          <div class="form-hint">تم تفعيل دعم <code>share_target</code> في <code>manifest.webmanifest</code> لمشاركة الروابط مباشرة إلى مَدى عند التثبيت على أندرويد.</div>
        </div>

        <div class="panel-card">
          <h4 style="margin:0">🔒 قفل الخصوصية (PIN)</h4>
          <div class="form-group">
            <label for="setPinInput">الرمز السري للأقسام المقفولة (4 أرقام)</label>
            <input id="setPinInput" class="form-control" type="password" inputmode="numeric" maxlength="6" dir="ltr" value="${esc(state.settings.pinCode)}" />
          </div>
          <button class="btn btn-primary btn-sm" id="savePinBtn" type="button">حفظ الرمز السري</button>
          <div class="form-hint">يمكنك قفل أو فتح أي قسم من زر ⋯ بجانب القسم (مثل «صحة ومعلومات طبية»).</div>
        </div>

        <div class="panel-card">
          <h4 style="margin:0">النسخ الاحتياطي والحساب</h4>
          <div style="font-size:0.86rem;color:var(--text-soft)">
            <div><strong>الحساب:</strong> ${esc(user.name)} (${esc(user.email)})</div>
            <div><strong>الباقة الحالية:</strong> ${esc(plan.name)}</div>
            <div><strong>وضع التخزين الحالي:</strong> محلي (جاهز للربط مع Supabase المجاني)</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-soft btn-sm" id="setExportBtn" type="button">⬇️ تصدير نسخة JSON</button>
            <button class="btn btn-secondary btn-sm" id="setImportBtn" type="button">⬆️ استعادة نسخة</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('setDarkMode').onchange = (e) => {
      state.theme = e.target.checked ? 'dark' : 'light';
      saveState();
      applyTheme();
    };
    document.getElementById('savePinBtn').onclick = () => {
      const val = document.getElementById('setPinInput').value.trim();
      if (val.length < 4) {
        toast('يرجى إدخال 4 أرقام على الأقل للرمز السري.', 'error');
        return;
      }
      state.settings.pinCode = val;
      saveState();
      toast('تم تحديث رمز الخصوصية بنجاح.', 'success');
    };
    document.getElementById('setExportBtn').onclick = exportBackup;
    document.getElementById('setImportBtn').onclick = importBackup;
    document.getElementById('setInstallGuide').onclick = showInstallGuide;
  }

  // =========================================================================
  // ADMIN: OVERVIEW & REPORTS
  // =========================================================================
  function renderAdminOverview(container) {
    if (!hasPerm('view_reports')) { container.innerHTML = `<div class="empty-state"><h4>غير مصرح لك بعرض التقارير</h4></div>`; return; }

    const approvedOrders = state.orders.filter(o => o.status === 'approved');
    const pendingOrders = state.orders.filter(o => o.status === 'pending');
    const totalRevenue = approvedOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
    const revByKind = {
      plan: approvedOrders.filter(o => o.kind === 'plan').reduce((s, o) => s + o.amount, 0),
      product: approvedOrders.filter(o => o.kind === 'product').reduce((s, o) => s + o.amount, 0),
      service: approvedOrders.filter(o => o.kind === 'service').reduce((s, o) => s + o.amount, 0)
    };
    const maxRev = Math.max(1, revByKind.plan, revByKind.product, revByKind.service);
    const totalStorage = state.users.reduce((s, u) => s + (u.storageMB || 0), 0);

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>📊 لوحة القيادة والتقارير</h3>
          <p>ملخص شامل لأداء المنصة والإيرادات المعتمدة والاشتراكات.</p>
        </div>
        ${hasPerm('manage_orders') ? `<button class="btn btn-primary btn-sm" id="ovGoOrders" type="button">مراجعة الطلبات (${pendingOrders.length})</button>` : ''}
      </div>

      <div class="privacy-box">
        <span>🔒</span>
        <div><strong>حماية خصوصية العملاء مفعّلة:</strong> تعرض هذه اللوحة الأرقام والإحصائيات والحسابات فقط ولا تكشف عن الروابط أو الملاحظات الشخصية للمستخدمين.</div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span>الإيرادات المعتمدة</span><span>💰</span></div>
          <div class="kpi-val">${formatMoney(totalRevenue)}</div>
          <div class="kpi-sub">${formatAltMoney(totalRevenue) || `${approvedOrders.length} طلبات معتمدة`}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>طلبات بانتظار المراجعة</span><span>⏳</span></div>
          <div class="kpi-val">${pendingOrders.length}</div>
          <div class="kpi-sub">تحتاج اعتماد أو رفض</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>إجمالي العملاء</span><span>👥</span></div>
          <div class="kpi-val">${state.users.length}</div>
          <div class="kpi-sub">${state.users.filter(u => u.status === 'active').length} حسابات نشطة</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>المنتجات والخدمات</span><span>🛍️</span></div>
          <div class="kpi-val">${state.products.length + state.services.length}</div>
          <div class="kpi-sub">${state.products.length} منتج رقمي • ${state.services.length} خدمات</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>التخزين المستخدم</span><span>☁️</span></div>
          <div class="kpi-val"><span dir="ltr">${totalStorage} MB</span></div>
          <div class="kpi-sub">عبر جميع الحسابات</div>
        </div>
      </div>

      <div class="panel-card">
        <h4 style="margin:0">توزيع الإيرادات حسب المصدر</h4>
        <div class="admin-chart">
          ${[
            { label: 'اشتراكات الباقات', val: revByKind.plan },
            { label: 'المتجر الرقمي', val: revByKind.product },
            { label: 'الخدمات', val: revByKind.service }
          ].map(c => `
            <div class="chart-col">
              <div class="chart-num">${Number(c.val).toLocaleString('en-US')} ${esc(state.settings.currency)}</div>
              <div class="chart-bar-wrap">
                <div class="chart-bar" style="height:${Math.max(c.val > 0 ? 12 : 4, Math.round((c.val / maxRev) * 100))}%"></div>
              </div>
              <div class="chart-label">${c.label}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const go = document.getElementById('ovGoOrders');
    if (go) go.onclick = () => { ui.page = 'admin_orders'; render(); };
  }

  // =========================================================================
  // ADMIN: ORDERS & RECEIPTS
  // =========================================================================
  function renderAdminOrders(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.orders.filter(o =>
      (ui.adminOrderFilter === 'all' || o.status === ui.adminOrderFilter) &&
      (!q || o.title.toLowerCase().includes(q) || o.userName.toLowerCase().includes(q) || (o.referenceNo || '').toLowerCase().includes(q))
    );

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🧾 مراجعة الطلبات والإيصالات</h3>
          <p>اعتماد الطلب يفعّل باقة العميل تلقائياً أو يفتح له المنتج الرقمي/الخدمة فوراً.</p>
        </div>
      </div>

      <div class="filter-pills">
        ${[
          ['all', 'الكل'],
          ['pending', 'بانتظار المراجعة'],
          ['approved', 'مقبول ومفعّل'],
          ['rejected', 'مرفوض']
        ].map(([val, lbl]) => `<button class="filter-pill ${ui.adminOrderFilter === val ? 'active' : ''}" data-aof="${val}" type="button">${lbl}</button>`).join('')}
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>العميل</th>
              <th>الطلب</th>
              <th>المبلغ</th>
              <th>التحويل / المرجع</th>
              <th>الإيصال</th>
              <th>الحالة</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${list.length ? list.map(o => {
              const st = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
              return `
                <tr>
                  <td><strong>${esc(o.userName)}</strong><div class="form-hint">${formatDate(o.createdAt)}</div></td>
                  <td>
                    <strong>${esc(o.title)}</strong>
                    <div class="form-hint">${o.kind === 'plan' ? 'اشتراك باقة' : o.kind === 'product' ? 'منتج رقمي' : 'خدمة'} ${o.notes ? '• ' + esc(o.notes) : ''}</div>
                  </td>
                  <td><strong>${formatMoney(o.amount)}</strong></td>
                  <td><div>${esc(o.paymentMethod)}</div><div class="form-hint" dir="ltr">${esc(o.referenceNo || '—')}</div></td>
                  <td>${o.receiptData ? `<button class="btn btn-soft btn-sm" data-view-receipt="${esc(o.id)}" type="button">عرض الصورة</button>` : '<span class="form-hint">بدون مرفق</span>'}</td>
                  <td><span class="pill ${st.cls}">${st.label}</span></td>
                  <td>
                    <div class="table-actions">
                      ${o.status === 'pending' ? `
                        <button class="btn btn-success btn-sm" data-approve-ord="${esc(o.id)}" type="button">اعتماد وتفعيل</button>
                        <button class="btn btn-danger btn-sm" data-reject-ord="${esc(o.id)}" type="button">رفض</button>
                      ` : `<span class="form-hint">مكتمل</span>`}
                    </div>
                  </td>
                </tr>
              `;
            }).join('') : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:28px;">لا توجد طلبات مطابقة.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('[data-aof]').forEach(btn => {
      btn.onclick = () => { ui.adminOrderFilter = btn.dataset.aof; renderPage(); };
    });
    container.querySelectorAll('[data-view-receipt]').forEach(btn => {
      btn.onclick = () => {
        const o = state.orders.find(x => x.id === btn.dataset.viewReceipt);
        if (o?.receiptData) openImageViewer(o.receiptData, `إيصال طلب ${o.userName}`);
      };
    });
    container.querySelectorAll('[data-approve-ord]').forEach(btn => {
      btn.onclick = () => approveOrder(btn.dataset.approveOrd);
    });
    container.querySelectorAll('[data-reject-ord]').forEach(btn => {
      btn.onclick = () => rejectOrder(btn.dataset.rejectOrd);
    });
  }

  function approveOrder(orderId) {
    const o = state.orders.find(x => x.id === orderId);
    if (!o) return;
    o.status = 'approved';
    o.rejectReason = '';
    if (o.kind === 'plan') {
      const u = state.users.find(x => x.id === o.userId);
      if (u) {
        u.planId = o.refId;
        u.status = 'active';
        u.expiresAt = Date.now() + 86400000 * 30;
      }
    } else if (o.kind === 'product') {
      const p = state.products.find(x => x.id === o.refId);
      if (p) p.salesCount = (p.salesCount || 0) + 1;
    } else if (o.kind === 'service') {
      const s = state.services.find(x => x.id === o.refId);
      if (s) s.ordersCount = (s.ordersCount || 0) + 1;
    }
    saveState();
    render();
    toast('تم اعتماد الطلب وتفعيله بنجاح!', 'success');
  }

  function rejectOrder(orderId) {
    const o = state.orders.find(x => x.id === orderId);
    if (!o) return;
    openModal({
      title: 'رفض الطلب',
      size: 'modal-sm',
      bodyHtml: `
        <div class="form-group">
          <label for="rejReason">سبب الرفض (يظهر للعميل)</label>
          <textarea id="rejReason" class="form-control" placeholder="مثال: رقم الحوالة غير مطابق أو الصورة غير واضحة"></textarea>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="rejCancel" type="button">إلغاء</button>
        <button class="btn btn-danger btn-sm" id="rejConfirm" type="button">تأكيد الرفض</button>
      `
    });
    document.getElementById('rejCancel').onclick = closeModal;
    document.getElementById('rejConfirm').onclick = () => {
      o.status = 'rejected';
      o.rejectReason = document.getElementById('rejReason').value.trim() || 'لم يتم التحقق من التحويل.';
      saveState();
      closeModal();
      render();
      toast('تم رفض الطلب وإشعار العميل بالسبب.');
    };
  }

  // =========================================================================
  // ADMIN: USERS MANAGEMENT
  // =========================================================================
  function renderAdminUsers(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.users.filter(u =>
      (ui.adminUserFilter === 'all' || u.status === ui.adminUserFilter) &&
      (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.phone || '').includes(q))
    );

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>👥 إدارة حسابات العملاء</h3>
          <p>تحكم في التفعيل والإيقاف والحظر والباقات والحدود المخصصة لكل عميل (بدون كشف محتواه الخاص).</p>
        </div>
        <button class="btn btn-primary btn-sm" id="addUserBtn" type="button">＋ إضافة عميل</button>
      </div>

      <div class="filter-pills">
        ${[['all', 'الكل'], ['active', 'نشط'], ['suspended', 'موقوف'], ['banned', 'محظور']]
          .map(([v, l]) => `<button class="filter-pill ${ui.adminUserFilter === v ? 'active' : ''}" data-auf="${v}" type="button">${l}</button>`).join('')}
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>العميل</th>
              <th>الباقة الحالية</th>
              <th>التخزين</th>
              <th>الحد الأقصى</th>
              <th>الطلبات</th>
              <th>الحالة</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(u => {
              const pl = getPlanById(u.planId);
              const st = USER_STATUS[u.status] || USER_STATUS.active;
              return `
                <tr>
                  <td>
                    <strong>${esc(u.name)}</strong>
                    <div class="form-hint" dir="ltr">${esc(u.email)}</div>
                  </td>
                  <td>
                    <span class="pill pill-info">${esc(pl.name)}</span>
                    ${u.expiresAt ? `<div class="form-hint">حتى ${formatDate(u.expiresAt)}</div>` : ''}
                  </td>
                  <td>${u.storageMB || 0} / ${pl.maxStorageMB} MB</td>
                  <td>${u.customMaxItems ? `${u.customMaxItems} (مخصص)` : pl.maxItems}</td>
                  <td>${u.ordersCount || 0}</td>
                  <td><span class="pill ${st.cls}">${st.label}</span></td>
                  <td><button class="btn btn-secondary btn-sm" data-edit-user="${esc(u.id)}" type="button">إدارة الحساب</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('addUserBtn').onclick = () => openUserModal();
    container.querySelectorAll('[data-auf]').forEach(b => { b.onclick = () => { ui.adminUserFilter = b.dataset.auf; renderPage(); }; });
    container.querySelectorAll('[data-edit-user]').forEach(b => { b.onclick = () => openUserModal(b.dataset.editUser); });
  }

  function openUserModal(userId = null) {
    const u = userId ? state.users.find(x => x.id === userId) : null;
    openModal({
      title: u ? `إدارة حساب: ${u.name}` : 'إضافة عميل جديد',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label for="uName">الاسم الكامل</label>
            <input id="uName" class="form-control" value="${esc(u?.name || '')}" />
          </div>
          <div class="form-group">
            <label for="uPhone">رقم الهاتف</label>
            <input id="uPhone" class="form-control" dir="ltr" value="${esc(u?.phone || '')}" />
          </div>
          <div class="form-group full">
            <label for="uEmail">البريد الإلكتروني</label>
            <input id="uEmail" class="form-control" dir="ltr" value="${esc(u?.email || '')}" />
          </div>
          <div class="form-group">
            <label for="uPlan">الباقة</label>
            <select id="uPlan" class="form-control">
              ${state.plans.map(pl => `<option value="${esc(pl.id)}" ${u?.planId === pl.id ? 'selected' : ''}>${esc(pl.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="uStatus">حالة الحساب</label>
            <select id="uStatus" class="form-control">
              <option value="active" ${u?.status === 'active' ? 'selected' : ''}>نشط</option>
              <option value="suspended" ${u?.status === 'suspended' ? 'selected' : ''}>موقوف مؤقتاً</option>
              <option value="banned" ${u?.status === 'banned' ? 'selected' : ''}>محظور</option>
            </select>
          </div>
          <div class="form-group">
            <label for="uQuota">حد عناصر مخصص (اختياري)</label>
            <input id="uQuota" class="form-control" type="number" min="0" value="${u?.customMaxItems ?? ''}" placeholder="اتركه فارغاً لحد الباقة" />
          </div>
          <div class="form-group">
            <label for="uExtend">تمديد الاشتراك (أيام إضافية)</label>
            <input id="uExtend" class="form-control" type="number" min="0" value="0" />
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="uCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="uSave" type="button">حفظ التغييرات</button>
      `
    });
    document.getElementById('uCancel').onclick = closeModal;
    document.getElementById('uSave').onclick = () => {
      const name = document.getElementById('uName').value.trim();
      const email = document.getElementById('uEmail').value.trim();
      if (!name || !email) { toast('يرجى إدخال الاسم والبريد الإلكتروني.', 'error'); return; }
      const customRaw = document.getElementById('uQuota').value.trim();
      const extendDays = parseInt(document.getElementById('uExtend').value, 10) || 0;
      if (u) {
        u.name = name;
        u.email = email;
        u.phone = document.getElementById('uPhone').value.trim();
        u.planId = document.getElementById('uPlan').value;
        u.status = document.getElementById('uStatus').value;
        u.customMaxItems = customRaw ? parseInt(customRaw, 10) : null;
        if (extendDays > 0) {
          const base = u.expiresAt && u.expiresAt > Date.now() ? u.expiresAt : Date.now();
          u.expiresAt = base + extendDays * 86400000;
        }
      } else {
        state.users.unshift({
          id: uid('u'),
          name,
          email,
          phone: document.getElementById('uPhone').value.trim(),
          planId: document.getElementById('uPlan').value,
          status: document.getElementById('uStatus').value,
          customMaxItems: customRaw ? parseInt(customRaw, 10) : null,
          expiresAt: extendDays > 0 ? Date.now() + extendDays * 86400000 : null,
          storageMB: 0,
          ordersCount: 0,
          joinedAt: Date.now()
        });
      }
      saveState();
      closeModal();
      render();
      toast('تم حفظ بيانات العميل بنجاح.', 'success');
    };
  }

  // =========================================================================
  // ADMIN: GRANULAR STAFF & RBAC PERMISSIONS
  // =========================================================================
  function renderAdminStaff(container) {
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🛡️ الموظفون والصلاحيات المرنة</h3>
          <p>أضف موظفين وحدّد بالضبط ما يحق لكل موظف التحكم به داخل لوحة الإدارة — ويمكنك معاينة لوحة أي موظف مباشرة.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="addStaffBtn" type="button">＋ إضافة موظف</button>
      </div>

      <div style="display:grid;gap:14px;">
        ${state.staff.map(st => `
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:1.02rem">${esc(st.name)}</strong>
                  <span class="pill ${st.locked ? 'pill-info' : st.active ? 'pill-success' : 'pill-danger'}">${st.locked ? 'مالكة المنصة' : st.active ? 'نشط' : 'موقوف'}</span>
                </div>
                <div class="form-hint">${esc(st.title)} • <span dir="ltr">${esc(st.email)}</span> • (${st.permissions.length} من ${PERMISSIONS.length} صلاحيات)</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${!st.locked ? `
                  <button class="btn btn-soft btn-sm" data-preview-staff="${esc(st.id)}" type="button">👁 معاينة لوحته</button>
                  <button class="btn btn-secondary btn-sm" data-edit-staff="${esc(st.id)}" type="button">تعديل الصلاحيات</button>
                  <button class="btn btn-danger btn-sm" data-del-staff="${esc(st.id)}" type="button">حذف</button>
                ` : `<span class="pill pill-muted">صلاحيات كاملة محمية</span>`}
              </div>
            </div>
            <div class="tags-row">
              ${st.permissions.map(pk => {
                const meta = PERMISSIONS.find(p => p.key === pk);
                return meta ? `<span class="tag-chip">✓ ${esc(meta.title)}</span>` : '';
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('addStaffBtn').onclick = () => openStaffModal();
    container.querySelectorAll('[data-edit-staff]').forEach(b => { b.onclick = () => openStaffModal(b.dataset.editStaff); });
    container.querySelectorAll('[data-preview-staff]').forEach(b => {
      b.onclick = () => {
        ui.mode = 'staff_preview';
        ui.previewStaffId = b.dataset.previewStaff;
        ui.page = getFirstAllowedAdminPage();
        render();
        toast('تم التبديل لمعاينة لوحة هذا الموظف بصلاحياته المحددة.');
      };
    });
    container.querySelectorAll('[data-del-staff]').forEach(b => {
      b.onclick = async () => {
        const ok = await confirmAction('حذف الموظف', 'هل أنت متأكد من إزالة هذا الموظف وصلاحياته؟', 'حذف');
        if (ok) {
          state.staff = state.staff.filter(s => s.id !== b.dataset.delStaff);
          saveState();
          render();
          toast('تم حذف الموظف.', 'success');
        }
      };
    });
  }

  function openStaffModal(staffId = null) {
    const st = staffId ? state.staff.find(s => s.id === staffId) : null;
    const activePerms = new Set(st ? st.permissions : ROLE_PRESETS.support.perms);

    openModal({
      title: st ? `تعديل صلاحيات: ${st.name}` : 'إضافة موظف وتحديد صلاحياته',
      size: 'modal-lg',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label for="stName">اسم الموظف</label>
            <input id="stName" class="form-control" value="${esc(st?.name || '')}" placeholder="مثال: سالم محمد" />
          </div>
          <div class="form-group">
            <label for="stTitle">المسمى الوظيفي</label>
            <input id="stTitle" class="form-control" value="${esc(st?.title || '')}" placeholder="مثال: مسؤول خدمة عملاء" />
          </div>
          <div class="form-group">
            <label for="stEmail">البريد الإلكتروني</label>
            <input id="stEmail" class="form-control" dir="ltr" value="${esc(st?.email || '')}" placeholder="staff@mada.app" />
          </div>
          <div class="form-group">
            <label for="stPreset">قالب صلاحيات سريع</label>
            <select id="stPreset" class="form-control">
              <option value="custom">صلاحيات مخصصة</option>
              <option value="orders_sales" ${st?.preset === 'orders_sales' ? 'selected' : ''}>مسؤول طلبات ومبيعات</option>
              <option value="support" ${st?.preset === 'support' ? 'selected' : ''}>دعم فني ومتابعة عملاء</option>
              <option value="content" ${st?.preset === 'content' ? 'selected' : ''}>إدارة محتوى وأقسام</option>
              <option value="super_admin" ${st?.preset === 'super_admin' ? 'selected' : ''}>كافة الصلاحيات</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label style="margin-bottom:4px;">تحديد دقيق لما يتحكم به الموظف:</label>
          <div class="perm-grid">
            ${PERMISSIONS.map(p => `
              <label class="perm-item">
                <div>
                  <strong>${esc(p.title)}</strong>
                  <span>${esc(p.desc)}</span>
                </div>
                <span class="switch">
                  <input type="checkbox" data-perm-chk="${p.key}" ${activePerms.has(p.key) ? 'checked' : ''} />
                  <span class="slider"></span>
                </span>
              </label>
            `).join('')}
          </div>
        </div>

        <label class="perm-item">
          <div><strong>تفعيل حساب الموظف</strong><span>عند الإيقاف يُمنع من الدخول للوحة الإدارة</span></div>
          <span class="switch">
            <input type="checkbox" id="stActive" ${!st || st.active ? 'checked' : ''} />
            <span class="slider"></span>
          </span>
        </label>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="stCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="stSave" type="button">حفظ الموظف والصلاحيات</button>
      `
    });

    const presetSel = document.getElementById('stPreset');
    presetSel.onchange = () => {
      const preset = ROLE_PRESETS[presetSel.value];
      if (!preset) return;
      document.querySelectorAll('[data-perm-chk]').forEach(chk => {
        chk.checked = preset.perms.includes(chk.dataset.permChk);
      });
    };

    document.getElementById('stCancel').onclick = closeModal;
    document.getElementById('stSave').onclick = () => {
      const name = document.getElementById('stName').value.trim();
      const email = document.getElementById('stEmail').value.trim();
      if (!name || !email) { toast('يرجى إدخال اسم الموظف وبريده الإلكتروني.', 'error'); return; }
      const perms = [...document.querySelectorAll('[data-perm-chk]:checked')].map(c => c.dataset.permChk);
      const payload = {
        name,
        email,
        title: document.getElementById('stTitle').value.trim() || 'موظف',
        preset: presetSel.value,
        active: document.getElementById('stActive').checked,
        permissions: perms
      };
      if (st) {
        Object.assign(st, payload);
      } else {
        state.staff.push({ id: uid('st'), locked: false, ...payload });
      }
      saveState();
      closeModal();
      render();
      toast('تم حفظ صلاحيات الموظف بنجاح.', 'success');
    };
  }

  // =========================================================================
  // ADMIN: STORE MANAGEMENT (DIGITAL PRODUCTS)
  // =========================================================================
  function renderAdminStore(container) {
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🛍️ إدارة المتجر الرقمي</h3>
          <p>إدارة المنتجات والقوالب والمجموعات الجاهزة (منتجات رقمية فقط بدون شحن).</p>
        </div>
        <button class="btn btn-primary btn-sm" id="admAddProdBtn" type="button">＋ إضافة منتج رقمي</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>المنتج</th>
              <th>التصنيف</th>
              <th>السعر</th>
              <th>المبيعات</th>
              <th>الحالة</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${state.products.map(p => `
              <tr>
                <td>
                  <strong>${esc(p.title)}</strong>
                  <div class="form-hint">${esc(p.fileType)}</div>
                </td>
                <td>${esc(p.category)}</td>
                <td><strong>${formatMoney(p.price)}</strong></td>
                <td>${p.salesCount || 0}</td>
                <td><span class="pill ${p.active ? 'pill-success' : 'pill-muted'}">${p.active ? 'معروض' : 'مخفي'}</span></td>
                <td>
                  <div class="table-actions">
                    <button class="btn btn-secondary btn-sm" data-edit-prod="${esc(p.id)}" type="button">تعديل</button>
                    <button class="btn btn-danger btn-sm" data-del-prod="${esc(p.id)}" type="button">حذف</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('admAddProdBtn').onclick = () => openProductModal();
    container.querySelectorAll('[data-edit-prod]').forEach(b => { b.onclick = () => openProductModal(b.dataset.editProd); });
    container.querySelectorAll('[data-del-prod]').forEach(b => {
      b.onclick = async () => {
        const ok = await confirmAction('حذف المنتج', 'هل تريد حذف هذا المنتج الرقمي من المتجر؟', 'حذف');
        if (ok) {
          state.products = state.products.filter(x => x.id !== b.dataset.delProd);
          saveState();
          render();
          toast('تم حذف المنتج.', 'success');
        }
      };
    });
  }

  function openProductModal(prodId = null) {
    const p = prodId ? state.products.find(x => x.id === prodId) : null;
    openModal({
      title: p ? 'تعديل منتج رقمي' : 'إضافة منتج رقمي جديد',
      size: 'modal-lg',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full">
            <label for="pTitle">اسم المنتج الرقمي</label>
            <input id="pTitle" class="form-control" value="${esc(p?.title || '')}" />
          </div>
          <div class="form-group">
            <label for="pCat">التصنيف</label>
            <input id="pCat" class="form-control" value="${esc(p?.category || 'قوالب ومخططات')}" />
          </div>
          <div class="form-group">
            <label for="pFile">نوع التسليم الرقمي</label>
            <input id="pFile" class="form-control" value="${esc(p?.fileType || 'PDF + مجموعة روابط')}" />
          </div>
          <div class="form-group">
            <label for="pPrice">السعر (${esc(state.settings.currency)})</label>
            <input id="pPrice" class="form-control" type="number" min="0" value="${p?.price ?? 2000}" />
          </div>
          <div class="form-group">
            <label for="pOldPrice">السعر قبل الخصم (اختياري)</label>
            <input id="pOldPrice" class="form-control" type="number" min="0" value="${p?.oldPrice ?? 0}" />
          </div>
          <div class="form-group">
            <label for="pBadge">شارة مميزة (اختياري)</label>
            <input id="pBadge" class="form-control" value="${esc(p?.badge || '')}" placeholder="مثال: جديد / الأكثر مبيعاً" />
          </div>
          <div class="form-group">
            <label for="pCover">رابط صورة الغلاف (اختياري)</label>
            <input id="pCover" class="form-control" dir="ltr" value="${esc(p?.cover || '')}" placeholder="https://..." />
          </div>
          <div class="form-group full">
            <label for="pDesc">وصف المنتج</label>
            <textarea id="pDesc" class="form-control">${esc(p?.description || '')}</textarea>
          </div>
        </div>
        <label class="perm-item">
          <div><strong>عرض المنتج في المتجر</strong></div>
          <span class="switch"><input type="checkbox" id="pActive" ${!p || p.active ? 'checked' : ''} /><span class="slider"></span></span>
        </label>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="pCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="pSave" type="button">حفظ المنتج</button>
      `
    });
    document.getElementById('pCancel').onclick = closeModal;
    document.getElementById('pSave').onclick = () => {
      const title = document.getElementById('pTitle').value.trim();
      if (!title) { toast('يرجى إدخال اسم المنتج.', 'error'); return; }
      const data = {
        title,
        category: document.getElementById('pCat').value.trim() || 'منتج رقمي',
        fileType: document.getElementById('pFile').value.trim() || 'PDF',
        price: Number(document.getElementById('pPrice').value) || 0,
        oldPrice: Number(document.getElementById('pOldPrice').value) || 0,
        badge: document.getElementById('pBadge').value.trim(),
        cover: document.getElementById('pCover').value.trim(),
        description: document.getElementById('pDesc').value.trim(),
        active: document.getElementById('pActive').checked
      };
      if (p) Object.assign(p, data);
      else state.products.unshift({ id: uid('prod'), salesCount: 0, packItems: [], ...data });
      saveState();
      closeModal();
      render();
      toast('تم حفظ المنتج الرقمي.', 'success');
    };
  }

  // =========================================================================
  // ADMIN: DEDICATED SERVICES MANAGEMENT ("بند خاص لإضافة الخدمات")
  // =========================================================================
  function renderAdminServices(container) {
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🧰 بند إدارة الخدمات</h3>
          <p>أضف، عدّل، سعّر، أو أخفِ الخدمات التي تظهر مباشرة للعملاء في قسم «الخدمات».</p>
        </div>
        <button class="btn btn-primary btn-sm" id="admAddSrvBtn" type="button">＋ إضافة خدمة جديدة</button>
      </div>

      <div class="services-grid">
        ${state.services.map(s => `
          <article class="service-card">
            <div class="service-top">
              <div class="service-icon">${esc(s.icon || '🧰')}</div>
              <span class="pill ${s.active ? 'pill-success' : 'pill-muted'}">${s.active ? 'متاحة' : 'مخفية'}</span>
            </div>
            <h4>${esc(s.title)}</h4>
            <p>${esc(s.description)}</p>
            <div class="service-meta">
              <span>⏱️ ${esc(s.duration)}</span>
              <strong>${formatMoney(s.price)}</strong>
            </div>
            <div style="display:flex;gap:8px;margin-top:auto">
              <button class="btn btn-secondary btn-sm" style="flex:1" data-edit-srv="${esc(s.id)}" type="button">تعديل</button>
              <button class="btn btn-danger btn-sm" data-del-srv="${esc(s.id)}" type="button">حذف</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    document.getElementById('admAddSrvBtn').onclick = () => openServiceModal();
    container.querySelectorAll('[data-edit-srv]').forEach(b => { b.onclick = () => openServiceModal(b.dataset.editSrv); });
    container.querySelectorAll('[data-del-srv]').forEach(b => {
      b.onclick = async () => {
        const ok = await confirmAction('حذف الخدمة', 'هل تريد حذف هذه الخدمة نهائياً؟', 'حذف');
        if (ok) {
          state.services = state.services.filter(x => x.id !== b.dataset.delSrv);
          saveState();
          render();
          toast('تم حذف الخدمة.', 'success');
        }
      };
    });
  }

  function openServiceModal(srvId = null) {
    const s = srvId ? state.services.find(x => x.id === srvId) : null;
    openModal({
      title: s ? 'تعديل خدمة' : 'إضافة خدمة جديدة',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full">
            <label for="sTitle">اسم الخدمة</label>
            <input id="sTitle" class="form-control" value="${esc(s?.title || '')}" placeholder="مثال: تجهيز مكتبة رقمية متكاملة" />
          </div>
          <div class="form-group">
            <label for="sIcon">أيقونة الخدمة (إيموجي)</label>
            <input id="sIcon" class="form-control" value="${esc(s?.icon || '🧰')}" />
          </div>
          <div class="form-group">
            <label for="sBadge">تصنيف أو شارة</label>
            <input id="sBadge" class="form-control" value="${esc(s?.badge || '')}" placeholder="مثال: استشارة / شائع" />
          </div>
          <div class="form-group">
            <label for="sPrice">السعر (${esc(state.settings.currency)})</label>
            <input id="sPrice" class="form-control" type="number" min="0" value="${s?.price ?? 5000}" />
          </div>
          <div class="form-group">
            <label for="sDuration">مدة التنفيذ</label>
            <input id="sDuration" class="form-control" value="${esc(s?.duration || '24 - 48 ساعة')}" />
          </div>
          <div class="form-group full">
            <label for="sDesc">وصف الخدمة وما يحصل عليه العميل</label>
            <textarea id="sDesc" class="form-control">${esc(s?.description || '')}</textarea>
          </div>
        </div>
        <label class="perm-item">
          <div><strong>تفعيل وإظهار الخدمة للعملاء</strong></div>
          <span class="switch"><input type="checkbox" id="sActive" ${!s || s.active ? 'checked' : ''} /><span class="slider"></span></span>
        </label>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="sCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="sSave" type="button">حفظ الخدمة</button>
      `
    });
    document.getElementById('sCancel').onclick = closeModal;
    document.getElementById('sSave').onclick = () => {
      const title = document.getElementById('sTitle').value.trim();
      if (!title) { toast('يرجى إدخال اسم الخدمة.', 'error'); return; }
      const data = {
        title,
        icon: document.getElementById('sIcon').value.trim() || '🧰',
        badge: document.getElementById('sBadge').value.trim(),
        price: Number(document.getElementById('sPrice').value) || 0,
        duration: document.getElementById('sDuration').value.trim() || 'حسب الاتفاق',
        description: document.getElementById('sDesc').value.trim(),
        active: document.getElementById('sActive').checked
      };
      if (s) Object.assign(s, data);
      else state.services.unshift({ id: uid('srv'), ordersCount: 0, ...data });
      saveState();
      closeModal();
      render();
      toast('تم حفظ الخدمة وظهورها للعملاء!', 'success');
    };
  }

  // =========================================================================
  // ADMIN: PLANS & QUOTAS
  // =========================================================================
  function renderAdminPlans(container) {
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>💎 إدارة الباقات والحدود</h3>
          <p>تحكم في أسعار الاشتراك، حد العناصر، مساحة التخزين، الخصم، والميزات لكل باقة.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="admAddPlanBtn" type="button">＋ باقة جديدة</button>
      </div>
      <div class="plans-grid">
        ${state.plans.map(pl => `
          <div class="plan-card ${pl.featured ? 'featured' : ''}">
            ${pl.badge ? `<span class="plan-tag">${esc(pl.badge)}</span>` : ''}
            <h4 style="margin:0">${esc(pl.name)}</h4>
            <div class="price-main">${formatMoney(pl.price)} <span style="font-size:0.82rem;color:var(--muted);font-weight:500">/ ${esc(pl.cycle)}</span></div>
            <div class="form-hint">حد العناصر: <strong>${pl.maxItems}</strong> • التخزين: <strong>${pl.maxStorageMB} MB</strong> • خصم المتجر: <strong>${pl.storeDiscount}%</strong></div>
            <button class="btn btn-secondary btn-sm" style="margin-top:auto" data-edit-plan="${esc(pl.id)}" type="button">تعديل الباقة</button>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('admAddPlanBtn').onclick = () => openPlanModal();
    container.querySelectorAll('[data-edit-plan]').forEach(b => { b.onclick = () => openPlanModal(b.dataset.editPlan); });
  }

  function openPlanModal(planId = null) {
    const pl = planId ? getPlanById(planId) : null;
    openModal({
      title: pl ? `تعديل باقة: ${pl.name}` : 'إضافة باقة جديدة',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label for="plName">اسم الباقة</label>
            <input id="plName" class="form-control" value="${esc(pl?.name || '')}" />
          </div>
          <div class="form-group">
            <label for="plBadge">شارة مميزة</label>
            <input id="plBadge" class="form-control" value="${esc(pl?.badge || '')}" />
          </div>
          <div class="form-group">
            <label for="plPrice">السعر (${esc(state.settings.currency)})</label>
            <input id="plPrice" class="form-control" type="number" min="0" value="${pl?.price ?? 0}" />
          </div>
          <div class="form-group">
            <label for="plCycle">دورة الدفع</label>
            <input id="plCycle" class="form-control" value="${esc(pl?.cycle || 'شهرياً')}" />
          </div>
          <div class="form-group">
            <label for="plMaxItems">أقصى عدد عناصر</label>
            <input id="plMaxItems" class="form-control" type="number" min="1" value="${pl?.maxItems ?? 100}" />
          </div>
          <div class="form-group">
            <label for="plStorage">المساحة (MB)</label>
            <input id="plStorage" class="form-control" type="number" min="10" value="${pl?.maxStorageMB ?? 100}" />
          </div>
          <div class="form-group">
            <label for="plDiscount">خصم المتجر (%)</label>
            <input id="plDiscount" class="form-control" type="number" min="0" max="90" value="${pl?.storeDiscount ?? 0}" />
          </div>
        </div>
        <div style="display:grid;gap:8px;">
          <label class="perm-item"><div><strong>تفعيل المزامنة السحابية</strong></div><span class="switch"><input type="checkbox" id="plCloud" ${pl?.cloudSync ? 'checked' : ''} /><span class="slider"></span></span></label>
          <label class="perm-item"><div><strong>تمييز الباقة (الأكثر طلباً)</strong></div><span class="switch"><input type="checkbox" id="plFeatured" ${pl?.featured ? 'checked' : ''} /><span class="slider"></span></span></label>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="plCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="plSave" type="button">حفظ الباقة</button>
      `
    });
    document.getElementById('plCancel').onclick = closeModal;
    document.getElementById('plSave').onclick = () => {
      const name = document.getElementById('plName').value.trim();
      if (!name) { toast('أدخل اسم الباقة.', 'error'); return; }
      const data = {
        name,
        badge: document.getElementById('plBadge').value.trim(),
        price: Number(document.getElementById('plPrice').value) || 0,
        cycle: document.getElementById('plCycle').value.trim() || 'شهرياً',
        maxItems: Number(document.getElementById('plMaxItems').value) || 25,
        maxStorageMB: Number(document.getElementById('plStorage').value) || 50,
        storeDiscount: Number(document.getElementById('plDiscount').value) || 0,
        cloudSync: document.getElementById('plCloud').checked,
        featured: document.getElementById('plFeatured').checked,
        allowPin: true
      };
      if (pl) Object.assign(pl, data);
      else state.plans.push({ id: uid('plan'), features: [], ...data });
      saveState();
      closeModal();
      render();
      toast('تم حفظ الباقة.', 'success');
    };
  }

  // =========================================================================
  // ADMIN: DEFAULT CATEGORIES (with stable sorting arrows ↑ ↓)
  // =========================================================================
  function renderAdminCategories(container) {
    const cats = getSortedCategories();
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🗂️ إدارة الأقسام الافتراضية</h3>
          <p>الترتيب ثابت تماماً حتى بعد الحذف أو التعديل (إصلاح مشكلة تلخبط الأقسام في النسخة السابقة).</p>
        </div>
        <button class="btn btn-primary btn-sm" id="admAddCatBtn" type="button">＋ إضافة قسم</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>الترتيب</th>
              <th>القسم</th>
              <th>حماية افتراضية</th>
              <th>الإجراء</th>
            </tr>
          </thead>
          <tbody>
            ${cats.map((c, idx) => `
              <tr>
                <td>
                  <div class="table-actions">
                    <button class="btn btn-secondary btn-sm" data-move-cat="${esc(c.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} type="button">↑</button>
                    <button class="btn btn-secondary btn-sm" data-move-cat="${esc(c.id)}" data-dir="1" ${idx === cats.length - 1 ? 'disabled' : ''} type="button">↓</button>
                  </div>
                </td>
                <td><strong>${esc(c.icon)} ${esc(c.name)}</strong></td>
                <td>${c.locked ? '<span class="pill pill-warning">🔒 مقفل بـ PIN</span>' : '<span class="pill pill-muted">مفتوح</span>'}</td>
                <td><button class="btn btn-secondary btn-sm" data-edit-acat="${esc(c.id)}" type="button">تعديل / حذف</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('admAddCatBtn').onclick = () => openCategoryModal();
    container.querySelectorAll('[data-edit-acat]').forEach(b => { b.onclick = () => openCategoryModal(b.dataset.editAcat); });
    container.querySelectorAll('[data-move-cat]').forEach(b => {
      b.onclick = () => {
        const sorted = getSortedCategories();
        const i = sorted.findIndex(x => x.id === b.dataset.moveCat);
        const target = i + Number(b.dataset.dir);
        if (i < 0 || target < 0 || target >= sorted.length) return;
        const tmp = sorted[i];
        sorted[i] = sorted[target];
        sorted[target] = tmp;
        sorted.forEach((c, idx) => { c.sortOrder = idx + 1; });
        saveState();
        render();
      };
    });
  }

  // =========================================================================
  // ADMIN: ANNOUNCEMENTS
  // =========================================================================
  function renderAdminAnnouncements(container) {
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>📣 الإشعارات والعروض</h3>
          <p>أرسل تنبيهات وعروضاً تظهر مباشرة في شريط التطبيق وجرس الإشعارات للعملاء.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="addAnnBtn" type="button">＋ إشعار جديد</button>
      </div>
      <div style="display:grid;gap:12px;">
        ${state.announcements.map(a => `
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap">
              <div>
                <strong>${esc(a.title)}</strong>
                <div class="form-hint">الفئة المستهدفة: ${a.target === 'all' ? 'الجميع' : a.target === 'free' ? 'المجانية فقط' : 'المشتركون المدفوعون'}</div>
              </div>
              <span class="pill ${a.active ? 'pill-success' : 'pill-muted'}">${a.active ? 'مفعّل' : 'موقوف'}</span>
            </div>
            <p style="margin:0;color:var(--text-soft);font-size:0.88rem">${esc(a.body)}</p>
            <div style="display:flex;gap:8px">
              <button class="btn btn-secondary btn-sm" data-toggle-ann="${esc(a.id)}" type="button">${a.active ? 'إيقاف' : 'تفعيل'}</button>
              <button class="btn btn-danger btn-sm" data-del-ann="${esc(a.id)}" type="button">حذف</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('addAnnBtn').onclick = () => {
      openModal({
        title: 'إضافة إشعار أو عرض جديد',
        bodyHtml: `
          <div class="form-group"><label for="anTitle">العنوان</label><input id="anTitle" class="form-control" /></div>
          <div class="form-group"><label for="anBody">النص</label><textarea id="anBody" class="form-control"></textarea></div>
          <div class="form-group">
            <label for="anTarget">الفئة المستهدفة</label>
            <select id="anTarget" class="form-control">
              <option value="all">جميع العملاء</option>
              <option value="free">عملاء الباقة المجانية</option>
              <option value="paid">المشتركون في الباقات المدفوعة</option>
            </select>
          </div>
        `,
        footerHtml: `
          <button class="btn btn-secondary btn-sm" id="anCancel" type="button">إلغاء</button>
          <button class="btn btn-primary btn-sm" id="anSave" type="button">نشر الإشعار</button>
        `
      });
      document.getElementById('anCancel').onclick = closeModal;
      document.getElementById('anSave').onclick = () => {
        const title = document.getElementById('anTitle').value.trim();
        const body = document.getElementById('anBody').value.trim();
        if (!title || !body) { toast('أدخل العنوان والنص.', 'error'); return; }
        state.announcements.unshift({ id: uid('ann'), title, body, target: document.getElementById('anTarget').value, active: true, createdAt: Date.now() });
        ui.dismissedBanner = false;
        saveState();
        closeModal();
        render();
        toast('تم نشر الإشعار للعملاء.', 'success');
      };
    };

    container.querySelectorAll('[data-toggle-ann]').forEach(b => {
      b.onclick = () => {
        const a = state.announcements.find(x => x.id === b.dataset.toggleAnn);
        if (a) { a.active = !a.active; saveState(); render(); }
      };
    });
    container.querySelectorAll('[data-del-ann]').forEach(b => {
      b.onclick = () => {
        state.announcements = state.announcements.filter(x => x.id !== b.dataset.delAnn);
        saveState();
        render();
        toast('تم حذف الإشعار.', 'success');
      };
    });
  }

  // =========================================================================
  // ADMIN: SYSTEM SETTINGS, CURRENCY & PAYMENT METHODS
  // =========================================================================
  function renderAdminSettings(container) {
    const s = state.settings;
    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>⚙️ إعدادات النظام والعملة وطرق الدفع</h3>
          <p>تحكم مرن في الهوية، العملة الأساسية، عرض العملة الثانوية، رقم واتساب، وحسابات التحويل المحلية.</p>
        </div>
      </div>

      <div class="settings-grid">
        <div class="panel-card">
          <h4 style="margin:0">الهوية والعملة وواتساب</h4>
          <div class="form-grid">
            <div class="form-group">
              <label for="stBrand">اسم المنصة</label>
              <input id="stBrand" class="form-control" value="${esc(s.brandName)}" />
            </div>
            <div class="form-group">
              <label for="stTag">الشعار الوصفي</label>
              <input id="stTag" class="form-control" value="${esc(s.brandTag)}" />
            </div>
            <div class="form-group">
              <label for="stCurr">العملة الأساسية</label>
              <input id="stCurr" class="form-control" value="${esc(s.currency)}" placeholder="ر.ي أو $" />
            </div>
            <div class="form-group">
              <label for="stSecCurr">العملة الثانوية</label>
              <input id="stSecCurr" class="form-control" value="${esc(s.secondaryCurrency)}" />
            </div>
            <div class="form-group">
              <label for="stRate">سعر الصرف (مقابل 1 من الثانوية)</label>
              <input id="stRate" class="form-control" type="number" step="any" value="${s.exchangeRate}" />
            </div>
            <div class="form-group">
              <label for="stWa">رقم واتساب الاستقبال (مع مفتاح الدولة)</label>
              <input id="stWa" class="form-control" dir="ltr" value="${esc(s.whatsappNumber)}" placeholder="967770000000" />
            </div>
          </div>
          <label class="perm-item">
            <div><strong>عرض السعر التقريبي بالعملة الثانوية</strong></div>
            <span class="switch"><input type="checkbox" id="stShowSec" ${s.showSecondaryPrice ? 'checked' : ''} /><span class="slider"></span></span>
          </label>
          <button class="btn btn-primary btn-sm" id="saveSysSettingsBtn" type="button">حفظ إعدادات النظام</button>
        </div>

        <div class="panel-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <h4 style="margin:0">حسابات التحويل والمحافظ</h4>
            <button class="btn btn-soft btn-sm" id="addPmBtn" type="button">＋ إضافة حساب</button>
          </div>
          <div style="display:grid;gap:8px;">
            ${state.paymentMethods.map(m => `
              <div class="payment-method-card">
                <div>
                  <strong style="font-size:0.88rem">${esc(m.name)}</strong>
                  <div class="form-hint">${esc(m.accountName)} • <span dir="ltr">${esc(m.accountNumber)}</span></div>
                </div>
                <button class="btn btn-danger btn-sm" data-del-pm="${esc(m.id)}" type="button">حذف</button>
              </div>
            `).join('')}
          </div>
          <hr style="border:none;border-top:1px solid var(--border);margin:8px 0" />
          <button class="btn btn-danger btn-sm" id="resetDemoBtn" type="button">↺ إعادة ضبط البيانات التجريبية الافتراضية</button>
        </div>
      </div>
    `;

    document.getElementById('saveSysSettingsBtn').onclick = () => {
      s.brandName = document.getElementById('stBrand').value.trim() || 'مَدى';
      s.brandTag = document.getElementById('stTag').value.trim();
      s.currency = document.getElementById('stCurr').value.trim() || 'ر.ي';
      s.secondaryCurrency = document.getElementById('stSecCurr').value.trim() || '$';
      s.exchangeRate = Number(document.getElementById('stRate').value) || 530;
      s.whatsappNumber = document.getElementById('stWa').value.trim();
      s.showSecondaryPrice = document.getElementById('stShowSec').checked;
      saveState();
      render();
      toast('تم حفظ إعدادات النظام والعملة.', 'success');
    };

    document.getElementById('addPmBtn').onclick = () => {
      openModal({
        title: 'إضافة حساب تحويل أو محفظة',
        bodyHtml: `
          <div class="form-group"><label for="pmName">اسم البنك أو المحفظة</label><input id="pmName" class="form-control" placeholder="مثال: محفظة فلوسك" /></div>
          <div class="form-group"><label for="pmHolder">اسم صاحب الحساب</label><input id="pmHolder" class="form-control" /></div>
          <div class="form-group"><label for="pmNum">رقم الحساب / المحفظة</label><input id="pmNum" class="form-control" dir="ltr" /></div>
        `,
        footerHtml: `
          <button class="btn btn-secondary btn-sm" id="pmCancel" type="button">إلغاء</button>
          <button class="btn btn-primary btn-sm" id="pmSave" type="button">إضافة</button>
        `
      });
      document.getElementById('pmCancel').onclick = closeModal;
      document.getElementById('pmSave').onclick = () => {
        const name = document.getElementById('pmName').value.trim();
        const num = document.getElementById('pmNum').value.trim();
        if (!name || !num) { toast('أدخل اسم المحفظة والرقم.', 'error'); return; }
        state.paymentMethods.push({ id: uid('pm'), name, accountName: document.getElementById('pmHolder').value.trim() || s.brandName, accountNumber: num, active: true });
        saveState();
        closeModal();
        render();
        toast('تمت إضافة وسيلة الدفع.', 'success');
      };
    };

    container.querySelectorAll('[data-del-pm]').forEach(b => {
      b.onclick = () => {
        state.paymentMethods = state.paymentMethods.filter(x => x.id !== b.dataset.delPm);
        saveState();
        render();
      };
    });

    document.getElementById('resetDemoBtn').onclick = async () => {
      const ok = await confirmAction('إعادة ضبط البيانات', 'سيتم استرجاع جميع البيانات التجريبية الافتراضية.', 'إعادة ضبط');
      if (ok) {
        state = getDefaultState();
        saveState();
        render();
        toast('تمت إعادة ضبط البيانات الافتراضية.', 'success');
      }
    };
  }

  // =========================================================================
  // MODALS: ADD / EDIT LIBRARY ITEM & CATEGORY
  // =========================================================================
  function openItemModal(itemId = null, prefill = null) {
    const it = itemId ? state.items.find(x => x.id === itemId) : null;
    const user = getActiveUser();
    const plan = getPlanById(user.planId);
    const maxItems = user.customMaxItems || plan.maxItems;

    if (!it && state.items.length >= maxItems) {
      openModal({
        title: 'وصلت إلى الحد الأقصى للباقة',
        size: 'modal-sm',
        bodyHtml: `<p style="margin:0;color:var(--text-soft)">تتيح ${esc(plan.name)} حفظ حتى ${maxItems} عنصراً. يمكنك الترقية للحصول على مساحة أكبر ومزامنة سحابية.</p>`,
        footerHtml: `
          <button class="btn btn-secondary btn-sm" id="qClose" type="button">إغلاق</button>
          <button class="btn btn-primary btn-sm" id="qUp" type="button">عرض الباقات</button>
        `
      });
      document.getElementById('qClose').onclick = closeModal;
      document.getElementById('qUp').onclick = () => { closeModal(); ui.page = 'plans'; render(); };
      return;
    }

    const cats = getSortedCategories();
    const defaultCat = it?.categoryId || (ui.selectedCategoryId !== 'all' ? ui.selectedCategoryId : cats[0]?.id);
    const initType = it?.type || prefill?.type || 'link';
    let uploadedImg = '';

    openModal({
      title: it ? 'تعديل المحتوى' : 'إضافة محتوى جديد',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label for="itType">نوع المحتوى</label>
            <select id="itType" class="form-control">
              <option value="link" ${initType === 'link' ? 'selected' : ''}>🔗 رابط</option>
              <option value="image" ${initType === 'image' ? 'selected' : ''}>🖼️ صورة</option>
              <option value="note" ${initType === 'note' ? 'selected' : ''}>📝 ملاحظة</option>
            </select>
          </div>
          <div class="form-group">
            <label for="itCat">القسم</label>
            <select id="itCat" class="form-control">
              ${cats.map(c => `<option value="${esc(c.id)}" ${defaultCat === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label for="itTitle">العنوان</label>
            <input id="itTitle" class="form-control" required value="${esc(it?.title || prefill?.title || '')}" placeholder="عنوان واضح يسهل البحث عنه..." />
          </div>
          <div class="form-group full" id="itUrlGroup">
            <label for="itUrl">رابط المحتوى (URL)</label>
            <input id="itUrl" class="form-control" type="url" dir="ltr" value="${esc(it?.url || prefill?.url || '')}" placeholder="https://example.com" />
          </div>
          <div class="form-group full">
            <label for="itImgUrl">رابط صورة الغلاف (اختياري)</label>
            <input id="itImgUrl" class="form-control" type="url" dir="ltr" value="${esc(it?.image && !it.image.startsWith('data:') ? it.image : '')}" placeholder="https://example.com/cover.jpg" />
          </div>
          <div class="form-group full">
            <label for="itImgFile">أو اختر صورة من جهازك</label>
            <input id="itImgFile" class="form-control" type="file" accept="image/*" />
          </div>
          <div class="form-group full">
            <label for="itDesc">الوصف أو نص الملاحظة</label>
            <textarea id="itDesc" class="form-control" placeholder="اكتب ملاحظاتك أو ملخصاً سريعاً...">${esc(it?.description || prefill?.text || '')}</textarea>
          </div>
          <div class="form-group full">
            <label for="itTags">الوسوم (افصل بينها بفاصلة , أو ،)</label>
            <input id="itTags" class="form-control" value="${esc((it?.tags || []).join('، '))}" placeholder="مثال: تنظيم، مشاريع، مفيد" />
            <div class="form-hint">يدعم الفاصلة العربية «،» والإنجليزية «,» معاً.</div>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="itCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="itSave" type="button">${it ? 'حفظ التعديل' : 'إضافة للمكتبة'}</button>
      `
    });

    document.getElementById('itCancel').onclick = closeModal;
    document.getElementById('itImgFile').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { uploadedImg = String(r.result || ''); };
      r.readAsDataURL(f);
    };

    document.getElementById('itSave').onclick = () => {
      const title = document.getElementById('itTitle').value.trim();
      if (!title) { toast('يرجى إدخال عنوان المحتوى.', 'error'); return; }
      const urlVal = document.getElementById('itUrl').value.trim();
      const imgUrlVal = document.getElementById('itImgUrl').value.trim();
      const finalImg = uploadedImg || imgUrlVal || (it?.image && it.image.startsWith('data:') ? it.image : '');
      const data = {
        type: document.getElementById('itType').value,
        categoryId: document.getElementById('itCat').value,
        title,
        url: urlVal,
        image: finalImg,
        description: document.getElementById('itDesc').value.trim(),
        tags: parseTags(document.getElementById('itTags').value)
      };
      if (it) {
        Object.assign(it, data);
      } else {
        state.items.unshift({ id: uid('item'), favorite: false, sizeKB: uploadedImg ? 320 : 25, createdAt: Date.now(), ...data });
      }
      saveState();
      closeModal();
      render();
      toast(it ? 'تم تحديث العنصر بنجاح.' : 'تمت إضافة العنصر إلى مكتبتك!', 'success');
    };
  }

  function openCategoryModal(catId = null) {
    const cat = catId ? getCategory(catId) : null;
    openModal({
      title: cat ? `تعديل قسم: ${cat.name}` : 'إضافة قسم جديد',
      size: 'modal-sm',
      bodyHtml: `
        <div class="form-group">
          <label for="cName">اسم القسم</label>
          <input id="cName" class="form-control" value="${esc(cat?.name || '')}" placeholder="مثال: كتب ومقالات" />
        </div>
        <div class="form-group">
          <label for="cIcon">أيقونة القسم (إيموجي)</label>
          <input id="cIcon" class="form-control" value="${esc(cat?.icon || '📁')}" />
        </div>
        <label class="perm-item">
          <div>
            <strong>🔒 قفل القسم برقم سري (PIN)</strong>
            <span>يحمي المحتوى الحساس داخل القسم</span>
          </div>
          <span class="switch">
            <input type="checkbox" id="cLocked" ${cat?.locked ? 'checked' : ''} />
            <span class="slider"></span>
          </span>
        </label>
      `,
      footerHtml: `
        ${cat ? `<button class="btn btn-danger btn-sm" id="cDelete" type="button" style="margin-left:auto">حذف القسم</button>` : ''}
        <button class="btn btn-secondary btn-sm" id="cCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="cSave" type="button">${cat ? 'حفظ' : 'إضافة'}</button>
      `
    });
    document.getElementById('cCancel').onclick = closeModal;
    const delBtn = document.getElementById('cDelete');
    if (delBtn) {
      delBtn.onclick = async () => {
        if (state.categories.length <= 1) {
          toast('يجب الإبقاء على قسم واحد على الأقل.', 'error');
          return;
        }
        const ok = await confirmAction('حذف القسم', `هل تريد حذف قسم «${cat.name}»؟ سيتم نقل عناصره إلى أول قسم متاح مع الحفاظ على ترتيب بقية الأقسام.`, 'حذف القسم');
        if (ok) {
          state.categories = state.categories.filter(x => x.id !== cat.id);
          const fallback = getSortedCategories()[0];
          state.items.forEach(it => { if (it.categoryId === cat.id) it.categoryId = fallback.id; });
          // Normalize sortOrder stably so order NEVER scrambles
          getSortedCategories().forEach((c, idx) => { c.sortOrder = idx + 1; });
          if (ui.selectedCategoryId === cat.id) ui.selectedCategoryId = 'all';
          saveState();
          render();
          toast('تم حذف القسم مع الحفاظ على ترتيب الأقسام.', 'success');
        }
      };
    }
    document.getElementById('cSave').onclick = () => {
      const name = document.getElementById('cName').value.trim();
      if (!name) { toast('يرجى إدخال اسم القسم.', 'error'); return; }
      const icon = document.getElementById('cIcon').value.trim() || '📁';
      const locked = document.getElementById('cLocked').checked;
      if (cat) {
        cat.name = name;
        cat.icon = icon;
        cat.locked = locked;
        if (!locked) ui.unlockedCategories.delete(cat.id);
      } else {
        const maxOrder = state.categories.reduce((m, c) => Math.max(m, c.sortOrder || 0), 0);
        state.categories.push({ id: uid('cat'), name, icon, locked, sortOrder: maxOrder + 1, isDefault: false });
      }
      saveState();
      closeModal();
      render();
      toast(cat ? 'تم تحديث القسم.' : 'تمت إضافة القسم بنجاح.', 'success');
    };
  }

  // =========================================================================
  // BACKUP & RESTORE
  // =========================================================================
  function exportBackup() {
    const payload = {
      app: 'MadaLibrary',
      version: 2,
      exportedAt: new Date().toISOString(),
      categories: state.categories,
      items: state.items
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mada-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast('تم تنزيل النسخة الاحتياطية بنجاح.', 'success');
  }

  function importBackup() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result || '{}'));
          if (!Array.isArray(parsed.items) || !Array.isArray(parsed.categories)) {
            toast('ملف النسخة الاحتياطية غير صالح.', 'error');
            return;
          }
          state.categories = parsed.categories.map((c, idx) => ({ ...c, sortOrder: c.sortOrder ?? idx + 1 }));
          state.items = parsed.items;
          saveState();
          render();
          toast(`تمت استعادة ${formatItemsCount(parsed.items.length)} بنجاح!`, 'success');
        } catch {
          toast('تعذّر قراءة ملف JSON.', 'error');
        }
      };
      r.readAsText(f);
    };
    input.click();
  }

  function showInstallGuide() {
    if (ui.deferredInstallPrompt) {
      ui.deferredInstallPrompt.prompt();
      ui.deferredInstallPrompt.userChoice.finally(() => { ui.deferredInstallPrompt = null; });
      return;
    }
    openModal({
      title: '📲 تثبيت تطبيق مَدى على جوالك',
      size: 'modal-sm',
      bodyHtml: `
        <div style="font-size:0.88rem;color:var(--text-soft);display:grid;gap:10px;">
          <div><strong>على أندرويد (Chrome):</strong><br/>افتح القائمة ⋮ في المتصفح ← اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».</div>
          <div><strong>على آيفون (Safari):</strong><br/>اضغط زر المشاركة ⬆️ ← اختر «إضافة إلى الشاشة الرئيسية».</div>
          <div class="form-hint">عند التحويل لاحقاً إلى تطبيق رسمي عبر Capacitor ستعمل ميزة المشاركة المباشرة من إنستغرام وتيك توك وواتساب على آيفون وأندرويد معاً.</div>
        </div>
      `,
      footerHtml: `<button class="btn btn-primary btn-sm" id="instOk" type="button">فهمت</button>`
    });
    document.getElementById('instOk').onclick = closeModal;
  }

  function showNotificationsModal() {
    if (isAdminMode()) {
      const pending = state.orders.filter(o => o.status === 'pending');
      openModal({
        title: 'تنبيهات الإدارة',
        size: 'modal-sm',
        bodyHtml: pending.length
          ? pending.map(o => `<div class="payment-method-card"><div><strong>${esc(o.userName)}</strong><div class="form-hint">${esc(o.title)}</div></div><span class="pill pill-warning">${formatMoney(o.amount)}</span></div>`).join('')
          : `<p style="margin:0;color:var(--muted)">لا توجد طلبات معلّقة حالياً.</p>`,
        footerHtml: pending.length && hasPerm('manage_orders')
          ? `<button class="btn btn-primary btn-sm" id="goOrdFromNotif" type="button">مراجعة الطلبات</button>`
          : `<button class="btn btn-secondary btn-sm" id="nClose" type="button">إغلاق</button>`
      });
      const go = document.getElementById('goOrdFromNotif');
      if (go) go.onclick = () => { closeModal(); ui.page = 'admin_orders'; render(); };
      const nc = document.getElementById('nClose');
      if (nc) nc.onclick = closeModal;
      return;
    }

    const list = getVisibleAnnouncements();
    openModal({
      title: '🔔 الإشعارات والعروض',
      size: 'modal-sm',
      bodyHtml: list.length
        ? list.map(a => `<div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:12px;"><strong style="color:var(--primary)">${esc(a.title)}</strong><p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-soft)">${esc(a.body)}</p></div>`).join('')
        : `<p style="margin:0;color:var(--muted)">لا توجد إشعارات جديدة حالياً.</p>`,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="nClose2" type="button">إغلاق</button>`
    });
    document.getElementById('nClose2').onclick = closeModal;
  }

  // Handle Web Share Target query params (?share_title=&share_text=&share_url=)
  function handleIncomingShareTarget() {
    try {
      const params = new URLSearchParams(window.location.search);
      const st = params.get('share_title') || params.get('title') || '';
      const sx = params.get('share_text') || params.get('text') || '';
      const su = params.get('share_url') || params.get('url') || '';
      if (st || sx || su) {
        const extractedUrl = su || (sx.match(/https?:\/\/\S+/)?.[0] ?? '');
        openItemModal(null, { type: extractedUrl ? 'link' : 'note', title: st, text: sx, url: extractedUrl });
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch { /* ignore */ }
  }

  // Global event listeners
  function bindGlobalEvents() {
    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalBackdrop').onclick = (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    };
    document.getElementById('viewerClose').onclick = () => document.getElementById('imageViewer').classList.remove('open');
    document.getElementById('imageViewer').onclick = (e) => {
      if (e.target.id === 'imageViewer') e.target.classList.remove('open');
    };
    document.getElementById('themeToggleBtn').onclick = () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme();
    };
    document.getElementById('notifBtn').onclick = showNotificationsModal;
    document.getElementById('installBtn').onclick = showInstallGuide;
    document.getElementById('mobileMenuBtn').onclick = () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    };
    document.getElementById('sidebarOverlay').onclick = closeDrawer;
    document.getElementById('globalSearch').oninput = (e) => {
      ui.search = e.target.value;
      renderPage();
    };

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      ui.deferredInstallPrompt = e;
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.getElementById('imageViewer').classList.remove('open');
        closeDrawer();
      }
    });

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // Boot
  bindGlobalEvents();
  render();
  handleIncomingShareTarget();
})();
