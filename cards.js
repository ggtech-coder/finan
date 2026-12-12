// ===== Cartões de crédito e faturas =====
App.Cards = (() => {
  const COLORS = ['#5B4BF5', '#111827', '#8A05BE', '#EC7000', '#0EA5E9', '#10B981', '#E0364C', '#B45309'];
  const esc = Utils.esc;
  let _cards = [];

  function init() {
    DB.on('cards', docs => {
      _cards = docs.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      render();
      App.Transactions && App.Transactions.renderAll();
      App.Dashboard && App.Dashboard.refresh();
      App.Alerts && App.Alerts.refresh();
      App.Calendar && App.Calendar.render();
    });
  }

  const getAll = () => _cards;
  const get = id => _cards.find(c => c.id === id);

  // ---------- Regras de fatura ----------
  const pad = n => String(n).padStart(2, '0');
  const keyOf = (y, m) => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

  // Compras feitas a partir do dia de fechamento vão para a fatura do mês seguinte
  function invoiceFor(card, isoDate) {
    const d = Utils.parseDate(isoDate);
    let m = d.getMonth();
    if (d.getDate() >= Number(card.closingDay)) m++;
    return keyOf(d.getFullYear(), m);
  }
  const shiftInvoice = (key, n) => { const [y, m] = key.split('-').map(Number); return keyOf(y, m - 1 + n); };

  function closingDate(card, key) {
    const [y, m] = key.split('-').map(Number);
    const day = Math.min(Number(card.closingDay), daysIn(y, m - 1));
    return `${y}-${pad(m)}-${pad(day)}`;
  }
  function dueDateFor(card, key) {
    let [y, m] = key.split('-').map(Number);
    m = m - 1;
    if (Number(card.dueDay) <= Number(card.closingDay)) m++;
    const d = new Date(y, m, 1);
    const day = Math.min(Number(card.dueDay), daysIn(d.getFullYear(), d.getMonth()));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(day)}`;
  }

  const items = (cardId, key) => App.Transactions.getAll().filter(t => t.cardId === cardId && (!key || t.invoice === key));
  const sum = arr => arr.reduce((a, b) => a + Number(b.value || 0), 0);

  function invoiceStatus(card, key) {
    const list = items(card.id, key);
    const today = Utils.isoToday();
    if (!list.length) return { key: 'empty', label: 'Sem lançamentos' };
    if (list.every(t => t.status === 'paid')) return { key: 'paid', label: 'Paga' };
    if (today < closingDate(card, key)) return { key: 'open', label: 'Aberta' };
    if (today > dueDateFor(card, key)) return { key: 'overdue', label: 'Atrasada' };
    return { key: 'closed', label: 'Fechada' };
  }

  // ---------- Render ----------
  function render() {
    const el = document.getElementById('cardsList');
    if (!el) return;
    if (!_cards.length) {
      el.innerHTML = `<div class="empty-card">${Utils.empty('card', 'Nenhum cartão cadastrado',
        'Cadastre seus cartões com dia de fechamento e vencimento: as compras vão automaticamente para a fatura certa.',
        `<button class="btn btn-primary" onclick="App.Cards.openModal()">${Utils.icon('plus')}Adicionar cartão</button>`)}</div>`;
      return;
    }
    const key = App.currentMonth || Utils.currentMonthKey();
    el.innerHTML = _cards.map(c => {
      const list = items(c.id, key);
      const total = sum(list);
      const st = invoiceStatus(c, key);
      const used = sum(items(c.id).filter(t => t.status !== 'paid'));
      const limit = Number(c.limit || 0);
      const pct = limit > 0 ? Math.min(100, Math.round(used / limit * 100)) : 0;
      return `<div class="ccard-wrap">
        <div class="ccard" style="--cc:${esc(c.color || COLORS[0])}">
          <div class="ccard-top">
            <div><div class="ccard-name">${esc(c.name)}</div><div class="ccard-owner">${Utils.personLabel(c.owner || 'casal')}</div></div>
            <span class="ccard-status st-${st.key}">${st.label}</span>
          </div>
          <div class="ccard-chip"></div>
          <div class="ccard-label">Fatura de ${Utils.monthLabel(key).split(' ')[0].toLowerCase()}</div>
          <div class="ccard-total">${Utils.money(total)}</div>
          <div class="ccard-dates"><span>Fecha ${Utils.fmtDate(closingDate(c, key)).slice(0, 5)}</span><span>Vence ${Utils.fmtDate(dueDateFor(c, key)).slice(0, 5)}</span></div>
        </div>
        ${limit > 0 ? `<div class="ccard-limit">
          <div class="ccard-limit-head"><span>Limite usado</span><span><b>${Utils.money(used)}</b> de ${Utils.money(limit)}</span></div>
          <div class="goal-progress"><div class="goal-bar ${pct > 90 ? 'bar-bad' : pct > 70 ? 'bar-warn' : ''}" style="width:${pct}%"></div></div>
          <div class="ccard-limit-free">Disponível: ${Utils.money(Math.max(0, limit - used))}</div>
        </div>` : ''}
        <div class="pat-card-actions">
          <button class="btn-sm btn-edit" onclick="App.Cards.openInvoice('${esc(c.id)}')">${Utils.icon('file')}Ver fatura (${list.length})</button>
          ${st.key !== 'paid' && st.key !== 'empty' ? `<button class="btn-sm btn-pay" onclick="App.Cards.payInvoice('${esc(c.id)}')">${Utils.icon('check')}Pagar fatura</button>` : ''}
          <button class="btn-sm btn-edit" onclick="App.Cards.openModal('${esc(c.id)}')" title="Editar" aria-label="Editar">${Utils.icon('pencil')}</button>
          <button class="btn-sm btn-del" onclick="App.Cards.remove('${esc(c.id)}')" title="Excluir" aria-label="Excluir">${Utils.icon('trash')}</button>
        </div>
      </div>`;
    }).join('');
  }

  function openInvoice(id) {
    const c = get(id); if (!c) return;
    const key = App.currentMonth || Utils.currentMonthKey();
    const list = items(id, key).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const rows = list.length ? list.map(t => {
      const meta = Utils.catMeta(t.category);
      return `<div class="inv-row">
        <span class="tx-cat-ico sm" style="--c:${meta.color}">${Utils.icon(meta.icon)}</span>
        <div class="inv-desc"><b>${esc(t.description)}</b><small>${Utils.fmtDate(t.date)} · ${Utils.personLabel(t.person)}${t.installment ? ' · ' + esc(t.installment) : ''}</small></div>
        <span class="inv-val">${Utils.money(t.value)}</span>
      </div>`;
    }).join('') : Utils.empty('inbox', 'Fatura vazia', 'Nenhuma compra neste mês.');
    App.UI.openModal(`Fatura ${c.name} · ${Utils.monthLabel(key)}`, `
      <div class="modal-info">Total da fatura<span class="big">${Utils.money(sum(list))}</span>
        Vencimento: <strong>${Utils.fmtDate(dueDateFor(c, key))}</strong></div>
      <div class="inv-list">${rows}</div>
      <div class="form-actions"><button class="btn btn-secondary" onclick="App.UI.closeModal()">Fechar</button></div>`);
  }

  async function payInvoice(id) {
    const c = get(id); if (!c) return;
    const key = App.currentMonth || Utils.currentMonthKey();
    const list = items(id, key).filter(t => t.status !== 'paid');
    if (!list.length) return;
    if (!confirm(`Marcar a fatura ${c.name} (${Utils.money(sum(list))}) como paga?`)) return;
    const ops = list.map(t => ({ type: 'update', ref: DB.col('transactions').doc(t.id), data: { status: 'paid' } }));
    // Compras recorrentes no cartão (ex.: assinaturas) geram o lançamento da próxima fatura
    list.filter(t => t.recurrent === 'monthly').forEach(t => {
      const nextInv = shiftInvoice(t.invoice, 1);
      const { id: _id, status, ...rest } = t;
      ops.push({ type: 'set', ref: DB.col('transactions').doc(), data: {
        ...rest, date: Utils.addMonths(t.date, 1), invoice: nextInv, dueDate: dueDateFor(c, nextInv),
        status: 'pending', createdAt: new Date().toISOString() } });
    });
    await DB.batchWrite(ops);
    App.UI.toast('Fatura paga!');
  }

  function openModal(id) {
    const c = id ? get(id) : null;
    const color = (c && c.color) || COLORS[_cards.length % COLORS.length];
    const opt = (v, l) => `<option value="${v}" ${(c ? c.owner || 'casal' : 'casal') === v ? 'selected' : ''}>${esc(l)}</option>`;
    App.UI.openModal(c ? 'Editar cartão' : 'Novo cartão', `
      <div class="form-row">
        <div class="form-group"><label>Nome do cartão *</label>
          <input type="text" id="cName" class="form-control" placeholder="Ex: Nubank" value="${esc(c ? c.name : '')}" /></div>
        <div class="form-group"><label>Titular</label>
          <select id="cOwner" class="form-control">${opt('casal', 'Casal')}${opt('p1', Utils.personLabel('p1'))}${opt('p2', Utils.personLabel('p2'))}</select></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Dia de fechamento *</label>
          <input type="number" id="cClosing" class="form-control" min="1" max="31" value="${esc(c ? c.closingDay : '')}" placeholder="Ex: 3" /></div>
        <div class="form-group"><label>Dia de vencimento *</label>
          <input type="number" id="cDue" class="form-control" min="1" max="31" value="${esc(c ? c.dueDay : '')}" placeholder="Ex: 10" /></div>
      </div>
      <div class="form-group"><label>Limite (R$)</label>
        <input type="number" id="cLimit" class="form-control" step="0.01" min="0" inputmode="decimal" value="${esc(c ? c.limit || '' : '')}" placeholder="Opcional" /></div>
      <div class="form-group"><label>Cor</label>
        <div class="swatches" id="cColors">${COLORS.map(k => `<button type="button" class="swatch ${k === color ? 'active' : ''}" style="background:${k}" data-color="${k}" onclick="App.UI.pickSwatch(this)" aria-label="Cor ${k}"></button>`).join('')}</div></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Cards.save(${c ? `'${esc(c.id)}'` : ''})">${Utils.icon('check')}Salvar</button>
      </div>`);
  }

  async function save(id) {
    const data = {
      name: document.getElementById('cName').value.trim(),
      owner: document.getElementById('cOwner').value,
      closingDay: parseInt(document.getElementById('cClosing').value, 10),
      dueDay: parseInt(document.getElementById('cDue').value, 10),
      limit: parseFloat(document.getElementById('cLimit').value || 0),
      color: document.querySelector('#cColors .swatch.active')?.dataset.color || COLORS[0]
    };
    const okDay = d => d >= 1 && d <= 31;
    if (!data.name || !okDay(data.closingDay) || !okDay(data.dueDay)) { App.UI.toast('Preencha nome, fechamento e vencimento (1 a 31).', 'error'); return; }
    if (id) await DB.update('cards', id, data); else await DB.add('cards', data);
    App.UI.closeModal();
    App.UI.toast(id ? 'Cartão atualizado!' : 'Cartão adicionado!');
  }

  async function remove(id) {
    const n = items(id).length;
    if (!confirm(n ? `Este cartão tem ${n} lançamento(s). Eles serão mantidos, mas sem vínculo com o cartão. Remover?` : 'Remover este cartão?')) return;
    await DB.remove('cards', id);
    App.UI.toast('Cartão removido.', 'info');
  }

  return { init, getAll, get, render, invoiceFor, shiftInvoice, dueDateFor, closingDate, openInvoice, payInvoice, openModal, save, remove };
})();
