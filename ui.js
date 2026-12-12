App.UI = {
  closeModal() {
    document.getElementById('modalOverlay').style.display = 'none';
    document.getElementById('modalBody').innerHTML = '';
    document.body.style.overflow = '';
  },

  openModal(title, bodyHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalOverlay').style.display = 'flex';
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      const f = document.querySelector('#modalBody input:not([type=hidden]):not([readonly]), #modalBody select');
      if (f && window.innerWidth > 768) f.focus();
    }, 60);
  },

  toast(msg, type = 'success') {
    const icons = { success: 'check-circle', error: 'alert', info: 'sparkles' };
    const c = document.getElementById('toastContainer');
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.innerHTML = Utils.icon(icons[type] || 'check-circle') + '<span></span>';
    t.querySelector('span').textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3600);
  },

  pickSwatch(el) {
    el.parentElement.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
    el.classList.add('active');
  },

  TITLES: {
    dashboard:  ['Dashboard', 'Resumo financeiro do mês'],
    casal:      ['Casal', 'Lançamentos compartilhados'],
    p1:         ['Pessoa 1', 'Lançamentos individuais'],
    p2:         ['Pessoa 2', 'Lançamentos individuais'],
    orcamento:  ['Orçamento', 'Limites de gasto por categoria'],
    cartoes:    ['Cartões', 'Faturas e limites'],
    metas:      ['Metas', 'Objetivos financeiros'],
    patrimonio: ['Patrimônio', 'Bens, reservas e investimentos'],
    relatorios: ['Relatórios', 'Análise dos últimos 12 meses'],
    config:     ['Configurações', 'Conta, casal e privacidade']
  },

  setTab(tab) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('active'));
    const el = document.getElementById('tab-' + tab);
    if (el) el.classList.add('active');
    document.querySelectorAll('[data-tab="' + tab + '"]').forEach(b => b.classList.add('active'));
    const [title, sub] = App.UI.TITLES[tab] || [tab, ''];
    const t = document.getElementById('topbarTitle'); if (t) t.textContent = title;
    const s = document.getElementById('topbarSub');   if (s) s.textContent = sub;
    App.currentTab = tab;
    window.scrollTo({ top: 0 });
    if (tab === 'relatorios') App.Reports && App.Reports.load();
    if (tab === 'dashboard') App.Dashboard && App.Dashboard.refresh();
    if (tab === 'orcamento') App.Budget && App.Budget.render();
    if (tab === 'cartoes') App.Cards && App.Cards.render();
    if (tab === 'config') App.Settings && App.Settings.render();
  },

  toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch(e) {}
    if (App.household) {
      App.Dashboard && App.Dashboard.refresh();
      if (App.currentTab === 'relatorios') App.Reports && App.Reports.load();
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('modalOverlay')?.addEventListener('click', function(e) {
    if (e.target === this) App.UI.closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      App.UI.closeModal();
      const p = document.getElementById('alertPanel'); if (p) p.style.display = 'none';
    }
  });
});
