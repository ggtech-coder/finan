// ===== Configurações: casal, convite, divisão, notificações, LGPD, admin =====
App.Settings = (() => {
  const esc = Utils.esc;
  const fs = () => firebase.firestore();

  function render() {
    const el = document.getElementById('settingsContent');
    if (!el || !App.household) return;
    const h = App.household;
    const people = h.people || {};
    const members = (h.members || []).length;
    const colors = App.Auth.PERSON_COLORS;
    const swatches = p => colors.map(c => `<button type="button" class="swatch ${((people[p] || {}).color || '') === c ? 'active' : ''}" style="background:${c}" data-color="${c}" onclick="App.UI.pickSwatch(this)" aria-label="Cor"></button>`).join('');

    let notifHtml;
    if (!FCM_VAPID_KEY) {
      notifHtml = `<p class="set-desc">As notificações ainda não foram configuradas pelo administrador do app.</p>`;
    } else if (App.Notify.enabledHere()) {
      notifHtml = `<div class="set-status ok">${Utils.icon('check-circle')}Ativadas neste aparelho</div>
        <button class="btn btn-secondary" onclick="App.Settings.toggleNotify(false)">Desativar neste aparelho</button>`;
    } else {
      notifHtml = `${App.Notify.isIOS() && !App.Notify.isStandalone() ? `<p class="set-desc">No iPhone: toque em <b>Compartilhar → Adicionar à Tela de Início</b>, abra o app por lá e ative aqui.</p>` : ''}
        <button class="btn btn-primary" onclick="App.Settings.toggleNotify(true)">${Utils.icon('bell')}Ativar notificações</button>`;
    }

    el.innerHTML = `
      <div class="settings-grid">
        <section class="card set-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('users')}</span><div><h3>Perfil do casal</h3><p>Nomes e cores usados em todo o app.</p></div></div>
          ${['p1', 'p2'].map((p, i) => `<div class="form-group"><label>Pessoa ${i + 1}</label>
            <input type="text" class="form-control" id="setName_${p}" value="${esc((people[p] || {}).name || '')}" />
            <div class="swatches" id="setColor_${p}">${swatches(p)}</div></div>`).join('')}
          <button class="btn btn-primary" onclick="App.Settings.saveProfile()">${Utils.icon('check')}Salvar perfil</button>
        </section>

        <section class="card set-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('user-plus')}</span><div><h3>Parceiro(a)</h3><p>Compartilhe a conta para os dois lançarem pelo próprio celular.</p></div></div>
          ${members >= 2
            ? `<div class="set-status ok">${Utils.icon('check-circle')}Conta compartilhada entre 2 pessoas</div>`
            : `<p class="set-desc">Gere um convite e envie para seu parceiro(a). Ao entrar com o Google e usar o código, ele(a) passa a ver e editar os mesmos dados.</p>
               <div id="inviteBox"><button class="btn btn-primary" onclick="App.Settings.createInvite()">${Utils.icon('share')}Gerar convite</button></div>`}
        </section>

        <section class="card set-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('scale')}</span><div><h3>Divisão das despesas do casal</h3><p>Usada no acerto de contas da aba Casal.</p></div></div>
          <div class="seg">
            <button class="${h.splitMode !== 'equal' ? 'active' : ''}" onclick="App.Split.setMode('proportional')">Proporcional à renda</button>
            <button class="${h.splitMode === 'equal' ? 'active' : ''}" onclick="App.Split.setMode('equal')">Meio a meio</button>
          </div>
          <p class="set-desc" style="margin-top:12px">${h.splitMode === 'equal'
            ? 'Cada um paga 50% das despesas compartilhadas.'
            : 'Quem ganha mais paga uma parte maior, de acordo com as entradas individuais do mês.'}</p>
        </section>

        <section class="card set-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('bell')}</span><div><h3>Notificações no celular</h3><p>Aviso diário de contas que vencem hoje, amanhã ou estão atrasadas.</p></div></div>
          ${notifHtml}
        </section>

        <section class="card set-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('lock')}</span><div><h3>Privacidade e dados</h3><p>Seus direitos pela LGPD.</p></div></div>
          <div class="set-links">
            <a href="privacidade.html" target="_blank" rel="noopener">${Utils.icon('shield')}Política de privacidade</a>
            <a href="termos.html" target="_blank" rel="noopener">${Utils.icon('file')}Termos de uso</a>
          </div>
          <div class="set-actions">
            <button class="btn btn-secondary" onclick="App.Settings.exportMyData()">${Utils.icon('download')}Baixar meus dados</button>
            <button class="btn btn-danger-ghost" onclick="App.Settings.deleteAccount()">${Utils.icon('trash')}Excluir minha conta</button>
          </div>
        </section>

        ${App.Auth.isAdmin() ? `<section class="card set-card admin-card">
          <div class="set-head"><span class="set-ico">${Utils.icon('database')}</span><div><h3>Administração</h3><p>Visível apenas para a conta administradora.</p></div></div>
          <div class="set-actions">
            <button class="btn btn-secondary" onclick="App.Backup.exportBackup()">${Utils.icon('download')}Exportar backup</button>
            <button class="btn btn-secondary" onclick="App.Backup.pickImport()">${Utils.icon('upload')}Importar backup</button>
            <button class="btn btn-secondary" onclick="App.Settings.migrateLegacy()">${Utils.icon('database')}Migrar dados da versão antiga</button>
          </div>
          <p class="set-desc" style="margin-top:12px">A migração copia os lançamentos, metas e patrimônio da versão sem login para esta conta (Guilherme → Pessoa 1, Andressa → Pessoa 2). Faça antes de publicar as regras de segurança.</p>
        </section>` : ''}
      </div>`;
  }

  async function saveProfile() {
    const people = {};
    for (const p of ['p1', 'p2']) {
      const name = document.getElementById('setName_' + p).value.trim();
      if (!name) { App.UI.toast('Os nomes não podem ficar vazios.', 'error'); return; }
      people[p] = { name, color: document.querySelector(`#setColor_${p} .swatch.active`)?.dataset.color || Utils.personColor(p) };
    }
    await DB.updateHousehold({ people, name: `${people.p1.name} & ${people.p2.name}` });
    App.UI.toast('Perfil atualizado!');
  }

  async function createInvite() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rnd = crypto.getRandomValues(new Uint8Array(8));
    const code = [...rnd].map(b => alphabet[b % alphabet.length]).join('');
    await fs().collection('invites').doc(code).set({ hid: DB.householdId(), createdBy: App.Auth.user().uid, createdAt: new Date().toISOString() });
    const link = `${location.origin}${location.pathname}?convite=${code}`;
    document.getElementById('inviteBox').innerHTML = `
      <div class="invite-code">${code}</div>
      <div class="invite-link"><input class="form-control" readonly value="${esc(link)}" id="inviteLink" />
        <button class="btn btn-secondary" onclick="App.Settings.copyInvite()">${Utils.icon('copy')}Copiar</button></div>
      ${navigator.share ? `<button class="btn btn-primary" style="margin-top:10px" onclick="navigator.share({title:'FinançasCasal',text:'Entre na nossa conta do FinançasCasal com o código ${code}',url:'${esc(link)}'}).catch(()=>{})">${Utils.icon('share')}Enviar convite</button>` : ''}`;
  }

  function copyInvite() {
    const i = document.getElementById('inviteLink');
    navigator.clipboard.writeText(i.value).then(() => App.UI.toast('Link copiado!'), () => { i.select(); document.execCommand('copy'); });
  }

  async function toggleNotify(on) {
    if (on) await App.Notify.enable(); else await App.Notify.disable();
    render();
  }

  async function exportMyData() {
    const data = await DB.exportAll();
    const u = App.Auth.user();
    data.user = { name: u.displayName, email: u.email };
    Utils.download(`meus-dados-financascasal-${Utils.isoToday()}.json`, JSON.stringify(data, null, 2));
    App.UI.toast('Arquivo com seus dados baixado.');
  }

  async function deleteAccount() {
    const h = App.household;
    const alone = (h.members || []).length <= 1;
    const msg = alone
      ? 'Isto vai APAGAR PERMANENTEMENTE sua conta e todos os dados financeiros do casal. Não é possível desfazer.\n\nDigite EXCLUIR para confirmar:'
      : 'Isto vai remover você da conta do casal e apagar seu cadastro. Os dados continuarão com seu parceiro(a).\n\nDigite EXCLUIR para confirmar:';
    if ((prompt(msg) || '').trim().toUpperCase() !== 'EXCLUIR') return;
    const user = firebase.auth().currentUser;
    try {
      // Reautentica primeiro (o Firebase exige login recente para excluir)
      await user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
      DB.stopAll();
      if (alone) {
        await DB.wipeHousehold();
        await DB.householdRef().delete();
      } else {
        await DB.householdRef().update({ members: firebase.firestore.FieldValue.arrayRemove(user.uid) });
      }
      await fs().collection('users').doc(user.uid).delete();
      await user.delete();
      alert('Sua conta foi excluída.');
      location.replace(location.pathname);
    } catch (e) {
      console.error(e);
      if (e.code !== 'auth/popup-closed-by-user') App.UI.toast('Não foi possível excluir a conta. Tente novamente.', 'error');
    }
  }

  // Admin: copia os dados da versão antiga (coleções na raiz) para a conta atual
  async function migrateLegacy() {
    if (!App.Auth.isAdmin()) return;
    if (!confirm('Copiar os dados da versão antiga para esta conta?')) return;
    try {
      const data = {};
      for (const c of ['transactions', 'goals', 'patrimony']) {
        const snap = await fs().collection(c).get();
        data[c] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      }
      const n = await DB.importAll(data, { guilherme: 'p1', andressa: 'p2' });
      App.UI.toast(`${n} registros migrados!`);
    } catch (e) {
      console.error(e);
      App.UI.toast('Falha na migração (as regras de segurança já podem estar bloqueando a versão antiga).', 'error');
    }
  }

  return { render, saveProfile, createInvite, copyInvite, toggleNotify, exportMyData, deleteAccount, migrateLegacy };
})();
