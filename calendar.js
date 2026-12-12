App.Calendar = (() => {

  function render() {
    const el = document.getElementById('financialCalendar');
    if (!el) return;
    const all = App.Transactions ? App.Transactions.getAll() : [];
    const month = App.currentMonth || Utils.currentMonthKey();
    const [year, mon] = month.split('-').map(Number);
    const firstDay    = new Date(year, mon - 1, 1).getDay();
    const daysInMonth = new Date(year, mon, 0).getDate();
    const today       = Utils.isoToday();

    const events = {};
    Utils.collapseCards(all.filter(t => t.type === 'expense' && t.dueDate)).filter(t => Utils.monthKey(t.dueDate) === month).forEach(t => {
      const day = parseInt(t.dueDate.slice(8,10), 10);
      (events[day] = events[day] || []).push({ ...t, _calType: 'expense' });
    });
    all.filter(t => t.type === 'income' && t.date && Utils.monthKey(t.date) === month).forEach(t => {
      const day = parseInt(t.date.slice(8,10), 10);
      const pLabel = Utils.personShort(t.person);
      (events[day] = events[day] || []).push({ ...t, _calType: 'income', _label: `Entrada ${pLabel}` });
    });

    const weekDays = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
    let html = '<div class="cal-grid">';
    html += weekDays.map(d => `<div class="cal-header-day">${d}</div>`).join('');
    for (let i = 0; i < firstDay; i++) html += '<div class="cal-cell cal-empty"></div>';

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr   = `${year}-${String(mon).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const dayEvents = events[d] || [];
      let cls = 'cal-cell';
      if (dateStr === today) cls += ' cal-today';

      const evHtml = dayEvents.slice(0,2).map(t => {
        if (t._calType === 'income') {
          return `<div class="cal-event cal-event-income" title="${Utils.esc(t._label)}: ${Utils.money(t.value)}">${Utils.esc(t._label)}</div>`;
        }
        return `<div class="cal-event cal-event-${t.status}" title="${Utils.esc(t.description||'')}: ${Utils.money(t.value)}">${Utils.esc(t.description || '')}</div>`;
      }).join('');

      html += `<div class="${cls}">
        <span class="cal-day-num">${d}</span>
        ${evHtml}
        ${dayEvents.length > 2 ? `<div class="cal-event-more">+${dayEvents.length-2}</div>` : ''}
      </div>`;
    }
    html += '</div>';
    el.innerHTML = html;
  }

  function load() { render(); }
  return { load, render };
})();
