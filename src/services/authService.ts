import {
  GoogleAuthProvider,
  onIdTokenChanged,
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
  const auth = requireAuth();
  let revision = 0;
  const stop = onIdTokenChanged(auth, async (user) => {
    const current = ++revision;
    const token = await user?.getIdTokenResult().catch(() => null);
    if (revision === current && auth.currentUser === user)
      callback({ user, isAdmin: token?.claims.admin === true });
  });
  return () => {
    revision++;
    stop();
  };
}
export async function signInWithGoogle() {
  await signInWithPopup(requireAuth(), new GoogleAuthProvider());
}
export async function signOutAdmin() {
  await signOut(requireAuth());
  location.replace('/admin/login');
}
