import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { isFirebaseConfigured, missingFirebaseConfigKeys } from '../firebase-config';
import type { Category, Product } from '../models/catalog';
import { getCategories } from '../services/categoryService';
import { getProducts } from '../services/productService';
import './product-card';

@customElement('catalog-page')
export class CatalogPage extends LitElement {
  @state()
  private categories: Category[] = [];

  @state()
  private products: Product[] = [];

  @state()
  private selectedCategoryId = '';

  @state()
  private searchText = '';

  @state()
  private availableOnly = false;

  @state()
  private isLoading = true;

  @state()
  private errorMessage = '';

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      color: #17211d;
      background: #f7f8f4;
    }

    header {
      border-bottom: 1px solid #dde4dc;
      background: rgba(247, 248, 244, 0.94);
    }

    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 18px 0;
    }

    .brand {
      color: #17211d;
      font-size: 1.05rem;
      font-weight: 800;
      letter-spacing: 0;
      text-decoration: none;
    }

    .admin-link {
      border: 1px solid #bdc8bf;
      border-radius: 8px;
      padding: 9px 12px;
      color: #314139;
      font-size: 0.9rem;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
    }

    main {
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 44px 0 64px;
    }

    .hero {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(280px, 380px);
      gap: 32px;
      align-items: end;
      margin-bottom: 32px;
    }

    h1 {
      max-width: 760px;
      margin: 0 0 14px;
      color: #17211d;
      font-size: clamp(2.35rem, 6vw, 4.75rem);
      line-height: 0.98;
      letter-spacing: 0;
    }

    .intro {
      max-width: 680px;
      margin: 0;
      color: #4d5c54;
      font-size: 1.05rem;
      line-height: 1.65;
    }

    .notice {
      border: 1px solid #d5ded4;
      border-radius: 8px;
      padding: 18px;
      background: #ffffff;
      color: #42524a;
      font-size: 0.96rem;
      line-height: 1.5;
    }

    .notice strong {
      display: block;
      margin-bottom: 6px;
      color: #17211d;
    }

    .filters {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) auto auto;
      gap: 12px;
      align-items: center;
      margin-bottom: 24px;
    }

    label {
      display: grid;
      gap: 6px;
      color: #526159;
      font-size: 0.82rem;
      font-weight: 700;
    }

    input[type='search'],
    select {
      width: 100%;
      min-height: 44px;
      border: 1px solid #cbd6cd;
      border-radius: 8px;
      padding: 0 12px;
      background: #ffffff;
      color: #17211d;
      font: inherit;
    }

    .toggle {
      display: flex;
      min-height: 44px;
      align-items: center;
      gap: 8px;
      align-self: end;
      border: 1px solid #cbd6cd;
      border-radius: 8px;
      padding: 0 12px;
      background: #ffffff;
      color: #314139;
      font-size: 0.9rem;
      font-weight: 700;
    }

    .summary {
      margin: 0 0 18px;
      color: #64736b;
      font-size: 0.95rem;
    }

    .section-title {
      margin: 30px 0 14px;
      color: #17211d;
      font-size: 1.35rem;
      line-height: 1.2;
      letter-spacing: 0;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 18px;
    }

    .state {
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 28px;
      background: #ffffff;
      color: #526159;
    }

    .state strong {
      display: block;
      margin-bottom: 6px;
      color: #17211d;
      font-size: 1.1rem;
    }

    @media (max-width: 760px) {
      .hero {
        grid-template-columns: 1fr;
      }

      .filters {
        grid-template-columns: 1fr;
      }

      .toggle {
        align-self: auto;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    void this.loadCatalog();
  }

  render() {
    return html`
      <header>
        <nav class="nav" aria-label="Navegacion principal">
          <a class="brand" href="/">Catalogo Familiar</a>
          <a class="admin-link" href="/admin/login">Admin</a>
        </nav>
      </header>
      <main>
        <section class="hero">
          <div>
            <h1>Productos disponibles para consulta</h1>
            <p class="intro">
              Revisa ropa, zapatos, bolsas, perfumes y accesorios disponibles. Las
              ventas se realizan personalmente, asi que este catalogo sirve para
              conocer opciones y precios antes de preguntar por el producto.
            </p>
          </div>
          <aside class="notice">
            <strong>Venta personal</strong>
            Este sitio no maneja carrito ni pagos en linea. Confirma disponibilidad
            directamente con la tienda antes de apartar o comprar.
          </aside>
        </section>
        ${this.renderContent()}
      </main>
    `;
  }

  private renderContent() {
    if (!isFirebaseConfigured) {
      return html`
        <div class="state">
          <strong>Falta configurar Firebase</strong>
          Completa estas variables: ${missingFirebaseConfigKeys.join(', ')}.
        </div>
      `;
    }

    if (this.isLoading) {
      return html`
        <div class="state">
          <strong>Cargando catalogo</strong>
          Consultando productos y categorias disponibles.
        </div>
      `;
    }

    if (this.errorMessage) {
      return html`
        <div class="state">
          <strong>No se pudo cargar el catalogo</strong>
          ${this.errorMessage}
        </div>
      `;
    }

    const filteredProducts = this.filteredProducts;

    return html`
      <div class="filters" aria-label="Filtros del catalogo">
        <label>
          Buscar producto
          <input
            type="search"
            .value=${this.searchText}
            placeholder="Nombre, color, marca..."
            @input=${this.handleSearchInput}
          />
        </label>
        <label>
          Categoria
          <select .value=${this.selectedCategoryId} @change=${this.handleCategoryChange}>
            <option value="">Todas</option>
            ${this.activeCategories.map(
              (category) => html`<option value=${category.id}>${category.name}</option>`,
            )}
          </select>
        </label>
        <label class="toggle">
          <input
            type="checkbox"
            .checked=${this.availableOnly}
            @change=${this.handleAvailableOnlyChange}
          />
          Solo disponibles
        </label>
      </div>
      <p class="summary">${this.renderSummary(filteredProducts.length)}</p>
      ${this.renderProducts(filteredProducts)}
    `;
  }

  private renderProducts(products: Product[]) {
    if (products.length === 0) {
      return html`
        <div class="state">
          <strong>No hay productos para mostrar</strong>
          Ajusta los filtros o agrega productos desde el administrador.
        </div>
      `;
    }

    if (this.hasActiveFilters) {
      return html`
        <section class="grid" aria-label="Productos filtrados">
          ${products.map((product) => this.renderProductCard(product))}
        </section>
      `;
    }

    const featuredProducts = products.filter((product) => product.featured);
    const regularProducts = products.filter((product) => !product.featured);

    return html`
      ${featuredProducts.length > 0
        ? html`
            <h2 class="section-title">Destacados</h2>
            <section class="grid" aria-label="Productos destacados">
              ${featuredProducts.map((product) => this.renderProductCard(product))}
            </section>
          `
        : null}
      ${regularProducts.length > 0
        ? html`
            <h2 class="section-title">
              ${featuredProducts.length > 0 ? 'Mas productos' : 'Productos'}
            </h2>
            <section class="grid" aria-label="Productos">
              ${regularProducts.map((product) => this.renderProductCard(product))}
            </section>
          `
        : null}
    `;
  }

  private renderProductCard(product: Product) {
    return html`
      <product-card
        .product=${product}
        .category=${this.categoryById.get(product.categoryId)}
      ></product-card>
    `;
  }

  private get activeCategories() {
    return this.categories.filter((category) => category.active);
  }

  private get categoryById() {
    return new Map(this.categories.map((category) => [category.id, category]));
  }

  private get filteredProducts() {
    const searchText = this.searchText.trim().toLowerCase();

    return this.products.filter((product) => {
      if (this.selectedCategoryId && product.categoryId !== this.selectedCategoryId) {
        return false;
      }

      if (this.availableOnly && !product.available) {
        return false;
      }

      if (!searchText) {
        return true;
      }

      return [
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
        .toLowerCase()
        .includes(searchText);
    });
  }

  private get hasActiveFilters() {
    return Boolean(this.selectedCategoryId || this.searchText.trim() || this.availableOnly);
  }

  private async loadCatalog() {
    if (!isFirebaseConfigured) {
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    try {
      const [categories, products] = await Promise.all([getCategories(), getProducts()]);
      this.categories = categories;
      this.products = products;
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'Ocurrio un error inesperado.';
    } finally {
      this.isLoading = false;
    }
  }

  private renderSummary(count: number) {
    if (count === 1) {
      return '1 producto visible';
    }

    return `${count} productos visibles`;
  }

  private handleSearchInput(event: Event) {
    this.searchText = (event.target as HTMLInputElement).value;
  }

  private handleCategoryChange(event: Event) {
    this.selectedCategoryId = (event.target as HTMLSelectElement).value;
  }

  private handleAvailableOnlyChange(event: Event) {
    this.availableOnly = (event.target as HTMLInputElement).checked;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'catalog-page': CatalogPage;
  }
}
