// ===== Notificações no celular (Firebase Cloud Messaging — gratuito) =====
App.Notify = (() => {
  let _messaging = null;

  function supported() {
    return !!(FCM_VAPID_KEY && 'Notification' in window && 'serviceWorker' in navigator &&
              firebase.messaging && firebase.messaging.isSupported && firebase.messaging.isSupported());
  }
  const permission = () => ('Notification' in window ? Notification.permission : 'unsupported');
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  function messaging() {
    if (!_messaging) _messaging = firebase.messaging();
    return _messaging;
  }

  async function enable(opts = {}) {
    const quiet = !!opts.quiet;
    if (isIOS() && !isStandalone()) {
      App.UI.toast('No iPhone, primeiro adicione o app à Tela de Início (Compartilhar → Adicionar à Tela de Início).', 'info');
      return false;
    }
    if (!supported()) { App.UI.toast('Este navegador não suporta notificações.', 'error'); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      if (!quiet) App.UI.toast(perm === 'denied'
        ? 'Permissão bloqueada. Libere nas configurações do navegador/celular para receber lembretes.'
        : 'Tudo bem! Você pode ativar depois em Configurações.', perm === 'denied' ? 'error' : 'info');
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const token = await messaging().getToken({ vapidKey: FCM_VAPID_KEY, serviceWorkerRegistration: reg });
      await App.Auth.userRef().set({
        fcmTokens: firebase.firestore.FieldValue.arrayUnion(token),
        notifications: true
      }, { merge: true });
      try { localStorage.setItem('fcmToken', token); } catch (e) {}
      if (!quiet) App.UI.toast('Pronto! Você vai receber os lembretes neste aparelho.');
      listenForeground();
      return true;
    } catch (e) {
      console.error(e);
      if (!quiet) App.UI.toast('Não foi possível ativar as notificações.', 'error');
      return false;
    }
  }

  async function disable() {
    try {
      let token = null;
      try { token = localStorage.getItem('fcmToken'); } catch (e) {}
      if (token) {
        await App.Auth.userRef().set({ fcmTokens: firebase.firestore.FieldValue.arrayRemove(token) }, { merge: true });
        try { await messaging().deleteToken(); } catch (e) {}
        try { localStorage.removeItem('fcmToken'); } catch (e) {}
      }
      App.UI.toast('Notificações desativadas neste aparelho.', 'info');
    } catch (e) { console.error(e); }
  }

  const enabledHere = () => { try { return permission() === 'granted' && !!localStorage.getItem('fcmToken'); } catch (e) { return false; } };

  // Mensagem chegando com o app aberto → mostra como toast
  let _listening = false;
  function listenForeground() {
    if (_listening || !supported() || permission() !== 'granted') return;
    _listening = true;
    try {
      messaging().onMessage(p => {
        const n = p.notification || {};
        App.UI.toast((n.title ? n.title + ': ' : '') + (n.body || ''), 'info');
      });
    } catch (e) {}
  }

  // Lembrete local (sem servidor): ao abrir o app, avisa 1x por dia sobre contas de hoje/atrasadas
  async function localDailyReminder() {
    if (permission() !== 'granted' || !('serviceWorker' in navigator)) return;
    const today = Utils.isoToday();
    try { if (localStorage.getItem('lastLocalReminder') === today) return; } catch (e) {}
    const pend = Utils.collapseCards(App.Transactions.getAll().filter(t => t.type === 'expense' && t.status !== 'paid' && t.dueDate));
    const dueToday = pend.filter(t => t.dueDate === today);
    const overdue = pend.filter(t => t.status === 'overdue');
    if (!dueToday.length && !overdue.length) return;
    const parts = [];
    if (dueToday.length) parts.push(`${dueToday.length} conta(s) vencem hoje`);
    if (overdue.length) parts.push(`${overdue.length} em atraso`);
    try {
      const reg = await navigator.serviceWorker.ready;
      reg.showNotification('FinançasCasal', { body: parts.join(' · '), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'daily' });
      localStorage.setItem('lastLocalReminder', today);
    } catch (e) {}
  }

  // ── Convite automático após o login ──────────────────────
  const SNOOZE_DAYS = 7;
  const snoozed = () => { try { const t = +localStorage.getItem('notifPromptSnooze') || 0; return Date.now() - t < SNOOZE_DAYS * 864e5; } catch (e) { return false; } };
  const snooze = () => { try { localStorage.setItem('notifPromptSnooze', String(Date.now())); } catch (e) {} };
  const modalOpen = () => document.getElementById('modalOverlay')?.style.display === 'flex';

  async function autoPrompt() {
    if (!FCM_VAPID_KEY || enabledHere()) return;
    // Já autorizado antes (ex.: token perdido) → reativa sem perguntar
    if (permission() === 'granted' && supported()) { enable({ quiet: true }); return; }
    if (permission() === 'denied' || snoozed() || modalOpen()) return;

    const bell = `<div class="np-art"><span class="np-ring"></span><span class="np-ring r2"></span><span class="np-bell">${Utils.icon('bell')}</span></div>`;
    const perks = `<ul class="np-perks">
      <li>${Utils.icon('clock')}Aviso no dia em que a conta vence</li>
      <li>${Utils.icon('calendar')}Lembrete na véspera, para não esquecer</li>
      <li>${Utils.icon('alert')}Alerta de contas em atraso</li>
    </ul>`;

    if (isIOS() && !isStandalone()) {
      // iPhone no Safari: só funciona com o app instalado na Tela de Início
      App.UI.openModal('Receba lembretes no iPhone', `<div class="np">${bell}
        <p class="np-lead">Para o iPhone mostrar notificações, instale o app na Tela de Início — é rápido:</p>
        <ol class="np-steps">
          <li><b>1</b><span>Toque em <strong>Compartilhar</strong> <svg class="ico"><use href="#i-share"/></svg> na barra do Safari</span></li>
          <li><b>2</b><span>Escolha <strong>Adicionar à Tela de Início</strong></span></li>
          <li><b>3</b><span>Abra o app pelo novo ícone e toque em <strong>Ativar</strong></span></li>
        </ol>
        <div class="modal-footer np-footer">
          <button class="btn btn-primary btn-block" onclick="App.Notify._later()">Entendi</button>
        </div></div>`);
      return;
    }
    if (!supported()) return;

    App.UI.openModal('Ativar lembretes', `<div class="np">${bell}
      <p class="np-lead">Quer que a gente avise no seu celular antes das contas vencerem?</p>
      ${perks}
      <div class="np-footer">
        <button class="btn btn-primary btn-block" onclick="App.Notify._accept()">${Utils.icon('bell')}Ativar lembretes</button>
        <button class="np-later" onclick="App.Notify._later()">Agora não</button>
      </div>
      <p class="np-note">Na próxima tela, toque em <b>Permitir</b>. Você pode desativar quando quiser em Configurações.</p>
    </div>`);
  }
  function _accept() { App.UI.closeModal(); enable(); }   // precisa ser direto no clique (exigência do iPhone/Android)
  function _later() { snooze(); App.UI.closeModal(); }

  return { supported, permission, enable, autoPrompt, _accept, _later, disable, enabledHere, listenForeground, localDailyReminder, isIOS, isStandalone };
})();
