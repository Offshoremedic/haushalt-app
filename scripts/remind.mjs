// Verschickt Erinnerungen per Push. Läuft automatisch über GitHub Actions.
// Aufruf: node scripts/remind.mjs morning|evening|week|month
// Braucht die Umgebungsvariable FIREBASE_SERVICE_ACCOUNT (Inhalt der JSON-Schlüsseldatei).
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { today, addDays, groupTasks, periods, stats, weekStart } from '../src/logic.js';

const mode = process.argv[2] || 'morning';
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!sa.project_id) { console.error('FIREBASE_SERVICE_ACCOUNT fehlt.'); process.exit(1); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const fcm = getMessaging();
const APP_URL = process.env.APP_URL || './';

const list = (tasks, max = 4) => {
  const names = tasks.slice(0, max).map((t) => t.title);
  return names.join(', ') + (tasks.length > max ? ` und ${tasks.length - max} weitere` : '');
};

function message(mode, tasks, done, members, t) {
  const g = groupTasks(tasks, t);
  if (mode === 'morning') {
    const open = [...g.overdue, ...g.today];
    if (!open.length) return null;
    return {
      title: `Heute im Haushalt: ${open.length} ${open.length === 1 ? 'Aufgabe' : 'Aufgaben'}`,
      body: (g.overdue.length ? `${g.overdue.length} überfällig! ` : '') + list(open),
    };
  }
  if (mode === 'evening') {
    const open = [...g.overdue, ...g.today];
    if (!open.length) return null;
    return { title: `Noch offen: ${open.length}`, body: `${list(open)}. Schafft ihr das noch, oder verschieben?` };
  }
  const p = periods(mode === 'week' ? t : addDays(t, -1)); // Monatsbilanz am 1. für den Vormonat
  const per = mode === 'week' ? p.week : p.month;
  const rows = stats(done, members, per.from, per.to).sort((a, b) => b.points - a.points);
  const total = rows.reduce((a, r) => a + r.points, 0);
  if (!total) return null;
  const parts = rows.map((r) => `${r.name} ${Math.round(r.points)} P (${Math.round((r.points / total) * 100)} %)`);
  return { title: mode === 'week' ? 'Eure Wochenbilanz 🏠' : `Bilanz ${per.label} 🏠`, body: `${parts.join(' · ')}. Danke euch beiden!` };
}

const t = today();
if (mode === 'month' && t.slice(8) !== '01') { console.log('Nicht der Monatserste, nichts zu tun.'); process.exit(0); }

const households = await db.collection('households').get();
let sent = 0;
for (const h of households.docs) {
  const hd = h.data();
  const members = (hd.members || []).map((uid) => ({ uid, name: (hd.memberNames || {})[uid] || '?' }));
  const tasks = (await h.ref.collection('tasks').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const since = addDays(weekStart(t), -40);
  const done = (await h.ref.collection('done').where('date', '>=', since).get()).docs.map((d) => d.data());
  const msg = message(mode, tasks, done, members, t);
  if (!msg) continue;
  for (const m of members) {
    const uref = db.collection('users').doc(m.uid);
    const tokens = ((await uref.get()).data() || {}).tokens || [];
    if (!tokens.length) continue;
    const res = await fcm.sendEachForMulticast({
      tokens,
      notification: msg,
      webpush: { notification: { ...msg, icon: 'icons/icon-192.png', tag: `haushalt-${mode}` }, ...(APP_URL.startsWith('https') ? { fcmOptions: { link: APP_URL } } : {}) },
      data: { ...msg, tag: `haushalt-${mode}`, url: APP_URL },
    });
    sent += res.successCount;
    // Ungültige Geräte-Tokens (z. B. App gelöscht) aufräumen
    const bad = res.responses.map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code || '') ? tokens[i] : null)).filter(Boolean);
    if (bad.length) await uref.update({ tokens: FieldValue.arrayRemove(...bad) });
  }
}
console.log(`Modus ${mode}: ${sent} Erinnerung(en) verschickt.`);
