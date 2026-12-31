/* ============================================================================
   مَدى | بوابة الإدارة والموظفين والنظام المحاسبي المتكامل
   ============================================================================ */

(() => {
  'use strict';

  const S = window.MadaStore;
  const { esc, uid, formatDate, formatDateTime, PERMISSIONS, ROLE_PRESETS, ACCOUNT_TYPE_LABELS } = S;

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

  let state = S.loadState();

  const ui = {
    page: 'overview', // overview | accounting | orders | users | staff | store | services | plans | categories | announcements | settings
    accTab: 'summary', // summary | invoices | journal | accounts | commissions | exports
    search: '',
    orderFilter: 'all',
    userFilter: 'all',
    invFilter: 'all',
    commFilter: 'all',
    jeFilter: 'all',
    impersonateStaffId: null // allows Super Admin to preview any employee
  };

  const save = () => S.saveState(state);
  const fmtMoney = (amt) => S.formatCurrencyStrict(state, amt);
  const fmtAlt = (amt) => S.formatAltMoney(state, amt);
  const getPlan = (id) => state.plans.find(p => p.id === id) || state.plans[0];
  const getSortedCats = () => [...state.categories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  function getLoggedInStaff() {
    if (!state.currentStaffSessionId) return null;
    return state.staff.find(s => s.id === state.currentStaffSessionId && s.active) || null;
  }

  function getEffectiveStaff() {
    const logged = getLoggedInStaff();
    if (!logged) return null;
    if (ui.impersonateStaffId && logged.locked) {
      return state.staff.find(s => s.id === ui.impersonateStaffId) || logged;
    }
    return logged;
  }

  function hasPerm(permKey) {
    const st = getEffectiveStaff();
    if (!st || !st.active) return false;
    if (st.locked) return true;
    return Array.isArray(st.permissions) && st.permissions.includes(permKey);
  }

  function firstAllowedPage() {
    const map = [
      ['view_reports', 'overview'],
      ['manage_accounting', 'accounting'],
      ['manage_orders', 'orders'],
      ['manage_users', 'users'],
      ['manage_store', 'store'],
      ['manage_services', 'services'],
      ['manage_plans', 'plans'],
      ['manage_staff', 'staff'],
      ['manage_categories', 'categories'],
      ['manage_announcements', 'announcements'],
      ['manage_settings', 'settings']
    ];
    for (const [p, pg] of map) if (hasPerm(p)) return pg;
    return 'no_access';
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
    }, 2900);
  }

  function openModal({ title, bodyHtml, footerHtml = '', size = '' }) {
    document.getElementById('modalBox').className = `modal ${size}`;
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footerHtml;
    document.getElementById('modalFoot').style.display = footerHtml ? 'flex' : 'none';
    document.getElementById('modalBackdrop').classList.add('open');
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
        footerHtml: `<button class="btn btn-secondary btn-sm" id="cfmCancel" type="button">إلغاء</button><button class="btn ${isDanger ? 'btn-danger' : 'btn-primary'} btn-sm" id="cfmOk" type="button">${esc(confirmLabel)}</button>`
      });
      document.getElementById('cfmCancel').onclick = () => { closeModal(); resolve(false); };
      document.getElementById('cfmOk').onclick = () => { closeModal(); resolve(true); };
    });
  }

  function openImageViewer(src, caption = 'معاينة الإيصال') {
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

  // ============ AUTH GATE ============
  function renderAuthOrApp() {
    applyTheme();
    const logged = getLoggedInStaff();
    const loginEl = document.getElementById('loginScreen');
    const shellEl = document.getElementById('adminShell');
    if (!logged) {
      loginEl.style.display = 'flex';
      shellEl.style.display = 'none';
      return;
    }
    loginEl.style.display = 'none';
    shellEl.style.display = 'block';
    if (!hasPerm(permForPage(ui.page))) ui.page = firstAllowedPage();
    render();
  }

  function permForPage(pg) {
    return {
      overview: 'view_reports',
      accounting: 'manage_accounting',
      orders: 'manage_orders',
      users: 'manage_users',
      staff: 'manage_staff',
      store: 'manage_store',
      services: 'manage_services',
      plans: 'manage_plans',
      categories: 'manage_categories',
      announcements: 'manage_announcements',
      settings: 'manage_settings'
    }[pg] || '';
  }

  function bindLogin() {
    document.querySelectorAll('[data-fill-u]').forEach(btn => {
      btn.onclick = () => {
        document.getElementById('admUser').value = btn.dataset.fillU;
        document.getElementById('admPass').value = btn.dataset.fillP;
      };
    });

    document.getElementById('adminLoginForm').onsubmit = (e) => {
      e.preventDefault();
      const u = document.getElementById('admUser').value.trim().toLowerCase();
      const p = document.getElementById('admPass').value;
      const err = document.getElementById('loginErr');
      const st = state.staff.find(s => (s.username?.toLowerCase() === u || s.email?.toLowerCase() === u) && s.password === p);
      if (!st) {
        err.style.display = 'block';
        err.textContent = 'اسم المستخدم أو كلمة المرور غير صحيحة.';
        return;
      }
      if (!st.active) {
        err.style.display = 'block';
        err.textContent = 'هذا الحساب موقوف حالياً. راجع المديرة العامة.';
        return;
      }
      err.style.display = 'none';
      state.currentStaffSessionId = st.id;
      ui.impersonateStaffId = null;
      save();
      ui.page = firstAllowedPage();
      renderAuthOrApp();
      toast(`أهلاً بك يا ${st.name}!`, 'success');
    };
  }

  // ============ SHELL RENDERING ============
  function render() {
    applyTheme();
    const st = getEffectiveStaff();
    document.getElementById('adminBrandName').textContent = `${state.settings.brandName} — الإدارة`;
    document.getElementById('adminBrandRole').textContent = st ? st.title : 'لوحة التحكم';
    renderSidebar();
    renderTopbar();
    renderMobileNav();
    renderPage();
  }

  function renderTopbar() {
    const primary = document.getElementById('topPrimaryBtn');
    const pendingOrders = state.orders.filter(o => o.status === 'pending').length;
    const badge = document.getElementById('notifBadge');
    badge.style.display = pendingOrders && hasPerm('manage_orders') ? 'grid' : 'none';
    badge.textContent = pendingOrders;

    if (ui.page === 'accounting' && hasPerm('manage_accounting')) {
      primary.innerHTML = '＋ قيد / مصروف';
      primary.onclick = () => openManualJournalModal();
    } else if (ui.page === 'services' && hasPerm('manage_services')) {
      primary.innerHTML = '＋ إضافة خدمة';
      primary.onclick = () => openServiceModal();
    } else if (ui.page === 'store' && hasPerm('manage_store')) {
      primary.innerHTML = '＋ إضافة منتج';
      primary.onclick = () => openProductModal();
    } else if (ui.page === 'staff' && hasPerm('manage_staff')) {
      primary.innerHTML = '＋ إضافة موظف';
      primary.onclick = () => openStaffModal();
    } else if (ui.page === 'plans' && hasPerm('manage_plans')) {
      primary.innerHTML = '＋ باقة جديدة';
      primary.onclick = () => openPlanModal();
    } else if (hasPerm('manage_accounting')) {
      primary.innerHTML = '💰 النظام المحاسبي';
      primary.onclick = () => { ui.page = 'accounting'; render(); };
    } else {
      primary.innerHTML = '🧾 الطلبات';
      primary.onclick = () => { ui.page = 'orders'; render(); };
    }
  }

  function renderSidebar() {
    const wrap = document.getElementById('sidebarContent');
    const st = getEffectiveStaff();
    const pendingOrders = state.orders.filter(o => o.status === 'pending').length;
    const pendingComms = state.accounting.commissions.filter(c => c.status === 'pending').length;

    const links = [
      { page: 'overview', perm: 'view_reports', icon: '📊', label: 'نظرة عامة والمؤشرات' },
      { page: 'accounting', perm: 'manage_accounting', icon: '📒', label: 'النظام المحاسبي', badge: pendingComms || null },
      { page: 'orders', perm: 'manage_orders', icon: '🧾', label: 'الطلبات والإيصالات', badge: pendingOrders || null, alert: pendingOrders > 0 },
      { page: 'plans', perm: 'manage_plans', icon: '💎', label: 'الأسعار والباقات', badge: state.plans.length },
      { page: 'store', perm: 'manage_store', icon: '🛍️', label: 'المتجر والمنتجات', badge: state.products.length },
      { page: 'services', perm: 'manage_services', icon: '🧰', label: 'إدارة الخدمات', badge: state.services.length },
      { page: 'users', perm: 'manage_users', icon: '👥', label: 'إدارة العملاء', badge: state.users.length },
      { page: 'staff', perm: 'manage_staff', icon: '🛡️', label: 'الموظفون والصلاحيات', badge: state.staff.length },
      { page: 'categories', perm: 'manage_categories', icon: '🗂️', label: 'الأقسام الافتراضية' },
      { page: 'announcements', perm: 'manage_announcements', icon: '📣', label: 'الإشعارات والعروض' },
      { page: 'settings', perm: 'manage_settings', icon: '⚙️', label: 'إعدادات النظام والمحافظ' }
    ].filter(l => hasPerm(l.perm));

    wrap.innerHTML = `
      <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:12px">
        <div style="font-size:0.72rem;color:var(--muted)">المستخدم النشط ${ui.impersonateStaffId ? '(وضع معاينة)' : ''}</div>
        <strong style="font-size:0.89rem;display:block">${esc(st.name)}</strong>
        <span style="font-size:0.74rem;color:var(--primary)">${esc(st.title)}</span>
        ${ui.impersonateStaffId ? `<button class="btn btn-soft btn-sm" style="width:100%;margin-top:8px" id="exitPreviewBtn" type="button">↩ العودة لحساب المديرة</button>` : ''}
      </div>
      <div class="nav-section">
        <div class="nav-label">أقسام الإدارة المتاحة</div>
        ${links.map(l => `
          <button class="nav-item ${ui.page === l.page ? 'active' : ''}" data-page="${l.page}" type="button">
            <span class="nav-item-main"><span class="nav-icon">${l.icon}</span>${esc(l.label)}</span>
            ${l.badge != null ? `<span class="nav-badge ${l.alert ? 'alert' : ''}">${l.badge}</span>` : ''}
          </button>
        `).join('')}
      </div>
      <div class="nav-section" style="margin-top:auto;padding-top:12px">
        <button class="nav-item" id="sbLogoutBtn" type="button">
          <span class="nav-item-main"><span class="nav-icon">🚪</span>تسجيل الخروج</span>
        </button>
      </div>
    `;

    wrap.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => { ui.page = b.dataset.page; closeDrawer(); render(); }; });
    const exitP = document.getElementById('exitPreviewBtn');
    if (exitP) exitP.onclick = () => { ui.impersonateStaffId = null; ui.page = 'staff'; render(); };
    document.getElementById('sbLogoutBtn').onclick = doLogout;
  }

  function renderMobileNav() {
    const nav = document.getElementById('mobileNav');
    const items = [
      { page: 'overview', perm: 'view_reports', icon: '📊', label: 'المؤشرات' },
      { page: 'accounting', perm: 'manage_accounting', icon: '📒', label: 'المحاسبة' },
      { page: 'orders', perm: 'manage_orders', icon: '🧾', label: 'الطلبات' },
      { page: 'services', perm: 'manage_services', icon: '🧰', label: 'الخدمات' }
    ].filter(x => hasPerm(x.perm)).slice(0, 4);

    nav.innerHTML = items.map(x => `
      <button class="${ui.page === x.page ? 'active' : ''}" data-m-page="${x.page}" type="button"><span class="m-icon">${x.icon}</span><span>${x.label}</span></button>
    `).join('') + `<button id="mMenuTrigger" type="button"><span class="m-icon">☰</span><span>المزيد</span></button>`;
    nav.querySelectorAll('[data-m-page]').forEach(b => { b.onclick = () => { ui.page = b.dataset.mPage; render(); }; });
    document.getElementById('mMenuTrigger').onclick = () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    };
  }

  function doLogout() {
    state.currentStaffSessionId = null;
    ui.impersonateStaffId = null;
    save();
    renderAuthOrApp();
  }

  // ============ PAGE ROUTER ============
  function renderPage() {
    const c = document.getElementById('pageContent');
    switch (ui.page) {
      case 'overview': renderOverview(c); break;
      case 'accounting': renderAccounting(c); break;
      case 'orders': renderOrders(c); break;
      case 'users': renderUsers(c); break;
      case 'staff': renderStaff(c); break;
      case 'store': renderStore(c); break;
      case 'services': renderServices(c); break;
      case 'plans': renderPlans(c); break;
      case 'categories': renderCategories(c); break;
      case 'announcements': renderAnnouncements(c); break;
      case 'settings': renderSettings(c); break;
      default:
        c.innerHTML = `<div class="empty-state"><div class="empty-icon">🔒</div><h4>لا توجد صلاحيات مفعّلة لهذا الحساب</h4></div>`;
    }
  }

  // ============ OVERVIEW ============
  function renderOverview(container) {
    const snap = S.computeAccountingSnapshot(state);
    const pendingOrders = state.orders.filter(o => o.status === 'pending').length;
    const revPlan = state.accounting.invoices.filter(i => i.status === 'paid' && i.kind === 'plan').reduce((s, i) => s + i.total, 0);
    const revProd = state.accounting.invoices.filter(i => i.status === 'paid' && i.kind === 'product').reduce((s, i) => s + i.total, 0);
    const revSrv = state.accounting.invoices.filter(i => i.status === 'paid' && i.kind === 'service').reduce((s, i) => s + i.total, 0);
    const maxR = Math.max(1, revPlan, revProd, revSrv);

    container.innerHTML = `
      <div class="section-head">
        <div><h3>📊 لوحة القيادة والمؤشرات المالية</h3><p>نظرة شاملة على الأرباح، الأرصدة، الطلبات، والعملاء.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${hasPerm('manage_accounting') ? `<button class="btn btn-soft btn-sm" id="ovGoAcc" type="button">📒 فتح النظام المحاسبي</button>` : ''}
          ${hasPerm('manage_orders') ? `<button class="btn btn-primary btn-sm" id="ovGoOrd" type="button">مراجعة الطلبات (${pendingOrders})</button>` : ''}
        </div>
      </div>

      <div class="privacy-box"><span>🔒</span><div><strong>خصوصية العملاء محمية:</strong> تدير هذه البوابة الحسابات، الأسعار، الطلبات، والمحاسبة فقط — ولا تكشف الروابط والملاحظات الخاصة للعملاء.</div></div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-head"><span>إجمالي الإيرادات</span><span>📈</span></div><div class="kpi-val">${fmtMoney(snap.totalRevenue)}</div><div class="kpi-sub">${fmtAlt(snap.totalRevenue)}</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>المصروفات والعمولات</span><span>📉</span></div><div class="kpi-val">${fmtMoney(snap.totalExpenses)}</div><div class="kpi-sub">عمولات مستحقة: ${fmtMoney(snap.pendingCommissionsTotal)}</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>صافي الربح</span><span>💎</span></div><div class="kpi-val" style="color:${snap.netProfit >= 0 ? 'var(--success)' : 'var(--danger)'}">${fmtMoney(snap.netProfit)}</div><div class="kpi-sub">${snap.isBalanced ? 'ميزان المراجعة متوازن ✓' : 'يحتاج مراجعة'}</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>أرصدة الخزينة والمحافظ</span><span>🏦</span></div><div class="kpi-val">${fmtMoney(snap.treasuryTotal)}</div><div class="kpi-sub">${snap.walletAccounts.length} حسابات نشطة</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>العملاء النشطون</span><span>👥</span></div><div class="kpi-val">${state.users.filter(u => u.status === 'active').length}</div><div class="kpi-sub">من إجمالي ${state.users.length} عميل</div></div>
      </div>

      <div class="panel-card">
        <h4 style="margin:0">توزيع الإيرادات المحصّلة حسب المصدر</h4>
        <div class="admin-chart">
          ${[
            { label: 'اشتراكات الباقات', val: revPlan },
            { label: 'المتجر الرقمي', val: revProd },
            { label: 'الخدمات الرقمية', val: revSrv }
          ].map(c => `
            <div class="chart-col">
              <div class="chart-num">${fmtMoney(c.val)}</div>
              <div class="chart-bar-wrap"><div class="chart-bar" style="height:${Math.max(c.val > 0 ? 12 : 4, Math.round((c.val / maxR) * 100))}%"></div></div>
              <div class="chart-label">${c.label}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    const ga = document.getElementById('ovGoAcc'); if (ga) ga.onclick = () => { ui.page = 'accounting'; render(); };
    const go = document.getElementById('ovGoOrd'); if (go) go.onclick = () => { ui.page = 'orders'; render(); };
  }

  // ============ FULL COMPREHENSIVE ACCOUNTING MODULE ============
  function renderAccounting(container) {
    const snap = S.computeAccountingSnapshot(state);
    const tabs = [
      ['summary', 'ملخص الأرباح والأرصدة'],
      ['invoices', `الفواتير (${state.accounting.invoices.length})`],
      ['journal', `اليومية والقيود (${state.accounting.journalEntries.length})`],
      ['accounts', 'دليل الحسابات وميزان المراجعة'],
      ['commissions', `العمولات (${state.accounting.commissions.length})`],
      ['exports', 'التقارير والتصدير']
    ];

    container.innerHTML = `
      <div class="section-head">
        <div>
          <h3>📒 النظام المحاسبي المتكامل</h3>
          <p>قيد مزدوج حقيقي — أرصدة الخزينة، الفواتير، اليوميات، العمولات، وصافي الأرباح كلها مرتبطة تلقائياً.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" id="accNewInvBtn" type="button">＋ فاتورة يدوية</button>
          <button class="btn btn-danger btn-sm" id="accNewExpBtn" type="button">－ تسجيل مصروف</button>
          <button class="btn btn-primary btn-sm" id="accNewJeBtn" type="button">＋ قيد يومية يدوي</button>
        </div>
      </div>

      <div class="sub-tabs scrollable-tabs">
        ${tabs.map(([id, lbl]) => `<button class="sub-tab ${ui.accTab === id ? 'active' : ''}" data-acctab="${id}" type="button">${lbl}</button>`).join('')}
      </div>

      <div id="accTabBody"></div>
    `;

    document.getElementById('accNewInvBtn').onclick = openManualInvoiceModal;
    document.getElementById('accNewExpBtn').onclick = openExpenseModal;
    document.getElementById('accNewJeBtn').onclick = openManualJournalModal;
    container.querySelectorAll('[data-acctab]').forEach(b => { b.onclick = () => { ui.accTab = b.dataset.acctab; renderAccounting(container); }; });

    const body = document.getElementById('accTabBody');
    if (ui.accTab === 'summary') renderAccSummary(body, snap);
    else if (ui.accTab === 'invoices') renderAccInvoices(body);
    else if (ui.accTab === 'journal') renderAccJournal(body);
    else if (ui.accTab === 'accounts') renderAccAccounts(body, snap);
    else if (ui.accTab === 'commissions') renderAccCommissions(body);
    else renderAccExports(body, snap);
  }

  function renderAccSummary(body, snap) {
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-head"><span>إجمالي الإيرادات</span><span>💰</span></div><div class="kpi-val">${fmtMoney(snap.totalRevenue)}</div><div class="kpi-sub">باقات + متجر + خدمات</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>إجمالي المصروفات</span><span>📉</span></div><div class="kpi-val">${fmtMoney(snap.totalExpenses)}</div><div class="kpi-sub">تشمل مصروف العمولات</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>صافي الربح</span><span>🏆</span></div><div class="kpi-val" style="color:${snap.netProfit >= 0 ? 'var(--success)' : 'var(--danger)'}">${fmtMoney(snap.netProfit)}</div><div class="kpi-sub">${fmtAlt(Math.abs(snap.netProfit))}</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>عمولات مستحقة غير مدفوعة</span><span>⏳</span></div><div class="kpi-val">${fmtMoney(snap.pendingCommissionsTotal)}</div><div class="kpi-sub">مدفوع سابقاً: ${fmtMoney(snap.paidCommissionsTotal)}</div></div>
        <div class="kpi-card"><div class="kpi-head"><span>فواتير غير محصّلة</span><span>📄</span></div><div class="kpi-val">${fmtMoney(snap.pendingInvoicesTotal)}</div><div class="kpi-sub">ذمم معلّقة</div></div>
      </div>

      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <h4 style="margin:0">🏦 أرصدة الخزينة والمحافظ الحالية</h4>
            <div class="form-hint">إجمالي السيولة المتاحة: <strong>${fmtMoney(snap.treasuryTotal)}</strong></div>
          </div>
          <span class="pill ${snap.isBalanced ? 'pill-success' : 'pill-danger'}">${snap.isBalanced ? 'ميزان المراجعة متوازن ✓' : 'خلل في التوازن!'}</span>
        </div>
        <div class="kpi-grid">
          ${snap.walletAccounts.map(w => `
            <div class="kpi-card" style="background:var(--surface-2)">
              <div class="kpi-head"><span>${esc(w.name)}</span><span dir="ltr">${esc(w.code)}</span></div>
              <div class="kpi-val" style="font-size:1.25rem;color:${w.balance >= 0 ? 'var(--primary)' : 'var(--danger)'}">${fmtMoney(w.balance)}</div>
              <div class="kpi-sub">مدين: ${fmtMoney(w.debit)} • دائن: ${fmtMoney(w.credit)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel-card">
        <h4 style="margin:0">آخر القيود المحاسبية</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>رقم القيد</th><th>التاريخ</th><th>البيان</th><th>المرجع</th><th>الإجمالي</th></tr></thead>
            <tbody>
              ${state.accounting.journalEntries.slice(0, 6).map(je => {
                const tot = je.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
                return `<tr><td dir="ltr"><strong>${esc(je.entryNo)}</strong></td><td>${formatDate(je.date)}</td><td>${esc(je.description)}</td><td dir="ltr">${esc(je.reference || '—')}</td><td><strong>${fmtMoney(tot)}</strong></td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAccInvoices(body) {
    const q = ui.search.trim().toLowerCase();
    const list = state.accounting.invoices.filter(inv =>
      (ui.invFilter === 'all' || inv.status === ui.invFilter) &&
      (!q || inv.invoiceNo.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q))
    );
    body.innerHTML = `
      <div class="filter-pills">
        ${[['all', 'الكل'], ['paid', 'مدفوعة'], ['unpaid', 'غير مدفوعة']].map(([v, l]) => `<button class="filter-pill ${ui.invFilter === v ? 'active' : ''}" data-if="${v}" type="button">${l}</button>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>رقم الفاتورة</th><th>العميل</th><th>البند</th><th>الإجمالي</th><th>الدفع</th><th>التاريخ</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>
            ${list.length ? list.map(inv => `
              <tr>
                <td dir="ltr"><strong>${esc(inv.invoiceNo)}</strong></td>
                <td>${esc(inv.customerName)}</td>
                <td>${esc(inv.items?.[0]?.title || '—')}</td>
                <td><strong>${fmtMoney(inv.total)}</strong></td>
                <td>${esc(inv.paymentMethod)}</td>
                <td>${formatDate(inv.issuedAt)}</td>
                <td><span class="pill ${inv.status === 'paid' ? 'pill-success' : 'pill-warning'}">${inv.status === 'paid' ? 'مدفوعة' : 'بانتظار الدفع'}</span></td>
                <td>
                  <div class="table-actions">
                    <button class="btn btn-soft btn-sm" data-view-inv="${esc(inv.id)}" type="button">🖨️ عرض / طباعة</button>
                    ${inv.status !== 'paid' ? `<button class="btn btn-success btn-sm" data-pay-inv="${esc(inv.id)}" type="button">تحصيل</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--muted)">لا توجد فواتير مطابقة.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    body.querySelectorAll('[data-if]').forEach(b => { b.onclick = () => { ui.invFilter = b.dataset.if; renderAccInvoices(body); }; });
    body.querySelectorAll('[data-view-inv]').forEach(b => {
      b.onclick = () => {
        const inv = state.accounting.invoices.find(i => i.id === b.dataset.viewInv);
        if (inv) openInvoicePrintModal(inv);
      };
    });
    body.querySelectorAll('[data-pay-inv]').forEach(b => {
      b.onclick = () => {
        const inv = state.accounting.invoices.find(i => i.id === b.dataset.payInv);
        if (!inv) return;
        inv.status = 'paid';
        const wCode = S.getWalletAccountCode(state, null, inv.paymentMethod);
        S.postJournalEntry(state, {
          description: `تحصيل فاتورة يدوية ${inv.invoiceNo} — ${inv.customerName}`,
          reference: inv.invoiceNo,
          source: 'invoice',
          lines: [{ accountCode: wCode, debit: inv.total, credit: 0 }, { accountCode: '1100', debit: 0, credit: inv.total }]
        });
        save(); render(); toast('تم تحصيل الفاتورة وترحيل القيد!', 'success');
      };
    });
  }

  function renderAccJournal(body) {
    const q = ui.search.trim().toLowerCase();
    const list = state.accounting.journalEntries.filter(je =>
      (ui.jeFilter === 'all' || je.source === ui.jeFilter) &&
      (!q || je.entryNo.toLowerCase().includes(q) || je.description.toLowerCase().includes(q) || (je.reference || '').toLowerCase().includes(q))
    );
    body.innerHTML = `
      <div class="filter-pills">
        ${[['all', 'الكل'], ['order', 'فواتير طلبات'], ['expense', 'مصروفات'], ['commission', 'عمولات'], ['manual', 'يدوية']]
          .map(([v, l]) => `<button class="filter-pill ${ui.jeFilter === v ? 'active' : ''}" data-jef="${v}" type="button">${l}</button>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>رقم القيد</th><th>التاريخ</th><th>البيان والمرجع</th><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead>
          <tbody>
            ${list.map(je => je.lines.map((ln, idx) => {
              const acc = S.getAccount(state, ln.accountCode);
              return `
                <tr style="${idx === 0 ? 'border-top:2px solid var(--border-strong)' : ''}">
                  <td dir="ltr">${idx === 0 ? `<strong>${esc(je.entryNo)}</strong>` : ''}</td>
                  <td>${idx === 0 ? formatDate(je.date) : ''}</td>
                  <td>${idx === 0 ? `<div>${esc(je.description)}</div><div class="form-hint" dir="ltr">${esc(je.reference || '')}</div>` : ''}</td>
                  <td>${esc(ln.accountCode)} — ${esc(acc?.name || '')}</td>
                  <td><strong style="color:${ln.debit ? 'var(--primary)' : 'var(--muted)'}">${ln.debit ? fmtMoney(ln.debit) : '—'}</strong></td>
                  <td><strong style="color:${ln.credit ? 'var(--success)' : 'var(--muted)'}">${ln.credit ? fmtMoney(ln.credit) : '—'}</strong></td>
                </tr>
              `;
            }).join('')).join('')}
          </tbody>
        </table>
      </div>
    `;
    body.querySelectorAll('[data-jef]').forEach(b => { b.onclick = () => { ui.jeFilter = b.dataset.jef; renderAccJournal(body); }; });
  }

  function renderAccAccounts(body, snap) {
    body.innerHTML = `
      <div class="privacy-box" style="background:${snap.isBalanced ? 'var(--success-soft)' : 'var(--danger-soft)'};color:${snap.isBalanced ? 'var(--success)' : 'var(--danger)'}">
        <span>${snap.isBalanced ? '✅' : '⚠️'}</span>
        <div>
          <strong>ميزان المراجعة: ${snap.isBalanced ? 'متوازن بالكامل' : 'غير متوازن'}</strong> —
          إجمالي المدين: <strong>${fmtMoney(snap.trialDebit)}</strong> |
          إجمالي الدائن: <strong>${fmtMoney(snap.trialCredit)}</strong>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>رمز الحساب</th><th>اسم الحساب</th><th>النوع</th><th>إجمالي مدين</th><th>إجمالي دائن</th><th>الرصيد الحالي</th></tr></thead>
          <tbody>
            ${snap.accounts.map(a => `
              <tr>
                <td dir="ltr"><strong>${esc(a.code)}</strong></td>
                <td>${esc(a.name)}</td>
                <td><span class="pill pill-muted">${ACCOUNT_TYPE_LABELS[a.type] || a.type}</span></td>
                <td>${fmtMoney(a.debit)}</td>
                <td>${fmtMoney(a.credit)}</td>
                <td><strong style="color:${a.balance < 0 ? 'var(--danger)' : 'var(--text)'}">${fmtMoney(a.balance)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderAccCommissions(body) {
    const list = state.accounting.commissions.filter(c => ui.commFilter === 'all' || c.status === ui.commFilter);
    body.innerHTML = `
      <div class="filter-pills">
        ${[['all', 'الكل'], ['pending', 'مستحقة للصرف'], ['paid', 'تم صرفها']].map(([v, l]) => `<button class="filter-pill ${ui.commFilter === v ? 'active' : ''}" data-cf="${v}" type="button">${l}</button>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>الموظف</th><th>الفاتورة / البند</th><th>قيمة البيع</th><th>النسبة</th><th>العمولة</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>
            ${list.length ? list.map(c => `
              <tr>
                <td><strong>${esc(c.staffName)}</strong><div class="form-hint">${formatDate(c.createdAt)}</div></td>
                <td><div dir="ltr">${esc(c.invoiceNo)}</div><div class="form-hint">${esc(c.orderTitle)}</div></td>
                <td>${fmtMoney(c.saleAmount)}</td>
                <td>${c.pct}%</td>
                <td><strong>${fmtMoney(c.amount)}</strong></td>
                <td><span class="pill ${c.status === 'paid' ? 'pill-success' : 'pill-warning'}">${c.status === 'paid' ? 'مدفوعة ✓' : 'مستحقة'}</span></td>
                <td>${c.status === 'pending' ? `<button class="btn btn-success btn-sm" data-pay-comm="${esc(c.id)}" type="button">صرف العمولة</button>` : `<span class="form-hint">${c.paidAt ? formatDate(c.paidAt) : 'تم'}</span>`}</td>
              </tr>
            `).join('') : `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--muted)">لا توجد عمولات.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    body.querySelectorAll('[data-cf]').forEach(b => { b.onclick = () => { ui.commFilter = b.dataset.cf; renderAccCommissions(body); }; });
    body.querySelectorAll('[data-pay-comm]').forEach(b => {
      b.onclick = () => {
        const c = state.accounting.commissions.find(x => x.id === b.dataset.payComm);
        if (!c) return;
        const wallets = state.accounting.accounts.filter(a => ['1010', '1020', '1030', '1040'].includes(a.code));
        openModal({
          title: `صرف عمولة ${c.staffName}`,
          size: 'modal-sm',
          bodyHtml: `
            <p style="margin:0;color:var(--text-soft)">المبلغ: <strong>${fmtMoney(c.amount)}</strong> عن الفاتورة <span dir="ltr">${esc(c.invoiceNo)}</span>.</p>
            <div class="form-group">
              <label for="payCommFrom">صرف من حساب / محفظة:</label>
              <select id="payCommFrom" class="form-control">${wallets.map(w => `<option value="${w.code}">${esc(w.name)}</option>`).join('')}</select>
            </div>
          `,
          footerHtml: `<button class="btn btn-secondary btn-sm" id="pcCancel" type="button">إلغاء</button><button class="btn btn-success btn-sm" id="pcConfirm" type="button">تأكيد الصرف وترحيل القيد</button>`
        });
        document.getElementById('pcCancel').onclick = closeModal;
        document.getElementById('pcConfirm').onclick = () => {
          S.payCommission(state, c.id, document.getElementById('payCommFrom').value);
          save(); closeModal(); render(); toast('تم صرف العمولة وتسجيل القيد تلقائياً!', 'success');
        };
      };
    });
  }

  function renderAccExports(body, snap) {
    body.innerHTML = `
      <div class="settings-grid">
        <div class="panel-card">
          <h4 style="margin:0">📥 تصدير التقارير (Excel / CSV)</h4>
          <p class="form-hint" style="margin:0">الملفات تدعم اللغة العربية بالكامل وتفتح مباشرة في Excel و Google Sheets.</p>
          <div style="display:grid;gap:8px">
            <button class="btn btn-soft" id="expInvCsv" type="button">📄 تصدير سجل الفواتير</button>
            <button class="btn btn-soft" id="expJeCsv" type="button">📒 تصدير اليومية والقيود الحسابية</button>
            <button class="btn btn-soft" id="expCommCsv" type="button">💸 تصدير كشف العمولات</button>
            <button class="btn btn-soft" id="expAccCsv" type="button">🏦 تصدير ميزان المراجعة والأرصدة</button>
          </div>
        </div>
        <div class="panel-card">
          <h4 style="margin:0">ملخص الأرباح والخسائر السريع</h4>
          <div style="display:grid;gap:8px;font-size:0.9rem">
            <div style="display:flex;justify-content:space-between"><span>إجمالي الإيرادات:</span><strong>${fmtMoney(snap.totalRevenue)}</strong></div>
            <div style="display:flex;justify-content:space-between"><span>إجمالي المصروفات والعمولات:</span><strong>${fmtMoney(snap.totalExpenses)}</strong></div>
            <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:8px"><strong>صافي الربح:</strong><strong style="color:var(--success)">${fmtMoney(snap.netProfit)}</strong></div>
            <div style="display:flex;justify-content:space-between"><span>إجمالي الأرصدة المتاحة:</span><strong style="color:var(--primary)">${fmtMoney(snap.treasuryTotal)}</strong></div>
          </div>
        </div>
      </div>
    `;
    document.getElementById('expInvCsv').onclick = () => S.exportCsv('mada-invoices.csv', ['رقم الفاتورة', 'العميل', 'البند', 'المبلغ', 'طريقة الدفع', 'الحالة', 'التاريخ'], state.accounting.invoices.map(i => [i.invoiceNo, i.customerName, i.items?.[0]?.title || '', i.total, i.paymentMethod, i.status, formatDate(i.issuedAt)]));
    document.getElementById('expJeCsv').onclick = () => {
      const rows = [];
      for (const je of state.accounting.journalEntries) for (const ln of je.lines) rows.push([je.entryNo, formatDate(je.date), je.description, je.reference, ln.accountCode, S.getAccount(state, ln.accountCode)?.name || '', ln.debit, ln.credit]);
      S.exportCsv('mada-journal.csv', ['رقم القيد', 'التاريخ', 'البيان', 'المرجع', 'رمز الحساب', 'اسم الحساب', 'مدين', 'دائن'], rows);
    };
    document.getElementById('expCommCsv').onclick = () => S.exportCsv('mada-commissions.csv', ['الموظف', 'الفاتورة', 'البيع', 'النسبة %', 'العمولة', 'الحالة'], state.accounting.commissions.map(c => [c.staffName, c.invoiceNo, c.saleAmount, c.pct, c.amount, c.status]));
    document.getElementById('expAccCsv').onclick = () => S.exportCsv('mada-balances.csv', ['الرمز', 'الحساب', 'النوع', 'مدين', 'دائن', 'الرصيد'], snap.accounts.map(a => [a.code, a.name, ACCOUNT_TYPE_LABELS[a.type] || a.type, a.debit, a.credit, a.balance]));
  }

  function openManualJournalModal() {
    const accs = state.accounting.accounts;
    openModal({
      title: '＋ قيد يومية يدوي (قيد مزدوج)',
      bodyHtml: `
        <div class="form-group"><label for="jeDesc">البيان / وصف العملية</label><input id="jeDesc" class="form-control" placeholder="مثال: تحويل رصيد من الكريمي إلى الصندوق" /></div>
        <div class="form-grid">
          <div class="form-group"><label for="jeDebit">من حساب (مدين +)</label><select id="jeDebit" class="form-control">${accs.map(a => `<option value="${a.code}">${esc(a.code)} — ${esc(a.name)}</option>`).join('')}</select></div>
          <div class="form-group"><label for="jeCredit">إلى حساب (دائن)</label><select id="jeCredit" class="form-control">${accs.map(a => `<option value="${a.code}" ${a.code === '3010' ? 'selected' : ''}>${esc(a.code)} — ${esc(a.name)}</option>`).join('')}</select></div>
          <div class="form-group"><label for="jeAmt">المبلغ (${esc(state.settings.currency)})</label><input id="jeAmt" class="form-control" type="number" min="1" /></div>
          <div class="form-group"><label for="jeRef">رقم المرجع (اختياري)</label><input id="jeRef" class="form-control" dir="ltr" /></div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="jeCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="jeSave" type="button">ترحيل القيد</button>`
    });
    document.getElementById('jeCancel').onclick = closeModal;
    document.getElementById('jeSave').onclick = () => {
      const desc = document.getElementById('jeDesc').value.trim();
      const d = document.getElementById('jeDebit').value;
      const c = document.getElementById('jeCredit').value;
      const amt = Number(document.getElementById('jeAmt').value) || 0;
      if (!desc || amt <= 0 || d === c) { toast('تأكد من الوصف والمبلغ واختلاف الحسابين.', 'error'); return; }
      S.postJournalEntry(state, { description: desc, reference: document.getElementById('jeRef').value.trim(), source: 'manual', lines: [{ accountCode: d, debit: amt, credit: 0 }, { accountCode: c, debit: 0, credit: amt }] });
      save(); closeModal(); ui.page = 'accounting'; ui.accTab = 'journal'; render(); toast('تم ترحيل القيد المحاسبي!', 'success');
    };
  }

  function openExpenseModal() {
    const expAccs = state.accounting.accounts.filter(a => a.type === 'expense');
    const wallets = state.accounting.accounts.filter(a => ['1010', '1020', '1030', '1040'].includes(a.code));
    openModal({
      title: '－ تسجيل مصروف يومي',
      bodyHtml: `
        <div class="form-group"><label for="exDesc">وصف المصروف</label><input id="exDesc" class="form-control" placeholder="مثال: تجديد نطاق أو إعلان ممول" /></div>
        <div class="form-grid">
          <div class="form-group"><label for="exCat">بند المصروف</label><select id="exCat" class="form-control">${expAccs.map(a => `<option value="${a.code}">${esc(a.name)}</option>`).join('')}</select></div>
          <div class="form-group"><label for="exWallet">دُفع من</label><select id="exWallet" class="form-control">${wallets.map(a => `<option value="${a.code}">${esc(a.name)}</option>`).join('')}</select></div>
          <div class="form-group full"><label for="exAmt">المبلغ (${esc(state.settings.currency)})</label><input id="exAmt" class="form-control" type="number" min="1" /></div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="exCancel" type="button">إلغاء</button><button class="btn btn-danger btn-sm" id="exSave" type="button">تسجيل وخصم من الرصيد</button>`
    });
    document.getElementById('exCancel').onclick = closeModal;
    document.getElementById('exSave').onclick = () => {
      const desc = document.getElementById('exDesc').value.trim();
      const amt = Number(document.getElementById('exAmt').value) || 0;
      if (!desc || amt <= 0) { toast('أدخل وصف المصروف والمبلغ.', 'error'); return; }
      S.postJournalEntry(state, { description: desc, reference: `EXP-${Date.now().toString().slice(-4)}`, source: 'expense', lines: [{ accountCode: document.getElementById('exCat').value, debit: amt, credit: 0 }, { accountCode: document.getElementById('exWallet').value, debit: 0, credit: amt }] });
      save(); closeModal(); ui.page = 'accounting'; ui.accTab = 'summary'; render(); toast('تم تسجيل المصروف وخصمه من الرصيد!', 'success');
    };
  }

  function openManualInvoiceModal() {
    openModal({
      title: '＋ إصدار فاتورة يدوية',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group"><label for="miCust">اسم العميل</label><input id="miCust" class="form-control" placeholder="عميل نقدي / الاسم" /></div>
          <div class="form-group"><label for="miKind">نوع الإيراد</label><select id="miKind" class="form-control"><option value="service">خدمة رقمية</option><option value="product">منتج رقمي</option><option value="plan">اشتراك باقة</option></select></div>
          <div class="form-group full"><label for="miTitle">البيان / اسم البند</label><input id="miTitle" class="form-control" /></div>
          <div class="form-group"><label for="miAmt">المبلغ (${esc(state.settings.currency)})</label><input id="miAmt" class="form-control" type="number" min="1" /></div>
          <div class="form-group"><label for="miStatus">الحالة</label><select id="miStatus" class="form-control"><option value="paid">مدفوعة فوراً</option><option value="unpaid">آجلة (غير مدفوعة)</option></select></div>
          <div class="form-group full"><label for="miPm">طريقة الدفع / المحفظة</label><select id="miPm" class="form-control">${state.paymentMethods.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="miCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="miSave" type="button">إصدار الفاتورة</button>`
    });
    document.getElementById('miCancel').onclick = closeModal;
    document.getElementById('miSave').onclick = () => {
      const cust = document.getElementById('miCust').value.trim();
      const title = document.getElementById('miTitle').value.trim();
      const amt = Number(document.getElementById('miAmt').value) || 0;
      const status = document.getElementById('miStatus').value;
      const kind = document.getElementById('miKind').value;
      const pm = state.paymentMethods.find(m => m.id === document.getElementById('miPm').value);
      if (!cust || !title || amt <= 0) { toast('أكمل جميع الحقول المطلوبة.', 'error'); return; }
      const inv = { id: uid('inv'), invoiceNo: S.nextInvoiceNo(state), orderId: null, userId: null, customerName: cust, kind, items: [{ title, qty: 1, unitPrice: amt }], subtotal: amt, discount: 0, tax: 0, total: amt, paymentMethod: pm?.name || 'نقداً', referenceNo: 'MANUAL', status, issuedAt: Date.now() };
      state.accounting.invoices.unshift(inv);
      const debitCode = status === 'paid' ? (pm?.accountCode || '1010') : '1100';
      const revCode = kind === 'plan' ? '4010' : kind === 'product' ? '4020' : '4030';
      S.postJournalEntry(state, { description: `فاتورة يدوية ${inv.invoiceNo} — ${cust} (${title})`, reference: inv.invoiceNo, source: 'manual', lines: [{ accountCode: debitCode, debit: amt, credit: 0 }, { accountCode: revCode, debit: 0, credit: amt }] });
      save(); closeModal(); ui.page = 'accounting'; ui.accTab = 'invoices'; render(); toast('تم إصدار الفاتورة وترحيل القيد المحاسبي!', 'success');
    };
  }

  function openInvoicePrintModal(inv) {
    openModal({
      title: `فاتورة ${inv.invoiceNo}`,
      size: 'modal-lg',
      bodyHtml: `
        <div class="invoice-sheet" id="printableInvoice">
          <div class="invoice-head">
            <div><h2 style="margin:0;color:var(--primary)">${esc(state.settings.brandName)}</h2><div class="form-hint">${esc(state.settings.brandTag)}</div></div>
            <div style="text-align:left"><strong style="font-size:1.1rem" dir="ltr">${esc(inv.invoiceNo)}</strong><div class="form-hint">${formatDateTime(inv.issuedAt)}</div><span class="pill ${inv.status === 'paid' ? 'pill-success' : 'pill-warning'}">${inv.status === 'paid' ? 'مدفوعة ✓' : 'غير مدفوعة'}</span></div>
          </div>
          <div class="invoice-meta-grid">
            <div><strong>العميل:</strong> ${esc(inv.customerName)}</div>
            <div><strong>طريقة الدفع:</strong> ${esc(inv.paymentMethod)}</div>
            <div><strong>المرجع:</strong> <span dir="ltr">${esc(inv.referenceNo || '—')}</span></div>
          </div>
          <table class="data-table" style="min-width:0;margin:14px 0">
            <thead><tr><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
            <tbody>${inv.items.map(it => `<tr><td>${esc(it.title)}</td><td>${it.qty}</td><td>${fmtMoney(it.unitPrice)}</td><td><strong>${fmtMoney(it.qty * it.unitPrice)}</strong></td></tr>`).join('')}</tbody>
          </table>
          <div class="invoice-totals">
            <div><span>المجموع الفرعي:</span><strong>${fmtMoney(inv.subtotal)}</strong></div>
            ${inv.tax ? `<div><span>الضريبة:</span><strong>${fmtMoney(inv.tax)}</strong></div>` : ''}
            <div class="total-grand"><span>الإجمالي النهائي:</span><strong>${fmtMoney(inv.total)}</strong></div>
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="invClose" type="button">إغلاق</button><button class="btn btn-primary btn-sm" id="invPrint" type="button">🖨️ طباعة / حفظ PDF</button>`
    });
    document.getElementById('invClose').onclick = closeModal;
    document.getElementById('invPrint').onclick = () => window.print();
  }

  // ============ ORDERS (AUTO-ACCOUNTING ON APPROVE) ============
  function renderOrders(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.orders.filter(o => (ui.orderFilter === 'all' || o.status === ui.orderFilter) && (!q || o.title.toLowerCase().includes(q) || o.userName.toLowerCase().includes(q) || (o.referenceNo || '').toLowerCase().includes(q)));
    container.innerHTML = `
      <div class="section-head"><div><h3>🧾 الطلبات والإيصالات</h3><p>اعتماد أي طلب يفعّله للعميل ويولّد <strong>فاتورة + قيد يومية + عمولة + تحديث رصيد</strong> تلقائياً.</p></div></div>
      <div class="filter-pills">${[['all', 'الكل'], ['pending', 'بانتظار المراجعة'], ['approved', 'مقبول ومفعّل'], ['rejected', 'مرفوض']].map(([v, l]) => `<button class="filter-pill ${ui.orderFilter === v ? 'active' : ''}" data-of="${v}" type="button">${l}</button>`).join('')}</div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>العميل</th><th>الطلب</th><th>المبلغ</th><th>المحفظة / المرجع</th><th>الإيصال</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>
            ${list.length ? list.map(o => {
              const st = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
              const inv = o.invoiceId ? state.accounting.invoices.find(i => i.id === o.invoiceId) : null;
              return `
                <tr>
                  <td><strong>${esc(o.userName)}</strong><div class="form-hint">${formatDate(o.createdAt)}</div></td>
                  <td><strong>${esc(o.title)}</strong><div class="form-hint">${o.kind === 'plan' ? 'باقة' : o.kind === 'product' ? 'منتج رقمي' : 'خدمة'}</div></td>
                  <td><strong>${fmtMoney(o.amount)}</strong></td>
                  <td>${esc(o.paymentMethod)}<div class="form-hint" dir="ltr">${esc(o.referenceNo || '—')}</div></td>
                  <td>${o.receiptData ? `<button class="btn btn-soft btn-sm" data-view-rec="${esc(o.id)}" type="button">عرض</button>` : '<span class="form-hint">—</span>'}</td>
                  <td><span class="pill ${st.cls}">${st.label}</span></td>
                  <td>
                    <div class="table-actions">
                      ${o.status === 'pending' ? `<button class="btn btn-success btn-sm" data-app-ord="${esc(o.id)}" type="button">اعتماد وترحيل</button><button class="btn btn-danger btn-sm" data-rej-ord="${esc(o.id)}" type="button">رفض</button>` : ''}
                      ${inv ? `<button class="btn btn-soft btn-sm" data-inv-ord="${esc(inv.id)}" type="button">🖨️ فاتورة</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('') : `<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--muted)">لا توجد طلبات.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    container.querySelectorAll('[data-of]').forEach(b => { b.onclick = () => { ui.orderFilter = b.dataset.of; renderPage(); }; });
    container.querySelectorAll('[data-view-rec]').forEach(b => { b.onclick = () => { const o = state.orders.find(x => x.id === b.dataset.viewRec); if (o?.receiptData) openImageViewer(o.receiptData, `إيصال ${o.userName}`); }; });
    container.querySelectorAll('[data-inv-ord]').forEach(b => { b.onclick = () => { const inv = state.accounting.invoices.find(i => i.id === b.dataset.invOrd); if (inv) openInvoicePrintModal(inv); }; });
    container.querySelectorAll('[data-app-ord]').forEach(b => {
      b.onclick = () => {
        const inv = S.approveOrderWithAccounting(state, b.dataset.appOrd);
        save(); render();
        toast(`تم الاعتماد وإصدار الفاتورة ${inv ? inv.invoiceNo : ''} وترحيل القيد والعمولة تلقائياً!`, 'success');
      };
    });
    container.querySelectorAll('[data-rej-ord]').forEach(b => {
      b.onclick = () => {
        const o = state.orders.find(x => x.id === b.dataset.rejOrd);
        openModal({
          title: 'رفض الطلب', size: 'modal-sm',
          bodyHtml: `<div class="form-group"><label for="rejR">سبب الرفض</label><textarea id="rejR" class="form-control"></textarea></div>`,
          footerHtml: `<button class="btn btn-secondary btn-sm" id="rCancel" type="button">إلغاء</button><button class="btn btn-danger btn-sm" id="rOk" type="button">تأكيد</button>`
        });
        document.getElementById('rCancel').onclick = closeModal;
        document.getElementById('rOk').onclick = () => { o.status = 'rejected'; o.rejectReason = document.getElementById('rejR').value.trim() || 'لم يتم التحقق من الحوالة.'; save(); closeModal(); render(); toast('تم رفض الطلب.'); };
      };
    });
  }

  // ============ PRICES & PLANS ============
  function renderPlans(container) {
    container.innerHTML = `
      <div class="section-head"><div><h3>💎 التحكم بالأسعار والباقات</h3><p>عدّل أسعار الاشتراك، الخصومات، حدود التخزين، والعناصر فوراً.</p></div><button class="btn btn-primary btn-sm" id="addPlanBtn" type="button">＋ باقة جديدة</button></div>
      <div class="plans-grid">
        ${state.plans.map(pl => `
          <div class="plan-card ${pl.featured ? 'featured' : ''}">
            ${pl.badge ? `<span class="plan-tag">${esc(pl.badge)}</span>` : ''}
            <h4 style="margin:0">${esc(pl.name)}</h4>
            <div class="price-main">${fmtMoney(pl.price)} <span style="font-size:0.82rem;color:var(--muted)">/ ${esc(pl.cycle)}</span></div>
            <div class="form-hint">عناصر: ${pl.maxItems} • مساحة: ${pl.maxStorageMB} MB • خصم المتجر: ${pl.storeDiscount}%</div>
            <button class="btn btn-secondary btn-sm" style="margin-top:auto" data-ed-pl="${esc(pl.id)}" type="button">تعديل السعر والميزات</button>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('addPlanBtn').onclick = () => openPlanModal();
    container.querySelectorAll('[data-ed-pl]').forEach(b => { b.onclick = () => openPlanModal(b.dataset.edPl); });
  }

  function openPlanModal(planId = null) {
    const pl = planId ? getPlan(planId) : null;
    openModal({
      title: pl ? `تعديل باقة: ${pl.name}` : 'إضافة باقة جديدة',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group"><label for="plName">اسم الباقة</label><input id="plName" class="form-control" value="${esc(pl?.name || '')}" /></div>
          <div class="form-group"><label for="plBadge">الشارة</label><input id="plBadge" class="form-control" value="${esc(pl?.badge || '')}" /></div>
          <div class="form-group"><label for="plPrice">السعر (${esc(state.settings.currency)})</label><input id="plPrice" class="form-control" type="number" min="0" value="${pl?.price ?? 0}" /></div>
          <div class="form-group"><label for="plCycle">الدورة</label><input id="plCycle" class="form-control" value="${esc(pl?.cycle || 'شهرياً')}" /></div>
          <div class="form-group"><label for="plMax">أقصى عدد عناصر</label><input id="plMax" class="form-control" type="number" min="1" value="${pl?.maxItems ?? 100}" /></div>
          <div class="form-group"><label for="plStor">المساحة (MB)</label><input id="plStor" class="form-control" type="number" min="10" value="${pl?.maxStorageMB ?? 100}" /></div>
          <div class="form-group"><label for="plDisc">خصم المتجر (%)</label><input id="plDisc" class="form-control" type="number" min="0" max="90" value="${pl?.storeDiscount ?? 0}" /></div>
        </div>
        <label class="perm-item"><div><strong>مزامنة سحابية</strong></div><span class="switch"><input type="checkbox" id="plCloud" ${pl?.cloudSync ? 'checked' : ''} /><span class="slider"></span></span></label>
        <label class="perm-item"><div><strong>تمييز الباقة</strong></div><span class="switch"><input type="checkbox" id="plFeat" ${pl?.featured ? 'checked' : ''} /><span class="slider"></span></span></label>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="plCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="plSave" type="button">حفظ</button>`
    });
    document.getElementById('plCancel').onclick = closeModal;
    document.getElementById('plSave').onclick = () => {
      const name = document.getElementById('plName').value.trim(); if (!name) return;
      const d = { name, badge: document.getElementById('plBadge').value.trim(), price: Number(document.getElementById('plPrice').value) || 0, cycle: document.getElementById('plCycle').value.trim() || 'شهرياً', maxItems: Number(document.getElementById('plMax').value) || 25, maxStorageMB: Number(document.getElementById('plStor').value) || 50, storeDiscount: Number(document.getElementById('plDisc').value) || 0, cloudSync: document.getElementById('plCloud').checked, featured: document.getElementById('plFeat').checked, allowPin: true };
      if (pl) Object.assign(pl, d); else state.plans.push({ id: uid('plan'), features: [], ...d });
      save(); closeModal(); render(); toast('تم تحديث السعر والباقة!', 'success');
    };
  }

  // ============ STORE & SERVICES ============
  function renderStore(container) {
    container.innerHTML = `
      <div class="section-head"><div><h3>🛍️ المتجر الرقمي والأسعار</h3><p>إضافة وتعديل وحذف وتسعير المنتجات الرقمية وتحديد نسبة عمولة كل منتج.</p></div><button class="btn btn-primary btn-sm" id="addProdBtn" type="button">＋ إضافة منتج</button></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>المنتج</th><th>التصنيف</th><th>السعر</th><th>نسبة العمولة</th><th>المبيعات</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>
            ${state.products.map(p => `
              <tr>
                <td><strong>${esc(p.title)}</strong><div class="form-hint">${esc(p.fileType)}</div></td>
                <td>${esc(p.category)}</td>
                <td><strong>${fmtMoney(p.price)}</strong>${p.oldPrice ? `<div class="form-hint" style="text-decoration:line-through">${fmtMoney(p.oldPrice)}</div>` : ''}</td>
                <td>${p.commissionPct ?? state.settings.defaultCommissionPct}%</td>
                <td>${p.salesCount || 0}</td>
                <td><span class="pill ${p.active ? 'pill-success' : 'pill-muted'}">${p.active ? 'معروض' : 'مخفي'}</span></td>
                <td><div class="table-actions"><button class="btn btn-secondary btn-sm" data-ed-pr="${esc(p.id)}" type="button">تعديل</button><button class="btn btn-danger btn-sm" data-del-pr="${esc(p.id)}" type="button">حذف</button></div></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('addProdBtn').onclick = () => openProductModal();
    container.querySelectorAll('[data-ed-pr]').forEach(b => { b.onclick = () => openProductModal(b.dataset.edPr); });
    container.querySelectorAll('[data-del-pr]').forEach(b => {
      b.onclick = async () => { if (await confirmAction('حذف المنتج', 'حذف هذا المنتج نهائياً؟', 'حذف')) { state.products = state.products.filter(x => x.id !== b.dataset.delPr); save(); render(); toast('تم الحذف.', 'success'); } };
    });
  }

  function openProductModal(id = null) {
    const p = id ? state.products.find(x => x.id === id) : null;
    openModal({
      title: p ? 'تعديل منتج رقمي' : 'إضافة منتج رقمي', size: 'modal-lg',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full"><label for="pTitle">الاسم</label><input id="pTitle" class="form-control" value="${esc(p?.title || '')}" /></div>
          <div class="form-group"><label for="pCat">التصنيف</label><input id="pCat" class="form-control" value="${esc(p?.category || 'قوالب ومخططات')}" /></div>
          <div class="form-group"><label for="pFile">نوع التسليم</label><input id="pFile" class="form-control" value="${esc(p?.fileType || 'PDF + روابط')}" /></div>
          <div class="form-group"><label for="pPrice">السعر (${esc(state.settings.currency)})</label><input id="pPrice" class="form-control" type="number" min="0" value="${p?.price ?? 2000}" /></div>
          <div class="form-group"><label for="pOld">السعر قبل الخصم</label><input id="pOld" class="form-control" type="number" min="0" value="${p?.oldPrice ?? 0}" /></div>
          <div class="form-group"><label for="pComm">نسبة العمولة (%)</label><input id="pComm" class="form-control" type="number" min="0" max="80" value="${p?.commissionPct ?? state.settings.defaultCommissionPct}" /></div>
          <div class="form-group"><label for="pBadge">الشارة</label><input id="pBadge" class="form-control" value="${esc(p?.badge || '')}" /></div>
          <div class="form-group full"><label for="pCover">رابط الغلاف</label><input id="pCover" class="form-control" dir="ltr" value="${esc(p?.cover || '')}" /></div>
          <div class="form-group full"><label for="pDesc">الوصف</label><textarea id="pDesc" class="form-control">${esc(p?.description || '')}</textarea></div>
        </div>
        <label class="perm-item"><div><strong>عرض المنتج للعملاء</strong></div><span class="switch"><input type="checkbox" id="pAct" ${!p || p.active ? 'checked' : ''} /><span class="slider"></span></span></label>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="pCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="pSave" type="button">حفظ</button>`
    });
    document.getElementById('pCancel').onclick = closeModal;
    document.getElementById('pSave').onclick = () => {
      const title = document.getElementById('pTitle').value.trim(); if (!title) return;
      const d = { title, category: document.getElementById('pCat').value.trim() || 'رقمي', fileType: document.getElementById('pFile').value.trim() || 'PDF', price: Number(document.getElementById('pPrice').value) || 0, oldPrice: Number(document.getElementById('pOld').value) || 0, commissionPct: Number(document.getElementById('pComm').value) || 0, badge: document.getElementById('pBadge').value.trim(), cover: document.getElementById('pCover').value.trim(), description: document.getElementById('pDesc').value.trim(), active: document.getElementById('pAct').checked };
      if (p) Object.assign(p, d); else state.products.unshift({ id: uid('prod'), salesCount: 0, packItems: [], ...d });
      save(); closeModal(); render(); toast('تم حفظ المنتج!', 'success');
    };
  }

  function renderServices(container) {
    container.innerHTML = `
      <div class="section-head"><div><h3>🧰 إدارة بند الخدمات</h3><p>إضافة، تعديل، حذف، تسعير الخدمات وتحديد عمولة كل خدمة.</p></div><button class="btn btn-primary btn-sm" id="addSrvBtn" type="button">＋ إضافة خدمة</button></div>
      <div class="services-grid">
        ${state.services.map(s => `
          <article class="service-card">
            <div class="service-top"><div class="service-icon">${esc(s.icon || '🧰')}</div><span class="pill ${s.active ? 'pill-success' : 'pill-muted'}">${s.active ? 'متاحة' : 'مخفية'}</span></div>
            <h4>${esc(s.title)}</h4>
            <p>${esc(s.description)}</p>
            <div class="service-meta"><span>⏱️ ${esc(s.duration)}</span><span>عمولة: ${s.commissionPct ?? state.settings.defaultCommissionPct}%</span></div>
            <div class="price-main">${fmtMoney(s.price)}</div>
            <div style="display:flex;gap:8px;margin-top:auto">
              <button class="btn btn-secondary btn-sm" style="flex:1" data-ed-sr="${esc(s.id)}" type="button">تعديل السعر</button>
              <button class="btn btn-danger btn-sm" data-del-sr="${esc(s.id)}" type="button">حذف</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;
    document.getElementById('addSrvBtn').onclick = () => openServiceModal();
    container.querySelectorAll('[data-ed-sr]').forEach(b => { b.onclick = () => openServiceModal(b.dataset.edSr); });
    container.querySelectorAll('[data-del-sr]').forEach(b => {
      b.onclick = async () => { if (await confirmAction('حذف الخدمة', 'حذف هذه الخدمة نهائياً؟', 'حذف')) { state.services = state.services.filter(x => x.id !== b.dataset.delSr); save(); render(); toast('تم الحذف.', 'success'); } };
    });
  }

  function openServiceModal(id = null) {
    const s = id ? state.services.find(x => x.id === id) : null;
    openModal({
      title: s ? 'تعديل الخدمة' : 'إضافة خدمة جديدة',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group full"><label for="sTitle">اسم الخدمة</label><input id="sTitle" class="form-control" value="${esc(s?.title || '')}" /></div>
          <div class="form-group"><label for="sIcon">أيقونة</label><input id="sIcon" class="form-control" value="${esc(s?.icon || '🧰')}" /></div>
          <div class="form-group"><label for="sBadge">الشارة</label><input id="sBadge" class="form-control" value="${esc(s?.badge || '')}" /></div>
          <div class="form-group"><label for="sPrice">السعر (${esc(state.settings.currency)})</label><input id="sPrice" class="form-control" type="number" min="0" value="${s?.price ?? 5000}" /></div>
          <div class="form-group"><label for="sComm">نسبة العمولة (%)</label><input id="sComm" class="form-control" type="number" min="0" max="80" value="${s?.commissionPct ?? state.settings.defaultCommissionPct}" /></div>
          <div class="form-group full"><label for="sDur">مدة التنفيذ</label><input id="sDur" class="form-control" value="${esc(s?.duration || '24 - 48 ساعة')}" /></div>
          <div class="form-group full"><label for="sDesc">الوصف</label><textarea id="sDesc" class="form-control">${esc(s?.description || '')}</textarea></div>
        </div>
        <label class="perm-item"><div><strong>تفعيل وإظهار للعملاء</strong></div><span class="switch"><input type="checkbox" id="sAct" ${!s || s.active ? 'checked' : ''} /><span class="slider"></span></span></label>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="sCancel" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="sSave" type="button">حفظ</button>`
    });
    document.getElementById('sCancel').onclick = closeModal;
    document.getElementById('sSave').onclick = () => {
      const title = document.getElementById('sTitle').value.trim(); if (!title) return;
      const d = { title, icon: document.getElementById('sIcon').value.trim() || '🧰', badge: document.getElementById('sBadge').value.trim(), price: Number(document.getElementById('sPrice').value) || 0, commissionPct: Number(document.getElementById('sComm').value) || 0, duration: document.getElementById('sDur').value.trim() || 'حسب الاتفاق', description: document.getElementById('sDesc').value.trim(), active: document.getElementById('sAct').checked };
      if (s) Object.assign(s, d); else state.services.unshift({ id: uid('srv'), ordersCount: 0, ...d });
      save(); closeModal(); render(); toast('تم حفظ الخدمة!', 'success');
    };
  }

  // ============ USERS ============
  function renderUsers(container) {
    const q = ui.search.trim().toLowerCase();
    const list = state.users.filter(u => (ui.userFilter === 'all' || u.status === ui.userFilter) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));
    container.innerHTML = `
      <div class="section-head"><div><h3>👥 إدارة حسابات العملاء</h3><p>التحكم في التفعيل، الحظر، الباقات، والحدود المخصصة.</p></div><button class="btn btn-primary btn-sm" id="addUBtn" type="button">＋ عميل جديد</button></div>
      <div class="filter-pills">${[['all', 'الكل'], ['active', 'نشط'], ['suspended', 'موقوف'], ['banned', 'محظور']].map(([v, l]) => `<button class="filter-pill ${ui.userFilter === v ? 'active' : ''}" data-uf="${v}" type="button">${l}</button>`).join('')}</div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>العميل</th><th>الباقة</th><th>التخزين</th><th>الطلبات</th><th>الحالة</th><th>الإجراء</th></tr></thead>
          <tbody>${list.map(u => `<tr><td><strong>${esc(u.name)}</strong><div class="form-hint" dir="ltr">${esc(u.email)}</div></td><td><span class="pill pill-info">${esc(getPlan(u.planId).name)}</span></td><td dir="ltr">${u.storageMB || 0} / ${getPlan(u.planId).maxStorageMB} MB</td><td>${u.ordersCount || 0}</td><td><span class="pill ${(USER_STATUS[u.status] || USER_STATUS.active).cls}">${(USER_STATUS[u.status] || USER_STATUS.active).label}</span></td><td><button class="btn btn-secondary btn-sm" data-ed-u="${esc(u.id)}" type="button">إدارة</button></td></tr>`).join('')}</tbody>
        </table>
      </div>
    `;
    document.getElementById('addUBtn').onclick = () => openUserModal();
    container.querySelectorAll('[data-uf]').forEach(b => { b.onclick = () => { ui.userFilter = b.dataset.uf; renderPage(); }; });
    container.querySelectorAll('[data-ed-u]').forEach(b => { b.onclick = () => openUserModal(b.dataset.edU); });
  }

  function openUserModal(id = null) {
    const u = id ? state.users.find(x => x.id === id) : null;
    openModal({
      title: u ? `إدارة العميل: ${u.name}` : 'إضافة عميل',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group"><label for="uN">الاسم</label><input id="uN" class="form-control" value="${esc(u?.name || '')}" /></div>
          <div class="form-group"><label for="uP">الهاتف</label><input id="uP" class="form-control" dir="ltr" value="${esc(u?.phone || '')}" /></div>
          <div class="form-group full"><label for="uE">البريد الإلكتروني</label><input id="uE" class="form-control" dir="ltr" value="${esc(u?.email || '')}" /></div>
          <div class="form-group"><label for="uPl">الباقة</label><select id="uPl" class="form-control">${state.plans.map(pl => `<option value="${pl.id}" ${u?.planId === pl.id ? 'selected' : ''}>${esc(pl.name)}</option>`).join('')}</select></div>
          <div class="form-group"><label for="uSt">الحالة</label><select id="uSt" class="form-control"><option value="active" ${u?.status === 'active' ? 'selected' : ''}>نشط</option><option value="suspended" ${u?.status === 'suspended' ? 'selected' : ''}>موقوف</option><option value="banned" ${u?.status === 'banned' ? 'selected' : ''}>محظور</option></select></div>
          <div class="form-group"><label for="uQ">حد عناصر مخصص</label><input id="uQ" class="form-control" type="number" value="${u?.customMaxItems ?? ''}" /></div>
          <div class="form-group"><label for="uEx">تمديد أيام</label><input id="uEx" class="form-control" type="number" value="0" /></div>
        </div>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="uC" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="uS" type="button">حفظ</button>`
    });
    document.getElementById('uC').onclick = closeModal;
    document.getElementById('uS').onclick = () => {
      const name = document.getElementById('uN').value.trim();
      const email = document.getElementById('uE').value.trim();
      if (!name || !email) return;
      const ext = parseInt(document.getElementById('uEx').value, 10) || 0;
      const q = document.getElementById('uQ').value.trim();
      if (u) {
        u.name = name; u.email = email; u.phone = document.getElementById('uP').value.trim(); u.planId = document.getElementById('uPl').value; u.status = document.getElementById('uSt').value; u.customMaxItems = q ? parseInt(q, 10) : null;
        if (ext > 0) u.expiresAt = Math.max(u.expiresAt || 0, Date.now()) + ext * 86400000;
      } else {
        state.users.unshift({ id: uid('u'), username: email.split('@')[0], password: '123', name, email, phone: document.getElementById('uP').value.trim(), planId: document.getElementById('uPl').value, status: document.getElementById('uSt').value, customMaxItems: q ? parseInt(q, 10) : null, storageMB: 0, ordersCount: 0, joinedAt: Date.now() });
      }
      save(); closeModal(); render(); toast('تم حفظ العميل.', 'success');
    };
  }

  // ============ STAFF & GRANULAR RBAC ============
  function renderStaff(container) {
    container.innerHTML = `
      <div class="section-head"><div><h3>🛡️ الموظفون والصلاحيات المرنة</h3><p>حدّد اسم المستخدم، كلمة المرور، نسبة العمولة، والصلاحيات الدقيقة لكل موظف.</p></div><button class="btn btn-primary btn-sm" id="addStBtn" type="button">＋ إضافة موظف</button></div>
      <div style="display:grid;gap:14px">
        ${state.staff.map(st => `
          <div class="panel-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
              <div>
                <strong>${esc(st.name)}</strong> <span class="pill ${st.locked ? 'pill-info' : st.active ? 'pill-success' : 'pill-danger'}">${st.locked ? 'المديرة العامة' : st.active ? 'نشط' : 'موقوف'}</span>
                <div class="form-hint">${esc(st.title)} • دخول: <span dir="ltr">${esc(st.username)}</span> • عمولة: ${st.commissionPct || 0}% • (${st.permissions.length}/${PERMISSIONS.length} صلاحيات)</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${!st.locked ? `<button class="btn btn-soft btn-sm" data-prev-st="${esc(st.id)}" type="button">👁 معاينة لوحته</button><button class="btn btn-secondary btn-sm" data-ed-st="${esc(st.id)}" type="button">تعديل</button><button class="btn btn-danger btn-sm" data-del-st="${esc(st.id)}" type="button">حذف</button>` : `<span class="pill pill-muted">صلاحيات كاملة محمية</span>`}
              </div>
            </div>
            <div class="tags-row">${st.permissions.map(pk => { const m = PERMISSIONS.find(p => p.key === pk); return m ? `<span class="tag-chip">✓ ${esc(m.title)}</span>` : ''; }).join('')}</div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('addStBtn').onclick = () => openStaffModal();
    container.querySelectorAll('[data-ed-st]').forEach(b => { b.onclick = () => openStaffModal(b.dataset.edSt); });
    container.querySelectorAll('[data-prev-st]').forEach(b => { b.onclick = () => { ui.impersonateStaffId = b.dataset.prevSt; ui.page = firstAllowedPage(); render(); }; });
    container.querySelectorAll('[data-del-st]').forEach(b => {
      b.onclick = async () => { if (await confirmAction('حذف الموظف', 'حذف حساب الموظف وصلاحياته؟', 'حذف')) { state.staff = state.staff.filter(s => s.id !== b.dataset.delSt); save(); render(); toast('تم الحذف.', 'success'); } };
    });
  }

  function openStaffModal(id = null) {
    const st = id ? state.staff.find(s => s.id === id) : null;
    const curPerms = new Set(st ? st.permissions : ROLE_PRESETS.support.perms);
    openModal({
      title: st ? `تعديل الموظف: ${st.name}` : 'إضافة موظف وتحديد صلاحياته', size: 'modal-lg',
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group"><label for="stN">الاسم</label><input id="stN" class="form-control" value="${esc(st?.name || '')}" /></div>
          <div class="form-group"><label for="stT">المسمى الوظيفي</label><input id="stT" class="form-control" value="${esc(st?.title || '')}" /></div>
          <div class="form-group"><label for="stU">اسم المستخدم للدخول</label><input id="stU" class="form-control" dir="ltr" value="${esc(st?.username || '')}" /></div>
          <div class="form-group"><label for="stPw">كلمة المرور</label><input id="stPw" class="form-control" dir="ltr" value="${esc(st?.password || '123456')}" /></div>
          <div class="form-group"><label for="stEm">البريد</label><input id="stEm" class="form-control" dir="ltr" value="${esc(st?.email || '')}" /></div>
          <div class="form-group"><label for="stCm">نسبة عمولته (%)</label><input id="stCm" class="form-control" type="number" min="0" max="80" value="${st?.commissionPct ?? 0}" /></div>
          <div class="form-group full"><label for="stPre">قالب صلاحيات جاهز</label><select id="stPre" class="form-control"><option value="custom">مخصص</option><option value="accountant">محاسب مالي</option><option value="orders_sales">مبيعات وطلبات</option><option value="support">دعم فني</option><option value="content">إدارة محتوى</option><option value="super_admin">كافة الصلاحيات</option></select></div>
        </div>
        <div class="perm-grid">${PERMISSIONS.map(p => `<label class="perm-item"><div><strong>${esc(p.title)}</strong><span>${esc(p.desc)}</span></div><span class="switch"><input type="checkbox" data-pk="${p.key}" ${curPerms.has(p.key) ? 'checked' : ''} /><span class="slider"></span></span></label>`).join('')}</div>
        <label class="perm-item"><div><strong>حساب الموظف نشط</strong></div><span class="switch"><input type="checkbox" id="stAct" ${!st || st.active ? 'checked' : ''} /><span class="slider"></span></span></label>
      `,
      footerHtml: `<button class="btn btn-secondary btn-sm" id="stC" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="stS" type="button">حفظ</button>`
    });
    document.getElementById('stPre').onchange = (e) => {
      const pr = ROLE_PRESETS[e.target.value]; if (!pr) return;
      document.querySelectorAll('[data-pk]').forEach(ch => { ch.checked = pr.perms.includes(ch.dataset.pk); });
    };
    document.getElementById('stC').onclick = closeModal;
    document.getElementById('stS').onclick = () => {
      const name = document.getElementById('stN').value.trim();
      const username = document.getElementById('stU').value.trim().toLowerCase();
      if (!name || !username) { toast('أدخل الاسم واسم المستخدم.', 'error'); return; }
      const d = { name, username, password: document.getElementById('stPw').value || '123456', email: document.getElementById('stEm').value.trim() || `${username}@mada.app`, title: document.getElementById('stT').value.trim() || 'موظف', commissionPct: Number(document.getElementById('stCm').value) || 0, active: document.getElementById('stAct').checked, permissions: [...document.querySelectorAll('[data-pk]:checked')].map(c => c.dataset.pk) };
      if (st) Object.assign(st, d); else state.staff.push({ id: uid('st'), locked: false, ...d });
      save(); closeModal(); render(); toast('تم حفظ الموظف وصلاحياته!', 'success');
    };
  }

  // ============ CATEGORIES, ANNOUNCEMENTS, SETTINGS ============
  function renderCategories(container) {
    const cats = getSortedCats();
    container.innerHTML = `
      <div class="section-head"><div><h3>🗂️ الأقسام الافتراضية</h3></div><button class="btn btn-primary btn-sm" id="admAddCatBtn" type="button">＋ قسم</button></div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>ترتيب</th><th>القسم</th><th>قفل</th><th>إجراء</th></tr></thead><tbody>
        ${cats.map((c, i) => `<tr><td><div class="table-actions"><button class="btn btn-secondary btn-sm" data-mv="${c.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} type="button">↑</button><button class="btn btn-secondary btn-sm" data-mv="${c.id}" data-d="1" ${i === cats.length - 1 ? 'disabled' : ''} type="button">↓</button></div></td><td><strong>${esc(c.icon)} ${esc(c.name)}</strong></td><td>${c.locked ? '🔒 مقفل' : 'مفتوح'}</td><td><button class="btn btn-secondary btn-sm" data-edc="${c.id}" type="button">تعديل / حذف</button></td></tr>`).join('')}
      </tbody></table></div>
    `;
    document.getElementById('admAddCatBtn').onclick = () => openCatModal();
    container.querySelectorAll('[data-edc]').forEach(b => { b.onclick = () => openCatModal(b.dataset.edc); });
    container.querySelectorAll('[data-mv]').forEach(b => {
      b.onclick = () => {
        const s = getSortedCats(); const i = s.findIndex(x => x.id === b.dataset.mv); const t = i + Number(b.dataset.d);
        if (i < 0 || t < 0 || t >= s.length) return;
        [s[i], s[t]] = [s[t], s[i]]; s.forEach((c, idx) => { c.sortOrder = idx + 1; }); save(); render();
      };
    });
  }

  function openCatModal(id = null) {
    const cat = id ? state.categories.find(c => c.id === id) : null;
    openModal({
      title: cat ? `تعديل قسم: ${cat.name}` : 'إضافة قسم', size: 'modal-sm',
      bodyHtml: `<div class="form-group"><label for="cN">الاسم</label><input id="cN" class="form-control" value="${esc(cat?.name || '')}" /></div><div class="form-group"><label for="cI">أيقونة</label><input id="cI" class="form-control" value="${esc(cat?.icon || '📁')}" /></div><label class="perm-item"><div><strong>قفل بـ PIN</strong></div><span class="switch"><input type="checkbox" id="cL" ${cat?.locked ? 'checked' : ''} /><span class="slider"></span></span></label>`,
      footerHtml: `${cat ? `<button class="btn btn-danger btn-sm" id="cD" type="button" style="margin-left:auto">حذف</button>` : ''}<button class="btn btn-secondary btn-sm" id="cC" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="cS" type="button">حفظ</button>`
    });
    document.getElementById('cC').onclick = closeModal;
    const del = document.getElementById('cD');
    if (del) del.onclick = async () => { if (await confirmAction('حذف', 'حذف القسم؟', 'حذف')) { state.categories = state.categories.filter(x => x.id !== cat.id); save(); render(); } };
    document.getElementById('cS').onclick = () => {
      const name = document.getElementById('cN').value.trim(); if (!name) return;
      if (cat) { cat.name = name; cat.icon = document.getElementById('cI').value.trim() || '📁'; cat.locked = document.getElementById('cL').checked; }
      else state.categories.push({ id: uid('cat'), name, icon: document.getElementById('cI').value.trim() || '📁', locked: document.getElementById('cL').checked, sortOrder: state.categories.length + 1 });
      save(); closeModal(); render();
    };
  }

  function renderAnnouncements(container) {
    container.innerHTML = `
      <div class="section-head"><div><h3>📣 الإشعارات والعروض</h3></div><button class="btn btn-primary btn-sm" id="addAnnBtn" type="button">＋ إشعار جديد</button></div>
      <div style="display:grid;gap:12px">${state.announcements.map(a => `<div class="panel-card"><strong>${esc(a.title)}</strong><p style="margin:0;color:var(--text-soft)">${esc(a.body)}</p><div style="display:flex;gap:8px"><button class="btn btn-secondary btn-sm" data-ta="${a.id}" type="button">${a.active ? 'إيقاف' : 'تفعيل'}</button><button class="btn btn-danger btn-sm" data-da="${a.id}" type="button">حذف</button></div></div>`).join('')}</div>
    `;
    document.getElementById('addAnnBtn').onclick = () => {
      openModal({ title: 'نشر إشعار للعملاء', bodyHtml: `<div class="form-group"><label for="aT">العنوان</label><input id="aT" class="form-control" /></div><div class="form-group"><label for="aB">النص</label><textarea id="aB" class="form-control"></textarea></div><div class="form-group"><label for="aG">الفئة</label><select id="aG" class="form-control"><option value="all">الجميع</option><option value="free">المجانية</option><option value="paid">المدفوعة</option></select></div>`, footerHtml: `<button class="btn btn-secondary btn-sm" id="aC" type="button">إلغاء</button><button class="btn btn-primary btn-sm" id="aS" type="button">نشر</button>` });
      document.getElementById('aC').onclick = closeModal;
      document.getElementById('aS').onclick = () => { const t = document.getElementById('aT').value.trim(); const b = document.getElementById('aB').value.trim(); if (!t || !b) return; state.announcements.unshift({ id: uid('ann'), title: t, body: b, target: document.getElementById('aG').value, active: true, createdAt: Date.now() }); save(); closeModal(); render(); };
    };
    container.querySelectorAll('[data-ta]').forEach(b => { b.onclick = () => { const a = state.announcements.find(x => x.id === b.dataset.ta); a.active = !a.active; save(); render(); }; });
    container.querySelectorAll('[data-da]').forEach(b => { b.onclick = () => { state.announcements = state.announcements.filter(x => x.id !== b.dataset.da); save(); render(); }; });
  }

  function renderSettings(container) {
    const s = state.settings;
    container.innerHTML = `
      <div class="section-head"><div><h3>⚙️ إعدادات النظام والعملة والمحافظ</h3></div></div>
      <div class="settings-grid">
        <div class="panel-card">
          <h4 style="margin:0">الهوية والعملة والعمولات</h4>
          <div class="form-grid">
            <div class="form-group"><label for="stB">اسم المنصة</label><input id="stB" class="form-control" value="${esc(s.brandName)}" /></div>
            <div class="form-group"><label for="stTg">الوصف</label><input id="stTg" class="form-control" value="${esc(s.brandTag)}" /></div>
            <div class="form-group"><label for="stC">العملة الأساسية</label><input id="stC" class="form-control" value="${esc(s.currency)}" /></div>
            <div class="form-group"><label for="stSc">العملة الثانوية</label><input id="stSc" class="form-control" value="${esc(s.secondaryCurrency)}" /></div>
            <div class="form-group"><label for="stR">سعر الصرف</label><input id="stR" class="form-control" type="number" step="any" value="${s.exchangeRate}" /></div>
            <div class="form-group"><label for="stCm">العمولة الافتراضية (%)</label><input id="stCm" class="form-control" type="number" min="0" max="80" value="${s.defaultCommissionPct}" /></div>
            <div class="form-group"><label for="stTx">الضريبة (%)</label><input id="stTx" class="form-control" type="number" min="0" max="50" value="${s.taxPct || 0}" /></div>
            <div class="form-group"><label for="stWa">رقم واتساب</label><input id="stWa" class="form-control" dir="ltr" value="${esc(s.whatsappNumber)}" /></div>
          </div>
          <label class="perm-item"><div><strong>عرض العملة الثانوية</strong></div><span class="switch"><input type="checkbox" id="stSh" ${s.showSecondaryPrice ? 'checked' : ''} /><span class="slider"></span></span></label>
          <button class="btn btn-primary btn-sm" id="saveSetBtn" type="button">حفظ الإعدادات</button>
        </div>
        <div class="panel-card">
          <h4 style="margin:0">حسابات التحويل والمحافظ</h4>
          <div style="display:grid;gap:8px">${state.paymentMethods.map(m => `<div class="payment-method-card"><div><strong>${esc(m.name)}</strong><div class="form-hint">${esc(m.accountName)} • <span dir="ltr">${esc(m.accountNumber)}</span></div></div><button class="btn btn-danger btn-sm" data-dpm="${m.id}" type="button">حذف</button></div>`).join('')}</div>
          <hr style="border:none;border-top:1px solid var(--border);margin:8px 0" />
          <button class="btn btn-danger btn-sm" id="resetBtn" type="button">↺ إعادة ضبط البيانات التجريبية</button>
        </div>
      </div>
    `;
    document.getElementById('saveSetBtn').onclick = () => {
      s.brandName = document.getElementById('stB').value.trim() || 'مَدى';
      s.brandTag = document.getElementById('stTg').value.trim();
      s.currency = document.getElementById('stC').value.trim() || 'ر.ي';
      s.secondaryCurrency = document.getElementById('stSc').value.trim() || '$';
      s.exchangeRate = Number(document.getElementById('stR').value) || 530;
      s.defaultCommissionPct = Number(document.getElementById('stCm').value) || 0;
      s.taxPct = Number(document.getElementById('stTx').value) || 0;
      s.whatsappNumber = document.getElementById('stWa').value.trim();
      s.showSecondaryPrice = document.getElementById('stSh').checked;
      save(); render(); toast('تم حفظ الإعدادات!', 'success');
    };
    container.querySelectorAll('[data-dpm]').forEach(b => { b.onclick = () => { state.paymentMethods = state.paymentMethods.filter(x => x.id !== b.dataset.dpm); save(); render(); }; });
    document.getElementById('resetBtn').onclick = async () => {
      if (await confirmAction('إعادة ضبط', 'سيتم استرجاع جميع البيانات الافتراضية.', 'إعادة ضبط')) {
        const sid = state.currentStaffSessionId;
        state = S.getDefaultState();
        state.currentStaffSessionId = sid;
        save(); render(); toast('تمت إعادة الضبط.', 'success');
      }
    };
  }

  // Live sync across tabs
  window.addEventListener('storage', (e) => {
    if (e.key === S.STORAGE_KEY) { state = S.loadState(); renderAuthOrApp(); }
  });

  // Global events
  document.getElementById('logoutBtn').onclick = doLogout;
  document.getElementById('themeToggleBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); };
  document.getElementById('notifBtn').onclick = () => { if (hasPerm('manage_orders')) { ui.page = 'orders'; render(); } };
  document.getElementById('modalCloseBtn').onclick = closeModal;
  document.getElementById('modalBackdrop').onclick = (e) => { if (e.target.id === 'modalBackdrop') closeModal(); };
  document.getElementById('viewerClose').onclick = () => document.getElementById('imageViewer').classList.remove('open');
  document.getElementById('mobileMenuBtn').onclick = () => { document.getElementById('sidebar').classList.add('open'); document.getElementById('sidebarOverlay').classList.add('open'); };
  document.getElementById('sidebarOverlay').onclick = closeDrawer;
  document.getElementById('globalSearch').oninput = (e) => { ui.search = e.target.value; renderPage(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); document.getElementById('imageViewer').classList.remove('open'); closeDrawer(); } });

  bindLogin();
  renderAuthOrApp();
})();
