import { LitElement, html } from 'lit';
import { createElement, Camera, type IconNode } from 'lucide';

export class View extends LitElement {
  protected createRenderRoot() {
    return this;
  }
}
export const icon = (node: IconNode, size = 18) =>
  createElement(node, { width: size, height: size, 'stroke-width': 1.8, 'aria-hidden': 'true' });
export const logo = () =>
  html`<a href="/" class="brand">
    <img src="/tienda-love-logo.svg" width="211" height="80" alt="Tienda LoVe" />
  </a>`;
export const state = (title: string, detail = '') =>
  html`<div role="status" class="empty">
    <strong>${title}</strong>${detail ? html`<p>${detail}</p>` : ''}
  </div>`;
export const photo = (id: string, product: { photo: string; name: string }) =>
  html`<div class="photo">
    ${product.photo ? html`<img src=${'/media/' + id + '/' + product.photo} alt=${product.name} loading="lazy" />` : icon(Camera, 42)}
  </div>`;
