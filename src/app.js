import { createStore as createDemoStore } from './data-demo.js';
import { createStore as createFirebaseStore } from './data-firebase.js';
import { firebaseConfig } from './config.js';
import {
  today, dueText, longDate, repeatText, groupTasks, periods, stats, diffDays, EFFORT,
} from './logic.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const notConfigured = firebaseConfig.apiKey.startsWith('HIER');
const isDemo = notConfigured || params.has('demo') || localStorage.getItem('haushalt-mode') === 'demo';
if (params.has('demo')) localStorage.setItem('haushalt-mode', 'demo');
if (params.has('join')) localStorage.setItem('haushalt-join', params.get('join'));
if (params.has('wand')) localStorage.setItem('haushalt-wall', '1');

let S = { ready: false };
let store;
let tab = 'today';
let wall = localStorage.getItem('haushalt-wall') === '1';
const app = $('#app');

async function boot() {
  store = (isDemo ? createDemoStore : createFirebaseStore)((s) => { S = s; render(); });
  if ('serviceWorker' in navigator && !isDemo) navigator.serviceWorker.register('./sw.js').catch(() => {});
  // Datum aktuell halten (z. B. iPad läuft über Nacht)
  let day = today();
  setInterval(() => { if (today() !== day) { day = today(); render(); } if (wall) renderClock(); }, 30000);
}

// ---------- Hilfen ----------
function toast(msg, action, fn) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  el.classList.add('show');
  clearTimeout(el._t);
  if (action) $('button', el).onclick = () => { el.classList.remove('show'); fn(); };
  el._t = setTimeout(() => el.classList.remove('show'), 6000);
}
function showError(e) {
  console.error(e);
  const map = {
    'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
    'auth/wrong-password': 'Das Passwort stimmt nicht.',
    'auth/user-not-found': 'Zu dieser E-Mail gibt es noch kein Konto.',
    'auth/email-already-in-use': 'Diese E-Mail hat schon ein Konto. Bitte anmelden.',
    'auth/weak-password': 'Das Passwort muss mindestens 6 Zeichen haben.',
    'auth/invalid-email': 'Die E-Mail-Adresse sieht nicht richtig aus.',
    'permission-denied': 'Keine Berechtigung. Bist du im richtigen Haushalt?',
  };
  toast(map[e.code] || e.message || 'Da ist etwas schiefgegangen.');
}
function sheet(html, onMount) {
  const el = $('#sheet');
  el.innerHTML = `<div class="sheet-bg"></div><div class="sheet-box">${html}</div>`;
  el.classList.add('show');
  $('.sheet-bg', el).onclick = closeSheet;
  onMount && onMount($('.sheet-box', el));
}
function closeSheet() { $('#sheet').classList.remove('show'); $('#sheet').innerHTML = ''; }
const members = () => (S.household ? S.household.members : []);
const myUid = () => S.user && S.user.uid;
const nameOf = (e) => (Array.isArray(e.by) ? e.by : [e.by]).map((u) => (e.byNames || {})[u] || members().find((m) => m.uid === u)?.name || '?').join(' & ');
const colorOf = (uid) => {
  const i = members().findIndex((m) => m.uid === uid);
  return ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'][i < 0 ? 3 : i % 4];
};

const agoText = (d) => { const n = -diffDays(d, today()); return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`; };

// Haushalts-ID aus eingefügtem Link oder Code holen
const parseJoin = (txt) => {
  const v = String(txt || '').trim();
  const m = v.match(/join=([A-Za-z0-9]{10,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9]{10,}$/.test(v) ? v : null;
};
async function joinFlow(code, name) {
  const hid = parseJoin(code);
  if (!hid) return toast('Das sieht nicht nach einem Einladungslink aus. Bitte den ganzen Link einfügen.');
  if (S.household && S.household.id === hid) { localStorage.removeItem('haushalt-join'); render(); return toast('Du bist schon in diesem Haushalt.'); }
  try {
    await store.joinHousehold(hid, name);
    localStorage.removeItem('haushalt-join');
    history.replaceState(null, '', location.pathname);
    tab = 'today';
    toast('Willkommen im gemeinsamen Haushalt! 🏠');
  } catch (e) { showError(e); }
}

// ---------- Erledigen ----------
function askWho(task) {
  const ms = members();
  const btns = ms.map((m) => `<button class="who" data-by="${m.uid}" style="--c:${colorOf(m.uid)}">${esc(m.name)}${m.uid === myUid() && !wall ? ' <small>(ich)</small>' : ''}</button>`).join('');
  sheet(`
    <h2>${esc(task.title)}</h2>
    <p class="muted">Wer hat's gemacht?</p>
    <div class="who-grid">${btns}${ms.length > 1 ? `<button class="who both" data-by="${ms.map((m) => m.uid).join(',')}">Zusammen</button>` : ''}</div>
    <button class="link" data-close>Abbrechen</button>`, (box) => {
    box.querySelectorAll('.who').forEach((b) => { b.onclick = () => { closeSheet(); doComplete(task, b.dataset.by.split(',')); }; });
    $('[data-close]', box).onclick = closeSheet;
  });
}
async function doComplete(task, by) {
  try {
    const info = await store.complete(task, by);
    toast(`„${task.title}" erledigt ✓`, 'Rückgängig', () => store.undo(info).catch(showError));
  } catch (e) { showError(e); }
}

// ---------- Aufgabe anlegen / bearbeiten ----------
function editTask(task) {
  const t = task || { title: '', repeat: { every: 1, unit: 'week' }, due: today(), effort: 2 };
  const r = t.repeat || { every: 1, unit: 'week' };
  sheet(`
    <h2>${task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</h2>
    <form id="tf">
      <label>Was ist zu tun?<input name="title" required maxlength="80" value="${esc(t.title)}" placeholder="z. B. Bad putzen"></label>
      <div class="seg" id="kind">
        <button type="button" data-k="once" class="${t.repeat ? '' : 'on'}">Einmalig</button>
        <button type="button" data-k="rep" class="${t.repeat ? 'on' : ''}">Wiederkehrend</button>
      </div>
      <div id="repbox" ${t.repeat ? '' : 'hidden'}>
        <div class="row">
          <span>alle</span>
          <input name="every" type="number" min="1" max="365" value="${esc(r.every)}" inputmode="numeric">
          <select name="unit">
            <option value="day" ${r.unit === 'day' ? 'selected' : ''}>Tage</option>
            <option value="week" ${r.unit === 'week' ? 'selected' : ''}>Wochen</option>
            <option value="month" ${r.unit === 'month' ? 'selected' : ''}>Monate</option>
          </select>
        </div>
        <label class="check"><input type="checkbox" name="fixed" ${r.fixed ? 'checked' : ''}> Fester Termin (z. B. Müllabfuhr). Sonst zählt der nächste Termin ab dem Tag, an dem es erledigt wurde.</label>
      </div>
      <label>${t.repeat ? 'Nächstes Mal fällig am' : 'Fällig am'}<input name="due" type="date" value="${esc(t.due || '')}"></label>
      <div class="lbl">Aufwand (zählt für die Bilanz)</div>
      <div class="seg" id="effort">
        ${[1, 2, 3].map((n) => `<button type="button" data-e="${n}" class="${Number(t.effort || 1) === n ? 'on' : ''}">${'●'.repeat(n)} ${EFFORT[n]}</button>`).join('')}
      </div>
      <button class="primary" type="submit">Speichern</button>
      ${task ? '<button class="danger link" type="button" id="del">Aufgabe löschen</button>' : ''}
      <button class="link" type="button" data-close>Abbrechen</button>
    </form>`, (box) => {
    let kind = t.repeat ? 'rep' : 'once';
    let effort = Number(t.effort || 1);
    box.querySelectorAll('#kind button').forEach((b) => { b.onclick = () => {
      kind = b.dataset.k;
      box.querySelectorAll('#kind button').forEach((x) => x.classList.toggle('on', x === b));
      $('#repbox', box).hidden = kind !== 'rep';
    }; });
    box.querySelectorAll('#effort button').forEach((b) => { b.onclick = () => {
      effort = Number(b.dataset.e);
      box.querySelectorAll('#effort button').forEach((x) => x.classList.toggle('on', x === b));
    }; });
    $('[data-close]', box).onclick = closeSheet;
    if (task) $('#del', box).onclick = async () => {
      if (!confirm(`„${task.title}" wirklich löschen? Die bisherige Bilanz bleibt erhalten.`)) return;
      closeSheet(); store.deleteTask(task.id).catch(showError);
    };
    $('#tf', box).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const data = {
        title: f.get('title').trim(),
        due: f.get('due') || (kind === 'rep' ? today() : null),
        effort,
        repeat: kind === 'rep' ? { every: Math.max(1, Number(f.get('every')) || 1), unit: f.get('unit'), fixed: !!f.get('fixed') } : null,
        active: true,
      };
      if (task) data.id = task.id;
      closeSheet();
      try { await store.saveTask(data); toast(task ? 'Gespeichert' : 'Aufgabe angelegt'); } catch (e) { showError(e); }
    };
  });
}

// ---------- Bausteine ----------
function taskRow(task, t, big) {
  const d = task.due ? diffDays(task.due, t) : 0;
  const cls = task.due && d < 0 ? 'over' : '';
  return `<li class="task ${cls}" data-id="${task.id}">
    <button class="done-btn" aria-label="Erledigt"><span>✓</span></button>
    <div class="task-main" data-edit>
      <div class="task-title">${esc(task.title)}</div>
      <div class="task-meta"><span class="due">${esc(dueText(task.due, t))}</span> · ${esc(repeatText(task.repeat))}${big ? '' : ` · ${'●'.repeat(task.effort || 1)}`}</div>
    </div>
  </li>`;
}
function bindTasks(root) {
  root.querySelectorAll('.task').forEach((li) => {
    const task = S.tasks.find((x) => x.id === li.dataset.id);
    $('.done-btn', li).onclick = () => askWho(task);
    $('[data-edit]', li).onclick = () => (wall ? askWho(task) : editTask(task));
  });
}
function section(title, list, t, cls = '', big = false) {
  if (!list.length) return '';
  return `<h3 class="${cls}">${esc(title)} <span class="count">${list.length}</span></h3><ul class="tasks">${list.map((x) => taskRow(x, t, big)).join('')}</ul>`;
}
function balance(per, compact) {
  const rows = stats(S.done, members(), per.from, per.to);
  const total = rows.reduce((a, r) => a + r.points, 0);
  const max = Math.max(1, ...rows.map((r) => r.points));
  return `<div class="bal ${compact ? 'compact' : ''}">
    ${compact ? '' : `<div class="bal-head"><b>${esc(per.label)}</b><span class="muted">${Math.round(total)} Punkte gesamt</span></div>`}
    ${rows.map((r) => `<div class="bal-row">
      <div class="bal-name">${esc(r.name)}</div>
      <div class="bar"><div style="width:${(r.points / max) * 100}%;background:${colorOf(r.uid)}"></div></div>
      <div class="bal-num"><b>${Math.round(r.points * 10) / 10}</b> P<br><small>${r.count} Aufg.</small></div>
    </div>`).join('')}
    ${total ? `<div class="share">${rows.map((r) => `<span style="flex:${r.points || 0.0001};background:${colorOf(r.uid)}">${r.points ? Math.round((r.points / total) * 100) + '%' : ''}</span>`).join('')}</div>` : '<p class="muted">Noch nichts erledigt.</p>'}
  </div>`;
}

// ---------- Ansichten ----------
function viewToday() {
  const t = today();
  const g = groupTasks(S.tasks, t);
  const doneToday = S.done.filter((d) => d.date === t);
  const open = g.overdue.length + g.today.length;
  return `
    <header class="top"><div><div class="muted">${esc(longDate(t))}</div><h1>Heute</h1></div></header>
    <div class="summary ${open ? '' : 'ok'}">${open ? `<b>${open}</b> ${open === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} offen${g.overdue.length ? `, davon <b>${g.overdue.length}</b> überfällig` : ''}.` : 'Alles erledigt für heute. 🎉'}</div>
    ${section('Überfällig', g.overdue, t, 'red')}
    ${section('Heute', g.today, t)}
    ${section('Ohne Datum', g.nodate, t)}
    ${section('Nächste 7 Tage', g.soon, t, 'muted')}
    ${doneToday.length ? `<h3 class="muted">Heute schon erledigt <span class="count">${doneToday.length}</span></h3>
      <ul class="hist">${doneToday.map((d) => `<li><span>✓ ${esc(d.title)}</span><span class="muted">${esc(nameOf(d))}</span></li>`).join('')}</ul>` : ''}
  `;
}
function viewTasks() {
  const t = today();
  const all = S.tasks.filter((x) => x.active !== false).sort((a, b) => a.title.localeCompare(b.title));
  const rep = all.filter((x) => x.repeat);
  const once = all.filter((x) => !x.repeat);
  return `
    <header class="top"><h1>Alle Aufgaben</h1></header>
    <p class="muted small">Tippe auf eine Aufgabe, um sie zu bearbeiten.</p>
    ${section('Wiederkehrend', rep, t)}
    ${section('Einmalig', once, t)}
    ${all.length ? '' : '<p class="empty">Noch keine Aufgaben. Leg mit dem + unten rechts die erste an.</p>'}
  `;
}
function viewStats() {
  const p = periods(today());
  const recent = S.done.slice(0, 40);
  return `
    <header class="top"><h1>Bilanz</h1></header>
    <p class="muted small">Punkte nach Aufwand: klein 1, mittel 2, groß 3. Gemeinsam Erledigtes wird geteilt.</p>
    ${balance(p.week)}${balance(p.lastWeek)}${balance(p.month)}${balance(p.lastMonth)}
    <h3>Zuletzt erledigt</h3>
    <ul class="hist">${recent.map((d) => `<li data-id="${d.id}"><span>${esc(agoText(d.date))} · ${esc(d.title)}</span><span class="muted">${esc(nameOf(d))}</span></li>`).join('') || '<li class="muted">Noch nichts.</li>'}</ul>
    <p class="muted small">Falsch eingetragen? Tippe auf einen Eintrag, um ihn zu löschen.</p>
  `;
}
function viewMore() {
  const inv = S.household && !S.demo ? `${location.origin}${location.pathname}?join=${S.household.id}` : '';
  return `
    <header class="top"><h1>Einstellungen</h1></header>
    <div class="card">
      <b>Haushalt:</b> ${esc(S.household?.name)}<br>
      <b>Mitglieder:</b> ${members().map((m) => esc(m.name)).join(', ')}
    </div>
    ${inv ? `<div class="card"><b>Partner einladen</b><p class="small">Schick diesen Link per WhatsApp oder Nachricht. Dein Partner kopiert ihn und fügt ihn in der App ein (beim ersten Start oder unter Mehr).</p>
      <input readonly value="${esc(inv)}" id="inv"><button class="secondary" id="share">Link teilen / kopieren</button></div>` : ''}
    <div class="card"><b>Erinnerungen aufs Handy</b><p class="small" id="pushinfo">Morgens um 7 Uhr: was heute ansteht. Abends um 19 Uhr: was noch offen ist. Sonntags: die Wochenbilanz.</p>
      <button class="secondary" id="push">Erinnerungen einschalten</button></div>
    ${S.demo ? '' : `<div class="card"><b>Einem anderen Haushalt beitreten</b><p class="small">Hast du einen Einladungslink bekommen? Hier einfügen. Du wechselst dann in diesen Haushalt.</p>
      <input id="joincode" placeholder="Einladungslink hier einfügen" autocomplete="off"><button class="secondary" id="joinbtn">Beitreten</button></div>`}
    <div class="card"><b>Mein Name</b><div class="row"><input id="myname" value="${esc(members().find((m) => m.uid === myUid())?.name || '')}"><button class="secondary" id="savename">Ändern</button></div></div>
    <div class="card"><b>Wohnzimmer-Ansicht</b><p class="small">Für ein Tablet, das fest an der Wand steht: große Schrift, zeigt immer den aktuellen Stand.</p>
      <button class="secondary" id="wall">Wohnzimmer-Ansicht starten</button></div>
    <button class="link" id="logout">${S.demo ? 'Demo beenden' : 'Abmelden'}</button>
    <p class="muted small center">${S.demo ? 'Demo-Modus: Daten nur in diesem Browser.' : esc(S.user?.email)}</p>
  `;
}
function bindMore() {
  const inv = $('#inv');
  if (inv) $('#share').onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Unser Haushalt', text: 'Komm in unsere Haushalts-App! Wichtig fürs iPhone: Diesen Link kopieren und in der App unter „Mehr → Einem anderen Haushalt beitreten“ einfügen (bzw. beim ersten Start unter „Du hast einen Einladungslink bekommen?“).', url: inv.value });
      else { await navigator.clipboard.writeText(inv.value); toast('Link kopiert'); }
    } catch (e) { /* abgebrochen */ }
  };
  $('#push').onclick = async () => {
    if (S.demo) return toast('Im Demo-Modus gibt es keine Erinnerungen.');
    if (!(await store.pushSupported())) {
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      return toast(ios && !navigator.standalone ? 'Auf dem iPhone geht das nur, wenn die App auf dem Home-Bildschirm liegt: Teilen-Symbol > „Zum Home-Bildschirm", dann von dort öffnen.' : 'Dieses Gerät oder dieser Browser unterstützt keine Erinnerungen.');
    }
    try { await store.enablePush(); toast('Erinnerungen sind eingeschaltet ✓'); } catch (e) { showError(e); }
  };
  const jb = $('#joinbtn');
  if (jb) jb.onclick = () => {
    if (!parseJoin($('#joincode').value)) return toast('Das sieht nicht nach einem Einladungslink aus. Bitte den ganzen Link einfügen.');
    if (!confirm('In den anderen Haushalt wechseln? Deine bisherigen Aufgaben bleiben im alten Haushalt.')) return;
    joinFlow($('#joincode').value, members().find((m) => m.uid === myUid())?.name || 'Ich');
  };
  $('#savename').onclick = () => { const v = $('#myname').value.trim(); if (v) store.setName(v).then(() => toast('Name geändert')).catch(showError); };
  $('#wall').onclick = () => { localStorage.setItem('haushalt-wall', '1'); wall = true; render(); };
  $('#logout').onclick = () => { if (S.demo) localStorage.removeItem('haushalt-mode'); store.signOut(); };
}
function bindStats() {
  document.querySelectorAll('.hist li[data-id]').forEach((li) => {
    li.onclick = () => {
      const d = S.done.find((x) => x.id === li.dataset.id);
      if (d && confirm(`Eintrag „${d.title}" (${nameOf(d)}) aus der Bilanz löschen?`)) store.deleteDone(d.id).catch(showError);
    };
  });
}

// ---------- Wohnzimmer-Ansicht ----------
function renderClock() {
  const el = $('#clock');
  if (el) el.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
}
function viewWall() {
  const t = today();
  const g = groupTasks(S.tasks, t);
  const p = periods(t);
  const doneToday = S.done.filter((d) => d.date === t);
  const open = [...g.overdue, ...g.today];
  return `<div class="wall">
    <div class="wall-left">
      <div class="wall-head"><div><div class="wall-date">${esc(longDate(t))}</div><h1>Heute zu tun</h1></div><div id="clock" class="clock"></div></div>
      ${open.length ? `<ul class="tasks big">${open.map((x) => taskRow(x, t, true)).join('')}</ul>` : '<div class="wall-ok">Alles erledigt 🎉</div>'}
      ${g.soon.length ? `<h3 class="muted">Demnächst</h3><ul class="soonlist">${g.soon.slice(0, 6).map((x) => `<li><span>${esc(x.title)}</span><span class="muted">${esc(dueText(x.due, t))}</span></li>`).join('')}</ul>` : ''}
    </div>
    <div class="wall-right">
      <h2>Diese Woche</h2>${balance(p.week, true)}
      <h2>${esc(p.month.label)}</h2>${balance(p.month, true)}
      <h2>Heute erledigt</h2>
      <ul class="hist">${doneToday.map((d) => `<li><span>✓ ${esc(d.title)}</span><span class="muted">${esc(nameOf(d))}</span></li>`).join('') || '<li class="muted">Noch nichts</li>'}</ul>
      <button class="link exit" id="exitwall">Wohnzimmer-Ansicht verlassen</button>
    </div>
  </div>`;
}

// ---------- Anmeldung / Haushalt ----------
function viewLogin() {
  const joining = localStorage.getItem('haushalt-join');
  return `<div class="auth">
    <div class="logo">🏠</div><h1>Unser Haushalt</h1>
    <p class="muted">${joining ? 'Du wurdest in einen Haushalt eingeladen. Leg dir ein Konto an oder melde dich an.' : 'Melde dich an, um loszulegen.'}</p>
    <form id="af">
      <label>E-Mail<input name="email" type="email" autocomplete="email" required></label>
      <label>Passwort<input name="pw" type="password" autocomplete="current-password" minlength="6" required></label>
      <button class="primary" name="act" value="in">Anmelden</button>
      <button class="secondary" name="act" value="up">Neues Konto anlegen</button>
      <button class="link" type="button" id="forgot">Passwort vergessen?</button>
    </form>
    <button class="link" id="demo">Erst mal ausprobieren (Demo)</button>
  </div>`;
}
function bindLogin() {
  let act = 'in';
  document.querySelectorAll('#af button[name=act]').forEach((b) => { b.onclick = () => { act = b.value; }; });
  $('#af').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try { await (act === 'up' ? store.signUp : store.signIn)(f.get('email').trim(), f.get('pw')); } catch (e) { showError(e); }
  };
  $('#forgot').onclick = async () => {
    const email = $('#af [name=email]').value.trim();
    if (!email) return toast('Bitte zuerst die E-Mail eintragen.');
    try { await store.resetPassword(email); toast('E-Mail zum Zurücksetzen wurde verschickt.'); } catch (e) { showError(e); }
  };
  $('#demo').onclick = () => { location.href = location.pathname + '?demo'; };
}
function viewSetup() {
  const joining = localStorage.getItem('haushalt-join');
  return `<div class="auth">
    <div class="logo">🏠</div><h1>${joining ? 'Haushalt beitreten' : 'Haushalt anlegen'}</h1>
    <form id="sf">
      <label>Dein Vorname<input name="name" required maxlength="30" placeholder="so sieht ihn dein Partner"></label>
      ${joining ? '' : '<label>Name des Haushalts<input name="hh" required maxlength="40" value="Unser Haushalt"></label>'}
      <button class="primary">${joining ? 'Beitreten' : 'Anlegen'}</button>
    </form>
    ${joining ? '<button class="link" id="nojoin">Lieber einen eigenen Haushalt anlegen</button>' : `<p class="muted small">Dein Partner bekommt danach von dir einen Einladungslink (unter Mehr).</p>
    <div class="card" style="text-align:left;margin-top:24px"><b>Du hast einen Einladungslink bekommen?</b>
      <p class="small">Dann füge ihn hier ein, statt einen neuen Haushalt anzulegen:</p>
      <input id="joincode" placeholder="Link hier einfügen" autocomplete="off">
      <button class="secondary" id="joinbtn">Beitreten</button></div>`}
    <button class="link" id="logout">Abmelden</button>
  </div>`;
}
function bindSetup() {
  const joining = localStorage.getItem('haushalt-join');
  $('#sf').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      if (joining) return joinFlow(joining, f.get('name').trim());
      await store.createHousehold(f.get('hh').trim(), f.get('name').trim());
      localStorage.removeItem('haushalt-join');
      history.replaceState(null, '', location.pathname);
    } catch (e) { showError(e); }
  };
  const jb = $('#joinbtn');
  if (jb) jb.onclick = () => {
    const name = $('#sf [name=name]').value.trim();
    if (!name) return toast('Bitte oben zuerst deinen Vornamen eintragen.');
    joinFlow($('#joincode').value, name);
  };
  const nj = $('#nojoin');
  if (nj) nj.onclick = () => { localStorage.removeItem('haushalt-join'); render(); };
  $('#logout').onclick = () => store.signOut();
}

// ---------- Rendern ----------
function render() {
  document.body.classList.toggle('is-wall', wall && !!S.household);
  if (!S.ready) { app.innerHTML = '<div class="loading">Lädt …</div>'; return; }
  if (!S.user) { app.innerHTML = viewLogin(); bindLogin(); return; }
  if (!S.household) {
    if (S.profile && S.profile.householdId) { app.innerHTML = '<div class="loading">Lädt …</div>'; return; }
    app.innerHTML = viewSetup(); bindSetup(); return;
  }
  // Nach Einladungslink trotz bestehendem Haushalt: Hinweis ignorieren
  if (localStorage.getItem('haushalt-join') === S.household.id) localStorage.removeItem('haushalt-join');
  const pending = !S.demo && localStorage.getItem('haushalt-join');

  if (wall) {
    app.innerHTML = viewWall();
    bindTasks(app); renderClock();
    $('#exitwall').onclick = () => { localStorage.removeItem('haushalt-wall'); wall = false; render(); };
    return;
  }
  const views = { today: viewToday, tasks: viewTasks, stats: viewStats, more: viewMore };
  const y = window.scrollY;
  app.innerHTML = `<main>${pending && !wall ? `<div class="card invite"><b>Du wurdest in einen anderen Haushalt eingeladen.</b>
      <p class="small">Möchtest du dorthin wechseln? Deine bisherigen Aufgaben bleiben im alten Haushalt.</p>
      <button class="primary" id="pjoin">Ja, beitreten</button><button class="link" id="pno">Nein, hierbleiben</button></div>` : ''}${views[tab]()}</main>
    ${tab === 'today' || tab === 'tasks' ? '<button class="fab" id="add" aria-label="Neue Aufgabe">+</button>' : ''}
    <nav class="tabs">
      ${[['today', '☀︎', 'Heute'], ['tasks', '☰', 'Aufgaben'], ['stats', '▥', 'Bilanz'], ['more', '⚙︎', 'Mehr']].map(([k, i, l]) =>
        `<button data-tab="${k}" class="${tab === k ? 'on' : ''}"><span>${i}</span>${l}</button>`).join('')}
    </nav>`;
  window.scrollTo(0, y);
  bindTasks(app);
  const add = $('#add'); if (add) add.onclick = () => editTask(null);
  document.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; window.scrollTo(0, 0); render(); }; });
  if (pending && !wall) {
    $('#pjoin').onclick = () => joinFlow(pending, members().find((m) => m.uid === myUid())?.name || 'Ich');
    $('#pno').onclick = () => { localStorage.removeItem('haushalt-join'); render(); };
  }
  if (tab === 'more') bindMore();
  if (tab === 'stats') bindStats();
}

render();
boot().catch((e) => { app.innerHTML = `<div class="loading">Fehler beim Laden: ${esc(e.message)}</div>`; });
