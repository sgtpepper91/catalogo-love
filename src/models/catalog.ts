export type Dict<T> = Record<string, T>;
export interface Category {
  name: string;
  order: number;
}
export interface Variant {
  size: string;
  color: string;
}
interface Details {
  name: string;
  description: string;
  brand: string;
  scent: string;
  material: string;
  photo: string;
  categoryId: string;
  price: number;
  updatedAt: number;
  featured: boolean;
}
export interface PublicProduct extends Details {
  variants: (Variant & { available: boolean })[];
  available: boolean;
}
export interface Catalog {
  products?: Dict<PublicProduct>;
  categories?: Dict<Category>;
}
export interface RecordInfo {
  version: number;
  archived: boolean;
}
export interface Product extends Details, RecordInfo {
  variants: Dict<Variant & { stock?: number }>;
  cost: number;
  visible: boolean;
}
export interface Customer extends RecordInfo {
  name: string;
  phone: string;
  email: string;
  balance: number;
}
interface Movement {
  at: number;
  customerId: string;
}
export interface Sale extends Movement {
  total: number;
  credit: boolean;
  items: {
    name: string;
    quantity: number;
    price: number;
    returned: number;
    variantId: string;
    productId: string;
  }[];
}
export interface Shop {
  products?: Dict<Product>;
  categories?: Dict<Category & RecordInfo & { active: boolean }>;
  customers?: Dict<Customer>;
  openingBalances?: Dict<Movement & { amount: number }>;
  sales?: Dict<Sale>;
  payments?: Dict<Movement & { amount: number }>;
  returns?: Dict<
    Movement & {
      total: number;
      applied: number;
      refund: number;
      saleId: string;
      items: { index: number; quantity: number }[];
    }
  >;
  inventoryMovements?: Dict<{
    name: string;
    at: number;
    reason: string;
    delta: number;
    stock: number;
    operation: string;
  }>;
}
export type Action = 'category' | 'product' | 'customer' | 'stock' | 'sale' | 'payment' | 'return';
