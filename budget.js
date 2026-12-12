// ===== Orçamento mensal por categoria =====
App.Budget = (() => {
  const esc = Utils.esc;
  const budgets = () => (App.household && App.household.budgets) || {};

  function spentByCategory(month) {
    const out = {};
    (App.Transactions ? App.Transactions.getAll() : [])
      .filter(t => t.type === 'expense' && Utils.txMonth(t) === month)
      .forEach(t => { const k = t.category || 'outros'; out[k] = (out[k] || 0) + Number(t.value || 0); });
    return out;
  }

  // Lista de categorias com orçamento e o quanto já foi gasto
  function status(month) {
    const b = budgets(), spent = spentByCategory(month);
    return Object.keys(b).filter(k => Number(b[k]) > 0).map(k => {
      const limit = Number(b[k]), used = spent[k] || 0;
      return { cat: k, limit, used, pct: Math.round(used / limit * 100) };
    }).sort((a, b) => b.pct - a.pct);
  }

  function render() {
    const el = document.getElementById('budgetContent');
    if (!el) return;
    const month = App.currentMonth || Utils.currentMonthKey();
    const list = status(month);
    const spent = spentByCategory(month);
    const noBudget = Object.keys(spent).filter(k => !(Number(budgets()[k]) > 0));

    if (!list.length) {
      el.innerHTML = `<div class="card">${Utils.empty('pie', 'Nenhum orçamento definido',
        'Defina quanto vocês querem gastar por categoria no mês e acompanhe em tempo real.',
        `<button class="btn btn-primary" onclick="App.Budget.openModal()">${Utils.icon('plus')}Definir orçamento</button>`)}</div>`;
      return;
    }

    const totalLimit = list.reduce((a, b) => a + b.limit, 0);
    const totalUsed = list.reduce((a, b) => a + b.used, 0);
    const totalPct = Math.round(totalUsed / totalLimit * 100);
    const tone = p => p > 100 ? 'bad' : p >= 80 ? 'warn' : 'ok';
    const over = list.filter(x => x.pct > 100).length;
    const near = list.filter(x => x.pct >= 80 && x.pct <= 100).length;

    el.innerHTML = `
      <div class="budget-summary card">
        <div class="budget-sum-main">
          <span>Gasto no mês</span>
          <strong>${Utils.money(totalUsed)}</strong>
          <small>de ${Utils.money(totalLimit)} orçados · ${Utils.money(Math.max(0, totalLimit - totalUsed))} restantes</small>
          <div class="goal-progress lg"><div class="goal-bar bar-${tone(totalPct)}" style="width:${Math.min(100, totalPct)}%"></div></div>
        </div>
        <div class="budget-pills">
          <div class="bpill"><b>${list.length}</b><span>categorias</span></div>
          <div class="bpill warn"><b>${near}</b><span>perto do limite</span></div>
          <div class="bpill bad"><b>${over}</b><span>estouradas</span></div>
        </div>
      </div>
      <div class="budget-grid">
        ${list.map(x => {
          const meta = Utils.catMeta(x.cat);
          const left = x.limit - x.used;
          return `<div class="budget-item card tone-${tone(x.pct)}">
            <div class="budget-item-head">
              <span class="tx-cat-ico" style="--c:${meta.color}">${Utils.icon(meta.icon)}</span>
              <div class="budget-item-name"><b>${esc(Utils.catLabel(x.cat))}</b><small>${Utils.money(x.used)} de ${Utils.money(x.limit)}</small></div>
              <span class="budget-pct">${x.pct}%</span>
            </div>
            <div class="goal-progress"><div class="goal-bar bar-${tone(x.pct)}" style="width:${Math.min(100, x.pct)}%"></div></div>
            <div class="budget-left">${left >= 0 ? `Restam <b>${Utils.money(left)}</b>` : `Estourou em <b>${Utils.money(-left)}</b>`}</div>
          </div>`;
        }).join('')}
      </div>
      ${noBudget.length ? `<div class="tx-section-title" style="margin-top:8px"><span>Gastos sem orçamento</span><span></span></div>
        <div class="tx-list">${noBudget.map(k => {
          const meta = Utils.catMeta(k);
          return `<div class="tx-card"><span class="tx-cat-ico" style="--c:${meta.color}">${Utils.icon(meta.icon)}</span>
            <div class="tx-card-left"><div class="tx-desc">${esc(Utils.catLabel(k))}</div></div>
            <div class="tx-card-right"><div class="tx-value">${Utils.money(spent[k])}</div>
            <button class="btn-sm btn-edit" onclick="App.Budget.openModal()">${Utils.icon('plus')}Definir</button></div></div>`;
        }).join('')}</div>` : ''}`;
  }

  function openModal() {
    const b = budgets();
    const cats = App.Transactions.CATEGORIES;
    App.UI.openModal('Orçamento mensal', `
      <p class="form-hint">Defina o limite de gasto mensal por categoria (deixe em branco para não acompanhar). Vale para todos os meses.</p>
      <div class="budget-form">
        ${cats.map(c => {
          const meta = Utils.catMeta(c.value);
          return `<label class="budget-field">
            <span class="tx-cat-ico sm" style="--c:${meta.color}">${Utils.icon(meta.icon)}</span>
            <span class="budget-field-name">${c.label}</span>
            <input type="number" class="form-control" data-cat="${c.value}" step="10" min="0" inputmode="decimal" placeholder="R$ 0" value="${b[c.value] || ''}" />
          </label>`;
        }).join('')}
      </div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Budget.save()">${Utils.icon('check')}Salvar orçamento</button>
      </div>`);
  }

  async function save() {
    const out = {};
    document.querySelectorAll('.budget-form input[data-cat]').forEach(i => {
      const v = parseFloat(i.value || 0);
      if (v > 0) out[i.dataset.cat] = v;
    });
    await DB.updateHousehold({ budgets: out });
    App.UI.closeModal();
    App.UI.toast('Orçamento salvo!');
  }

  return { render, status, openModal, save };
})();

// ===== Divisão justa das despesas do casal =====
App.Split = (() => {
  const sum = arr => arr.reduce((a, b) => a + Number(b.value || 0), 0);

  function compute(month) {
    const all = App.Transactions.getAll().filter(t => Utils.txMonth(t) === month);
    const shared = all.filter(t => t.person === 'casal' && t.type === 'expense');
    const total = sum(shared);
    const inc = { p1: sum(all.filter(t => t.person === 'p1' && t.type === 'income')),
                  p2: sum(all.filter(t => t.person === 'p2' && t.type === 'income')) };
    const mode = (App.household && App.household.splitMode) || 'proportional';
    let w1 = 0.5;
    if (mode === 'proportional' && inc.p1 + inc.p2 > 0) w1 = inc.p1 / (inc.p1 + inc.p2);
    const share = { p1: total * w1, p2: total * (1 - w1) };
    const paid = { p1: sum(shared.filter(t => t.paidBy === 'p1')), p2: sum(shared.filter(t => t.paidBy === 'p2')) };
    const unassigned = shared.filter(t => t.paidBy !== 'p1' && t.paidBy !== 'p2');
    const diff = paid.p1 - share.p1; // > 0 → p2 deve a p1
    return { mode, total, w1, share, paid, inc, unassigned, diff };
  }

  function html(month) {
    const s = compute(month);
    if (!s.total) return '';
    const n1 = Utils.esc(Utils.personShort('p1')), n2 = Utils.esc(Utils.personShort('p2'));
    const pct1 = Math.round(s.w1 * 100);
    let verdict;
    if (s.paid.p1 + s.paid.p2 === 0) {
      verdict = `Marque <b>“Pago por”</b> nas despesas do casal para calcular o acerto de contas.`;
    } else if (Math.abs(s.diff) < 0.5) {
      verdict = `${Utils.icon('check-circle')} Contas equilibradas — ninguém deve nada.`;
    } else {
      const [debtor, creditor] = s.diff > 0 ? [n2, n1] : [n1, n2];
      verdict = `<b>${debtor}</b> deve <b class="split-amount">${Utils.money(Math.abs(s.diff))}</b> para <b>${creditor}</b>`;
    }
    const seg = (k, l) => `<button class="${s.mode === k ? 'active' : ''}" onclick="App.Split.setMode('${k}')">${l}</button>`;
    return `<div class="split-card card">
      <div class="split-head">
        <h3>${Utils.icon('scale')}Divisão do mês</h3>
        <div class="seg sm">${seg('proportional', 'Proporcional à renda')}${seg('equal', 'Meio a meio')}</div>
      </div>
      <div class="split-bar"><i style="width:${pct1}%;background:${Utils.personColor('p1')}"></i><i style="width:${100 - pct1}%;background:${Utils.personColor('p2')}"></i></div>
      <div class="split-cols">
        ${['p1', 'p2'].map(p => `<div class="split-col">
          <span class="nav-avatar" style="background:${Utils.personColor(p)}">${Utils.esc(Utils.personLabel(p).charAt(0).toUpperCase())}</span>
          <div><b>${Utils.esc(Utils.personShort(p))} · ${p === 'p1' ? pct1 : 100 - pct1}%</b>
          <small>Parte justa ${Utils.money(s.share[p])} · Pagou ${Utils.money(s.paid[p])}</small></div>
        </div>`).join('')}
      </div>
      <div class="split-verdict"><div>${verdict}</div>${s.unassigned.length && (s.paid.p1 + s.paid.p2) > 0 ? `<small>${s.unassigned.length} despesa(s) sem “Pago por” não entraram no acerto.</small>` : ''}</div>
    </div>`;
  }

  async function setMode(mode) { await DB.updateHousehold({ splitMode: mode }); }

  return { compute, html, setMode };
})();
