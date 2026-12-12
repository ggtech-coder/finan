window.Utils = {
  money: v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0),

  fmtDate: iso => {
    if (!iso) return '';
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
    return d.toLocaleDateString('pt-BR');
  },

  // Data local (evita "pular" para o dia seguinte após 21h no horário de Brasília)
  isoToday: () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  parseDate: str => {
    if (!str) return null;
    if (str.length === 10) return new Date(str + 'T12:00:00');
    return new Date(str);
  },

  addMonths: (isoDate, n) => {
    const d = new Date(isoDate + 'T12:00:00');
    d.setMonth(d.getMonth() + n);
    return d.toISOString().slice(0, 10);
  },

  monthKey: (isoDate) => isoDate ? isoDate.slice(0, 7) : '',

  currentMonthKey: () => Utils.isoToday().slice(0, 7),

  monthLabel: (key) => {
    const [y, m] = key.split('-');
    const d = new Date(+y, +m - 1, 1);
    const s = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  },

  checkOverdue: (tx) => {
    if (tx.type !== 'expense') return tx.status || 'paid';
    if (tx.status === 'paid') return 'paid';
    if (!tx.dueDate) return tx.status || 'pending';
    const due = new Date(tx.dueDate + 'T23:59:59');
    const today = new Date();
    if (today > due) return 'overdue';
    return tx.status || 'pending';
  },

  catLabel: cat => ({
    alimentacao: 'Alimentação', moradia: 'Moradia', transporte: 'Transporte',
    saude: 'Saúde', educacao: 'Educação', lazer: 'Lazer', vestuario: 'Vestuário',
    assinatura: 'Assinatura', investimento: 'Investimento', outros: 'Outros', cartao: 'Cartão de crédito'
  }[cat] || cat || 'Outros'),

  // Ícone + cor por categoria (despesas e receitas)
  catMeta: cat => ({
    alimentacao:  { icon: 'cart',      color: '#F59E0B' },
    moradia:      { icon: 'home',      color: '#6366F1' },
    transporte:   { icon: 'car',       color: '#0EA5E9' },
    saude:        { icon: 'heart',     color: '#EF4444' },
    educacao:     { icon: 'book',      color: '#8B5CF6' },
    lazer:        { icon: 'party',     color: '#EC4899' },
    vestuario:    { icon: 'shirt',     color: '#14B8A6' },
    assinatura:   { icon: 'tv',        color: '#F97316' },
    investimento: { icon: 'trend',     color: '#10B981' },
    salario:      { icon: 'briefcase', color: '#10B981' },
    pix:          { icon: 'zap',       color: '#06B6D4' },
    freelance:    { icon: 'sparkles',  color: '#8B5CF6' },
    comissao:     { icon: 'trend',     color: '#22C55E' },
    avulsa:       { icon: 'wallet',    color: '#0EA5E9' },
    cartao:       { icon: 'card',      color: '#5B4BF5' }
  }[cat] || { icon: 'box', color: '#64748B' }),

  // Pessoas do casal: 'casal' (compartilhado), 'p1' e 'p2' (nomes vêm das configurações)
  PERSONS: ['casal', 'p1', 'p2'],
  personLabel: p => {
    if (p === 'casal') return 'Casal';
    const people = (App.household && App.household.people) || {};
    return (people[p] && people[p].name) || ({ p1: 'Pessoa 1', p2: 'Pessoa 2' }[p]) || p || '';
  },
  personShort: p => Utils.personLabel(p).split(' ')[0],
  personColor: p => {
    if (p === 'casal') return getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#5B4BF5';
    const people = (App.household && App.household.people) || {};
    return (people[p] && people[p].color) || (p === 'p2' ? '#E0457B' : '#2F6FEB');
  },

  // Mês contábil do lançamento: compras no cartão contam no mês da fatura
  txMonth: t => t.invoice || Utils.monthKey(t.date || t.dueDate),

  // Agrupa itens de cartão em uma única "Fatura <cartão>" (para calendário, alertas, vencimentos)
  collapseCards: list => {
    const out = [], groups = {};
    list.forEach(t => {
      if (!t.cardId) { out.push(t); return; }
      const k = t.cardId + '|' + t.invoice;
      if (!groups[k]) {
        const card = App.Cards && App.Cards.get(t.cardId);
        groups[k] = { ...t, id: 'inv_' + k, description: 'Fatura ' + (card ? card.name : (t.cardName || 'cartão')),
          value: 0, category: 'cartao', person: (card && card.owner) || 'casal', installment: null, recurrent: null, obs: '',
          status: 'paid', _invoice: true, _items: [] };
        out.push(groups[k]);
      }
      const g = groups[k];
      g.value += Number(t.value || 0);
      g._items.push(t);
      if (t.status === 'overdue') g.status = 'overdue';
      else if (t.status === 'pending' && g.status !== 'overdue') g.status = 'pending';
    });
    return out;
  },

  sha256: async s => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  },

  download: (filename, text, type = 'application/json') => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  icon: (name, cls = '') => `<svg class="ico ${cls}"><use href="#i-${name}"/></svg>`,

  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])),

  empty: (icon, title, text = '', actionHtml = '') => `
    <div class="empty-state">
      <div class="empty-ico">${Utils.icon(icon)}</div>
      <strong>${title}</strong>${text ? `<span>${text}</span>` : ''}${actionHtml}
    </div>`,

  // Cores dos gráficos lidas dos tokens CSS (acompanha tema claro/escuro)
  chartTheme: () => {
    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim();
    return {
      text: v('--text-3'), grid: v('--border'), surface: v('--surface'),
      primary: v('--primary'), primary2: v('--primary-2'),
      success: v('--success'), danger: v('--danger'), warning: v('--warning'), info: v('--info'),
      font: v('--font-ui')
    };
  },

  uid: () => 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2)
};

// Defaults globais do Chart.js
(function applyChartDefaults() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.plugins.tooltip.backgroundColor = '#12152A';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.tooltip.titleFont = { weight: '600' };
  Chart.defaults.plugins.tooltip.boxPadding = 4;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.pointStyle = 'circle';
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.legend.labels.boxHeight = 8;
  Chart.defaults.plugins.legend.labels.padding = 14;
})();
