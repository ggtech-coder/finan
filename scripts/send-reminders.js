// Envia lembretes diários (push) para os celulares de cada casal.
// Roda grátis no GitHub Actions (ver .github/workflows/lembretes.yml).
// Requer o segredo FIREBASE_SERVICE_ACCOUNT (JSON da conta de serviço do Firebase).
const admin = require('firebase-admin');

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const APP_URL = process.env.APP_URL || '';

const ymd = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
const money = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const today = ymd(new Date());
const tomorrow = ymd(new Date(Date.now() + 86400000));

async function main() {
  const households = await db.collection('households').get();
  let sent = 0;

  for (const h of households.docs) {
    const users = await db.collection('users').where('householdId', '==', h.id).get();
    const tokens = users.docs.flatMap(u => (u.data().fcmTokens || []).map(t => ({ t, uid: u.id })));
    if (!tokens.length) continue;

    const pend = await h.ref.collection('transactions').where('status', '==', 'pending').get();
    // agrupa itens de cartão em uma fatura
    const bills = {};
    pend.docs.map(d => d.data()).filter(t => t.type === 'expense' && t.dueDate).forEach(t => {
      const key = t.cardId ? `card:${t.cardId}:${t.invoice}` : `tx:${Math.random()}`;
      if (!bills[key]) bills[key] = { name: t.cardId ? `Fatura ${t.cardName || 'cartão'}` : (t.description || 'Conta'), dueDate: t.dueDate, value: 0 };
      bills[key].value += Number(t.value || 0);
    });
    const list = Object.values(bills);
    const dueToday = list.filter(b => b.dueDate === today);
    const dueTomorrow = list.filter(b => b.dueDate === tomorrow);
    const overdue = list.filter(b => b.dueDate < today);
    if (!dueToday.length && !dueTomorrow.length && !overdue.length) continue;

    const parts = [];
    if (dueToday.length) parts.push(`Hoje: ${dueToday.map(b => `${b.name} (${money(b.value)})`).join(', ')}`);
    if (dueTomorrow.length) parts.push(`Amanhã: ${dueTomorrow.map(b => b.name).join(', ')}`);
    if (overdue.length) parts.push(`${overdue.length} conta(s) em atraso`);
    const title = dueToday.length ? 'Contas vencendo hoje' : dueTomorrow.length ? 'Contas vencem amanhã' : 'Contas em atraso';

    const res = await admin.messaging().sendEachForMulticast({
      tokens: tokens.map(x => x.t),
      notification: { title, body: parts.join(' · ').slice(0, 230) },
      webpush: {
        notification: { icon: APP_URL ? APP_URL + 'icons/icon-192.png' : undefined, tag: 'daily-bills' },
        fcmOptions: APP_URL ? { link: APP_URL } : undefined
      }
    });
    sent += res.successCount;

    // remove tokens inválidos (app desinstalado, permissão revogada)
    const bad = res.responses.map((r, i) => (!r.success && /registration-token-not-registered|invalid-argument/.test(r.error?.code || '')) ? tokens[i] : null).filter(Boolean);
    for (const b of bad) {
      await db.collection('users').doc(b.uid).update({ fcmTokens: admin.firestore.FieldValue.arrayRemove(b.t) });
    }
  }
  console.log(`Notificações enviadas: ${sent}`);
}

main().catch(e => { console.error(e); process.exit(1); });
