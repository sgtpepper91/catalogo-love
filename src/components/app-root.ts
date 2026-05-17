import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import './admin-products-page';
import './catalog-page';
import './product-detail-page';

@customElement('app-root')
export class AppRoot extends LitElement {
  @state()
  private path = window.location.pathname;

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
    }

    .placeholder {
      display: grid;
      min-height: 100vh;
      place-items: center;
      padding: 32px;
      color: #17211d;
      background: #f7f8f4;
      text-align: center;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('popstate', this.handlePopState);
  }

  disconnectedCallback() {
    window.removeEventListener('popstate', this.handlePopState);
    super.disconnectedCallback();
  }

  render() {
    if (this.path.startsWith('/admin')) {
      return html`<admin-products-page></admin-products-page>`;
    }

    if (this.path.startsWith('/products/')) {
      return html`
        <product-detail-page
          product-id=${decodeURIComponent(this.path.replace('/products/', ''))}
        ></product-detail-page>
      `;
    }

    return html`<catalog-page></catalog-page>`;
  }

  private handlePopState = () => {
    this.path = window.location.pathname;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'app-root': AppRoot;
  }
}
