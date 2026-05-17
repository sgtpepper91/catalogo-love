import type { Category } from '../models/catalog';

export const defaultCategories: Category[] = [
  { id: 'ropa', name: 'Ropa', order: 1, active: true },
  { id: 'zapatos', name: 'Zapatos', order: 2, active: true },
  { id: 'bolsas', name: 'Bolsas', order: 3, active: true },
  { id: 'perfumes', name: 'Perfumes', order: 4, active: true },
  { id: 'accesorios', name: 'Accesorios', order: 5, active: true },
];
