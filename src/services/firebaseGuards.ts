import { auth, database, storage } from '../firebase-config';

export function requireDatabase() {
  if (!database) {
    throw new Error('Firebase Realtime Database is not configured.');
  }

  return database;
}

export function requireAuth() {
  if (!auth) {
    throw new Error('Firebase Auth is not configured.');
  }

  return auth;
}

export function requireStorage() {
  if (!storage) {
    throw new Error('Firebase Storage is not configured.');
  }

  return storage;
}
