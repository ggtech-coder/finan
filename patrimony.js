App.Patrimony = (() => {
  const TYPES = [
    { value: 'emergencia',     label: 'Reserva de Emergência', icon: 'shield',    color: '#10B981' },
    { value: 'conta_corrente', label: 'Conta Corrente',        icon: 'wallet',    color: '#6366F1' },
    { value: 'poupanca',       label: 'Poupança',              icon: 'piggy',     color: '#EC4899' },
    { value: 'investimento',   label: 'Investimento',          icon: 'trend',     color: '#8B5CF6' },
    { value: 'fgts',           label: 'FGTS',                  icon: 'building',  color: '#0EA5E9' },
    { value: 'veiculo',        label: 'Veículo',               icon: 'car',       color: '#F59E0B' },
    { value: 'imovel',         label: 'Imóvel',                icon: 'home',      color: '#14B8A6' },
    { value: 'outros',         label: 'Outros Bens',           icon: 'box',       color: '#64748B' }
  ];
  const typeOf = v => TYPES.find(t => t.value === v) || { label: v || 'Outros', icon: 'box', color: '#64748B' };
  const esc = Utils.esc;
  let _items = [];

  function init() {
    DB.on('patrimony', docs => {
      _items = docs;
      renderSummary();
      renderList();
      App.Dashboard && App.Dashboard.refresh();
    });
  }

  function renderSummary() {
    const el = document.getElementById('patrimonySummary');
    if (!el) return;
    if (!_items.length) { el.innerHTML = ''; return; }
    const total = _items.reduce((a,b)=>a+Number(b.value||0), 0);
    const byType = {};
    TYPES.forEach(t => byType[t.value] = 0);
    _items.forEach(i => { if (byType[i.type] !== undefined) byType[i.type] += Number(i.value||0); });
    const parts = TYPES.filter(t => byType[t.value] > 0);
    el.innerHTML = `<div class="pat-summary">
      <div class="pat-total"><span>Patrimônio total</span><strong>${Utils.money(total)}</strong></div>
      <div>
        <div class="pat-stack">${parts.map(t => `<i style="width:${total ? (byType[t.value]/total*100) : 0}%;background:${t.color}" title="${t.label}"></i>`).join('')}</div>
        <div class="pat-breakdown">
          ${parts.map(t => `<div class="pat-item"><i class="dot" style="background:${t.color}"></i>${t.label} <b>${Utils.money(byType[t.value])}</b></div>`).join('')}
        </div>
      </div>
    </div>`;
  }

  function renderList() {
    const el = document.getElementById('patrimonyList');
    if (!el) return;
    if (!_items.length) {
      el.innerHTML = `<div class="empty-card">${Utils.empty('landmark', 'Nenhum bem cadastrado',
        'Registre contas, reservas, investimentos, veículos e imóveis para acompanhar a evolução do patrimônio.',
        `<button class="btn btn-primary" onclick="App.Patrimony.openModal()">${Utils.icon('plus')}Adicionar bem</button>`)}</div>`;
      return;
    }
    el.innerHTML = _items.map(item => {
      const t = typeOf(item.type);
      return `<div class="pat-card">
        <div class="pat-card-head">
          <span class="tx-cat-ico" style="--c:${t.color}">${Utils.icon(t.icon)}</span>
          <div><div class="pat-card-name">${esc(item.name)}</div><div class="pat-card-type">${t.label}</div></div>
        </div>
        <div class="pat-card-value">${Utils.money(item.value)}</div>
        ${item.obs ? `<div class="pat-card-obs">${esc(item.obs)}</div>` : ''}
        <div class="pat-card-actions">
          <button class="btn-sm btn-pay" onclick="App.Patrimony.openAddValue('${esc(item.id)}')">${Utils.icon('repeat')}Movimentar</button>
          <button class="btn-sm btn-edit" onclick="App.Patrimony.openEdit('${esc(item.id)}')" title="Editar" aria-label="Editar">${Utils.icon('pencil')}</button>
          <button class="btn-sm btn-del" onclick="App.Patrimony.remove('${esc(item.id)}')" title="Excluir" aria-label="Excluir">${Utils.icon('trash')}</button>
        </div>
      </div>`;
    }).join('');
  }

  function openModal() {
    const typeOptions = TYPES.map(t=>`<option value="${t.value}">${t.label}</option>`).join('');
    const html = `
      <div class="form-row">
        <div class="form-group"><label>Tipo *</label>
          <select id="pType" class="form-control">${typeOptions}</select></div>
        <div class="form-group"><label>Nome *</label>
          <input type="text" id="pName" class="form-control" placeholder="Ex: Nubank" /></div>
      </div>
      <div class="form-group"><label>Valor atual (R$) *</label>
        <input type="number" id="pValue" class="form-control" step="0.01" min="0" inputmode="decimal" /></div>
      <div class="form-group"><label>Observações</label>
        <input type="text" id="pObs" class="form-control" placeholder="Opcional" /></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Patrimony.save()">${Utils.icon('check')}Salvar</button>
      </div>`;
    App.UI.openModal('Adicionar bem ou reserva', html);
  }

  async function save() {
    const type  = document.getElementById('pType')?.value;
    const name  = document.getElementById('pName')?.value?.trim();
    const value = parseFloat(document.getElementById('pValue')?.value || 0);
    const obs   = document.getElementById('pObs')?.value?.trim() || '';
    if (!name || !value) { App.UI.toast('Preencha nome e valor.', 'error'); return; }
    await DB.add('patrimony', { type, name, value, obs, date: Utils.isoToday() });
    App.UI.closeModal();
    App.UI.toast('Bem adicionado!');
  }

  function openAddValue(id) {
    const item = _items.find(x=>x.id===id);
    if (!item) return;
    const t = typeOf(item.type);
    const html = `
      <div class="modal-info">${t.label} · <strong>${esc(item.name)}</strong>
        <span class="big">${Utils.money(item.value)}</span></div>
      <div class="form-group"><label>Operação</label>
        <select id="pavOp" class="form-control">
          <option value="add">Depositar / adicionar</option>
          <option value="sub">Retirar / subtrair</option>
          <option value="set">Definir novo valor</option>
        </select>
      </div>
      <div class="form-group"><label>Valor (R$) *</label>
        <input type="number" id="pavVal" class="form-control" step="0.01" min="0" placeholder="0,00" inputmode="decimal" /></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Patrimony._doAddValue('${esc(id)}')">${Utils.icon('check')}Confirmar</button>
      </div>`;
    App.UI.openModal('Movimentar valor', html);
  }

  async function _doAddValue(id) {
    const item = _items.find(x=>x.id===id);
    if (!item) return;
    const op  = document.getElementById('pavOp')?.value;
    const val = parseFloat(document.getElementById('pavVal')?.value || 0);
    if (!val && op !== 'set') { App.UI.toast('Informe o valor.', 'error'); return; }
    let newVal;
    if (op === 'add') newVal = Number(item.value||0) + val;
    else if (op === 'sub') newVal = Math.max(0, Number(item.value||0) - val);
    else newVal = val;
    await DB.update('patrimony', id, { value: newVal });
    App.UI.closeModal();
    App.UI.toast('Valor atualizado!');
  }

  function openEdit(id) {
    const item = _items.find(x=>x.id===id);
    if (!item) return;
    const typeOptions = TYPES.map(t=>`<option value="${t.value}" ${t.value===item.type?'selected':''}>${t.label}</option>`).join('');
    const html = `
      <div class="form-row">
        <div class="form-group"><label>Tipo</label>
          <select id="peType" class="form-control">${typeOptions}</select></div>
        <div class="form-group"><label>Nome</label>
          <input type="text" id="peName" class="form-control" value="${esc(item.name)}" /></div>
      </div>
      <div class="form-group"><label>Valor (R$)</label>
        <input type="number" id="peValue" class="form-control" value="${esc(item.value)}" step="0.01" inputmode="decimal" /></div>
      <div class="form-group"><label>Observações</label>
        <input type="text" id="peObs" class="form-control" value="${esc(item.obs||'')}" /></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Patrimony._saveEdit('${esc(id)}')">${Utils.icon('check')}Salvar</button>
      </div>`;
    App.UI.openModal('Editar bem', html);
  }

  async function _saveEdit(id) {
    const data = {
      type:  document.getElementById('peType')?.value,
      name:  document.getElementById('peName')?.value?.trim(),
      value: parseFloat(document.getElementById('peValue')?.value || 0),
      obs:   document.getElementById('peObs')?.value?.trim() || ''
    };
    await DB.update('patrimony', id, data);
    App.UI.closeModal();
    App.UI.toast('Atualizado!');
  }

  async function remove(id) {
    if (!confirm('Remover este bem?')) return;
    await DB.remove('patrimony', id);
    App.UI.toast('Removido.', 'info');
  }

  return { TYPES, init, renderSummary, renderList, openModal, save, openAddValue, _doAddValue, openEdit, _saveEdit, remove };
})();
