/* ============================================================================
   مَدى | نسخة العملاء فقط (Pure Customer App)
   لا تحتوي على أي أزرار أو روابط أو إشارات للإدارة أو الموظفين.
   ============================================================================ */

(() => {
  'use strict';

  const S = window.MadaStore;
  const { esc, safeUrl, uid, formatItemsCount, formatCatsCount, parseTags, formatDate, formatDateTime } = S;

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

  let state = S.loadState();

  const ui = {
    page: 'library', // library | favorites | recent | store | services | plans | orders | settings
    selectedCategoryId: 'all',
    search: '',
    filterType: 'all',
    sortBy: 'newest',
    viewMode: 'grid',
    storeFilter: 'all',
    unlockedCategories: new Set(),
    dismissedBanner: false,
    deferredInstallPrompt: null
  };

  const save = () => S.saveState(state);
  const fmtMoney = (amt, disc = 0) => S.formatMoney(state, amt, disc);
  const fmtAlt = (amt, disc = 0) => S.formatAltMoney(state, amt, disc);
  const waUrl = (txt) => S.buildWhatsAppUrl(state, txt);
  const getPlan = (id) => state.plans.find(p => p.id === id) || state.plans[0];
  const getSortedCats = () => [...state.categories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  const getCat = (id) => state.categories.find(c => c.id === id);

  function getActiveCustomer() {
    return state.users.find(u => u.id === state.currentCustomerId) || state.users[0];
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

  function openModal({ title, bodyHtml, footerHtml = '', size = '' }) {
    const backdrop = document.getElementById('modalBackdrop');
    document.getElementById('modalBox').className = `modal ${size}`;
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

  function closeDrawer() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme === 'dark' ? 'dark' : 'light');
    document.getElementById('themeToggleBtn').textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }

  function getVisibleAnnouncements() {
    const u = getActiveCustomer();
    const isPaid = u.planId !== 'free';
    return state.announcements.filter(a => a.active && (
      a.target === 'all' ||
      (a.target === 'free' && !isPaid) ||
      (a.target === 'paid' && isPaid)
    ));
  }

  // ============ RENDER ============
  function render() {
    applyTheme();
    const u = getActiveCustomer();
    document.getElementById('sidebarBrandName').textContent = state.settings.brandName;
    document.getElementById('sidebarBrandTag').textContent = state.settings.brandTag;
    document.getElementById('accountBtnLabel').textContent = u.name.split(' ')[0];

    const badge = document.getElementById('notifBadge');
    const anns = getVisibleAnnouncements();
    badge.style.display = anns.length ? 'grid' : 'none';
    badge.textContent = anns.length;

    renderSidebar();
    renderMobileNav();
    renderPage();
  }

  function renderSidebar() {
    const wrap = document.getElementById('sidebarContent');
    const u = getActiveCustomer();
    const plan = getPlan(u.planId);
    const maxItems = u.customMaxItems || plan.maxItems;
    const itemCount = state.items.length;
    const pct = Math.min(100, Math.round((itemCount / maxItems) * 100));
    const fillClass = pct >= 95 ? 'full' : pct >= 75 ? 'warn' : '';
    const cats = getSortedCats();
    const favCount = state.items.filter(i => i.favorite).length;
    const myOrdersCount = state.orders.filter(o => o.userId === u.id).length;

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
        <div class="nav-label">المتجر والخدمات</div>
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
          <span class="nav-item-main"><span class="nav-icon">🧾</span>طلباتي وفواتيري</span>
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
                  ${cat.locked ? '<span>🔒</span>' : ''}
                </span>
                <span class="nav-badge">${count}</span>
              </button>
              <button class="icon-mini-btn" data-edit-cat="${esc(cat.id)}" type="button" title="تعديل القسم">⋯</button>
            </div>
          `;
        }).join('')}
      </div>

      <div class="nav-section" style="margin-top:12px;">
        <div class="nav-label">الحساب والإعدادات</div>
        <button class="nav-item" id="sidebarAccountBtn" type="button">
          <span class="nav-item-main"><span class="nav-icon">👤</span>حسابي / تسجيل الدخول</span>
        </button>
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
        <div class="quota-meta">${itemCount} من ${maxItems} عنصر • <span dir="ltr">${u.storageMB} / ${plan.maxStorageMB} MB</span></div>
        ${u.planId === 'free' ? `<button class="btn btn-soft btn-sm" style="width:100%" id="sidebarUpgradeBtn" type="button">ترقية الباقة 💎</button>` : ''}
      </div>
    `;

    wrap.querySelectorAll('[data-page]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.page;
        const catId = btn.dataset.cat;
        if (target === 'library' && catId && catId !== 'all') selectCategoryWithPin(catId);
        else {
          ui.page = target;
          if (catId === 'all') ui.selectedCategoryId = 'all';
          closeDrawer();
          render();
        }
      };
    });
    wrap.querySelectorAll('[data-edit-cat]').forEach(b => { b.onclick = (e) => { e.stopPropagation(); openCategoryModal(b.dataset.editCat); }; });
    document.getElementById('sidebarAddCatBtn').onclick = () => openCategoryModal();
    document.getElementById('sidebarAccountBtn').onclick = () => { closeDrawer(); openAccountModal(); };
    document.getElementById('exportBackupBtn').onclick = exportBackup;
    document.getElementById('importBackupBtn').onclick = importBackup;
    const up = document.getElementById('sidebarUpgradeBtn');
    if (up) up.onclick = () => { ui.page = 'plans'; closeDrawer(); render(); };
  }

  function renderMobileNav() {
    const nav = document.getElementById('mobileNav');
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
    nav.querySelectorAll('[data-m-page]').forEach(b => { b.onclick = () => { ui.page = b.dataset.mPage; render(); }; });
    document.getElementById('mAddTrigger').onclick = () => openItemModal();
    document.getElementById('mMenuTrigger').onclick = () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    };
  }

  // ============ CUSTOMER AUTH MODAL (NO ADMIN/STAFF OPTIONS!) ============
  function openAccountModal() {
    const u = getActiveCustomer();
    const pl = getPlan(u.planId);
    openModal({
      title: '👤 حساب العميل',
      bodyHtml: `
        <div style="background:var(--primary-soft);border:1px solid var(--border-strong);border-radius:12px;padding:12px 14px;">
          <strong>${esc(u.name)}</strong>
          <div class="form-hint" dir="ltr">${esc(u.email)}</div>
          <div style="margin-top:6px"><span class="pill pill-info">${esc(pl.name)}</span></div>
        </div>

        <div class="sub-tabs">
          <button class="sub-tab active" id="tabLoginBtn" type="button">تسجيل الدخول</button>
          <button class="sub-tab" id="tabSignupBtn" type="button">إنشاء حساب جديد</button>
        </div>

        <div id="authLoginPane">
          <div class="form-group">
            <label for="cLoginId">اسم المستخدم أو البريد الإلكتروني</label>
            <input id="cLoginId" class="form-control" dir="ltr" placeholder="tariq أو tariq@example.com" />
          </div>
          <div class="form-group" style="margin-top:10px">
            <label for="cLoginPass">كلمة المرور</label>
            <input id="cLoginPass" class="form-control" type="password" dir="ltr" placeholder="••••••" />
          </div>
          <div class="form-hint" style="margin-top:8px">للتجربة: اسم المستخدم <code>tariq</code> أو <code>noura</code> — كلمة المرور <code>123</code></div>
          <button class="btn btn-primary" style="width:100%;margin-top:12px" id="cLoginSubmit" type="button">دخول إلى حسابي</button>
        </div>

        <div id="authSignupPane" style="display:none">
          <div class="form-grid">
            <div class="form-group"><label for="cRegName">الاسم الكامل</label><input id="cRegName" class="form-control" /></div>
            <div class="form-group"><label for="cRegPhone">رقم الهاتف</label><input id="cRegPhone" class="form-control" dir="ltr" /></div>
            <div class="form-group full"><label for="cRegEmail">البريد الإلكتروني</label><input id="cRegEmail" class="form-control" dir="ltr" /></div>
            <div class="form-group"><label for="cRegUser">اسم المستخدم</label><input id="cRegUser" class="form-control" dir="ltr" /></div>
            <div class="form-group"><label for="cRegPass">كلمة المرور</label><input id="cRegPass" class="form-control" type="password" dir="ltr" /></div>
          </div>
          <button class="btn btn-primary" style="width:100%;margin-top:12px" id="cRegSubmit" type="button">إنشاء الحساب المجاني</button>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="accClose" type="button">إغلاق</button>`
    });

    document.getElementById('accClose').onclick = closeModal;
    document.getElementById('tabLoginBtn').onclick = () => {
      document.getElementById('tabLoginBtn').classList.add('active');
      document.getElementById('tabSignupBtn').classList.remove('active');
      document.getElementById('authLoginPane').style.display = 'block';
      document.getElementById('authSignupPane').style.display = 'none';
    };
    document.getElementById('tabSignupBtn').onclick = () => {
      document.getElementById('tabSignupBtn').classList.add('active');
      document.getElementById('tabLoginBtn').classList.remove('active');
      document.getElementById('authLoginPane').style.display = 'none';
      document.getElementById('authSignupPane').style.display = 'block';
    };

    document.getElementById('cLoginSubmit').onclick = () => {
      const id = document.getElementById('cLoginId').value.trim().toLowerCase();
      const pass = document.getElementById('cLoginPass').value;
      const found = state.users.find(x => (x.username?.toLowerCase() === id || x.email?.toLowerCase() === id) && (x.password === pass));
      if (!found) { toast('بيانات الدخول غير صحيحة.', 'error'); return; }
      if (found.status === 'banned') { toast('هذا الحساب محظور حالياً، تواصل مع الدعم.', 'error'); return; }
      state.currentCustomerId = found.id;
      save();
      closeModal();
      render();
      toast(`أهلاً بك يا ${found.name}!`, 'success');
    };

    document.getElementById('cRegSubmit').onclick = () => {
      const name = document.getElementById('cRegName').value.trim();
      const email = document.getElementById('cRegEmail').value.trim().toLowerCase();
      const username = document.getElementById('cRegUser').value.trim().toLowerCase() || email.split('@')[0];
      const password = document.getElementById('cRegPass').value;
      if (!name || !email || !password) { toast('يرجى تعبئة الاسم والبريد وكلمة المرور.', 'error'); return; }
      if (state.users.some(x => x.email.toLowerCase() === email)) { toast('هذا البريد مسجّل مسبقاً.', 'error'); return; }
      const newUser = {
        id: uid('u'),
        username,
        password,
        name,
        email,
        phone: document.getElementById('cRegPhone').value.trim(),
        planId: 'free',
        status: 'active',
        expiresAt: null,
        customMaxItems: null,
        storageMB: 0,
        ordersCount: 0,
        joinedAt: Date.now()
      };
      state.users.unshift(newUser);
      state.currentCustomerId = newUser.id;
      save();
      closeModal();
      render();
      toast('تم إنشاء حسابك المجاني بنجاح!', 'success');
    };
  }

  // ============ PIN LOCK ============
  function selectCategoryWithPin(catId) {
    const cat = getCat(catId);
    if (!cat) return;
    if (cat.locked && !ui.unlockedCategories.has(catId)) {
      openModal({
        title: `🔒 فتح قسم «${cat.name}»`,
        size: 'modal-sm',
        bodyHtml: `
          <p style="margin:0;font-size:0.86rem;color:var(--muted)">أدخل رمز الخصوصية لفتح هذا القسم (الافتراضي: <strong>${esc(state.settings.pinCode)}</strong>).</p>
          <div class="form-group">
            <label for="pinInput">الرمز السري</label>
            <input id="pinInput" class="form-control" type="password" inputmode="numeric" maxlength="6" dir="ltr" placeholder="••••" autofocus />
          </div>
          <div id="pinErr" style="color:var(--danger);font-size:0.82rem;display:none">الرمز غير صحيح.</div>
        `,
        footerHtml: `
          <button class="btn btn-secondary btn-sm" id="pinCancel" type="button">إلغاء</button>
          <button class="btn btn-primary btn-sm" id="pinSubmit" type="button">فتح القسم</button>
        `
      });
      const input = document.getElementById('pinInput');
      const submit = () => {
        if (input.value.trim() === String(state.settings.pinCode)) {
          ui.unlockedCategories.add(catId);
          closeModal();
          ui.page = 'library';
          ui.selectedCategoryId = catId;
          closeDrawer();
          render();
          toast(`تم فتح قسم «${cat.name}».`, 'success');
        } else {
          document.getElementById('pinErr').style.display = 'block';
          input.value = '';
          input.focus();
        }
      };
      document.getElementById('pinCancel').onclick = closeModal;
      document.getElementById('pinSubmit').onclick = submit;
      input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
      return;
    }
    ui.page = 'library';
    ui.selectedCategoryId = catId;
    closeDrawer();
    render();
  }

  // ============ PAGE ROUTER ============
  function renderPage() {
    const c = document.getElementById('pageContent');
    switch (ui.page) {
      case 'library':
      case 'favorites':
      case 'recent': renderLibraryPage(c); break;
      case 'store': renderStorePage(c); break;
      case 'services': renderServicesPage(c); break;
      case 'plans': renderPlansPage(c); break;
      case 'orders': renderOrdersPage(c); break;
      case 'settings': renderSettingsPage(c); break;
      default: renderLibraryPage(c);
    }
  }

  function renderLibraryPage(container) {
    const u = getActiveCustomer();
    const plan = getPlan(u.planId);
    const cats = getSortedCats();
    const anns = getVisibleAnnouncements();
    const selectedCat = ui.selectedCategoryId !== 'all' ? getCat(ui.selectedCategoryId) : null;

    let items = state.items.filter(it => {
      const cat = getCat(it.categoryId);
      if (cat && cat.locked && !ui.unlockedCategories.has(cat.id)) return false;
      return true;
    });

    if (ui.page === 'favorites') items = items.filter(it => it.favorite);
    else if (ui.page === 'library' && ui.selectedCategoryId !== 'all') items = items.filter(it => it.categoryId === ui.selectedCategoryId);
    if (ui.filterType !== 'all') items = items.filter(it => it.type === ui.filterType);

    const q = ui.search.trim().toLowerCase();
    if (q) {
      items = items.filter(it =>
        (it.title || '').toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q) ||
        (it.url || '').toLowerCase().includes(q) ||
        (it.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }

    if (ui.page === 'recent') items = items.sort((a, b) => b.createdAt - a.createdAt).slice(0, 12);
    else if (ui.sortBy === 'newest') items.sort((a, b) => b.createdAt - a.createdAt);
    else if (ui.sortBy === 'oldest') items.sort((a, b) => a.createdAt - b.createdAt);
    else if (ui.sortBy === 'az') items.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
    else if (ui.sortBy === 'za') items.sort((a, b) => b.title.localeCompare(a.title, 'ar'));

    const sectionTitle = ui.page === 'favorites' ? 'المفضلة' : ui.page === 'recent' ? 'أُضيف حديثاً' : selectedCat ? `${selectedCat.icon} ${selectedCat.name}` : 'كل المحتوى';

    const banner = (anns.length && !ui.dismissedBanner && ui.page === 'library' && ui.selectedCategoryId === 'all')
      ? `<div class="announcement-banner">
           <div class="announcement-banner-text"><span>📣</span><div><strong>${esc(anns[0].title)}:</strong> ${esc(anns[0].body)}</div></div>
           <button class="icon-mini-btn" id="dismissBannerBtn" type="button">✕</button>
         </div>` : '';

    const hero = (ui.page === 'library' && ui.selectedCategoryId === 'all' && !q)
      ? `<section class="hero-card">
           <div class="hero-copy">
             <div class="hero-kicker">أهلاً بك يا ${esc(u.name.split(' ')[0])} في منصة ${esc(state.settings.brandName)}</div>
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
         </section>` : '';

    const catsSection = (ui.page === 'library' && !q)
      ? `<section>
           <div class="section-head" style="margin-bottom:12px;">
             <div><h3>تصفّح أقسامك</h3><p>يمكنك إضافة قسم جديد، تعديله، حذفه، أو قفله برقم سري من أي جهاز.</p></div>
             <div style="display:flex;gap:8px;flex-wrap:wrap">
               ${selectedCat ? `<button class="btn btn-secondary btn-sm" id="clearCatBtn" type="button">عرض الكل</button>` : ''}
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
                     <button class="category-more-btn" data-edit-cat-card="${esc(cat.id)}" type="button" title="تعديل القسم">⋯</button>
                   </div>
                 </div>
               `;
             }).join('')}
           </div>
         </section>` : '';

    container.innerHTML = `
      ${banner}
      ${hero}
      ${catsSection}
      <section>
        <div class="toolbar" style="margin-bottom:14px;">
          <div class="section-head"><div><h3>${esc(sectionTitle)}</h3><p>${formatItemsCount(items.length)} في هذه القائمة</p></div></div>
          <div class="toolbar-controls">
            <select id="typeFilterSelect" class="select-control">
              <option value="all" ${ui.filterType === 'all' ? 'selected' : ''}>كل الأنواع</option>
              <option value="link" ${ui.filterType === 'link' ? 'selected' : ''}>🔗 روابط</option>
              <option value="image" ${ui.filterType === 'image' ? 'selected' : ''}>🖼️ صور</option>
              <option value="note" ${ui.filterType === 'note' ? 'selected' : ''}>📝 ملاحظات</option>
            </select>
            <select id="sortSelect" class="select-control">
              <option value="newest" ${ui.sortBy === 'newest' ? 'selected' : ''}>الأحدث أولاً</option>
              <option value="oldest" ${ui.sortBy === 'oldest' ? 'selected' : ''}>الأقدم أولاً</option>
              <option value="az" ${ui.sortBy === 'az' ? 'selected' : ''}>أ إلى ي</option>
              <option value="za" ${ui.sortBy === 'za' ? 'selected' : ''}>ي إلى أ</option>
            </select>
            <div class="view-toggle">
              <button class="${ui.viewMode === 'grid' ? 'active' : ''}" id="viewGridBtn" type="button">▦</button>
              <button class="${ui.viewMode === 'list' ? 'active' : ''}" id="viewListBtn" type="button">☷</button>
            </div>
          </div>
        </div>
        ${items.length ? `
          <div class="items-grid ${ui.viewMode === 'list' ? 'list-view' : ''}">
            ${items.map(it => {
              const cat = getCat(it.categoryId);
              const tMeta = TYPE_LABELS[it.type] || TYPE_LABELS.note;
              return `
                <article class="item-card">
                  <div class="item-cover" data-preview-item="${esc(it.id)}">
                    ${it.image ? `<img src="${esc(safeUrl(it.image))}" alt="${esc(it.title)}" loading="lazy" />` : `<span class="item-cover-placeholder">${tMeta.icon}</span>`}
                    <span class="item-type-badge">${tMeta.icon} ${tMeta.label}</span>
                    <button class="fav-btn ${it.favorite ? 'active' : ''}" data-fav-item="${esc(it.id)}" type="button">${it.favorite ? '♥' : '♡'}</button>
                  </div>
                  <div class="item-body">
                    <div class="item-meta-top"><span>${cat ? `${esc(cat.icon)} ${esc(cat.name)}` : 'بدون قسم'}</span><span>${formatDate(it.createdAt)}</span></div>
                    <h4 class="item-title">${esc(it.title)}</h4>
                    ${it.description ? `<p class="item-desc">${esc(it.description)}</p>` : ''}
                    ${it.tags?.length ? `<div class="tags-row">${it.tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>` : ''}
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
        ` : `<div class="empty-state"><div class="empty-icon">📭</div><h4>لا توجد عناصر مطابقة حالياً</h4><p>ابدأ بإضافة رابط أو صورة أو ملاحظة لتنظيم مكتبتك.</p><button class="btn btn-primary" id="emptyAddBtn" type="button">＋ إضافة أول عنصر</button></div>`}
      </section>
    `;

    const dis = document.getElementById('dismissBannerBtn'); if (dis) dis.onclick = () => { ui.dismissedBanner = true; renderPage(); };
    const ha = document.getElementById('heroAddBtn'); if (ha) ha.onclick = () => openItemModal();
    const hs = document.getElementById('heroStoreBtn'); if (hs) hs.onclick = () => { ui.page = 'store'; render(); };
    const ac = document.getElementById('addCatGridBtn'); if (ac) ac.onclick = () => openCategoryModal();
    const cc = document.getElementById('clearCatBtn'); if (cc) cc.onclick = () => { ui.selectedCategoryId = 'all'; render(); };
    const ea = document.getElementById('emptyAddBtn'); if (ea) ea.onclick = () => openItemModal();

    container.querySelectorAll('[data-open-cat]').forEach(el => { el.onclick = () => selectCategoryWithPin(el.dataset.openCat); });
    container.querySelectorAll('[data-edit-cat-card]').forEach(b => { b.onclick = (e) => { e.stopPropagation(); openCategoryModal(b.dataset.editCatCard); }; });
    document.getElementById('typeFilterSelect').onchange = (e) => { ui.filterType = e.target.value; renderPage(); };
    document.getElementById('sortSelect').onchange = (e) => { ui.sortBy = e.target.value; renderPage(); };
    document.getElementById('viewGridBtn').onclick = () => { ui.viewMode = 'grid'; renderPage(); };
    document.getElementById('viewListBtn').onclick = () => { ui.viewMode = 'list'; renderPage(); };
    container.querySelectorAll('[data-fav-item]').forEach(b => {
      b.onclick = (e) => {
        e.stopPropagation();
        const it = state.items.find(x => x.id === b.dataset.favItem);
        if (it) { it.favorite = !it.favorite; save(); renderSidebar(); renderPage(); }
      };
    });
    container.querySelectorAll('[data-edit-item]').forEach(b => { b.onclick = () => openItemModal(b.dataset.editItem); });
    container.querySelectorAll('[data-del-item]').forEach(b => {
      b.onclick = async () => {
        if (await confirmAction('حذف العنصر', 'هل أنت متأكد من حذف هذا العنصر؟', 'حذف')) {
          state.items = state.items.filter(x => x.id !== b.dataset.delItem);
          save(); render(); toast('تم حذف العنصر.', 'success');
        }
      };
    });
    container.querySelectorAll('[data-preview-item]').forEach(el => {
      el.onclick = () => {
        const it = state.items.find(x => x.id === el.dataset.previewItem);
        if (it?.image) openImageViewer(safeUrl(it.image), it.title);
      };
    });
  }

  function renderStorePage(container) {
    const u = getActiveCustomer();
    const plan = getPlan(u.planId);
    const disc = plan.storeDiscount || 0;
    const active = state.products.filter(p => p.active);
    const cats = ['all', ...new Set(active.map(p => p.category))];
    const q = ui.search.trim().toLowerCase();
    const list = active.filter(p => (ui.storeFilter === 'all' || p.category === ui.storeFilter) && (!q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)));
    const owned = new Set(state.orders.filter(o => o.userId === u.id && o.kind === 'product' && o.status === 'approved').map(o => o.refId));

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>🛍️ المتجر الرقمي والمجموعات الجاهزة</h3>
          <p>قوالب منظمة، أدلة PDF، وحزم روابط جاهزة.${disc ? ` (باقتك تمنحك خصم <strong>${disc}%</strong>)` : ''}</p>
        </div>
        <button class="btn btn-secondary btn-sm" id="goMyOrdersBtn" type="button">🧾 طلباتي وفواتيري</button>
      </div>
      <div class="filter-pills">
        ${cats.map(c => `<button class="filter-pill ${ui.storeFilter === c ? 'active' : ''}" data-sfilter="${esc(c)}" type="button">${c === 'all' ? 'الكل' : esc(c)}</button>`).join('')}
      </div>
      <div class="store-grid">
        ${list.map(p => {
          const isOwned = owned.has(p.id);
          const oldP = disc ? p.price : p.oldPrice;
          const alt = fmtAlt(p.price, disc);
          return `
            <article class="product-card">
              <div class="product-cover">
                ${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy" />` : `<span class="product-cover-emoji">📦</span>`}
                ${p.badge ? `<span class="product-badge">${esc(p.badge)}</span>` : ''}
              </div>
              <div class="product-body">
                <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--muted)"><span>${esc(p.category)}</span><span>${esc(p.fileType)}</span></div>
                <h4>${esc(p.title)}</h4>
                <p>${esc(p.description)}</p>
                <div class="price-row">
                  <span class="price-main">${fmtMoney(p.price, disc)}</span>
                  ${oldP > 0 ? `<span class="price-old">${fmtMoney(oldP)}</span>` : ''}
                  ${alt ? `<span class="price-alt">${alt}</span>` : ''}
                </div>
                <div style="display:flex;gap:8px;margin-top:auto;padding-top:6px;">
                  ${isOwned
                    ? `<button class="btn btn-success" style="flex:1" data-import-pack="${esc(p.id)}" type="button">✓ استيراد لمكتبتي</button>`
                    : `<button class="btn btn-primary" style="flex:1" data-buy-product="${esc(p.id)}" type="button">شراء وطلب الآن</button>`}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
    document.getElementById('goMyOrdersBtn').onclick = () => { ui.page = 'orders'; render(); };
    container.querySelectorAll('[data-sfilter]').forEach(b => { b.onclick = () => { ui.storeFilter = b.dataset.sfilter; renderPage(); }; });
    container.querySelectorAll('[data-buy-product]').forEach(b => {
      b.onclick = () => {
        const p = state.products.find(x => x.id === b.dataset.buyProduct);
        if (p) openCheckoutModal({ kind: 'product', refId: p.id, title: p.title, amount: disc ? Math.round(p.price * (1 - disc / 100)) : p.price });
      };
    });
    container.querySelectorAll('[data-import-pack]').forEach(b => { b.onclick = () => importProductPack(b.dataset.importPack); });
  }

  function importProductPack(prodId) {
    const p = state.products.find(x => x.id === prodId);
    if (!p?.packItems?.length) { toast('تم فتح المنتج بنجاح.', 'success'); return; }
    for (const pi of p.packItems) {
      state.items.unshift({
        id: uid('item'),
        type: pi.type || 'note',
        title: pi.title,
        categoryId: getCat(pi.categoryId) ? pi.categoryId : state.categories[0]?.id,
        url: pi.url || '',
        image: '',
        description: pi.description || '',
        tags: [...(pi.tags || []), 'مشتريات'],
        favorite: false,
        sizeKB: 15,
        createdAt: Date.now()
      });
    }
    save();
    toast(`تم استيراد ${formatItemsCount(p.packItems.length)} إلى مكتبتك!`, 'success');
    ui.page = 'library'; ui.selectedCategoryId = 'all'; render();
  }

  function renderServicesPage(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.services.filter(s => s.active && (!q || s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)));
    container.innerHTML = `
      <div class="section-head">
        <div><h3>🧰 الخدمات الرقمية</h3><p>اختر الخدمة المطلوبة وأرسل طلبك عبر التحويل المحلي أو واتساب.</p></div>
        <button class="btn btn-secondary btn-sm" id="srvGoOrders" type="button">🧾 متابعة طلباتي</button>
      </div>
      <div class="services-grid">
        ${list.map(s => {
          const alt = fmtAlt(s.price);
          return `
            <article class="service-card">
              <div class="service-top">
                <div class="service-icon">${esc(s.icon || '🧰')}</div>
                ${s.badge ? `<span class="pill pill-info">${esc(s.badge)}</span>` : ''}
              </div>
              <h4>${esc(s.title)}</h4>
              <p>${esc(s.description)}</p>
              <div class="service-meta"><span>⏱️ ${esc(s.duration)}</span><span>✅ ${s.ordersCount || 0} طلب</span></div>
              <div class="price-row"><span class="price-main">${fmtMoney(s.price)}</span>${alt ? `<span class="price-alt">${alt}</span>` : ''}</div>
              <div style="display:flex;gap:8px;margin-top:auto">
                <button class="btn btn-primary" style="flex:1" data-req-service="${esc(s.id)}" type="button">طلب الخدمة</button>
                <a class="btn btn-whatsapp btn-sm" href="${waUrl(`السلام عليكم، أستفسر عن خدمة: ${s.title} (${fmtMoney(s.price)})`)}" target="_blank" rel="noopener noreferrer">واتساب</a>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
    document.getElementById('srvGoOrders').onclick = () => { ui.page = 'orders'; render(); };
    container.querySelectorAll('[data-req-service]').forEach(b => {
      b.onclick = () => {
        const s = state.services.find(x => x.id === b.dataset.reqService);
        if (s) openCheckoutModal({ kind: 'service', refId: s.id, title: s.title, amount: s.price });
      };
    });
  }

  function renderPlansPage(container) {
    const u = getActiveCustomer();
    container.innerHTML = `
      <div class="section-head"><div><h3>💎 الباقات والترقية</h3><p>اختر الباقة المناسبة لاحتياجك ومزايا التخزين والخصومات.</p></div></div>
      <div class="plans-grid">
        ${state.plans.map(pl => {
          const isCur = u.planId === pl.id;
          const alt = fmtAlt(pl.price);
          return `
            <article class="plan-card ${pl.featured ? 'featured' : ''}">
              ${pl.badge ? `<span class="plan-tag">${esc(pl.badge)}</span>` : ''}
              <div>
                <h4 style="margin:0 0 6px;font-size:1.15rem">${esc(pl.name)}</h4>
                <div class="price-row"><span class="price-main">${fmtMoney(pl.price)}</span><span style="font-size:0.84rem;color:var(--muted)">/ ${esc(pl.cycle)}</span></div>
                ${alt ? `<div class="price-alt">${alt}</div>` : ''}
              </div>
              <ul class="plan-features">
                <li>✅ حتى <strong>${pl.maxItems.toLocaleString('en-US')}</strong> عنصر</li>
                <li>✅ مساحة <strong dir="ltr">${pl.maxStorageMB} MB</strong></li>
                <li>${pl.cloudSync ? '✅ مزامنة سحابية بين الأجهزة' : 'ℹ️ حفظ محلي على الجهاز'}</li>
                <li>✅ قفل خصوصية للأقسام الحساسة</li>
                ${pl.storeDiscount > 0 ? `<li>🎁 خصم <strong>${pl.storeDiscount}%</strong> على المتجر</li>` : ''}
              </ul>
              <button class="btn ${isCur ? 'btn-secondary' : pl.featured ? 'btn-primary' : 'btn-soft'}" style="margin-top:auto" ${isCur ? 'disabled' : ''} data-pick-plan="${esc(pl.id)}" type="button">${isCur ? 'باقتك الحالية ✓' : 'ترقية الآن'}</button>
            </article>
          `;
        }).join('')}
      </div>
    `;
    container.querySelectorAll('[data-pick-plan]').forEach(b => {
      b.onclick = () => {
        const pl = getPlan(b.dataset.pickPlan);
        if (pl.price === 0) { u.planId = pl.id; save(); render(); toast('تم التحويل للمجانية.', 'success'); return; }
        openCheckoutModal({ kind: 'plan', refId: pl.id, title: `اشتراك ${pl.name} (${pl.cycle})`, amount: pl.price });
      };
    });
  }

  function openCheckoutModal({ kind, refId, title, amount }) {
    const methods = state.paymentMethods.filter(m => m.active);
    const kindLabel = kind === 'plan' ? 'ترقية باقة' : kind === 'product' ? 'منتج رقمي' : 'طلب خدمة';
    let receiptDataUrl = '';

    openModal({
      title: `إتمام ${kindLabel}`,
      size: 'modal-lg',
      bodyHtml: `
        <div style="background:var(--primary-soft);border:1px solid var(--border-strong);border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div><div style="font-size:0.78rem;color:var(--muted)">${esc(kindLabel)}</div><strong>${esc(title)}</strong></div>
          <div style="text-align:left"><div class="price-main" style="font-size:1.15rem">${fmtMoney(amount)}</div>${fmtAlt(amount) ? `<div class="price-alt">${fmtAlt(amount)}</div>` : ''}</div>
        </div>
        <div class="form-group">
          <label>حسابات التحويل المتاحة:</label>
          <div style="display:grid;gap:8px">
            ${methods.map(m => `<div class="payment-method-card"><div><strong>${esc(m.name)}</strong><div class="form-hint">باسم: ${esc(m.accountName)}</div></div><span class="pill pill-info" dir="ltr">${esc(m.accountNumber)}</span></div>`).join('')}
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label for="coMethod">طريقة التحويل</label>
            <select id="coMethod" class="form-control">
              ${methods.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label for="coRef">رقم الحوالة / المرجع</label><input id="coRef" class="form-control" dir="ltr" placeholder="KR-882410" /></div>
          <div class="form-group full">
            <label for="coReceipt">إرفاق صورة الإيصال (اختياري)</label>
            <input id="coReceipt" class="form-control" type="file" accept="image/*" />
            <img id="coReceiptPreview" class="receipt-preview" style="display:none;margin-top:8px" alt="معاينة الإيصال" />
          </div>
          <div class="form-group full"><label for="coNotes">ملاحظات</label><textarea id="coNotes" class="form-control"></textarea></div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-whatsapp btn-sm" id="coWa" type="button">إرسال عبر واتساب</button>
        <button class="btn btn-secondary btn-sm" id="coCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="coSubmit" type="button">تأكيد وإرسال الطلب</button>
      `
    });
    document.getElementById('coCancel').onclick = closeModal;
    document.getElementById('coReceipt').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        receiptDataUrl = String(r.result || '');
        const im = document.getElementById('coReceiptPreview');
        im.src = receiptDataUrl; im.style.display = 'block';
      };
      r.readAsDataURL(f);
    };
    const saveOrd = () => {
      const u = getActiveCustomer();
      const pmId = document.getElementById('coMethod').value;
      const pm = state.paymentMethods.find(m => m.id === pmId);
      const ord = {
        id: uid('ord'),
        userId: u.id,
        userName: u.name,
        kind, refId, title, amount,
        paymentMethodId: pmId,
        paymentMethod: pm ? pm.name : 'تحويل',
        referenceNo: document.getElementById('coRef').value.trim(),
        receiptData: receiptDataUrl,
        notes: document.getElementById('coNotes').value.trim(),
        assignedStaffId: 'st_orders',
        status: 'pending',
        rejectReason: '',
        invoiceId: null,
        createdAt: Date.now()
      };
      state.orders.unshift(ord);
      u.ordersCount = (u.ordersCount || 0) + 1;
      save();
      return ord;
    };
    document.getElementById('coSubmit').onclick = () => { saveOrd(); closeModal(); toast('تم إرسال طلبك وهو قيد المراجعة.', 'success'); ui.page = 'orders'; render(); };
    document.getElementById('coWa').onclick = () => {
      const o = saveOrd();
      window.open(waUrl(`السلام عليكم، طلب جديد في ${state.settings.brandName}:\n• رقم الطلب: ${o.id}\n• ${title}\n• المبلغ: ${fmtMoney(amount)}\n• التحويل: ${o.paymentMethod}\n• المرجع: ${o.referenceNo || 'قريباً'}`), '_blank', 'noopener,noreferrer');
      closeModal(); ui.page = 'orders'; render();
    };
  }

  function renderOrdersPage(container) {
    const u = getActiveCustomer();
    const myOrders = state.orders.filter(o => o.userId === u.id);
    container.innerHTML = `
      <div class="section-head"><div><h3>🧾 طلباتي وفواتيري</h3><p>تابع حالة طلباتك واطبع فواتيرك المعتمدة أو استورد مشترياتك الرقمية.</p></div></div>
      ${myOrders.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>الطلب</th><th>المبلغ</th><th>الدفع</th><th>التاريخ</th><th>الحالة</th><th>الإجراء</th></tr></thead>
            <tbody>
              ${myOrders.map(o => {
                const st = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
                const inv = o.invoiceId ? state.accounting.invoices.find(i => i.id === o.invoiceId) : null;
                return `
                  <tr>
                    <td><strong>${esc(o.title)}</strong>${o.rejectReason ? `<div class="form-hint" style="color:var(--danger)">السبب: ${esc(o.rejectReason)}</div>` : ''}</td>
                    <td><strong>${fmtMoney(o.amount)}</strong></td>
                    <td>${esc(o.paymentMethod)}<div class="form-hint" dir="ltr">${esc(o.referenceNo || '—')}</div></td>
                    <td>${formatDate(o.createdAt)}</td>
                    <td><span class="pill ${st.cls}">${st.label}</span></td>
                    <td>
                      <div class="table-actions">
                        ${inv ? `<button class="btn btn-soft btn-sm" data-print-inv="${esc(inv.id)}" type="button">🖨️ الفاتورة</button>` : ''}
                        ${o.status === 'approved' && o.kind === 'product' ? `<button class="btn btn-success btn-sm" data-o-import="${esc(o.refId)}" type="button">استيراد</button>` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><div class="empty-icon">🧾</div><h4>لا توجد طلبات حتى الآن</h4><p>تصفّح المتجر أو الخدمات أو الباقات.</p><button class="btn btn-primary" id="ordGoStore" type="button">تصفّح المتجر</button></div>`}
    `;
    const gs = document.getElementById('ordGoStore'); if (gs) gs.onclick = () => { ui.page = 'store'; render(); };
    container.querySelectorAll('[data-o-import]').forEach(b => { b.onclick = () => importProductPack(b.dataset.oImport); });
    container.querySelectorAll('[data-print-inv]').forEach(b => {
      b.onclick = () => {
        const inv = state.accounting.invoices.find(i => i.id === b.dataset.printInv);
        if (inv) openInvoicePrintModal(inv);
      };
    });
  }

  function openInvoicePrintModal(inv) {
    openModal({
      title: `فاتورة ${inv.invoiceNo}`,
      size: 'modal-lg',
      bodyHtml: `
        <div class="invoice-sheet" id="printableInvoice">
          <div class="invoice-head">
            <div>
              <h2 style="margin:0;color:var(--primary)">${esc(state.settings.brandName)}</h2>
              <div class="form-hint">${esc(state.settings.brandTag)}</div>
            </div>
            <div style="text-align:left">
              <strong style="font-size:1.1rem" dir="ltr">${esc(inv.invoiceNo)}</strong>
              <div class="form-hint">${formatDateTime(inv.issuedAt)}</div>
              <span class="pill pill-success">${inv.status === 'paid' ? 'مدفوعة ✓' : 'غير مدفوعة'}</span>
            </div>
          </div>
          <div class="invoice-meta-grid">
            <div><strong>العميل:</strong> ${esc(inv.customerName)}</div>
            <div><strong>طريقة الدفع:</strong> ${esc(inv.paymentMethod)}</div>
            <div><strong>المرجع:</strong> <span dir="ltr">${esc(inv.referenceNo || '—')}</span></div>
          </div>
          <table class="data-table" style="min-width:0;margin:14px 0">
            <thead><tr><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
            <tbody>
              ${inv.items.map(it => `<tr><td>${esc(it.title)}</td><td>${it.qty}</td><td>${S.formatCurrencyStrict(state, it.unitPrice)}</td><td><strong>${S.formatCurrencyStrict(state, it.qty * it.unitPrice)}</strong></td></tr>`).join('')}
            </tbody>
          </table>
          <div class="invoice-totals">
            <div><span>المجموع الفرعي:</span><strong>${S.formatCurrencyStrict(state, inv.subtotal)}</strong></div>
            ${inv.discount ? `<div><span>الخصم:</span><strong>-${S.formatCurrencyStrict(state, inv.discount)}</strong></div>` : ''}
            ${inv.tax ? `<div><span>الضريبة:</span><strong>${S.formatCurrencyStrict(state, inv.tax)}</strong></div>` : ''}
            <div class="total-grand"><span>الإجمالي النهائي:</span><strong>${S.formatCurrencyStrict(state, inv.total)}</strong></div>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary btn-sm" id="invClose" type="button">إغلاق</button>
        <button class="btn btn-primary btn-sm" id="invPrint" type="button">🖨️ طباعة / حفظ PDF</button>
      `
    });
    document.getElementById('invClose').onclick = closeModal;
    document.getElementById('invPrint').onclick = () => window.print();
  }

  function renderSettingsPage(container) {
    const u = getActiveCustomer();
    const pl = getPlan(u.planId);
    container.innerHTML = `
      <div class="section-head"><div><h3>⚙️ الإعدادات والخصوصية</h3><p>تحكم في المظهر، قفل الأقسام، والنسخ الاحتياطي.</p></div></div>
      <div class="privacy-box"><span>🛡️</span><div><strong>خصوصيتك أولاً:</strong> روابطك وملاحظاتك الشخصية معزولة ومحمية بالكامل ولا يطلع عليها أي طرف آخر.</div></div>
      <div class="settings-grid">
        <div class="panel-card">
          <h4 style="margin:0">المظهر والتطبيق</h4>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div><strong>الوضع الليلي (Dark Mode)</strong><div class="form-hint">مريح للعين ليلاً</div></div>
            <label class="switch"><input id="setDarkMode" type="checkbox" ${state.theme === 'dark' ? 'checked' : ''} /><span class="slider"></span></label>
          </div>
          <button class="btn btn-secondary" id="setInstallGuide" type="button">📲 طريقة تثبيت التطبيق على الجوال</button>
        </div>
        <div class="panel-card">
          <h4 style="margin:0">🔒 رمز قفل الأقسام (PIN)</h4>
          <div class="form-group"><label for="setPinInput">الرمز السري</label><input id="setPinInput" class="form-control" type="password" inputmode="numeric" dir="ltr" value="${esc(state.settings.pinCode)}" /></div>
          <button class="btn btn-primary btn-sm" id="savePinBtn" type="button">حفظ الرمز</button>
        </div>
        <div class="panel-card">
          <h4 style="margin:0">الحساب والنسخ الاحتياطي</h4>
          <div style="font-size:0.86rem;color:var(--text-soft)"><div><strong>الاسم:</strong> ${esc(u.name)}</div><div><strong>الباقة:</strong> ${esc(pl.name)}</div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-soft btn-sm" id="setExportBtn" type="button">⬇️ تصدير JSON</button>
            <button class="btn btn-secondary btn-sm" id="setImportBtn" type="button">⬆️ استعادة JSON</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('setDarkMode').onchange = (e) => { state.theme = e.target.checked ? 'dark' : 'light'; save(); applyTheme(); };
    document.getElementById('savePinBtn').onclick = () => {
      const v = document.getElementById('setPinInput').value.trim();
      if (v.length < 4) { toast('أدخل 4 أرقام على الأقل.', 'error'); return; }
      state.settings.pinCode = v; save(); toast('تم حفظ رمز القفل.', 'success');
    };
    document.getElementById('setExportBtn').onclick = exportBackup;
    document.getElementById('setImportBtn').onclick = importBackup;
    document.getElementById('setInstallGuide').onclick = showInstallGuide;
  }

  function openItemModal(itemId = null, prefill = null) {
    const it = itemId ? state.items.find(x => x.id === itemId) : null;
    const u = getActiveCustomer();
    const pl = getPlan(u.planId);
    const maxItems = u.customMaxItems || pl.maxItems;
    if (!it && state.items.length >= maxItems) {
      openModal({
        title: 'وصلت إلى حد الباقة',
        size: 'modal-sm',
        bodyHtml: `<p style="margin:0">تتيح ${esc(pl.name)} حتى ${maxItems} عنصراً. قم بالترقية للحصول على مساحة أكبر.</p>`,
        footerHtml: `<button class="btn btn-secondary btn-sm" id="qClose" type="button">إغلاق</button><button class="btn btn-primary btn-sm" id="qUp" type="button">الباقات</button>`
      });
      document.getElementById('qClose').onclick = closeModal;
      document.getElementById('qUp').onclick = () => { closeModal(); ui.page = 'plans'; render(); };
      return;
    }
    const cats = getSortedCats();
    let uploadedImg = '';
    openModal({
      title: it ? 'تعديل المحتوى' : 'إضافة محتوى جديد',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group"><label for="itType">النوع</label><select id="itType" class="form-control"><option value="link" ${(it?.type || prefill?.type) === 'link' ? 'selected' : ''}>🔗 رابط</option><option value="image" ${it?.type === 'image' ? 'selected' : ''}>🖼️ صورة</option><option value="note" ${it?.type === 'note' ? 'selected' : ''}>📝 ملاحظة</option></select></div>
          <div class="form-group"><label for="itCat">القسم</label><select id="itCat" class="form-control">${cats.map(c => `<option value="${esc(c.id)}" ${(it?.categoryId || ui.selectedCategoryId) === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}</select></div>
          <div class="form-group full"><label for="itTitle">العنوان</label><input id="itTitle" class="form-control" value="${esc(it?.title || prefill?.title || '')}" /></div>
          <div class="form-group full"><label for="itUrl">الرابط (URL)</label><input id="itUrl" class="form-control" dir="ltr" value="${esc(it?.url || prefill?.url || '')}" placeholder="https://example.com" /></div>
          <div class="form-group full"><label for="itImgUrl">رابط صورة الغلاف (اختياري)</label><input id="itImgUrl" class="form-control" dir="ltr" value="${esc(it?.image && !it.image.startsWith('data:') ? it.image : '')}" placeholder="https://..." /></div>
          <div class="form-group full"><label for="itImgFile">أو رفع صورة من جهازك</label><input id="itImgFile" class="form-control" type="file" accept="image/*" /></div>
          <div class="form-group full"><label for="itDesc">الوصف أو الملاحظة</label><textarea id="itDesc" class="form-control">${esc(it?.description || prefill?.text || '')}</textarea></div>
          <div class="form-group full"><label for="itTags">الوسوم (افصل بـ , أو ،)</label><input id="itTags" class="form-control" value="${esc((it?.tags || []).join('، '))}" /></div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="itCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="itSave" type="button">${it ? 'حفظ' : 'إضافة'}</button>`
    });
    document.getElementById('itCancel').onclick = closeModal;
    document.getElementById('itImgFile').onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => { uploadedImg = String(r.result || ''); }; r.readAsDataURL(f);
    };
    document.getElementById('itSave').onclick = () => {
      const title = document.getElementById('itTitle').value.trim();
      if (!title) { toast('أدخل عنوان المحتوى.', 'error'); return; }
      const data = {
        type: document.getElementById('itType').value,
        categoryId: document.getElementById('itCat').value,
        title,
        url: document.getElementById('itUrl').value.trim(),
        image: uploadedImg || document.getElementById('itImgUrl').value.trim() || (it?.image?.startsWith('data:') ? it.image : ''),
        description: document.getElementById('itDesc').value.trim(),
        tags: parseTags(document.getElementById('itTags').value)
      };
      if (it) Object.assign(it, data);
      else state.items.unshift({ id: uid('item'), favorite: false, sizeKB: uploadedImg ? 320 : 25, createdAt: Date.now(), ...data });
      save(); closeModal(); render(); toast(it ? 'تم التحديث.' : 'تمت الإضافة!', 'success');
    };
  }

  function openCategoryModal(catId = null) {
    const cat = catId ? getCat(catId) : null;
    openModal({
      title: cat ? `تعديل قسم: ${cat.name}` : 'إضافة قسم جديد',
      size: 'modal-sm',
      bodyHtml: `
        <div class="form-group"><label for="cName">اسم القسم</label><input id="cName" class="form-control" value="${esc(cat?.name || '')}" /></div>
        <div class="form-group"><label for="cIcon">أيقونة القسم</label><input id="cIcon" class="form-control" value="${esc(cat?.icon || '📁')}" /></div>
        <label class="perm-item"><div><strong>🔒 قفل القسم برقم سري</strong><span>لحماية المحتوى الحساس</span></div><span class="switch"><input type="checkbox" id="cLocked" ${cat?.locked ? 'checked' : ''} /><span class="slider"></span></span></label>
      `,
      footerHtml: `
        ${cat ? `<button class="btn btn-danger btn-sm" id="cDelete" type="button" style="margin-left:auto">حذف القسم</button>` : ''}
        <button class="btn btn-secondary btn-sm" id="cCancel" type="button">إلغاء</button>
        <button class="btn btn-primary btn-sm" id="cSave" type="button">حفظ</button>
      `
    });
    document.getElementById('cCancel').onclick = closeModal;
    const del = document.getElementById('cDelete');
    if (del) del.onclick = async () => {
      if (state.categories.length <= 1) { toast('يجب بقاء قسم واحد على الأقل.', 'error'); return; }
      if (await confirmAction('حذف القسم', `حذف «${cat.name}» ونقل عناصره لأول قسم متاح؟`, 'حذف')) {
        state.categories = state.categories.filter(x => x.id !== cat.id);
        const fb = getSortedCats()[0];
        state.items.forEach(it => { if (it.categoryId === cat.id) it.categoryId = fb.id; });
        getSortedCats().forEach((c, i) => { c.sortOrder = i + 1; });
        if (ui.selectedCategoryId === cat.id) ui.selectedCategoryId = 'all';
        save(); render(); toast('تم حذف القسم.', 'success');
      }
    };
    document.getElementById('cSave').onclick = () => {
      const name = document.getElementById('cName').value.trim();
      if (!name) { toast('أدخل اسم القسم.', 'error'); return; }
      const icon = document.getElementById('cIcon').value.trim() || '📁';
      const locked = document.getElementById('cLocked').checked;
      if (cat) { cat.name = name; cat.icon = icon; cat.locked = locked; if (!locked) ui.unlockedCategories.delete(cat.id); }
      else {
        const maxO = state.categories.reduce((m, c) => Math.max(m, c.sortOrder || 0), 0);
        state.categories.push({ id: uid('cat'), name, icon, locked, sortOrder: maxO + 1, isDefault: false });
      }
      save(); closeModal(); render(); toast('تم الحفظ.', 'success');
    };
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'MadaLibrary', version: 3, exportedAt: new Date().toISOString(), categories: state.categories, items: state.items }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mada-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast('تم تنزيل النسخة الاحتياطية.', 'success');
  }

  function importBackup() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result || '{}'));
          if (!Array.isArray(parsed.items) || !Array.isArray(parsed.categories)) { toast('ملف غير صالح.', 'error'); return; }
          state.categories = parsed.categories.map((c, i) => ({ ...c, sortOrder: c.sortOrder ?? i + 1 }));
          state.items = parsed.items; save(); render(); toast('تمت الاستعادة بنجاح!', 'success');
        } catch { toast('تعذّر قراءة الملف.', 'error'); }
      };
      r.readAsText(f);
    };
    inp.click();
  }

  function showInstallGuide() {
    if (ui.deferredInstallPrompt) { ui.deferredInstallPrompt.prompt(); ui.deferredInstallPrompt.userChoice.finally(() => { ui.deferredInstallPrompt = null; }); return; }
    openModal({
      title: '📲 تثبيت تطبيق مَدى',
      size: 'modal-sm',
      bodyHtml: `<div style="font-size:0.88rem;color:var(--text-soft);display:grid;gap:10px"><div><strong>أندرويد (Chrome):</strong> القائمة ⋮ ← «تثبيت التطبيق».</div><div><strong>آيفون (Safari):</strong> المشاركة ⬆️ ← «إضافة إلى الشاشة الرئيسية».</div></div>`,
      footerHtml: `<button class="btn btn-primary btn-sm" id="instOk" type="button">فهمت</button>`
    });
    document.getElementById('instOk').onclick = closeModal;
  }

  function showNotificationsModal() {
    const list = getVisibleAnnouncements();
    openModal({
      title: '🔔 الإشعارات والعروض',
      size: 'modal-sm',
      bodyHtml: list.length
        ? list.map(a => `<div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:12px"><strong style="color:var(--primary)">${esc(a.title)}</strong><p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-soft)">${esc(a.body)}</p></div>`).join('')
        : `<p style="margin:0;color:var(--muted)">لا توجد إشعارات جديدة.</p>`,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="nClose" type="button">إغلاق</button>`
    });
    document.getElementById('nClose').onclick = closeModal;
  }

  function handleShareTarget() {
    try {
      const p = new URLSearchParams(window.location.search);
      const st = p.get('share_title') || p.get('title') || '';
      const sx = p.get('share_text') || p.get('text') || '';
      const su = p.get('share_url') || p.get('url') || '';
      if (st || sx || su) {
        const url = su || (sx.match(/https?:\/\/\S+/)?.[0] ?? '');
        openItemModal(null, { type: url ? 'link' : 'note', title: st, text: sx, url });
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch { /* ignore */ }
  }

  // Live sync across tabs if both Customer & Admin are open
  window.addEventListener('storage', (e) => {
    if (e.key === S.STORAGE_KEY) {
      state = S.loadState();
      render();
    }
  });

  // Bind global controls
  document.getElementById('topPrimaryBtn').onclick = () => openItemModal();
  document.getElementById('accountBtn').onclick = openAccountModal;
  document.getElementById('installBtn').onclick = showInstallGuide;
  document.getElementById('notifBtn').onclick = showNotificationsModal;
  document.getElementById('themeToggleBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); };
  document.getElementById('modalCloseBtn').onclick = closeModal;
  document.getElementById('modalBackdrop').onclick = (e) => { if (e.target.id === 'modalBackdrop') closeModal(); };
  document.getElementById('viewerClose').onclick = () => document.getElementById('imageViewer').classList.remove('open');
  document.getElementById('imageViewer').onclick = (e) => { if (e.target.id === 'imageViewer') e.target.classList.remove('open'); };
  document.getElementById('mobileMenuBtn').onclick = () => { document.getElementById('sidebar').classList.add('open'); document.getElementById('sidebarOverlay').classList.add('open'); };
  document.getElementById('sidebarOverlay').onclick = closeDrawer;
  document.getElementById('globalSearch').oninput = (e) => { ui.search = e.target.value; renderPage(); };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.deferredInstallPrompt = e; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); document.getElementById('imageViewer').classList.remove('open'); closeDrawer(); } });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  render();
  handleShareTarget();
})();
