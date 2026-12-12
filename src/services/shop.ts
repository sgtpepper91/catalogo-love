import { ref, onValue } from 'firebase/database';
import type { Catalog, Shop } from '../models/catalog';
import { requireDatabase } from './firebaseGuards';
export function subscribe<T extends Catalog | Shop>(
  area: 'public' | 'private',
  next: (value: T) => void,
  error: () => void,
) {
  return onValue(ref(requireDatabase(), 'shop/' + area), (snap) => next(snap.val() ?? {}), error);
}
