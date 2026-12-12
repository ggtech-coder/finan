App.Transactions = (() => {
  const INCOME_TYPES = [
    { value: 'salario', label: 'Salário' },
    { value: 'pix', label: 'PIX Recebido' },
    { value: 'freelance', label: 'Freelance' },
    { value: 'comissao', label: 'Comissão' },
    { value: 'avulsa', label: 'Receita Avulsa' },
    { value: 'outros', label: 'Outras Receitas' }
  ];
  const CATEGORIES = [
    { value: 'alimentacao', label: 'Alimentação' },
    { value: 'moradia', label: 'Moradia' },
    { value: 'transporte', label: 'Transporte' },
    { value: 'saude', label: 'Saúde' },
    { value: 'educacao', label: 'Educação' },
    { value: 'lazer', label: 'Lazer' },
    { value: 'vestuario', label: 'Vestuário' },
    { value: 'assinatura', label: 'Assinatura' },
    { value: 'investimento', label: 'Investimento' },
    { value: 'outros', label: 'Outros' }
  ];
  const PERSONS = Utils.PERSONS;

  let _all = [];
  const _filters = {};   // { person: { q, status } }
  const esc = Utils.esc;

  function init() {
    DB.on('transactions', docs => {
      _all = docs.map(tx => ({ ...tx, status: Utils.checkOverdue(tx) }));
      renderAll();
      App.Dashboard && App.Dashboard.refresh();
      App.Alerts && App.Alerts.refresh();
      App.Calendar && App.Calendar.render();
      App.Insights && App.Insights.load();
      App.Cards && App.Cards.render();
      App.Budget && App.Budget.render();
    });
  }

  function getAll() { return _all; }
  function renderAll() { PERSONS.forEach(p => renderPerson(p)); }

  function monthTx(person) {
    const month = App.currentMonth || Utils.currentMonthKey();
    return _all.filter(t => t.person === person && Utils.txMonth(t) === month);
  }

  function renderPerson(person) {
    const el = document.getElementById('transactions-' + person);
    if (!el) return;
    const f = _filters[person] = _filters[person] || { q: '', status: 'all' };
    const txs = monthTx(person);
    const sum = arr => arr.reduce((a,b)=>a+Number(b.value||0),0);
    const inc = sum(txs.filter(t => t.type === 'income'));
    const exp = sum(txs.filter(t => t.type === 'expense'));
    const count = s => txs.filter(t => s === 'all' ? true : t.type === 'expense' && t.status === s).length;
    const splitHtml = person === 'casal' && App.Split ? App.Split.html(App.currentMonth || Utils.currentMonthKey()) : '';

    if (!txs.length) {
      el.innerHTML = `<div class="card">${Utils.empty('inbox', 'Nenhuma movimentação neste mês',
        'Comece registrando uma entrada ou despesa.',
        `<button class="btn btn-primary" onclick="App.Transactions.openModal('expense','${person}')">${Utils.icon('plus')}Adicionar despesa</button>`)}</div>`;
      return;
    }

    const segBtn = (key, label) => `<button class="${f.status===key?'active':''}" onclick="App.Transactions.setFilter('${person}','status','${key}')">${label}<span class="cnt">${count(key)}</span></button>`;

    el.innerHTML = `${splitHtml}
      <div class="tx-summary-row">
        <div class="tx-sum-card tx-sum-income">
          <span class="tx-sum-ico">${Utils.icon('in')}</span>
          <div><div class="tx-sum-label">Entradas</div><div class="tx-sum-val">${Utils.money(inc)}</div></div>
        </div>
        <div class="tx-sum-card tx-sum-expense">
          <span class="tx-sum-ico">${Utils.icon('out')}</span>
          <div><div class="tx-sum-label">Saídas</div><div class="tx-sum-val">${Utils.money(exp)}</div></div>
        </div>
        <div class="tx-sum-card tx-sum-balance">
          <span class="tx-sum-ico">${Utils.icon('wallet')}</span>
          <div><div class="tx-sum-label">Saldo do mês</div><div class="tx-sum-val">${Utils.money(inc - exp)}</div></div>
        </div>
      </div>
      <div class="tx-toolbar">
        <label class="tx-search">${Utils.icon('search')}
          <input type="search" placeholder="Buscar lançamento..." value="${esc(f.q)}"
            oninput="App.Transactions.setFilter('${person}','q',this.value)" />
        </label>
        <div class="seg">
          ${segBtn('all','Todos')}${segBtn('pending','Pendentes')}${segBtn('overdue','Atrasados')}${segBtn('paid','Pagos')}
        </div>
      </div>
      <div id="txg-${person}"></div>`;
    renderGroups(person);
  }

  function renderGroups(person) {
    const box = document.getElementById('txg-' + person);
    if (!box) return;
    const f = _filters[person];
    const q = (f.q || '').trim().toLowerCase();
    let txs = monthTx(person);
    if (f.status !== 'all') txs = txs.filter(t => t.type === 'expense' && t.status === f.status);
    if (q) txs = txs.filter(t => [t.description, t.obs, Utils.catLabel(t.category)].join(' ').toLowerCase().includes(q));

    const byDate = (a, b) => (a.dueDate || a.date || '').localeCompare(b.dueDate || b.date || '');
    const income  = txs.filter(t => t.type === 'income').sort(byDate);
    const expense = txs.filter(t => t.type === 'expense').sort(byDate);
    const sum = arr => arr.reduce((a,b)=>a+Number(b.value||0),0);

    if (!income.length && !expense.length) {
      box.innerHTML = `<div class="card">${Utils.empty('search', 'Nada encontrado', 'Ajuste a busca ou o filtro.')}</div>`;
      return;
    }
    box.innerHTML = `
      ${income.length ? `<div class="tx-group"><div class="tx-section-title"><span>Entradas</span><span>${Utils.money(sum(income))}</span></div>
        <div class="tx-list">${income.map(txCard).join('')}</div></div>` : ''}
      ${expense.length ? `<div class="tx-group"><div class="tx-section-title"><span>Despesas</span><span>${Utils.money(sum(expense))}</span></div>
        <div class="tx-list">${expense.map(txCard).join('')}</div></div>` : ''}`;
  }

  function setFilter(person, key, value) {
    _filters[person] = _filters[person] || { q: '', status: 'all' };
    _filters[person][key] = value;
    if (key === 'status') renderPerson(person);   // atualiza o botão ativo
    else renderGroups(person);                    // mantém o foco no campo de busca
  }

  function txCard(tx) {
    const statusClass = { paid: 'status-paid', pending: 'status-pending', overdue: 'status-overdue' }[tx.status] || '';
    const statusLabel = { paid: tx.type === 'income' ? 'Recebido' : 'Pago', pending: 'Pendente', overdue: 'Atrasado' }[tx.status] || '';
    const catLabel = tx.type === 'income' ? (INCOME_TYPES.find(x=>x.value===tx.category)?.label || tx.category || '') : Utils.catLabel(tx.category);
    const meta = Utils.catMeta(tx.category);
    const card = tx.cardId && App.Cards ? App.Cards.get(tx.cardId) : null;
    const cardName = card ? card.name : tx.cardName;
    const payable = tx.type === 'expense' && tx.status !== 'paid' && !(tx.cardId && card); // itens de cartão são pagos pela fatura
    return `
      <div class="tx-card ${tx.status === 'overdue' ? 'tx-overdue' : ''} ${tx.status === 'paid' ? 'tx-paid' : ''}" data-id="${esc(tx.id)}">
        <span class="tx-cat-ico" style="--c:${meta.color}">${Utils.icon(meta.icon)}</span>
        <div class="tx-card-left">
          <div class="tx-desc">${esc(tx.description || tx.desc || 'Sem descrição')}</div>
          <div class="tx-meta">
            ${catLabel ? `<span class="tx-tag">${esc(catLabel)}</span>` : ''}
            ${tx.dueDate ? `<span class="tx-tag">${Utils.icon('calendar')}${Utils.fmtDate(tx.dueDate)}</span>` : (tx.date ? `<span class="tx-tag">${Utils.icon('calendar')}${Utils.fmtDate(tx.date)}</span>` : '')}
            ${tx.cardId ? `<span class="tx-tag tag-card">${Utils.icon('card')}${esc(cardName || 'Cartão')}${tx.invoice ? ' · fatura ' + tx.invoice.slice(5) + '/' + tx.invoice.slice(2, 4) : ''}</span>` : ''}
            ${tx.paidBy ? `<span class="tx-tag">${Utils.icon('user')}Pago por ${esc(Utils.personShort(tx.paidBy))}</span>` : ''}
            ${tx.installment ? `<span class="tx-tag">${Utils.icon('layers')}${esc(tx.installment)}</span>` : ''}
            ${tx.recurrent ? `<span class="tx-tag">${Utils.icon('repeat')}Mensal</span>` : ''}
            ${tx.obs ? `<span class="tx-tag" title="${esc(tx.obs)}">${Utils.icon('note')}${esc(tx.obs)}</span>` : ''}
          </div>
        </div>
        <div class="tx-card-right">
          <div class="tx-value ${tx.type === 'income' ? 'tx-val-income' : 'tx-val-expense'}">
            ${tx.type === 'income' ? '+ ' : '− '}${Utils.money(tx.value)}
          </div>
          <span class="status-badge ${statusClass}">${statusLabel}</span>
          <div class="tx-actions">
            ${payable ? `<button class="btn-sm btn-pay" onclick="App.Transactions.pay('${esc(tx.id)}')" title="Marcar como pago">${Utils.icon('check')}Pagar</button>` : ''}
            <button class="btn-sm btn-edit" onclick="App.Transactions.openEdit('${esc(tx.id)}')" title="Editar" aria-label="Editar">${Utils.icon('pencil')}</button>
            <button class="btn-sm btn-del" onclick="App.Transactions.remove('${esc(tx.id)}')" title="Excluir" aria-label="Excluir">${Utils.icon('trash')}</button>
          </div>
        </div>
      </div>`;
  }

  // Lançamento rápido: escolhe tipo + pessoa
  function quickAdd() {
    const btn = (type, p) => `<button class="quick-btn ${type==='income'?'q-in':'q-out'}" onclick="App.Transactions.openModal('${type}','${p}')">
      <span class="q-ico">${Utils.icon(type==='income'?'in':'out')}</span>${Utils.personLabel(p)}</button>`;
    App.UI.openModal('Novo lançamento', `
      <div class="quick-grid">
        <div><div class="quick-col-title">Despesa</div>${PERSONS.map(p => btn('expense', p)).join('')}</div>
        <div><div class="quick-col-title">Entrada</div>${PERSONS.map(p => btn('income', p)).join('')}</div>
      </div>`);
  }

  function openModal(type, person) {
    const isIncome = type === 'income';
    const title = (isIncome ? 'Nova entrada' : 'Nova despesa') + ' · ' + Utils.personLabel(person);
    const catOptions = isIncome
      ? INCOME_TYPES.map(c => `<option value="${c.value}">${c.label}</option>`).join('')
      : CATEGORIES.map(c => `<option value="${c.value}">${c.label}</option>`).join('');

    const html = `
      <div class="form-group">
        <label>Descrição *</label>
        <input type="text" id="fDesc" placeholder="${isIncome ? 'Ex: Salário' : 'Ex: Supermercado'}" class="form-control" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Valor (R$) *</label>
          <input type="number" id="fValue" placeholder="0,00" step="0.01" min="0" inputmode="decimal" class="form-control" />
        </div>
        <div class="form-group">
          <label>${isIncome ? 'Tipo de receita' : 'Categoria'}</label>
          <select id="fCategory" class="form-control">${catOptions}</select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Data</label>
          <input type="date" id="fDate" value="${Utils.isoToday()}" class="form-control" onchange="App.Transactions._payHint()" />
        </div>
        ${!isIncome ? `<div class="form-group" id="fDueGroup">
          <label>Vencimento</label>
          <input type="date" id="fDueDate" class="form-control" />
        </div>` : ''}
      </div>
      ${!isIncome ? `
      <div class="form-row">
        <div class="form-group">
          <label>Forma de pagamento</label>
          <select id="fPay" class="form-control" onchange="App.Transactions._payHint()">
            <option value="">Dinheiro / Pix / Débito / Boleto</option>
            ${(App.Cards ? App.Cards.getAll() : []).map(c => `<option value="${esc(c.id)}">Cartão ${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        ${person === 'casal' ? `<div class="form-group">
          <label>Pago por</label>
          <select id="fPaidBy" class="form-control">
            <option value="">Não informar</option>
            <option value="p1">${esc(Utils.personLabel('p1'))}</option>
            <option value="p2">${esc(Utils.personLabel('p2'))}</option>
          </select>
        </div>` : ''}
      </div>
      <p class="form-hint" id="fPayHint" style="display:none"></p>
      <div class="form-row">
        <div class="form-group">
          <label>Parcelamento</label>
          <select id="fInstall" class="form-control">
            <option value="1">À vista</option>
            ${[2,3,4,5,6,7,8,9,10,11,12].map(n=>`<option value="${n}">${n}x</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Recorrência</label>
          <select id="fRecurrent" class="form-control">
            <option value="">Não recorrente</option>
            <option value="monthly">Mensal</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Observações</label>
        <input type="text" id="fObs" class="form-control" placeholder="Opcional" />
      </div>` : ''}
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Transactions.save('${type}','${person}')">${Utils.icon('check')}Salvar</button>
      </div>`;
    App.UI.openModal(title, html);
  }

  async function save(type, person) {
    const desc = document.getElementById('fDesc')?.value?.trim();
    const value = parseFloat(document.getElementById('fValue')?.value || 0);
    const category = document.getElementById('fCategory')?.value;
    const date = document.getElementById('fDate')?.value || Utils.isoToday();
    const dueDate = document.getElementById('fDueDate')?.value || null;
    const obs = document.getElementById('fObs')?.value?.trim() || '';
    const installments = parseInt(document.getElementById('fInstall')?.value || 1);
    const recurrent = document.getElementById('fRecurrent')?.value || '';
    const cardId = document.getElementById('fPay')?.value || '';
    const paidBy = document.getElementById('fPaidBy')?.value || null;
    const card = cardId && App.Cards ? App.Cards.get(cardId) : null;

    if (!desc || !value) { App.UI.toast('Preencha descrição e valor.', 'error'); return; }

    App.UI.closeModal();

    // Compra no cartão: cada parcela vai para a fatura correspondente
    if (type === 'expense' && card) {
      const first = App.Cards.invoiceFor(card, date);
      const ops = [];
      for (let i = 1; i <= installments; i++) {
        const invoice = App.Cards.shiftInvoice(first, i - 1);
        ops.push({ type: 'set', ref: DB.col('transactions').doc(), data: {
          type, person, description: desc, value, category, date,
          invoice, dueDate: App.Cards.dueDateFor(card, invoice),
          cardId: card.id, cardName: card.name, paidBy,
          installment: installments > 1 ? `${i}/${installments}` : null,
          recurrent: installments > 1 ? null : (recurrent || null),
          status: 'pending', obs, createdAt: new Date().toISOString() } });
      }
      await DB.batchWrite(ops);
      App.UI.toast(installments > 1 ? `${installments} parcelas lançadas no ${card.name}!` : `Compra lançada na fatura ${first.slice(5)}/${first.slice(0, 4)} do ${card.name}!`);
      return;
    }

    if (type === 'expense' && installments > 1) {
      for (let i = 1; i <= installments; i++) {
        const due = dueDate ? Utils.addMonths(dueDate, i - 1) : Utils.addMonths(date, i - 1);
        await DB.add('transactions', {
          type, person, description: desc, value, category,
          date: Utils.addMonths(date, i - 1), dueDate: due,
          installment: `${i}/${installments}`, status: 'pending', obs, paidBy
        });
      }
      App.UI.toast(`${installments} parcelas criadas!`);
    } else {
      await DB.add('transactions', {
        type, person, description: desc, value, category,
        date, dueDate: type === 'expense' ? (dueDate || date) : null,
        status: type === 'expense' ? 'pending' : 'paid',
        recurrent: recurrent || null, obs, paidBy
      });
      App.UI.toast('Lançamento salvo!');
    }
  }

  // Mostra em qual fatura a compra vai cair
  function _payHint() {
    const cardId = document.getElementById('fPay')?.value;
    const hint = document.getElementById('fPayHint');
    const dueGroup = document.getElementById('fDueGroup');
    const card = cardId && App.Cards ? App.Cards.get(cardId) : null;
    if (dueGroup) dueGroup.style.display = card ? 'none' : '';
    if (!hint) return;
    if (!card) { hint.style.display = 'none'; return; }
    const date = document.getElementById('fDate')?.value || Utils.isoToday();
    const inv = App.Cards.invoiceFor(card, date);
    hint.style.display = 'block';
    hint.innerHTML = `${Utils.icon('card')} Vai para a fatura de <b>${Utils.monthLabel(inv).toLowerCase()}</b>, com vencimento em <b>${Utils.fmtDate(App.Cards.dueDateFor(card, inv))}</b>.`;
  }

  async function pay(id) {
    const tx = _all.find(t => t.id === id);
    if (!tx) return;
    await DB.update('transactions', id, { status: 'paid' });

    if (tx.recurrent === 'monthly' && tx.dueDate) {
      const nextDue = Utils.addMonths(tx.dueDate, 1);
      const nextDate = Utils.addMonths(tx.date || tx.dueDate, 1);
      await DB.add('transactions', {
        type: tx.type, person: tx.person, description: tx.description,
        value: tx.value, category: tx.category, date: nextDate,
        dueDate: nextDue, status: 'pending', recurrent: 'monthly', obs: tx.obs || '', paidBy: tx.paidBy || null
      });
      App.UI.toast('Pago! Próxima recorrência gerada.');
    } else {
      App.UI.toast('Marcado como pago!');
    }
  }

  function openEdit(id) {
    const tx = _all.find(t => t.id === id);
    if (!tx) return;
    const isIncome = tx.type === 'income';
    const catOptions = isIncome
      ? INCOME_TYPES.map(c => `<option value="${c.value}" ${tx.category===c.value?'selected':''}>${c.label}</option>`).join('')
      : CATEGORIES.map(c => `<option value="${c.value}" ${tx.category===c.value?'selected':''}>${c.label}</option>`).join('');

    const html = `
      <div class="form-group"><label>Descrição</label>
        <input type="text" id="eDesc" value="${esc(tx.description||tx.desc||'')}" class="form-control" /></div>
      <div class="form-row">
        <div class="form-group"><label>Valor (R$)</label>
          <input type="number" id="eValue" value="${esc(tx.value||0)}" step="0.01" inputmode="decimal" class="form-control" /></div>
        <div class="form-group"><label>Categoria</label>
          <select id="eCategory" class="form-control">${catOptions}</select></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Data</label>
          <input type="date" id="eDate" value="${esc((tx.date||'').slice(0,10))}" class="form-control" /></div>
        ${!isIncome && !tx.cardId ? `<div class="form-group"><label>Vencimento</label>
          <input type="date" id="eDueDate" value="${esc((tx.dueDate||'').slice(0,10))}" class="form-control" /></div>` : ''}
      </div>
      ${tx.cardId ? `<p class="form-hint">${Utils.icon('card')} Compra no cartão ${esc(tx.cardName || '')} — fatura de ${Utils.monthLabel(tx.invoice).toLowerCase()}.</p>` : ''}
      ${!isIncome && tx.person === 'casal' ? `<div class="form-group"><label>Pago por</label>
        <select id="ePaidBy" class="form-control">
          <option value="">Não informar</option>
          <option value="p1" ${tx.paidBy === 'p1' ? 'selected' : ''}>${esc(Utils.personLabel('p1'))}</option>
          <option value="p2" ${tx.paidBy === 'p2' ? 'selected' : ''}>${esc(Utils.personLabel('p2'))}</option>
        </select></div>` : ''}
      <div class="form-group"><label>Observações</label>
        <input type="text" id="eObs" value="${esc(tx.obs||'')}" class="form-control" /></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Transactions._saveEdit('${esc(id)}','${tx.type}')">${Utils.icon('check')}Salvar</button>
      </div>`;
    App.UI.openModal('Editar lançamento', html);
  }

  async function _saveEdit(id, type) {
    const isIncome = type === 'income';
    const data = {
      description: document.getElementById('eDesc')?.value?.trim(),
      value: parseFloat(document.getElementById('eValue')?.value || 0),
      category: document.getElementById('eCategory')?.value,
      date: document.getElementById('eDate')?.value,
      obs: document.getElementById('eObs')?.value?.trim() || ''
    };
    const due = document.getElementById('eDueDate');
    if (!isIncome && due) data.dueDate = due.value || null;
    const pb = document.getElementById('ePaidBy');
    if (pb) data.paidBy = pb.value || null;
    await DB.update('transactions', id, data);
    App.UI.closeModal();
    App.UI.toast('Lançamento atualizado!');
  }

  async function remove(id) {
    if (!confirm('Remover este lançamento?')) return;
    await DB.remove('transactions', id);
    App.UI.toast('Lançamento removido.', 'info');
  }

  return { CATEGORIES, INCOME_TYPES, init, getAll, renderAll, renderPerson, setFilter, quickAdd, openModal, save, _payHint, pay, openEdit, _saveEdit, remove };
})();
