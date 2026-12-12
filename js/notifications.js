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

  async function enable() {
    if (isIOS() && !isStandalone()) {
      App.UI.toast('No iPhone, primeiro adicione o app à Tela de Início (Compartilhar → Adicionar à Tela de Início).', 'info');
      return false;
    }
    if (!supported()) { App.UI.toast('Este navegador não suporta notificações.', 'error'); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { App.UI.toast('Permissão de notificação negada.', 'error'); return false; }
    try {
      const reg = await navigator.serviceWorker.ready;
      const token = await messaging().getToken({ vapidKey: FCM_VAPID_KEY, serviceWorkerRegistration: reg });
      await App.Auth.userRef().set({
        fcmTokens: firebase.firestore.FieldValue.arrayUnion(token),
        notifications: true
      }, { merge: true });
      try { localStorage.setItem('fcmToken', token); } catch (e) {}
      App.UI.toast('Notificações ativadas neste aparelho!');
      return true;
    } catch (e) {
      console.error(e);
      App.UI.toast('Não foi possível ativar as notificações.', 'error');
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
  function listenForeground() {
    if (!supported() || permission() !== 'granted') return;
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

  return { supported, permission, enable, disable, enabledHere, listenForeground, localDailyReminder, isIOS, isStandalone };
})();
