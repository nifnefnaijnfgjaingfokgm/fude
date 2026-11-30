// Accounts (optional). Firebase Authentication handles sign-in, email verification and password resets;
// Firestore keeps a copy of each verified user's progress so it syncs between devices.
// Firebase is only loaded for people who open the account page or are already signed in.
import * as S from './store.js?v=20261130174921';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
// A Firebase web config is public by design: access is controlled by the security rules (users/{uid}, own data only, verified email).
const CONFIG = {
  apiKey: 'AIzaSyDBauaZ-_U0nVcuYmm3VpzoFA1dP6n2cjQ', authDomain: 'fude-kanji.firebaseapp.com', projectId: 'fude-kanji',
  storageBucket: 'fude-kanji.firebasestorage.app', messagingSenderId: '329864065465', appId: '1:329864065465:web:fbed9e51529a14212e4668',
};
const FLAG = 'fude.account', CHUNK = 250000; // characters per stored part (Firestore documents hold up to 1 MiB)

let fb = null, loading = null;
export const acct = { user: null, sync: 'off', syncedAt: 0, error: '' };
const listeners = new Set();
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });

/** Load Firebase (once). */
export function load() {
  return loading ??= (async () => {
    const [App, A, F] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const app = App.initializeApp(CONFIG), auth = A.getAuth(app), db = F.getFirestore(app);
    fb = { auth, db, A, F };
    A.onAuthStateChanged(auth, u => {
      acct.user = u; acct.error = '';
      u ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG);
      if (u?.emailVerified) startSync(); else stopSync();
      emit();
    });
    await auth.authStateReady();
    return fb;
  })().catch(e => { loading = null; throw e; });
}
/** On page load: reconnect only if this browser was signed in before. */
export function boot() { if (localStorage.getItem(FLAG)) load().catch(e => { acct.error = 'Could not reach the account service.'; console.error(e); emit(); }); }
export const signedIn = () => !!acct.user;
export const wasSignedIn = () => !!localStorage.getItem(FLAG);

/* ---------- Sign-in and account actions ---------- */
const back = () => ({ url: location.origin + location.pathname + '#/settings?s=account' });
const MESSAGES = {
  'auth/invalid-email': 'That email address doesn\'t look right.',
  'auth/missing-password': 'Type your password.',
  'auth/invalid-credential': 'The email or password is wrong.',
  'auth/wrong-password': 'The password is wrong.',
  'auth/user-not-found': 'There is no account with that email.',
  'auth/email-already-in-use': 'There is already an account with that email. Sign in instead, or reset its password.',
  'auth/weak-password': 'Choose a longer password: at least 8 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'No connection to the account service. Check your internet connection.',
  'auth/requires-recent-login': 'For your safety, type your current password again first.',
  'auth/user-disabled': 'This account has been turned off.',
  'auth/unauthorized-continue-uri': 'Emails can\'t link back to this address. Use the site at its normal address.',
  'auth/operation-not-allowed': 'This kind of sign-in isn\'t turned on.',
  'permission-denied': 'The server refused: verify your email first.',
  'unavailable': 'The sync service is offline right now. Your progress is still saved in this browser.',
};
export const message = e => MESSAGES[e?.code] || MESSAGES[e?.code?.replace(/^firestore\//, '')] || (e?.message ? e.message.replace(/^Firebase: |\s*\(.*\)\.?$/g, '') : 'Something went wrong.');

export async function register(email, password, name) {
  const { auth, A } = await load();
  const { user } = await A.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name?.trim()) await A.updateProfile(user, { displayName: name.trim().slice(0, 40) });
  await A.sendEmailVerification(user, back());
  emit(); return user;
}
export async function signIn(email, password) { const { auth, A } = await load(); return (await A.signInWithEmailAndPassword(auth, email.trim(), password)).user; }
export async function signOut() {
  await flush().catch(() => {});
  const { auth, A } = await load(); stopSync(); await A.signOut(auth);
}
export async function resetPassword(email) { const { auth, A } = await load(); await A.sendPasswordResetEmail(auth, email.trim(), back()); }
export async function resendVerification() { const { auth, A } = await load(); await A.sendEmailVerification(auth.currentUser, back()); }
/** After the user clicks the link in their email: refresh, so the new "verified" status (and token) is used. */
export async function checkVerified() {
  const { auth } = await load(); const u = auth.currentUser; if (!u) return false;
  await u.reload(); await u.getIdToken(true);
  acct.user = auth.currentUser;
  if (acct.user.emailVerified) startSync();
  emit(); return acct.user.emailVerified;
}
const reauth = async password => { const { auth, A } = await load(); const u = auth.currentUser; await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, password)); return u; };
export async function setName(name) { const { auth, A } = await load(); await A.updateProfile(auth.currentUser, { displayName: name.trim().slice(0, 40) }); emit(); }
export async function changePassword(current, next) { const { A } = await load(); const u = await reauth(current); await A.updatePassword(u, next); }
/** The address only changes once the user clicks the link sent to the new one. */
export async function changeEmail(password, email) { const { A } = await load(); const u = await reauth(password); await A.verifyBeforeUpdateEmail(u, email.trim(), back()); }
export async function deleteAccount(password) {
  const { db, F, A } = await load(); const u = await reauth(password);
  stopSync();
  const parts = await F.getDocs(F.collection(db, 'users', u.uid, 'parts'));
  const b = F.writeBatch(db); parts.forEach(d => b.delete(d.ref)); b.delete(F.doc(db, 'users', u.uid)); await b.commit();
  localStorage.removeItem('fude.sync.' + u.uid);
  await A.deleteUser(u);
}

/* ---------- Feedback ----------
   feedback/{id}: { type, text, email?, page, version, at, uid? }. Anyone can send one; nobody can read them from the site
   (the site's owner reads them in the Firebase console). */
export async function sendFeedback({ type, text, email, page, version }) {
  const { db, F, auth } = await load();
  const d = { type, text: text.trim().slice(0, 2000), page: String(page).slice(0, 200), version: String(version).slice(0, 40), at: F.serverTimestamp() };
  if (email?.trim()) d.email = email.trim().slice(0, 200);
  if (auth.currentUser) d.uid = auth.currentUser.uid;
  await F.addDoc(F.collection(db, 'feedback'), d);
}

/* ---------- Sync ----------
   users/{uid}: { n, at, size }   users/{uid}/parts/{i}: { d }   (the saved progress as JSON, cut into parts)
   Each browser remembers which cloud version it last matched, and whether it has changed since:
   only this browser changed → upload; only the cloud changed → download; both → merge, then upload. */
let timer = null, busy = null, unhook = null, polling = null;
const metaKey = () => 'fude.sync.' + acct.user.uid;
const meta = () => { try { return JSON.parse(localStorage.getItem(metaKey())) || {}; } catch { return {}; } };
const setMeta = m => localStorage.setItem(metaKey(), JSON.stringify({ ...meta(), ...m }));
const status = (s, error = '') => { acct.sync = s; acct.error = error; emit(); };

function startSync() {
  if (unhook) return;
  unhook = S.onSave(() => { if (!acct.user?.emailVerified || S.loadingRemote) return; setMeta({ dirty: true }); clearTimeout(timer); timer = setTimeout(() => syncNow().catch(() => {}), 4000); });
  addEventListener('visibilitychange', onVisible); addEventListener('pagehide', onHide);
  polling = setInterval(() => { if (document.visibilityState === 'visible') syncNow().catch(() => {}); }, 120000);
  syncNow().catch(() => {});
}
function stopSync() { unhook?.(); unhook = null; clearTimeout(timer); clearInterval(polling); removeEventListener('visibilitychange', onVisible); removeEventListener('pagehide', onHide); acct.sync = 'off'; }
function onVisible() { if (document.visibilityState === 'visible') syncNow().catch(() => {}); else flush().catch(() => {}); }
function onHide() { flush().catch(() => {}); }
/** Upload now if this browser has changes waiting. */
export async function flush() { if (acct.user?.emailVerified && meta().dirty) await syncNow(); }

export function syncNow() {
  if (!acct.user?.emailVerified) return Promise.resolve();
  return busy ??= (async () => {
    const { db, F } = await load(), uid = acct.user.uid, m = meta();
    status('syncing');
    try {
      const head = await F.getDoc(F.doc(db, 'users', uid)), cloud = head.exists() ? head.data() : null;
      const cloudChanged = cloud && cloud.at !== m.at, mine = m.dirty || (!m.at && S.hasProgress());
      if (cloud && cloudChanged) {
        const remote = await download(uid, cloud);
        if (!mine) S.loadRemote(remote);                     // only the cloud changed
        else S.loadRemote(S.mergeStates(S.state, remote));   // both changed (or first sign-in here with guest progress)
        if (!mine) { setMeta({ at: cloud.at, dirty: false }); acct.syncedAt = Date.now(); return status('synced'); }
      }
      if (mine || !cloud) await upload(uid, cloud);
      else setMeta({ dirty: false });
      acct.syncedAt = Date.now(); status('synced');
    } catch (e) { console.error(e); status('error', message(e)); throw e; }
    finally { busy = null; }
  })();
}
async function download(uid, cloud) {
  const { db, F } = fb, snap = await F.getDocs(F.collection(db, 'users', uid, 'parts')), parts = [];
  snap.forEach(d => parts[+d.id] = d.data().d);
  const text = parts.slice(0, cloud.n).join('');
  if (parts.slice(0, cloud.n).some(p => typeof p !== 'string')) throw new Error('The saved progress in your account is incomplete. Try again in a moment.');
  return JSON.parse(text);
}
async function upload(uid, cloud) {
  const { db, F } = fb, text = JSON.stringify(S.state), n = Math.max(1, Math.ceil(text.length / CHUNK)), at = Date.now();
  const b = F.writeBatch(db);
  for (let i = 0; i < n; i++) b.set(F.doc(db, 'users', uid, 'parts', String(i)), { d: text.slice(i * CHUNK, (i + 1) * CHUNK) });
  for (let i = n; i < (cloud?.n || 0); i++) b.delete(F.doc(db, 'users', uid, 'parts', String(i)));
  b.set(F.doc(db, 'users', uid), { n, at, size: text.length });
  await b.commit();
  setMeta({ at, dirty: false });
}
