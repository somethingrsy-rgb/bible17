// 파이어베이스 연결. 고친 뒤에는 이 폴더에서 `npm run build` 로 ../firebase.js 를 다시 만든다.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator,
  setPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, deleteUser
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  collection, doc, query, where, onSnapshot, setDoc, deleteDoc, deleteField
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

// 웹 앱용 공개 식별값이다 (비밀 아님). 접근은 firestore.rules / storage.rules 가 막는다.
const app = initializeApp({
  apiKey: 'AIzaSyAeUig6ocGXAly4W8JHEAM0iK5UCst0dIM',
  authDomain: 'bible17.firebaseapp.com',
  projectId: 'bible17',
  storageBucket: 'bible17.firebasestorage.app',
  messagingSenderId: '414935460112',
  appId: '1:414935460112:web:b6ce0d2836dd1a2ada9d95'
});
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const files = getStorage(app);
if (EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(files, '127.0.0.1', 9199);
}

// 이메일을 받지 않으므로 이름을 주소 꼴로 바꿔 계정으로 쓴다. key = 'u' + base32(이름)
const DOMAIN = '@bible17.firebaseapp.com';
function keyOf(name) {
  const A = 'abcdefghijklmnopqrstuvwxyz234567';
  let bits = 0, acc = 0, out = 'u';
  for (const x of new TextEncoder().encode(name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase())) {
    acc = (acc << 8 | x) & 0xffff; bits += 8;
    while (bits >= 5) { bits -= 5; out += A[acc >> bits & 31]; }
  }
  return bits ? out + A[acc << 5 - bits & 31] : out;
}
const me = () => { const e = auth.currentUser && auth.currentUser.email; return e ? e.split('@')[0] : null; };
const fail = code => Object.assign(new Error(code), { code });

let userCb = null, busy = false, ready = false;
const emit = () => { if (ready && !busy && userCb) userCb(me()); };
onAuthStateChanged(auth, () => { ready = true; emit(); });
async function during(fn) { busy = true; try { return await fn(); } finally { busy = false; emit(); } }
const keepMode = keep => setPersistence(auth, keep ? indexedDBLocalPersistence : browserSessionPersistence);

const mine = () => doc(db, 'members', me());
window.FB = {
  onUser(cb) { userCb = cb; emit(); },
  login: (name, pw, keep) => during(async () => {
    await keepMode(keep);
    await signInWithEmailAndPassword(auth, keyOf(name) + DOMAIN, pw);
  }),
  join: (name, pw, code, keep) => during(async () => {
    await keepMode(keep);
    const email = keyOf(name) + DOMAIN;
    let fresh = true;
    try { await createUserWithEmailAndPassword(auth, email, pw); }
    catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw e;
      // 가입이 중간에 끊긴 사람은 같은 비밀번호로 이어서 가입한다
      fresh = false;
      try { await signInWithEmailAndPassword(auth, email, pw); }
      catch (e2) { throw /credential|password/.test(e2.code) ? fail('name-taken') : e2; }
    }
    try { await setDoc(doc(db, 'joins', me()), { uid: auth.currentUser.uid, code: code.normalize('NFC').trim() }); }
    catch (e) {
      try { if (fresh) await deleteUser(auth.currentUser); } catch {}
      try { await signOut(auth); } catch {}
      throw e.code === 'permission-denied' ? fail('bad-code') : e;
    }
  }),
  logout: () => signOut(auth),
  watchMembers: (cb, err) => onSnapshot(collection(db, 'members'), { includeMetadataChanges: true }, s =>
    cb(new Map(s.docs.map(d => [d.id, d.data()])), s.metadata.fromCache), err),
  // c: { 'gen-1': 시각 } 를 내 기록에 더한다. 값이 null 이면 지운다
  stamp: (n, c) => setDoc(mine(), { n, u: Date.now(), c: Object.fromEntries(Object.entries(c).map(([k, t]) => [k, t == null ? deleteField() : t])) }, { merge: true }),
  watchRecs: (k, cb, err) => onSnapshot(query(collection(db, 'recs'), where('k', '==', k)), s => cb(s.docs.map(d => d.data())), err),
  async upload(n, k, blob, type, onProgress) {
    const by = me(), up = uploadBytesResumable(ref(files, 'rec/' + by + '/' + k), blob, { contentType: type });
    up.on('state_changed', s => onProgress(Math.round(s.bytesTransferred / s.totalBytes * 100)), () => {});
    await up;
    await setDoc(doc(db, 'recs', k + '_' + by), { k, by, n, t: Date.now(), size: blob.size });
  },
  recUrl: (by, k) => getDownloadURL(ref(files, 'rec/' + by + '/' + k)),
  async unshare(k) {
    try { await deleteObject(ref(files, 'rec/' + me() + '/' + k)); } catch (e) { if (e.code !== 'storage/object-not-found') throw e; }
    await deleteDoc(doc(db, 'recs', k + '_' + me()));
  }
};
