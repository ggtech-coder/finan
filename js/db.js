// DB — Firestore, com os dados isolados por casal: households/{id}/{coleção}
window.DB = (() => {
  const fs = (typeof firebase !== 'undefined') ? firebase.firestore() : null;
  let hid = null;
  const cache = {};
  const unsubs = [];

  const FV = () => firebase.firestore.FieldValue;
  const householdRef = () => fs.collection('households').doc(hid);
  const col = c => householdRef().collection(c);

  function setHousehold(id) { hid = id; }
  function householdId() { return hid; }

  function on(c, cb) {
    const u = col(c).onSnapshot(snap => {
      cache[c] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      cb(cache[c]);
    }, err => {
      console.error('[DB]', c, err);
      App.UI && App.UI.toast('Sem permissão para acessar os dados.', 'error');
    });
    unsubs.push(u);
  }

  async function getAll(c) {
    if (cache[c]) return cache[c];
    const snap = await col(c).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function add(c, data) {
    const doc = { ...data, createdAt: new Date().toISOString() };
    const ref = await col(c).add(doc);
    return { id: ref.id, ...doc };
  }
  const update = (c, id, data) => col(c).doc(id).update(data);
  const remove = (c, id) => col(c).doc(id).delete();

  // Várias escritas de uma vez (lotes de até 400 operações)
  async function batchWrite(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = fs.batch();
      ops.slice(i, i + 400).forEach(op => {
        if (op.type === 'set') b.set(op.ref, op.data, { merge: !!op.merge });
        else if (op.type === 'update') b.update(op.ref, op.data);
        else if (op.type === 'delete') b.delete(op.ref);
      });
      await b.commit();
    }
  }

  const updateHousehold = data => householdRef().update(data);

  const COLLECTIONS = ['transactions', 'goals', 'patrimony', 'cards'];

  async function exportAll() {
    const out = { exportedAt: new Date().toISOString(), householdId: hid };
    const h = await householdRef().get();
    const { members, ...household } = h.data() || {};
    out.household = household;
    for (const c of COLLECTIONS) out[c] = await getAll(c);
    return out;
  }

  // Importa um backup. personMap converte ids antigos (ex.: 'guilherme' → 'p1').
  async function importAll(data, personMap = {}) {
    const ops = [];
    for (const c of COLLECTIONS) {
      if (!Array.isArray(data[c])) continue;
      data[c].forEach(item => {
        const { id, ...rest } = item;
        if (rest.person && personMap[rest.person]) rest.person = personMap[rest.person];
        if (rest.paidBy && personMap[rest.paidBy]) rest.paidBy = personMap[rest.paidBy];
        if (rest.owner && personMap[rest.owner]) rest.owner = personMap[rest.owner];
        ops.push({ type: 'set', ref: id ? col(c).doc(String(id)) : col(c).doc(), data: rest });
      });
    }
    await batchWrite(ops);
    return ops.length;
  }

  // Apaga todos os dados do casal (usado na exclusão de conta)
  async function wipeHousehold() {
    const ops = [];
    for (const c of COLLECTIONS) {
      const snap = await col(c).get();
      snap.docs.forEach(d => ops.push({ type: 'delete', ref: d.ref }));
    }
    await batchWrite(ops);
  }

  function stopAll() { unsubs.splice(0).forEach(u => { try { u(); } catch (e) {} }); }

  return { fs, FV, setHousehold, householdId, householdRef, col, on, getAll, add, update, remove,
           batchWrite, updateHousehold, exportAll, importAll, wipeHousehold, stopAll, COLLECTIONS };
})();
