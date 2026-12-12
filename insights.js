App.Insights = (() => {
  function load() {
    const el = document.getElementById('insightsPanel');
    if (!el) return;
    const all = App.Transactions ? App.Transactions.getAll() : [];
    const month = App.currentMonth || Utils.currentMonthKey();
    const txMonth = all.filter(t => Utils.txMonth(t) === month);
    const sum = arr => arr.reduce((a,b)=>a+Number(b.value||0), 0);
    const income  = sum(txMonth.filter(t => t.type === 'income'));
    const expense = sum(txMonth.filter(t => t.type === 'expense'));
    const paid    = sum(txMonth.filter(t => t.type === 'expense' && t.status === 'paid'));
    const pending = sum(txMonth.filter(t => t.type === 'expense' && t.status === 'pending'));
    const overdue = txMonth.filter(t => t.type === 'expense' && t.status === 'overdue');

    const bycat = {};
    txMonth.filter(t=>t.type==='expense').forEach(t => {
      const k = Utils.catLabel(t.category);
      bycat[k] = (bycat[k]||0) + Number(t.value||0);
    });
    const topCat = Object.entries(bycat).sort((a,b)=>b[1]-a[1]).slice(0,3);
    const balance = income - paid;
    const forecast = income - expense;
    const savingRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;
    const expensePct = income > 0 ? Math.round((expense / income) * 100) : 0;

    const recs = [];
    const rec = (tone, icon, html) => recs.push({ tone, icon, html });

    if (overdue.length > 0) rec('bad', 'alert', `Você tem <strong>${overdue.length} conta(s) em atraso</strong>. Priorize pagá-las para evitar juros.`);
    if (App.Budget) {
      const bs = App.Budget.status(month);
      const over = bs.filter(b => b.pct > 100), near = bs.filter(b => b.pct >= 80 && b.pct <= 100);
      if (over.length) rec('bad', 'pie', `Orçamento estourado em <strong>${over.map(b => Utils.esc(Utils.catLabel(b.cat))).join(', ')}</strong>.`);
      else if (near.length) rec('warn', 'pie', `Perto do limite do orçamento: <strong>${near.map(b => `${Utils.esc(Utils.catLabel(b.cat))} (${b.pct}%)`).join(', ')}</strong>.`);
    }
    if (income > 0) {
      if (savingRate < 0) rec('bad', 'trend', `Gastos superam receitas em <strong>${Utils.money(expense - income)}</strong> este mês.`);
      else if (savingRate < 10) rec('warn', 'piggy', `Taxa de poupança de <strong>${savingRate}%</strong>. O ideal é guardar ao menos 20% da renda.`);
      else if (savingRate >= 20) rec('good', 'check-circle', `Excelente! Taxa de poupança de <strong>${savingRate}%</strong>. Continue assim.`);
    }
    if (topCat.length > 0) {
      const [cat, val] = topCat[0];
      const pct = income > 0 ? Math.round((val/income)*100) : 0;
      rec('info', 'chart', `Maior categoria de gasto: <strong>${Utils.esc(cat)}</strong> (${Utils.money(val)}${income>0?` · ${pct}% da renda`:''}).`);
    }
    if (pending > 0) rec('info', 'clock', `<strong>${Utils.money(pending)}</strong> em contas ainda a pagar este mês.`);
    if (forecast > 0 && income > 0) rec('good', 'sparkles', `Saldo previsto ao final do mês: <strong>${Utils.money(forecast)}</strong>.`);

    if (!txMonth.length) {
      el.innerHTML = Utils.empty('sparkles', 'Sem movimentações', 'Adicione lançamentos para receber análises automáticas.');
      return;
    }

    el.innerHTML = `
      <div class="insights-kpi-row">
        <div class="insight-kpi"><span>Taxa de poupança</span><strong class="${savingRate>=20?'text-green':savingRate<0?'text-red':'text-yellow'}">${savingRate}%</strong></div>
        <div class="insight-kpi"><span>Gasto / renda</span><strong class="${expensePct>90?'text-red':expensePct>70?'text-yellow':'text-green'}">${expensePct}%</strong></div>
        <div class="insight-kpi"><span>Saldo livre</span><strong>${Utils.money(balance)}</strong></div>
      </div>
      ${topCat.length ? `<div class="insights-cat-list">
        ${topCat.map(([cat, val]) => {
          const pct = income > 0 ? Math.round((val/income)*100) : Math.round((val/(expense||1))*100);
          return `<div class="insight-cat-row">
            <span>${Utils.esc(cat)}</span>
            <div class="insight-cat-bar-wrap"><div class="insight-cat-bar" style="width:${Math.min(100,pct)}%"></div></div>
            <span>${pct}%</span>
          </div>`;
        }).join('')}
      </div>` : ''}
      <div class="insights-recs">${recs.slice(0,4).map(r=>`<div class="insight-rec tone-${r.tone}">${Utils.icon(r.icon)}<div>${r.html}</div></div>`).join('')}</div>
    `;
  }

  return { load };
})();
