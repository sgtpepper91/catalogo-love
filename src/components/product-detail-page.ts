import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { isFirebaseConfigured, missingFirebaseConfigKeys } from '../firebase-config';
import type { Category, Product } from '../models/catalog';
import { getCategories } from '../services/categoryService';
import { getProduct } from '../services/productService';
import { formatMxn } from '../utils/formatters';

const whatsappNumber = import.meta.env.VITE_WHATSAPP_NUMBER?.replace(/\D/g, '') ?? '';

@customElement('product-detail-page')
export class ProductDetailPage extends LitElement {
  @property({ type: String, attribute: 'product-id' })
  productId = '';

  @state()
  private product?: Product;

  @state()
  private categories: Category[] = [];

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
      background: #ffffff;
    }

    .nav,
    main {
      width: min(1120px, calc(100% - 32px));
      margin: 0 auto;
    }

    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 18px 0;
    }

    a {
      color: #314139;
      font-weight: 800;
      text-decoration: none;
    }

    main {
      padding: 40px 0 64px;
    }

    .detail {
      display: grid;
      grid-template-columns: minmax(280px, 520px) minmax(0, 1fr);
      gap: 32px;
      align-items: start;
    }

    .image {
      display: grid;
      min-height: 360px;
      aspect-ratio: 4 / 3;
      place-items: center;
      overflow: hidden;
      border: 1px solid #dde4dc;
      border-radius: 8px;
      background: linear-gradient(135deg, #f0f4ed, #e7eee7);
      color: #607169;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .info {
      display: grid;
      gap: 18px;
    }

    .category {
      color: #68776f;
      font-size: 0.82rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    h1 {
      margin: 0;
      color: #17211d;
      font-size: clamp(2.2rem, 6vw, 4.4rem);
      line-height: 0.98;
      letter-spacing: 0;
    }

    .price {
      color: #17211d;
      font-size: 1.7rem;
      font-weight: 900;
    }

    .availability {
      width: fit-content;
      border-radius: 999px;
      padding: 7px 12px;
      font-size: 0.84rem;
      font-weight: 800;
    }

    .available {
      background: #e7f4ec;
      color: #1d6a3a;
    }

    .unavailable {
      background: #f7ebe7;
      color: #985033;
    }

    p {
      margin: 0;
      color: #4d5c54;
      font-size: 1rem;
      line-height: 1.7;
    }

    dl {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
      margin: 0;
    }

    .attribute {
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 12px;
      background: #ffffff;
    }

    dt {
      color: #68776f;
      font-size: 0.75rem;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
    }

    dd {
      margin: 4px 0 0;
      color: #17211d;
      font-weight: 800;
    }

    .notice,
    .whatsapp,
    .state {
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 18px;
      background: #ffffff;
      color: #526159;
    }

    .whatsapp {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      justify-content: center;
      width: fit-content;
      border-color: #1f6d43;
      background: #1f6d43;
      color: #ffffff;
      font-weight: 900;
      padding: 0 16px;
    }

    .state {
      padding: 28px;
    }

    .state strong {
      display: block;
      margin-bottom: 6px;
      color: #17211d;
      font-size: 1.1rem;
    }

    @media (max-width: 820px) {
      .detail {
        grid-template-columns: 1fr;
      }

      .image {
        min-height: 260px;
      }

      .whatsapp {
        width: 100%;
        text-align: center;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    void this.loadProduct();
  }

  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('productId')) {
      void this.loadProduct();
    }
  }

  render() {
    return html`
      <header>
        <nav class="nav" aria-label="Navegacion de producto">
          <a href="/">Catalogo Familiar</a>
          <a href="/admin/login">Admin</a>
        </nav>
      </header>
      <main>${this.renderContent()}</main>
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
          <strong>Cargando producto</strong>
          Consultando detalles del producto.
        </div>
      `;
    }

    if (this.errorMessage || !this.product) {
      return html`
        <div class="state">
          <strong>Producto no disponible</strong>
          ${this.errorMessage || 'No encontramos este producto en el catalogo.'}
        </div>
      `;
    }

    const category = this.categories.find((item) => item.id === this.product?.categoryId);
    const attributes = this.productAttributes;

    return html`
      <section class="detail">
        <div class="image">
          ${this.product.coverImageUrl
            ? html`<img src=${this.product.coverImageUrl} alt=${this.product.name} />`
            : html`<span>Foto pendiente</span>`}
        </div>
        <div class="info">
          <span class="category">${category?.name ?? 'Sin categoria'}</span>
          <h1>${this.product.name}</h1>
          <div class="price">${formatMxn(this.product.price)}</div>
          <span
            class=${`availability ${
              this.product.available ? 'available' : 'unavailable'
            }`}
          >
            ${this.product.available ? 'Disponible' : 'No disponible'}
          </span>
          <p>${this.product.description || 'Producto disponible para consulta.'}</p>
          ${attributes.length > 0
            ? html`
                <dl>
                  ${attributes.map(
                    ([label, value]) => html`
                      <div class="attribute">
                        <dt>${label}</dt>
                        <dd>${value}</dd>
                      </div>
                    `,
                  )}
                </dl>
              `
            : null}
          ${this.whatsappUrl
            ? html`<a class="whatsapp" href=${this.whatsappUrl} target="_blank" rel="noreferrer">
                Consultar por WhatsApp
              </a>`
            : null}
          <div class="notice">
            Las ventas se realizan personalmente. Confirma disponibilidad antes de
            apartar o comprar.
          </div>
        </div>
      </section>
    `;
  }

  private get productAttributes() {
    if (!this.product) {
      return [];
    }

    return [
      ['Marca', this.product.attributes.brand],
      ['Color', this.product.attributes.color],
      ['Talla / medida', this.product.attributes.size],
      ['Material', this.product.attributes.material],
      ['Aroma', this.product.attributes.scent],
      ['Notas', this.product.attributes.notes],
    ].filter(([, value]) => value && value.trim() !== '') as [string, string][];
  }

  private get whatsappUrl() {
    if (!this.product || !whatsappNumber) {
      return '';
    }

    const message = `Hola, me interesa este producto: ${this.product.name}`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  }

  private async loadProduct() {
    if (!isFirebaseConfigured || !this.productId) {
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    try {
      const [categories, product] = await Promise.all([
        getCategories(),
        getProduct(this.productId),
      ]);

      if (!product || !product.visible) {
        this.product = undefined;
        this.categories = categories;
        this.errorMessage = 'Este producto no esta publicado.';
        return;
      }

      this.categories = categories;
      this.product = product;
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'Ocurrio un error inesperado.';
    } finally {
      this.isLoading = false;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'product-detail-page': ProductDetailPage;
  }
}
