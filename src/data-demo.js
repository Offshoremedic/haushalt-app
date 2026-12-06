// Demo-Modus: alles nur im Browser gespeichert, zum Ausprobieren ohne Konto.
import { today, addDays, nextDue } from './logic.js';

const KEY = 'haushalt-demo-v1';

function seed() {
  const t = today();
  const members = [{ uid: 'u1', name: 'Chris' }, { uid: 'u2', name: 'Partnerin' }];
  const tasks = [
    ['Spülmaschine ausräumen', { every: 1, unit: 'day' }, t, 1],
    ['Müll rausbringen', { every: 1, unit: 'week', fixed: true }, addDays(t, -1), 1],
    ['Bad putzen', { every: 1, unit: 'week' }, addDays(t, -3), 3],
    ['Staubsaugen', { every: 4, unit: 'day' }, t, 2],
    ['Bettwäsche wechseln', { every: 2, unit: 'week' }, addDays(t, 2), 2],
    ['Kühlschrank auswischen', { every: 1, unit: 'month' }, addDays(t, 12), 2],
    ['Pflanzen gießen', { every: 3, unit: 'day' }, addDays(t, 1), 1],
    ['Winterreifen-Termin machen', null, addDays(t, 4), 1],
  ].map(([title, repeat, due, effort], i) => ({ id: 't' + i, title, repeat, due, effort, active: true }));
  const done = [];
  const titles = ['Spülmaschine ausräumen', 'Staubsaugen', 'Wäsche waschen', 'Einkaufen', 'Bad putzen', 'Müll rausbringen'];
  for (let i = 1; i < 40; i++) {
    const n = (i * 7) % 3;
    for (let k = 0; k < n + 1; k++) {
      const by = (i + k) % 5 === 0 ? ['u1', 'u2'] : [(i * 3 + k) % 2 ? 'u1' : 'u2'];
      done.push({
        id: `d${i}-${k}`, taskId: 'x', title: titles[(i + k) % titles.length], effort: ((i + k) % 3) + 1,
        by, byNames: { u1: 'Chris', u2: 'Partnerin' }, date: addDays(t, -i), atMs: 0,
      });
    }
  }
  return { members, tasks, done };
}

export function createStore(onChange) {
  let data;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; }
  if (!data) data = seed();
  const save = () => { localStorage.setItem(KEY, JSON.stringify(data)); emit(); };
  const emit = () => onChange({
    ready: true, demo: true,
    user: { uid: 'u1', email: 'demo' },
    profile: { householdId: 'demo', name: 'Chris' },
    household: { id: 'demo', name: 'Demo-Haushalt', members: data.members },
    tasks: data.tasks.slice(),
    done: data.done.slice().sort((a, b) => (b.date + b.atMs).localeCompare(a.date + a.atMs)),
  });
  setTimeout(emit, 0);
  let n = Date.now();
  return {
    demo: true,
    signOut() { localStorage.removeItem(KEY); location.href = location.pathname; },
    async setName(name) { data.members[0].name = name; save(); },
    async saveTask(task) {
      if (task.id) Object.assign(data.tasks.find((x) => x.id === task.id), task);
      else data.tasks.push({ ...task, id: 't' + n++, active: true });
      save();
    },
    async deleteTask(id) { data.tasks = data.tasks.filter((x) => x.id !== id); save(); },
    async complete(task, by) {
      const t = today();
      const names = Object.fromEntries(data.members.map((m) => [m.uid, m.name]));
      const id = 'd' + n++;
      data.done.push({ id, taskId: task.id, title: task.title, effort: task.effort || 1, by, byNames: names, date: t, atMs: Date.now() });
      const x = data.tasks.find((y) => y.id === task.id);
      const before = { due: x.due, active: x.active !== false };
      const nd = nextDue(x, t);
      if (nd) x.due = nd; else x.active = false;
      x.lastDone = t;
      save();
      return { doneId: id, taskId: task.id, before };
    },
    async undo(info) {
      data.done = data.done.filter((d) => d.id !== info.doneId);
      Object.assign(data.tasks.find((y) => y.id === info.taskId), info.before);
      save();
    },
    async deleteDone(id) { data.done = data.done.filter((d) => d.id !== id); save(); },
    async pushSupported() { return false; },
  };
}
