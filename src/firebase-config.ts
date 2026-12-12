import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

if (import.meta.env.MODE === 'emulator')
  Object.assign(firebaseConfig, {
    projectId: 'demo-tienda',
    databaseURL: 'https://demo-tienda-default-rtdb.firebaseio.com',
    storageBucket: 'demo-tienda.appspot.com',
    apiKey: 'demo-key',
    authDomain: 'demo-tienda.firebaseapp.com',
    appId: 'demo',
    messagingSenderId: '1234',
  });

const requiredConfigKeys = [
  'apiKey',
  'authDomain',
  'databaseURL',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
] as const satisfies readonly (keyof FirebaseOptions)[];

export const missingFirebaseConfigKeys = requiredConfigKeys.filter((key) => {
  const value = firebaseConfig[key];
  return typeof value !== 'string' || value.trim() === '';
});

export const isFirebaseConfigured = missingFirebaseConfigKeys.length === 0;

export const app: FirebaseApp | undefined = isFirebaseConfigured
  ? initializeApp(firebaseConfig)
  : undefined;

export const auth: Auth | undefined = app ? getAuth(app) : undefined;
export const database: Database | undefined = app ? getDatabase(app) : undefined;
export const storage: FirebaseStorage | undefined = app ? getStorage(app) : undefined;

import { connectAuthEmulator } from 'firebase/auth';
import { connectDatabaseEmulator } from 'firebase/database';
import { connectStorageEmulator } from 'firebase/storage';
export const emulate = import.meta.env.MODE === 'emulator';
if (emulate && auth && database && storage) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(database, '127.0.0.1', 9000);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
