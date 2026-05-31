/**
 * Initialisation du SDK Firebase côté client.
 * Expose : auth, db (Firestore), storage, functions.
 *
 * En mode dev (import.meta.env.DEV), branche automatiquement les SDK
 * sur les Emulators Firebase locaux (ports définis dans firebase.json).
 */
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getStorage, connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator, type Functions } from 'firebase/functions';

import { firebaseConfig, FIREBASE_FUNCTIONS_REGION } from './firebaseConfig';

// Initialisation idempotente (utile en mode HMR)
const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const storage: FirebaseStorage = getStorage(app);
export const functions: Functions = getFunctions(app, FIREBASE_FUNCTIONS_REGION);

// Branchement aux Emulators uniquement en développement local
// On utilise un flag global pour éviter une double-connexion lors du HMR
declare global {
  // eslint-disable-next-line no-var
  var __FIREBASE_EMULATORS_CONNECTED__: boolean | undefined;
}

if (import.meta.env.DEV && !globalThis.__FIREBASE_EMULATORS_CONNECTED__) {
  const host = '127.0.0.1';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
  connectStorageEmulator(storage, host, 9199);
  connectFunctionsEmulator(functions, host, 5001);
  globalThis.__FIREBASE_EMULATORS_CONNECTED__ = true;
  // eslint-disable-next-line no-console
  console.info('[Firebase] SDK branché sur les Emulators locaux.');
}

export default app;
