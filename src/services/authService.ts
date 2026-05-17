import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { requireAuth } from './firebaseGuards';

export interface AuthSession {
  user: User | null;
  isAdmin: boolean;
}

export function subscribeAuthSession(callback: (session: AuthSession) => void) {
  return onAuthStateChanged(requireAuth(), async (user) => {
    const token = user ? await user.getIdTokenResult(true) : undefined;

    callback({
      user,
      isAdmin: token?.claims.admin === true,
    });
  });
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(requireAuth(), new GoogleAuthProvider());
}

export async function signOutAdmin(): Promise<void> {
  await signOut(requireAuth());
}
