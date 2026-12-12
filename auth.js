// ===== Autenticação (Google) + conta do casal (household) =====
App.Auth = (() => {
  const auth = firebase.auth();
  const fs = firebase.firestore();
  let _user = null;
  let _isAdmin = false;
  let _started = false;

  const PERSON_COLORS = ['#2F6FEB', '#E0457B', '#10B981', '#F59E0B', '#8B5CF6', '#0EA5E9'];

  function screen(name) { document.body.dataset.screen = name; }

  // ---------- Login ----------
  async function signIn() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const btn = document.getElementById('btnGoogle');
    if (btn) btn.disabled = true;
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
        await auth.signInWithRedirect(provider);
      } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
        console.error(e);
        showLoginError(e.code === 'auth/unauthorized-domain'
          ? 'Este domínio não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).'
          : 'Não foi possível entrar. Tente novamente.');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function showLoginError(msg) {
    const el = document.getElementById('loginError');
    if (el) { el.textContent = msg; el.style.display = 'block'; }
  }

  async function signOut() {
    DB.stopAll();
    await auth.signOut();
    location.replace(location.pathname);
  }

  // ---------- Fluxo principal ----------
  auth.getRedirectResult().catch(e => console.warn(e));

  auth.onAuthStateChanged(async user => {
    if (!user) { _user = null; screen('login'); return; }
    _user = user;
    screen('loading');
    try {
      _isAdmin = (await Utils.sha256((user.email || '').toLowerCase())) === ADMIN_EMAIL_SHA256;
      document.body.classList.toggle('is-admin', _isAdmin);
      renderUserChip();

      const uref = fs.collection('users').doc(user.uid);
      const usnap = await uref.get();
      let hid = usnap.exists ? usnap.data().householdId : null;

      if (hid) {
        // Confere se ainda é membro (pode ter sido removido)
        try { await fs.collection('households').doc(hid).get(); }
        catch (e) { hid = null; }
      }
      if (!hid) { showOnboarding(); return; }
      enterHousehold(hid);
    } catch (e) {
      console.error(e);
      screen('login');
      showLoginError('Erro ao carregar sua conta. Verifique sua conexão.');
    }
  });

  function enterHousehold(hid) {
    DB.setHousehold(hid);
    let first = true;
    DB.householdRef().onSnapshot(snap => {
      if (!snap.exists) { showOnboarding(); return; }
      App.household = { id: snap.id, ...snap.data() };
      applyHousehold();
      if (first) {
        first = false;
        screen('app');
        if (!_started) { _started = true; App.start(); }
        // limpa ?convite= da URL
        if (location.search) history.replaceState(null, '', location.pathname);
      } else {
        App.onHouseholdChange && App.onHouseholdChange();
      }
    }, err => {
      console.error(err);
      showOnboarding();
    });
  }

  // Atualiza nomes/iniciais/cores das pessoas na interface
  function applyHousehold() {
    ['p1', 'p2'].forEach(p => {
      const name = Utils.personLabel(p);
      document.querySelectorAll(`[data-person-name="${p}"]`).forEach(el => el.textContent = name);
      document.querySelectorAll(`[data-person-initial="${p}"]`).forEach(el => {
        el.textContent = (name || '?').trim().charAt(0).toUpperCase();
        el.style.background = Utils.personColor(p);
      });
    });
    if (App.UI) {
      App.UI.TITLES.p1 = [Utils.personLabel('p1'), 'Lançamentos individuais'];
      App.UI.TITLES.p2 = [Utils.personLabel('p2'), 'Lançamentos individuais'];
      const t = document.getElementById('topbarTitle');
      if (t && App.currentTab && App.UI.TITLES[App.currentTab]) t.textContent = App.UI.TITLES[App.currentTab][0];
    }
  }

  function renderUserChip() {
    const el = document.getElementById('userChip');
    if (!el || !_user) return;
    const name = Utils.esc(_user.displayName || _user.email);
    const photo = _user.photoURL
      ? `<img src="${Utils.esc(_user.photoURL)}" alt="" referrerpolicy="no-referrer" />`
      : `<span>${name.charAt(0)}</span>`;
    el.innerHTML = `<div class="user-avatar">${photo}</div>
      <div class="user-info nav-label"><b>${name}</b><small>${Utils.esc(_user.email || '')}</small></div>
      <button class="user-logout" onclick="App.Auth.signOut()" title="Sair" aria-label="Sair">${Utils.icon('logout')}</button>`;
  }

  // ---------- Onboarding ----------
  function showOnboarding() {
    screen('onboarding');
    const code = new URLSearchParams(location.search).get('convite') || '';
    const first = (_user.displayName || '').split(' ')[0];
    document.getElementById('onbName1').value = first;
    document.getElementById('onbCode').value = code;
    document.getElementById('onbHello').textContent = first ? `Olá, ${first}!` : 'Olá!';
    if (code) document.getElementById('onbCode').focus();
  }

  async function createHousehold() {
    const n1 = document.getElementById('onbName1').value.trim();
    const n2 = document.getElementById('onbName2').value.trim();
    if (!n1 || !n2) { App.UI.toast('Informe os dois nomes.', 'error'); return; }
    const btn = document.getElementById('btnCreateHousehold'); btn.disabled = true;
    try {
      const ref = fs.collection('households').doc();
      await ref.set({
        name: `${n1} & ${n2}`,
        ownerUid: _user.uid,
        members: [_user.uid],
        people: { p1: { name: n1, color: PERSON_COLORS[0] }, p2: { name: n2, color: PERSON_COLORS[1] } },
        budgets: {},
        splitMode: 'proportional',
        createdAt: new Date().toISOString()
      });
      await saveUserDoc(ref.id);
      enterHousehold(ref.id);
    } catch (e) {
      console.error(e);
      App.UI.toast('Erro ao criar a conta. Tente novamente.', 'error');
    } finally { btn.disabled = false; }
  }

  async function joinHousehold() {
    const code = document.getElementById('onbCode').value.trim().toUpperCase();
    if (!code) { App.UI.toast('Informe o código de convite.', 'error'); return; }
    const btn = document.getElementById('btnJoinHousehold'); btn.disabled = true;
    try {
      const inv = await fs.collection('invites').doc(code).get();
      if (!inv.exists) { App.UI.toast('Código de convite inválido.', 'error'); return; }
      const hid = inv.data().hid;
      await fs.collection('households').doc(hid).update({
        members: firebase.firestore.FieldValue.arrayUnion(_user.uid),
        joinCode: code
      });
      await saveUserDoc(hid);
      App.UI.toast('Bem-vindo(a) à conta do casal!');
      enterHousehold(hid);
    } catch (e) {
      console.error(e);
      App.UI.toast('Não foi possível entrar com este convite (ele pode já ter sido usado).', 'error');
    } finally { btn.disabled = false; }
  }

  function saveUserDoc(hid) {
    return fs.collection('users').doc(_user.uid).set({
      householdId: hid,
      displayName: _user.displayName || '',
      email: _user.email || '',
      acceptedTermsAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, { merge: true });
  }

  return {
    signIn, signOut, createHousehold, joinHousehold,
    user: () => _user,
    isAdmin: () => _isAdmin,
    userRef: () => fs.collection('users').doc(_user.uid),
    applyHousehold, PERSON_COLORS
  };
})();
