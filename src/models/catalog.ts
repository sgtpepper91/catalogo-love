export type CategoryId = string;
export type ProductId = string;

export type CurrencyCode = 'MXN';

export interface Category {
  id: CategoryId;
  name: string;
  order: number;
  active: boolean;
}

export interface ProductAttributes {
  brand?: string;
  color?: string;
  size?: string;
  material?: string;
  scent?: string;
  notes?: string;
}

export interface Product {
  id: ProductId;
  name: string;
  description?: string;
  categoryId: CategoryId;
  price: number;
  currency: CurrencyCode;
  available: boolean;
  visible: boolean;
  featured: boolean;
  attributes: ProductAttributes;
  imageIds: string[];
  coverImageUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export type ProductDraft = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;

export interface ProductFilters {
  categoryId?: CategoryId;
  searchText?: string;
  availableOnly?: boolean;
  includeHidden?: boolean;
}
