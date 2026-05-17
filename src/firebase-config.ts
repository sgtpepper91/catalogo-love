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
