App.Dashboard = (() => {
  let _chart = null;
  const MONTHS_SHORT = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

  function refresh() {
    const month = App.currentMonth || Utils.currentMonthKey();
    const all = App.Transactions ? App.Transactions.getAll() : [];
    const txMonth = all.filter(t => Utils.txMonth(t) === month);

    const income  = txMonth.filter(t => t.type === 'income');
    const expense = txMonth.filter(t => t.type === 'expense');
    const paid    = expense.filter(t => t.status === 'paid');
    const pending = expense.filter(t => t.status === 'pending');
    const overdue = expense.filter(t => t.status === 'overdue');

    const sum = arr => arr.reduce((a,b)=>a+Number(b.value||0), 0);
    const totalIncome  = sum(income);
    const totalPaid    = sum(paid);       // saídas = apenas o que foi PAGO
    const totalPending = sum(pending);
    const totalOverdue = sum(overdue);
    const balance  = totalIncome - totalPaid;
    const forecast = totalIncome - totalPaid - totalPending - totalOverdue;

    const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
    set('kpiIncome',  Utils.money(totalIncome));
    set('kpiExpense', Utils.money(totalPaid));
    set('kpiBalance', Utils.money(balance));
    set('kpiForecast',Utils.money(forecast));
    set('kpiPending', pending.length);
    set('kpiOverdue', overdue.length);

    // Barra "comprometido da renda" (todas as despesas do mês / renda)
    const totalExp = totalPaid + totalPending + totalOverdue;
    const spendPct = totalIncome > 0 ? Math.round((totalExp / totalIncome) * 100) : (totalExp > 0 ? 100 : 0);
    const bar = document.getElementById('heroSpendBar');
    if (bar) {
      bar.style.width = Math.min(100, spendPct) + '%';
      bar.classList.toggle('warn', spendPct > 75 && spendPct <= 95);
      bar.classList.toggle('bad', spendPct > 95);
    }
    set('heroSpendPct', spendPct + '%');

    renderHealth(totalIncome, totalExp);

    document.querySelector('.kpi-overdue')?.classList.toggle('is-alert', overdue.length > 0);

    DB.getAll('patrimony').then(p => {
      const emergency = p.filter(x => x.type === 'emergencia' || x.type === 'poupanca' || x.type === 'conta_corrente')
                         .reduce((a,b)=>a+Number(b.value||0), 0);
      set('kpiEmergency', Utils.money(emergency));
    });
    DB.getAll('goals').then(g => {
      set('kpiGoalsActive', g.filter(x => Number(x.current||0) < Number(x.target||0)).length);
    });

    renderUpcoming(all);
    renderDashboardChart(totalIncome, totalPaid, totalPending, totalOverdue);
  }

  function renderHealth(income, expense) {
    const ring = document.getElementById('healthRing');
    if (!ring) return;
    const rate = income > 0 ? Math.round(((income - expense) / income) * 100) : null;
    const label = document.getElementById('healthLabel');
    const hint  = document.getElementById('healthHint');
    const score = document.getElementById('healthScore');
    ring.classList.remove('good','mid','bad');
    if (rate === null) {
      ring.style.setProperty('--p', 0);
      score.textContent = '—';
      label.textContent = 'Sem dados';
      hint.textContent = 'Registre as entradas do mês para calcular sua taxa de poupança.';
      return;
    }
    ring.style.setProperty('--p', Math.max(0, Math.min(100, rate)));
    score.textContent = rate + '%';
    if (rate >= 20)      { ring.classList.add('good'); label.textContent = 'Excelente';  hint.textContent = 'Vocês estão poupando acima dos 20% recomendados. Continuem assim!'; }
    else if (rate >= 5)  { ring.classList.add('mid');  label.textContent = 'Atenção';    hint.textContent = 'Poupança abaixo do ideal. A meta saudável é guardar 20% da renda.'; }
    else                 { ring.classList.add('bad');  label.textContent = 'Crítico';    hint.textContent = rate < 0 ? 'As despesas superam a renda deste mês. Revise os gastos.' : 'Quase nada sobra no mês. Revise os gastos variáveis.'; }
  }

  function renderUpcoming(all) {
    const el = document.getElementById('upcomingList');
    if (!el) return;
    const today = new Date(); today.setHours(0,0,0,0);
    const upcoming = Utils.collapseCards(all.filter(t => t.type === 'expense' && t.status !== 'paid' && t.dueDate))
      .filter(t => t.type === 'expense' && t.status !== 'paid' && t.dueDate)
      .filter(t => { const d = Utils.parseDate(t.dueDate); return d >= today || t.status === 'overdue'; })
      .sort((a,b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 6);

    if (!upcoming.length) { el.innerHTML = Utils.empty('check-circle', 'Tudo em dia', 'Nenhuma conta pendente por perto.'); return; }
    el.innerHTML = upcoming.map(tx => {
      const d = Utils.parseDate(tx.dueDate);
      const isToday   = d.toDateString() === new Date().toDateString();
      const isOverdue = tx.status === 'overdue';
      const when = isOverdue ? 'Atrasada' : isToday ? 'Vence hoje' : Utils.fmtDate(tx.dueDate);
      return `<div class="upcoming-item ${isOverdue?'upcoming-overdue':isToday?'upcoming-today':''}">
        <div class="upcoming-date-box"><b>${d.getDate()}</b><small>${MONTHS_SHORT[d.getMonth()]}</small></div>
        <div class="upcoming-left">
          <div class="upcoming-desc">${Utils.esc(tx.description||tx.desc||'Sem descrição')}</div>
          <div class="upcoming-person">${Utils.personLabel(tx.person)} · ${Utils.catLabel(tx.category)}</div>
        </div>
        <div class="upcoming-right">
          <div class="upcoming-value">${Utils.money(tx.value)}</div>
          <div class="upcoming-date">${when}</div>
        </div>
      </div>`;
    }).join('');
  }

  function renderDashboardChart(income, paid, pending, overdue) {
    const canvas = document.getElementById('dashboardChart');
    if (!canvas || typeof Chart === 'undefined') return;
    const th = Utils.chartTheme();
    if (_chart) _chart.destroy();
    _chart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Entradas', 'Pago', 'Pendente', 'Atrasado'],
        datasets: [{
          data: [income, paid, pending, overdue],
          backgroundColor: [th.success, th.primary, th.warning, th.danger],
          borderRadius: 10, borderSkipped: false, maxBarThickness: 56
        }]
      },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + Utils.money(c.parsed.y) } } },
        scales: {
          y: { border: { display: false }, ticks: { color: th.text, callback: v => 'R$ ' + Number(v).toLocaleString('pt-BR') }, grid: { color: th.grid } },
          x: { border: { display: false }, ticks: { color: th.text }, grid: { display: false } }
        }
      }
    });
  }

  function load() { refresh(); }
  return { load, refresh };
})();
