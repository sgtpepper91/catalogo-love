import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  MessageCircle,
  Search,
  Star,
  LayoutGrid,
  Shirt,
  Footprints,
  ShoppingBag,
  Flower2,
  Gem,
  Tag,
  X,
} from 'lucide';
import { View, logo, state as notice, photo, icon } from './ui';
import { subscribe } from '../services/shop';
import type { Catalog, PublicProduct } from '../models/catalog';
import { money, normalize } from '../utils/formatters';

const phone = import.meta.env.VITE_WHATSAPP_NUMBER?.replace(/\D/g, '');
const symbols: Record<string, typeof Tag> = {
  ropa: Shirt,
  zapatos: Footprints,
  bolsas: ShoppingBag,
  perfumes: Flower2,
  accesorios: Gem,
};
const contact = (p?: PublicProduct, id?: string) =>
  phone
    ? html`<a
        class=${p ? 'button' : 'button outline'}
        target="_blank"
        rel="noopener noreferrer"
        href=${'https://wa.me/' + phone + '?text=' + encodeURIComponent(p ? 'Hola, me interesa ' + p.name + '. ¿Me das más información? ' + location.origin + '/products/' + id : 'Hola, me gustaría consultar el catálogo de Tienda LoVe.')}
      >
        ${icon(MessageCircle, 19)}${p ? 'Consultar por WhatsApp' : 'WhatsApp'}</a
      >`
    : nothing;

@customElement('catalog-page')
export class CatalogPage extends View {
  @state() private data?: Catalog;
  @state() private failed = false;
  @state() private category = '';
  @state() private query = '';
  private stop?: () => void;
  connectedCallback() {
    super.connectedCallback();
    this.stop = subscribe<Catalog>(
      'public',
      (data) => (this.data = data),
      () => (this.failed = true),
    );
  }
  disconnectedCallback() {
    this.stop?.();
    super.disconnectedCallback();
  }
  render() {
    return html`<header class="public-head">
        <div class="wrap row apart">${logo()}${contact()}</div>
      </header>
      <main class="wrap storefront">
        ${this.failed ? notice('No se pudo cargar el catálogo.', 'Revisa tu conexión e inténtalo de nuevo.') : this.data ? this.catalog(this.data) : notice('Cargando catálogo…')}
      </main>
      <footer class="wrap">Tienda LoVe · Precios en pesos mexicanos · Venta presencial</footer>`;
  }
  private catalog({ products = {}, categories = {} }: Catalog) {
    if (location.pathname.startsWith('/products/')) {
      const id = location.pathname.slice(10);
      const product = Object.hasOwn(products, id) ? products[id] : undefined;
      const p = product?.available ? product : undefined;
      document.title = p ? p.name + ' · Tienda LoVe' : 'Producto no disponible · Tienda LoVe';
      return html`<a class="back" href="/">${icon(ArrowLeft)} Volver al catálogo</a>
        ${p ? this.card(id, p, true, true) : notice('Este producto no está disponible por el momento.')}`;
    }
    const query = normalize(this.query.trim());
    const list = Object.entries(products)
      .filter(
        ([, p]) =>
          p.available &&
          (!this.category || p.categoryId === this.category) &&
          normalize(
            [
              p.name,
              p.brand,
              p.description,
              p.material,
              p.scent,
              ...p.variants.filter((v) => v.available).flatMap((v) => [v.color, v.size]),
            ].join(' '),
          ).includes(query),
      )
      .sort(([, a], [, b]) => Number(b.featured) - Number(a.featured) || b.updatedAt - a.updatedAt);
    const categoriesList = Object.entries(categories).sort(([, a], [, b]) => a.order - b.order);
    return html` <div class="intro row apart">
        <h1>Catálogo</h1>
        <label class="search"
          >${icon(Search, 20)}<input
            aria-label="Buscar productos"
            type="search"
            placeholder="Buscar producto, marca o color"
            .value=${this.query}
            @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
        /></label>
      </div>
      <div class="tabs" role="group" aria-label="Categorías">
        ${[['', 'Todo'], ...categoriesList.map(([id, c]) => [id, c.name])].map(([id, name]) => html`<button class="chip" aria-pressed=${this.category === id} @click=${() => (this.category = id)}>${icon(id ? symbols[id] || Tag : LayoutGrid, 17)}${name}</button>`)}
      </div>
      <div class="results">
        <span aria-live="polite">${list.length} ${list.length === 1 ? 'producto' : 'productos'}</span>
      </div>
      ${
        list.length
          ? html`<div class=${list.length === 1 ? 'single' : 'product-grid'}>
              ${list.map(([id, p]) => this.card(id, p, list.length === 1, false))}
            </div>`
          : query || this.category
            ? html`<div class="empty">
                No encontramos productos para esta búsqueda.<br /><button
                  class="outline"
                  @click=${() => {
                    this.query = '';
                    this.category = '';
                  }}
                >
                  ${icon(X)} Limpiar filtros
                </button>
              </div>`
            : notice('Por el momento no hay productos disponibles.')
      }`;
  }
  private card(id: string, p: PublicProduct, wide: boolean, detail: boolean) {
    const url = '/products/' + id;
    return html`<article class=${'product panel ' + (wide ? 'wide' : '')}>
      <a class="visual" href=${detail ? nothing : url} aria-label=${p.name}
        >${photo(id, p)}
        ${p.featured ? html`<span class="featured">${icon(Star, 15)} Destacado</span>` : nothing}
      </a>
      <div class="info">
        <div class="eyebrow">
          ${this.data?.categories?.[p.categoryId]?.name}${p.brand ? ' · ' + p.brand : ''}
        </div>
        <h2><a href=${detail ? nothing : url}>${p.name}</a></h2>
        <strong class="price">${money(p.price)}</strong>
        ${
          wide
            ? html`
                ${p.description ? html`<p>${p.description}</p>` : nothing}
                <div class="variants">
                  ${p.variants.filter((v) => v.available && (v.size || v.color)).map((v) => html`<span class="badge">${[v.size, v.color].filter(Boolean).join(' · ')}</span>`)}
                </div>
                ${
                  detail
                    ? html`<dl>
                        ${[
                          ['Aroma', p.scent],
                          ['Material', p.material],
                        ].map(([k, v]) =>
                          v
                            ? html`<dt>${k}</dt>
                                <dd>${v}</dd>`
                            : nothing,
                        )}
                      </dl>`
                    : nothing
                }
                <div class="row actions">
                  ${contact(p, id)}
                  ${detail ? nothing : html`<a class="link" href=${url}>Ver detalles ${icon(ArrowUpRight, 17)}</a>`}
                </div>
                ${detail ? html`<small>Confirma la disponibilidad con la tienda antes de tu visita.</small>` : nothing}
              `
            : html`<a class="link" href=${url}>Ver detalles ${icon(ChevronRight, 15)}</a>`
        }
      </div>
    </article>`;
  }
}
