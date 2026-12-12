// ===== App Main =====
App.currentMonth = Utils.currentMonthKey();
App.currentTab = 'dashboard';

// Chamado pelo App.Auth quando o usuário está logado e a conta do casal carregou
App.start = function () {
  App.Transactions.init();
  App.Goals.init();
  App.Patrimony.init();
  App.Cards.init();
  App.Backup.init();
  App.Dashboard.load();
  App.Insights.load();
  App.Calendar.load();
  App.Notify.listenForeground();
  setTimeout(() => App.Notify.localDailyReminder(), 4000);
  setTimeout(() => App.Notify.autoPrompt(), 2500);
};

// Mudou nome/cores/orçamento/divisão → redesenha o que depende disso
App.onHouseholdChange = function () {
  App.Transactions.renderAll();
  App.Budget.render();
  App.Cards.render();
  App.Dashboard.refresh();
  App.Insights.load();
  if (App.currentTab === 'config') App.Settings.render();
  if (App.currentTab === 'relatorios') App.Reports.load();
};

document.addEventListener('DOMContentLoaded', () => {
  const monthLabel = document.getElementById('monthLabel');
  function updateMonthLabel() {
    if (monthLabel) monthLabel.textContent = Utils.monthLabel(App.currentMonth);
  }
  updateMonthLabel();

  function changeMonth(delta) {
    const [y, m] = App.currentMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    App.currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    updateMonthLabel();
    App.Transactions.renderAll();
    App.Dashboard.refresh();
    App.Insights.load();
    App.Calendar.render();
    App.Budget.render();
    App.Cards.render();
    if (App.currentTab === 'relatorios') App.Reports.load();
  }
  document.getElementById('btnPrevMonth')?.addEventListener('click', () => changeMonth(-1));
  document.getElementById('btnNextMonth')?.addEventListener('click', () => changeMonth(1));

  // ── Sidebar ──────────────────────────────────────────────
  const sidebar = document.getElementById('sidebar');
  const collapseBtn = document.getElementById('sidebarCollapseBtn');
  const overlay = document.getElementById('sidebarOverlay');
  const isDesktop = () => window.innerWidth >= 769;

  function openSidebar()  { sidebar?.classList.add('open');    overlay?.classList.add('active'); }
  function closeSidebar() { sidebar?.classList.remove('open'); overlay?.classList.remove('active'); }

  document.querySelectorAll('[data-tab]').forEach(b => {
    b.addEventListener('click', e => {
      e.preventDefault();
      App.UI.setTab(b.dataset.tab);
      if (!isDesktop()) closeSidebar();
    });
  });

  document.getElementById('hamburger')?.addEventListener('click', openSidebar);
  document.getElementById('bnavMore')?.addEventListener('click', e => { e.preventDefault(); openSidebar(); });
  overlay?.addEventListener('click', closeSidebar);

  function setSidebarCollapsed(collapsed) {
    sidebar?.classList.toggle('collapsed', collapsed);
    if (collapseBtn) collapseBtn.title = collapsed ? 'Expandir menu' : 'Recolher menu';
    try { localStorage.setItem('sidebarCollapsed', collapsed ? '1' : '0'); } catch(e) {}
    setTimeout(() => window.dispatchEvent(new Event('resize')), 280);
  }
  collapseBtn?.addEventListener('click', () => {
    if (!isDesktop()) closeSidebar();
    else setSidebarCollapsed(!sidebar?.classList.contains('collapsed'));
  });
  try {
    if (isDesktop() && localStorage.getItem('sidebarCollapsed') === '1') setSidebarCollapsed(true);
  } catch(e) {}
  window.addEventListener('resize', () => {
    if (!isDesktop()) sidebar?.classList.remove('collapsed');
    else closeSidebar();
  });

  document.getElementById('themeToggle')?.addEventListener('click', () => App.UI.toggleTheme());
  document.getElementById('fabAdd')?.addEventListener('click', () => App.Transactions.quickAdd());

  // ── Alertas ───────────────────────────────────────────────
  const panel = document.getElementById('alertPanel');
  document.getElementById('alertBell')?.addEventListener('click', e => {
    e.stopPropagation();
    if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });
  document.addEventListener('click', e => {
    if (panel && panel.style.display !== 'none' && !panel.contains(e.target)) panel.style.display = 'none';
  });
});

App.Alerts = {
  refresh() {
    const pend = Utils.collapseCards((App.Transactions ? App.Transactions.getAll() : [])
      .filter(t => t.type === 'expense' && t.status !== 'paid' && t.dueDate));
    const today = Utils.isoToday();
    const in7d = new Date(); in7d.setDate(in7d.getDate() + 7);
    const in7 = `${in7d.getFullYear()}-${String(in7d.getMonth()+1).padStart(2,'0')}-${String(in7d.getDate()).padStart(2,'0')}`;

    const overdue  = pend.filter(t => t.status === 'overdue');
    const todayDue = pend.filter(t => t.status !== 'overdue' && t.dueDate === today);
    const weekDue  = pend.filter(t => t.status !== 'overdue' && t.dueDate > today && t.dueDate <= in7);

    const total = overdue.length + todayDue.length + weekDue.length;
    const badge = document.getElementById('alertBadge');
    if (badge) { badge.textContent = total > 99 ? '99+' : total; badge.style.display = total > 0 ? 'flex' : 'none'; }

    const list = document.getElementById('alertList');
    if (!list) return;
    const item = (t, showDate) => `<div class="alert-item">
      <div>${Utils.esc(t.description || 'Sem descrição')}<small>${Utils.esc(Utils.personLabel(t.person))}${showDate ? ' · ' + Utils.fmtDate(t.dueDate) : ''}</small></div>
      <span>${Utils.money(t.value)}</span></div>`;
    const section = (cls, icon, title, arr, showDate) => arr.length ? `<div class="alert-section ${cls}">
      <div class="alert-section-title">${Utils.icon(icon)}${title} · ${arr.length}</div>
      ${arr.map(t => item(t, showDate)).join('')}</div>` : '';

    let html = section('alert-overdue', 'alert', 'Atrasadas', overdue, true)
             + section('alert-today', 'clock', 'Vencem hoje', todayDue, false)
             + section('alert-week', 'calendar', 'Próximos 7 dias', weekDue, true);
    if (!html) html = `<div class="alert-empty">${Utils.icon('check-circle')}<div><strong>Tudo em dia</strong></div>Nenhuma conta exigindo atenção.</div>`;
    list.innerHTML = html;
  }
};
