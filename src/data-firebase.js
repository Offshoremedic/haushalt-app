// Datenanbindung an Firebase (Anmeldung, Datenbank, Push)
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendPasswordResetEmail, setPersistence, browserLocalPersistence,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc,
  collection, onSnapshot, query, where, arrayUnion, arrayRemove, serverTimestamp,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { firebaseConfig, vapidKey } from './config.js';
import { today, addDays, nextDue } from './logic.js';

export function createStore(onChange) {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence);
  let db;
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache() });
  } catch (e) {
    db = initializeFirestore(app, {});
  }

  const state = { ready: false, user: null, profile: null, household: null, tasks: [], done: [] };
  let unsubs = [];
  const emit = () => onChange({ ...state });
  const clear = () => { unsubs.forEach((u) => u()); unsubs = []; };

  function watchHousehold(hid) {
    clear();
    const hRef = doc(db, 'households', hid);
    unsubs.push(onSnapshot(hRef, (s) => {
      const d = s.data();
      if (!d) return;
      state.household = {
        id: hid, name: d.name,
        members: (d.members || []).map((uid) => ({ uid, name: (d.memberNames || {})[uid] || '?' })),
      };
      emit();
    }));
    unsubs.push(onSnapshot(collection(hRef, 'tasks'), (s) => {
      state.tasks = s.docs.map((x) => ({ id: x.id, ...x.data() }));
      emit();
    }));
    const since = addDays(today(), -100);
    unsubs.push(onSnapshot(query(collection(hRef, 'done'), where('date', '>=', since)), (s) => {
      state.done = s.docs.map((x) => ({ id: x.id, ...x.data() }))
        .sort((a, b) => (b.date + (b.atMs || 0)).localeCompare(a.date + (a.atMs || 0)));
      emit();
    }));
  }

  onAuthStateChanged(auth, async (user) => {
    clear();
    state.user = user ? { uid: user.uid, email: user.email } : null;
    state.profile = null; state.household = null; state.tasks = []; state.done = [];
    if (user) {
      const p = await getDoc(doc(db, 'users', user.uid));
      state.profile = p.exists() ? p.data() : {};
      if (state.profile.householdId) watchHousehold(state.profile.householdId);
    }
    state.ready = true;
    emit();
  });

  const hRef = () => doc(db, 'households', state.household.id);
  const uid = () => auth.currentUser.uid;

  return {
    demo: false,
    signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
    signUp: (email, pw) => createUserWithEmailAndPassword(auth, email, pw),
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    signOut: () => signOut(auth),

    async createHousehold(name, myName) {
      const ref = doc(collection(db, 'households'));
      await setDoc(ref, { name, members: [uid()], memberNames: { [uid()]: myName }, createdAt: serverTimestamp() });
      await setDoc(doc(db, 'users', uid()), { householdId: ref.id, name: myName }, { merge: true });
      state.profile = { ...state.profile, householdId: ref.id, name: myName };
      watchHousehold(ref.id);
    },
    async joinHousehold(hid, myName) {
      const ref = doc(db, 'households', hid);
      const s = await getDoc(ref);
      if (!s.exists()) throw new Error('Diesen Haushalt gibt es nicht. Ist der Einladungslink vollständig?');
      const d = s.data();
      if (!(d.members || []).includes(uid())) {
        await updateDoc(ref, { members: arrayUnion(uid()), [`memberNames.${uid()}`]: myName });
      }
      // Bisherigen eigenen Haushalt verlassen (damit keine doppelten Erinnerungen kommen)
      const old = state.profile && state.profile.householdId;
      if (old && old !== hid) {
        try { await updateDoc(doc(db, 'households', old), { members: arrayRemove(uid()) }); } catch (e) { console.warn(e); }
      }
      await setDoc(doc(db, 'users', uid()), { householdId: hid, name: myName }, { merge: true });
      state.profile = { ...state.profile, householdId: hid, name: myName };
      watchHousehold(hid);
    },
    async setName(name) {
      await updateDoc(hRef(), { [`memberNames.${uid()}`]: name });
      await setDoc(doc(db, 'users', uid()), { name }, { merge: true });
    },

    async saveTask(task) {
      const { id, ...data } = task;
      if (id) await setDoc(doc(hRef(), 'tasks', id), data, { merge: true });
      else await addDoc(collection(hRef(), 'tasks'), { ...data, active: true, createdBy: uid(), createdAt: serverTimestamp() });
    },
    deleteTask: (id) => deleteDoc(doc(hRef(), 'tasks', id)),

    // Aufgabe erledigen. by = Liste von uids. Gibt Infos zum Rückgängigmachen zurück.
    async complete(task, by) {
      const t = today();
      const names = Object.fromEntries(state.household.members.map((m) => [m.uid, m.name]));
      const entry = {
        taskId: task.id, title: task.title, effort: task.effort || 1, by,
        byNames: Object.fromEntries(by.map((u) => [u, names[u] || '?'])),
        date: t, at: serverTimestamp(), atMs: Date.now(), recordedBy: uid(),
      };
      const ref = await addDoc(collection(hRef(), 'done'), entry);
      const before = { due: task.due || null, active: task.active !== false };
      const nd = nextDue(task, t);
      await updateDoc(doc(hRef(), 'tasks', task.id), nd ? { due: nd, lastDone: t } : { active: false, lastDone: t });
      return { doneId: ref.id, taskId: task.id, before };
    },
    async undo(info) {
      await deleteDoc(doc(hRef(), 'done', info.doneId));
      await updateDoc(doc(hRef(), 'tasks', info.taskId), { due: info.before.due, active: info.before.active });
    },
    deleteDone: (id) => deleteDoc(doc(hRef(), 'done', id)),

    async pushSupported() {
      try { return ('serviceWorker' in navigator) && ('Notification' in window) && (await isSupported()); } catch { return false; }
    },
    async enablePush() {
      if (vapidKey.startsWith('HIER')) throw new Error('Erinnerungen sind noch nicht fertig eingerichtet (Schlüssel fehlt).');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt. Du kannst das in den iPhone-Einstellungen unter Mitteilungen ändern.');
      const reg = await navigator.serviceWorker.ready;
      const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
      await setDoc(doc(db, 'users', uid()), { tokens: arrayUnion(token) }, { merge: true });
      return true;
    },
  };
}
