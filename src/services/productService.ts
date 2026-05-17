import {
  child,
  equalTo,
  get,
  orderByChild,
  push,
  query,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import type { Product, ProductDraft, ProductFilters, ProductId } from '../models/catalog';
import { requireDatabase } from './firebaseGuards';

type ProductRecord = Omit<Product, 'id'>;
export type ProductUpdate = Partial<Omit<ProductDraft, 'coverImageUrl'>> & {
  coverImageUrl?: string | null;
};

function removeUndefinedValues<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => removeUndefinedValues(item)) as T;
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, removeUndefinedValues(item)]),
    ) as T;
  }

  return value;
}

function cleanProductRecord(record: ProductRecord): ProductRecord {
  return removeUndefinedValues(record);
}

function cleanProductUpdate(draft: ProductUpdate) {
  return removeUndefinedValues({
    ...draft,
    updatedAt: Date.now(),
  });
}

function productFromEntry([id, product]: [string, ProductRecord]): Product {
  return { id, ...product };
}

function sortProducts(products: Product[]): Product[] {
  return products.sort((a, b) => {
    if (a.featured !== b.featured) {
      return a.featured ? -1 : 1;
    }

    return b.updatedAt - a.updatedAt;
  });
}

function applyClientFilters(products: Product[], filters: ProductFilters): Product[] {
  const searchText = filters.searchText?.trim().toLowerCase();

  return products.filter((product) => {
    if (filters.categoryId && product.categoryId !== filters.categoryId) {
      return false;
    }

    if (filters.availableOnly && !product.available) {
      return false;
    }

    if (searchText) {
      const searchableText = [
        product.name,
        product.description,
        product.attributes.brand,
        product.attributes.color,
        product.attributes.size,
        product.attributes.material,
        product.attributes.scent,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(searchText);
    }

    return true;
  });
}

export async function getProducts(filters: ProductFilters = {}): Promise<Product[]> {
  const database = requireDatabase();
  const productsRef = ref(database, 'products');
  const productsQuery = filters.includeHidden
    ? productsRef
    : query(productsRef, orderByChild('visible'), equalTo(true));
  const snapshot = await get(productsQuery);

  if (!snapshot.exists()) {
    return [];
  }

  const products = Object.entries(snapshot.val() as Record<string, ProductRecord>).map(
    productFromEntry,
  );

  return sortProducts(applyClientFilters(products, filters));
}

export async function getProduct(productId: ProductId): Promise<Product | undefined> {
  const snapshot = await get(child(ref(requireDatabase()), `products/${productId}`));

  if (!snapshot.exists()) {
    return undefined;
  }

  return { id: productId, ...(snapshot.val() as ProductRecord) };
}

export async function createProduct(draft: ProductDraft): Promise<ProductId> {
  const now = Date.now();
  const productsRef = ref(requireDatabase(), 'products');
  const productRef = push(productsRef);

  if (!productRef.key) {
    throw new Error('Could not create product id.');
  }

  await set(productRef, cleanProductRecord({
    ...draft,
    createdAt: now,
    updatedAt: now,
  } satisfies ProductRecord));

  return productRef.key;
}

export async function updateProduct(
  productId: ProductId,
  draft: ProductUpdate,
): Promise<void> {
  await update(ref(requireDatabase(), `products/${productId}`), cleanProductUpdate(draft));
}

export async function deleteProduct(productId: ProductId): Promise<void> {
  await remove(ref(requireDatabase(), `products/${productId}`));
}
