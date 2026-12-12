import { html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { isFirebaseConfigured } from '../firebase-config';
import { View, state as notice } from './ui';
import './catalog-page';

@customElement('app-root')
export class AppRoot extends View {
  @state() private loaded = false;
  @state() private failed = false;
  private admin = /^\/admin(?:\/|$)/.test(location.pathname);
  connectedCallback() {
    super.connectedCallback();
    if (this.admin && isFirebaseConfigured) {
      document.title = 'Administración · Tienda LoVe';
      import('./admin-page').then(() => (this.loaded = true)).catch(() => (this.failed = true));
    }
  }
  render() {
    if (!isFirebaseConfigured || this.failed)
      return notice('No se pudo iniciar la tienda.', 'Vuelve a cargar la página.');
    if (this.admin) return this.loaded ? html`<admin-page></admin-page>` : notice('Cargando panel…');
    return html`<catalog-page></catalog-page>`;
  }
}
