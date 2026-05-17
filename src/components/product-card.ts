import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { Category, Product } from '../models/catalog';
import { formatMxn } from '../utils/formatters';

@customElement('product-card')
export class ProductCard extends LitElement {
  @property({ type: Object })
  product!: Product;

  @property({ type: Object })
  category?: Category;

  static styles = css`
    :host {
      display: block;
      height: 100%;
    }

    article {
      display: grid;
      grid-template-rows: auto 1fr;
      height: 100%;
      overflow: hidden;
      border: 1px solid #dde4dc;
      border-radius: 8px;
      background: #ffffff;
    }

    a {
      display: grid;
      grid-template-rows: auto 1fr;
      height: 100%;
      color: inherit;
      text-decoration: none;
    }

    a:focus-visible {
      outline: 3px solid #1f6d43;
      outline-offset: 3px;
    }

    .image {
      display: grid;
      min-height: 220px;
      aspect-ratio: 4 / 3;
      place-items: center;
      overflow: hidden;
      background: linear-gradient(135deg, #f0f4ed, #e7eee7);
      color: #607169;
      font-size: 0.9rem;
      text-align: center;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .content {
      display: grid;
      gap: 12px;
      padding: 16px;
    }

    .header {
      display: grid;
      gap: 6px;
    }

    .category {
      color: #6a776f;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    h3 {
      margin: 0;
      color: #16221d;
      font-size: 1.1rem;
      line-height: 1.2;
      letter-spacing: 0;
    }

    .description {
      display: -webkit-box;
      min-height: 2.7em;
      margin: 0;
      overflow: hidden;
      color: #526159;
      font-size: 0.92rem;
      line-height: 1.45;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    .meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: auto;
    }

    .price {
      color: #17211d;
      font-size: 1.15rem;
      font-weight: 800;
    }

    .availability {
      border-radius: 999px;
      padding: 6px 10px;
      font-size: 0.78rem;
      font-weight: 700;
      white-space: nowrap;
    }

    .available {
      background: #e7f4ec;
      color: #1d6a3a;
    }

    .unavailable {
      background: #f7ebe7;
      color: #985033;
    }
  `;

  render() {
    if (!this.product) {
      return null;
    }

    return html`
      <article>
        <a href=${`/products/${this.product.id}`}>
          <div class="image">
            ${this.product.coverImageUrl
              ? html`<img src=${this.product.coverImageUrl} alt=${this.product.name} />`
              : html`<span>Foto pendiente</span>`}
          </div>
          <div class="content">
            <div class="header">
              <span class="category">${this.category?.name ?? 'Sin categoria'}</span>
              <h3>${this.product.name}</h3>
            </div>
            <p class="description">${this.product.description || 'Producto disponible para consulta.'}</p>
            <div class="meta">
              <span class="price">${formatMxn(this.product.price)}</span>
              <span
                class=${`availability ${
                  this.product.available ? 'available' : 'unavailable'
                }`}
              >
                ${this.product.available ? 'Disponible' : 'No disponible'}
              </span>
            </div>
          </div>
        </a>
      </article>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'product-card': ProductCard;
  }
}
