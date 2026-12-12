App.Goals = (() => {
  let _goals = [];
  const esc = Utils.esc;

  function init() {
    DB.on('goals', docs => {
      _goals = docs;
      render();
      App.Dashboard && App.Dashboard.refresh();
    });
  }

  function render() {
    const el = document.getElementById('goalsList');
    if (!el) return;
    if (!_goals.length) {
      el.innerHTML = `<div class="empty-card">${Utils.empty('target', 'Nenhuma meta cadastrada',
        'Defina objetivos como viagem, casa própria ou reserva e acompanhe o progresso.',
        `<button class="btn btn-primary" onclick="App.Goals.openModal()">${Utils.icon('plus')}Criar primeira meta</button>`)}</div>`;
      return;
    }
    el.innerHTML = _goals.map(goalCard).join('');
  }

  function goalCard(g) {
    const pct = Math.min(100, Math.round((Number(g.current||0) / Number(g.target||1)) * 100));
    const done = pct >= 100;
    return `<div class="goal-card ${done?'goal-done':''}">
      <div class="goal-header">
        <span class="goal-ico">${Utils.icon(done ? 'check-circle' : 'target')}</span>
        <div class="goal-name">${esc(g.name)}<small>${done ? 'Meta concluída' : 'Em andamento'}</small></div>
        <div class="goal-pct">${pct}%</div>
      </div>
      <div class="goal-progress"><div class="goal-bar" style="width:${pct}%"></div></div>
      <div class="goal-values">
        <span><b>${Utils.money(g.current||0)}</b> de ${Utils.money(g.target)}</span>
        <span class="goal-remaining">${done ? 'Concluída' : 'Faltam ' + Utils.money(Number(g.target) - Number(g.current||0))}</span>
      </div>
      <div class="goal-actions">
        <button class="btn-sm btn-pay" onclick="App.Goals.addValue('${esc(g.id)}')">${Utils.icon('plus')}Adicionar valor</button>
        <button class="btn-sm btn-edit" onclick="App.Goals.openEdit('${esc(g.id)}')" title="Editar" aria-label="Editar">${Utils.icon('pencil')}</button>
        <button class="btn-sm btn-del" onclick="App.Goals.remove('${esc(g.id)}')" title="Excluir" aria-label="Excluir">${Utils.icon('trash')}</button>
      </div>
    </div>`;
  }

  function openModal() {
    const html = `
      <div class="form-group"><label>Nome da meta *</label>
        <input type="text" id="gName" class="form-control" placeholder="Ex: Viagem para a Europa" /></div>
      <div class="form-row">
        <div class="form-group"><label>Valor objetivo (R$) *</label>
          <input type="number" id="gTarget" class="form-control" step="0.01" min="0" inputmode="decimal" /></div>
        <div class="form-group"><label>Valor atual (R$)</label>
          <input type="number" id="gCurrent" class="form-control" step="0.01" min="0" value="0" inputmode="decimal" /></div>
      </div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Goals.save()">${Utils.icon('check')}Criar meta</button>
      </div>`;
    App.UI.openModal('Nova meta', html);
  }

  async function save() {
    const name = document.getElementById('gName')?.value?.trim();
    const target = parseFloat(document.getElementById('gTarget')?.value || 0);
    const current = parseFloat(document.getElementById('gCurrent')?.value || 0);
    if (!name || !target) { App.UI.toast('Preencha nome e valor.', 'error'); return; }
    await DB.add('goals', { name, target, current });
    App.UI.closeModal();
    App.UI.toast('Meta criada!');
  }

  function addValue(id) {
    const g = _goals.find(x=>x.id===id);
    if (!g) return;
    const html = `
      <div class="modal-info">Meta: <strong>${esc(g.name)}</strong>
        <span class="big">${Utils.money(g.current||0)} <small style="font-size:13px;color:var(--text-3);font-weight:500">de ${Utils.money(g.target)}</small></span></div>
      <div class="form-group"><label>Valor a adicionar (R$)</label>
        <input type="number" id="gAdd" class="form-control" step="0.01" min="0" inputmode="decimal" /></div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Goals._doAdd('${esc(id)}')">${Utils.icon('check')}Confirmar</button>
      </div>`;
    App.UI.openModal('Adicionar valor', html);
  }

  async function _doAdd(id) {
    const g = _goals.find(x=>x.id===id);
    if (!g) return;
    const add = parseFloat(document.getElementById('gAdd')?.value || 0);
    if (!add) { App.UI.toast('Valor inválido.', 'error'); return; }
    await DB.update('goals', id, { current: Number(g.current||0) + add });
    App.UI.closeModal();
    App.UI.toast('Valor adicionado à meta!');
  }

  function openEdit(id) {
    const g = _goals.find(x=>x.id===id);
    if (!g) return;
    const html = `
      <div class="form-group"><label>Nome</label>
        <input type="text" id="geName" class="form-control" value="${esc(g.name)}" /></div>
      <div class="form-row">
        <div class="form-group"><label>Valor objetivo (R$)</label>
          <input type="number" id="geTarget" class="form-control" value="${esc(g.target)}" step="0.01" inputmode="decimal" /></div>
        <div class="form-group"><label>Valor atual (R$)</label>
          <input type="number" id="geCurrent" class="form-control" value="${esc(g.current||0)}" step="0.01" inputmode="decimal" /></div>
      </div>
      <div class="form-actions">
        <button class="btn btn-secondary" onclick="App.UI.closeModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="App.Goals._saveEdit('${esc(id)}')">${Utils.icon('check')}Salvar</button>
      </div>`;
    App.UI.openModal('Editar meta', html);
  }

  async function _saveEdit(id) {
    const data = {
      name: document.getElementById('geName')?.value?.trim(),
      target: parseFloat(document.getElementById('geTarget')?.value || 0),
      current: parseFloat(document.getElementById('geCurrent')?.value || 0)
    };
    await DB.update('goals', id, data);
    App.UI.closeModal();
    App.UI.toast('Meta atualizada!');
  }

  async function remove(id) {
    if (!confirm('Remover esta meta?')) return;
    await DB.remove('goals', id);
    App.UI.toast('Meta removida.', 'info');
  }

  return { init, render, openModal, save, addValue, _doAdd, openEdit, _saveEdit, remove };
})();
