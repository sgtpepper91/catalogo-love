import { get, ref, set } from 'firebase/database';
import { defaultCategories } from '../data/defaultCategories';
import type { Category } from '../models/catalog';
import { requireDatabase } from './firebaseGuards';

export async function getCategories(): Promise<Category[]> {
  const snapshot = await get(ref(requireDatabase(), 'categories'));

  if (!snapshot.exists()) {
    return [];
  }

  const categories = snapshot.val() as Record<string, Omit<Category, 'id'>>;

  return Object.entries(categories)
    .map(([id, category]) => ({ id, ...category }))
    .sort((a, b) => a.order - b.order);
}

export async function seedDefaultCategories(): Promise<void> {
  const database = requireDatabase();

  await Promise.all(
    defaultCategories.map(({ id, ...category }) =>
      set(ref(database, `categories/${id}`), category),
    ),
  );
}
