// Reine Logik ohne Firebase: Datumsrechnung, Wiederholungen, Auswertung.
// Wird von der App und vom Erinnerungs-Skript genutzt.

export const TZ = 'Europe/Berlin';

// Heutiges Datum als 'YYYY-MM-DD' in deutscher Zeit
export function today(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}

export function parse(d) {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}
export function fmt(date) {
  return date.toISOString().slice(0, 10);
}
export function addDays(d, n) {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
}
export function addMonths(d, n) {
  const x = parse(d);
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return fmt(x);
}
export function diffDays(a, b) {
  return Math.round((parse(a) - parse(b)) / 86400000);
}
export function addInterval(d, repeat) {
  const n = Number(repeat.every) || 1;
  if (repeat.unit === 'week') return addDays(d, 7 * n);
  if (repeat.unit === 'month') return addMonths(d, n);
  return addDays(d, n);
}

// Nächster Termin nach dem Erledigen.
// fixed = fester Rhythmus (z. B. Müll jeden Dienstag): ab altem Termin weiterzählen.
// sonst: ab dem Tag, an dem es erledigt wurde.
export function nextDue(task, doneDate) {
  if (!task.repeat) return null;
  if (task.repeat.fixed && task.due) {
    let n = addInterval(task.due, task.repeat);
    while (n <= doneDate) n = addInterval(n, task.repeat);
    return n;
  }
  return addInterval(doneDate, task.repeat);
}

export function repeatText(r) {
  if (!r) return 'einmalig';
  const n = Number(r.every) || 1;
  const names = { day: ['täglich', 'Tage'], week: ['wöchentlich', 'Wochen'], month: ['monatlich', 'Monate'] };
  const [one, many] = names[r.unit] || names.day;
  if (n === 1) return one;
  if (r.unit === 'week' && n === 2) return 'alle 2 Wochen';
  return `alle ${n} ${many}`;
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function dueText(due, t) {
  if (!due) return 'ohne Datum';
  const d = diffDays(due, t);
  if (d === 0) return 'heute';
  if (d === 1) return 'morgen';
  if (d === -1) return 'seit gestern';
  if (d < 0) return `seit ${-d} Tagen`;
  if (d < 7) return WD_LONG[parse(due).getUTCDay()];
  const x = parse(due);
  return `${WD[x.getUTCDay()]}, ${x.getUTCDate()}.${x.getUTCMonth() + 1}.`;
}
export function longDate(d) {
  const x = parse(d);
  return `${WD_LONG[x.getUTCDay()]}, ${x.getUTCDate()}. ${MONTHS[x.getUTCMonth()]}`;
}
export function monthName(d) {
  const x = parse(d);
  return `${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

// Aufgaben nach Fälligkeit gruppieren
export function groupTasks(tasks, t) {
  const g = { overdue: [], today: [], soon: [], later: [], nodate: [] };
  for (const task of tasks) {
    if (task.active === false) continue;
    if (!task.due) g.nodate.push(task);
    else if (task.due < t) g.overdue.push(task);
    else if (task.due === t) g.today.push(task);
    else if (diffDays(task.due, t) <= 7) g.soon.push(task);
    else g.later.push(task);
  }
  const byDue = (a, b) => (a.due || '').localeCompare(b.due || '') || a.title.localeCompare(b.title);
  Object.values(g).forEach((l) => l.sort(byDue));
  return g;
}

// Zeiträume für die Auswertung
export function weekStart(d) {
  const wd = (parse(d).getUTCDay() + 6) % 7; // Montag = 0
  return addDays(d, -wd);
}
export function periods(t) {
  const ws = weekStart(t);
  const ms = t.slice(0, 8) + '01';
  const lastMs = addMonths(ms, -1);
  return {
    week: { label: 'Diese Woche', from: ws, to: addDays(ws, 6) },
    lastWeek: { label: 'Letzte Woche', from: addDays(ws, -7), to: addDays(ws, -1) },
    month: { label: monthName(t), from: ms, to: addDays(addMonths(ms, 1), -1) },
    lastMonth: { label: monthName(lastMs), from: lastMs, to: addDays(ms, -1) },
  };
}

// Punkte pro Person in einem Zeitraum. Gemeinsam erledigt = Punkte geteilt.
export function stats(done, members, from, to) {
  const res = {};
  for (const m of members) res[m.uid] = { uid: m.uid, name: m.name, points: 0, count: 0 };
  for (const e of done) {
    if (e.date < from || e.date > to) continue;
    const by = Array.isArray(e.by) ? e.by : [e.by];
    const share = (Number(e.effort) || 1) / by.length;
    for (const uid of by) {
      if (!res[uid]) res[uid] = { uid, name: (e.byNames && e.byNames[uid]) || '?', points: 0, count: 0 };
      res[uid].points += share;
      res[uid].count += 1;
    }
  }
  return Object.values(res);
}

export const EFFORT = { 1: 'klein', 2: 'mittel', 3: 'groß' };
