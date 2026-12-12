import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  LayoutDashboard,
  Package,
  Tags,
  Users,
  ShoppingBag,
  Wallet,
  Undo2,
  Boxes,
  LogOut,
  ArrowUpRight,
  Plus,
  Pencil,
  Search,
  ChevronRight,
  Store,
} from 'lucide';
import { View, logo, state as notice, icon } from './ui';
import { subscribe } from '../services/shop';
import {
  subscribeAuthSession,
  signInWithGoogle,
  signOutAdmin,
  type AuthSession,
} from '../services/authService';
import { money, date, dayKey, normalize } from '../utils/formatters';
import type { Shop, Action, Product } from '../models/catalog';
import './shop-editor';

const modules = [
  ['inicio', 'Inicio', LayoutDashboard, ''],
  ['productos', 'Productos', Package, 'Nuevo producto'],
  ['categorias', 'Categorías', Tags, 'Nueva categoría'],
  ['clientes', 'Clientes', Users, 'Nuevo cliente'],
  ['ventas', 'Ventas', ShoppingBag, 'Nueva venta'],
  ['pagos', 'Pagos', Wallet, 'Registrar abono'],
  ['devoluciones', 'Devoluciones', Undo2, 'Nueva devolución'],
  ['inventario', 'Inventario', Boxes, 'Ajustar existencias'],
] as const;
const actions: Action[] = [
  'sale',
  'product',
  'category',
  'customer',
  'sale',
  'payment',
  'return',
  'stock',
];
const byDate = <T extends { at: number }>(m: Record<string, T> = {}) =>
  Object.entries(m).sort(([, a], [, b]) => b.at - a.at);
const stock = (p: Product) =>
  Object.values(p.variants).some((v) => v.stock == null)
    ? 'Por contar'
    : Object.values(p.variants).reduce((n, v) => n + (v.stock ?? 0), 0);
const badge = (label: string, ok = false) =>
  html`<span class=${'badge ' + (ok ? 'good' : '')}>${label}</span>`;
type Cell = TemplateResult | string | number;
const table = (headers: string[], rows: Cell[][]) =>
  rows.length
    ? html`<div class="table panel">
        <table>
          <thead>
            <tr>
              ${headers.map((h) => html`<th>${h}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              (row) =>
                html`<tr>
                  ${row.map((cell, i) => html`<td data-label=${headers[i]}>${cell}</td>`)}
                </tr>`,
            )}
          </tbody>
        </table>
      </div>`
    : notice('Sin registros para mostrar');
const summary = (db: Shop) =>
  [
    ...byDate(db.openingBalances).map(([id, m]) => ({ ...m, label: 'Saldo inicial', id })),
    ...byDate(db.sales).map(([id, s]) => ({
      ...s,
      label: s.credit ? 'Venta a crédito' : 'Venta de contado',
      amount: s.total,
      id,
    })),
    ...byDate(db.payments).map(([id, p]) => ({ ...p, label: 'Abono', id })),
    ...byDate(db.returns).map(([id, r]) => ({ ...r, label: 'Devolución', amount: -r.total, id })),
  ].sort((a, b) => b.at - a.at);
const short = (id: string) => '#' + id.slice(-7).toUpperCase();

@customElement('admin-page')
export class AdminPage extends View {
  @state() private session?: AuthSession;
  @state() private data?: Shop;
  @state() private error = '';
  @state() private message = '';
  @state() private page = Math.max(
    0,
    modules.findIndex(([path]) => path === location.pathname.split('/')[2]),
  );
  @state() private query = '';
  @state() private selected = '';
  @state() private editor?: { type: Action; id: string; db: Shop };
  private off?: () => void;
  private offShop?: () => void;
  private timer?: number;
  connectedCallback() {
    super.connectedCallback();
    this.off = subscribeAuthSession((s) => {
      this.offShop?.();
      this.session = s;
      this.editor = undefined;
      this.data = undefined;
      this.error = this.query = this.selected = this.message = '';
      if (s.isAdmin) {
        if (location.pathname === '/admin/login') history.replaceState(null, '', '/admin');
        this.offShop = subscribe<Shop>(
          'private',
          (db) => (this.data = db),
          () => {
            this.data = undefined;
            this.editor = undefined;
            this.error = 'No se pudo abrir el inventario. Verifica tus permisos.';
          },
        );
      } else if (location.pathname !== '/admin/login') history.replaceState(null, '', '/admin/login');
    });
    this.timer = window.setInterval(() => this.requestUpdate(), 60000);
    window.addEventListener('popstate', this.back);
  }
  disconnectedCallback() {
    this.off?.();
    this.offShop?.();
    clearInterval(this.timer);
    window.removeEventListener('popstate', this.back);
    super.disconnectedCallback();
  }
  private back = () =>
    this.go(
      Math.max(
        0,
        modules.findIndex(([k]) => k === location.pathname.split('/')[2]),
      ),
      false,
    );
  private go(i: number, push = true) {
    this.page = i;
    this.selected = this.query = this.message = '';
    this.editor = undefined;
    if (push) history.pushState(null, '', i ? '/admin/' + modules[i][0] : '/admin');
    window.scrollTo(0, 0);
  }
  private async login() {
    this.error = '';
    try {
      await signInWithGoogle();
    } catch {
      this.error = 'No se pudo iniciar sesión con Google. Intenta de nuevo.';
    }
  }
  private open(type: Action, id = '') {
    this.message = '';
    this.editor = { type, id, db: this.data! };
  }
  render() {
    if (!this.session) return notice('Verificando sesión…');
    if (!this.session.isAdmin)
      return html`<main class="login panel">
        ${logo()}
        <h1>Administración</h1>
        <p>
          ${this.session.user ? 'Esta cuenta no tiene permisos de administración.' : 'Ingresa con la cuenta autorizada de la tienda.'}
        </p>
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
        ${this.session.user ? html`<button @click=${signOutAdmin}>Cambiar de cuenta</button>` : html`<button @click=${this.login}>Continuar con Google</button>`}
        <a class="link" href="/">${icon(Store)} Volver al catálogo</a>
      </main>`;
    const [, title, , action] = modules[this.page];
    return html`<div class="workspace">
        <aside>
          ${logo()}
          <nav aria-label="Administración">
            ${modules.map(([, label, symbol], i) => html`<button class=${i === this.page ? 'active' : ''} @click=${() => this.go(i)}>${icon(symbol, 19)}${label}</button>`)}
          </nav>
          <div class="account">
            <a href="/" target="_blank">Ver catálogo ${icon(ArrowUpRight)}</a>
            <button class="outline" title=${this.session.user?.email || ''} @click=${signOutAdmin}>
              ${icon(LogOut)} Salir
            </button>
          </div>
        </aside>
        <main class="dashboard">
          <div class="row apart page-title">
            <div>
              <span class="eyebrow">Administración</span>
              <h1>${title}</h1>
            </div>
            <button ?disabled=${!this.data} @click=${() => this.open(actions[this.page])}>
              ${icon(Plus)}${action || 'Nueva venta'}
            </button>
          </div>
          ${this.message ? html`<div class="success" role="status">${this.message}</div>` : nothing}
          ${this.error ? notice(this.error) : this.data ? this.content(this.data) : notice('Cargando registros…')}
        </main>
      </div>
      ${
        this.editor
          ? html`<shop-editor
              .config=${this.editor}
              @cancel-editor=${() => (this.editor = undefined)}
              @saved=${(e: CustomEvent<string>) => {
                this.editor = undefined;
                this.message = e.detail;
              }}
            ></shop-editor>`
          : nothing
      }`;
  }
  private content(db: Shop) {
    const products = Object.entries(db.products ?? {});
    const customers = Object.entries(db.customers ?? {});
    const client = (id: string) => db.customers?.[id]?.name || 'Público general';
    const edit = (id: string) =>
      html`<button class="outline mini" @click=${() => this.open(actions[this.page], id)}>
        ${icon(Pencil, 15)} Editar
      </button>`;
    const find = (s: string) => normalize(s).includes(normalize(this.query.trim()));
    const filter = html`<label class="search"
      >${icon(Search)}<input
        type="search"
        placeholder="Buscar en ${modules[this.page][1].toLowerCase()}"
        aria-label="Buscar"
        .value=${this.query}
        @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
    /></label>`;
    const history = (customerId?: string) =>
      table(
        ['Fecha', 'Movimiento', 'Cliente', 'Importe'],
        summary(db)
          .filter((s) => !customerId || s.customerId === customerId)
          .slice(0, customerId ? undefined : 8)
          .map((s) => [date(s.at), s.label + ' ' + short(s.id), client(s.customerId), money(s.amount)]),
      );
    switch (this.page) {
      case 0: {
        const today = dayKey(Date.now());
        const sales = byDate(db.sales);
        const total = (key: string) =>
          money(sales.reduce((n, [, s]) => n + (dayKey(s.at).startsWith(key) ? s.total : 0), 0));
        const metrics = [
          ['Ventas de hoy', total(today)],
          ['Ventas del mes', total(today.slice(0, 7))],
          ['Por cobrar', money(customers.reduce((n, [, c]) => n + c.balance, 0))],
          ['Agotados', products.filter(([, p]) => !p.archived && stock(p) === 0).length],
        ];
        const pending = products.filter(([, p]) => !p.archived && stock(p) === 'Por contar').length;
        return html`<div class="metrics">
            ${metrics.map(([label, n]) => html`<div class="panel"><span>${label}</span><strong>${n}</strong></div>`)}
          </div>
          ${pending ? html`<button class="outline warning" @click=${() => this.go(7)}>Conteos iniciales pendientes · ${pending} ${icon(ChevronRight)}</button>` : nothing}
          <h2>Movimientos recientes</h2>
          ${history()}`;
      }
      case 1:
        return html`${filter}${table(
          ['Producto', 'Costo', 'Precio', 'Existencias', 'Catálogo', ''],
          products
            .filter(([, p]) => find(p.name + ' ' + p.brand))
            .map(([id, p]) => {
              const c = db.categories?.[p.categoryId];
              const visible = p.visible && !p.archived && c?.active && !c.archived;
              return [
                p.name,
                money(p.cost),
                money(p.price),
                stock(p),
                badge(p.archived ? 'Archivado' : visible ? 'Publicado' : 'Oculto', visible),
                edit(id),
              ];
            }),
        )}`;
      case 2:
        return table(
          ['Categoría', 'Orden', 'Estado', ''],
          Object.entries(db.categories ?? {})
            .sort(([, a], [, b]) => a.order - b.order)
            .map(([id, c]) => [
              c.name,
              c.order,
              badge(
                c.archived ? 'Archivada' : c.active ? 'Activa' : 'Inactiva',
                c.active && !c.archived,
              ),
              edit(id),
            ]),
        );
      case 3:
        return html`${filter}${table(
          ['Cliente', 'Teléfono', 'Correo', 'Saldo', ''],
          customers
            .filter(([, c]) => find([c.name, c.email, c.phone].join(' ')))
            .map(([id, c]) => [
              html`<button class="link" @click=${() => (this.selected = id)}>
                ${c.name}${c.archived ? ' (archivado)' : ''}
              </button>`,
              c.phone || '—',
              c.email || '—',
              money(c.balance),
              edit(id),
            ]),
        )}
        ${
          this.selected
            ? html`<h2>Historial de ${client(this.selected)}</h2>
                ${history(this.selected)}`
            : nothing
        }`;
      case 4:
        return html`${filter}${table(
          ['Venta', 'Fecha', 'Cliente', 'Forma', 'Total', 'Detalle'],
          byDate(db.sales)
            .filter(([id, s]) =>
              find(short(id) + ' ' + client(s.customerId) + ' ' + s.items.map((l) => l.name).join(' ')),
            )
            .map(([id, s]) => [
              short(id),
              date(s.at),
              client(s.customerId),
              s.credit ? 'Crédito' : 'Contado',
              money(s.total),
              html`<details>
                <summary>Ver venta</summary>
                ${s.items.map((l) => html`<p>${l.quantity} × ${l.name} · ${money(l.price)} ${l.returned ? ' · Devueltos: ' + l.returned : ''}</p>`)}
                <button class="outline mini" @click=${() => this.open('return', id)}>Devolver</button>
              </details>`,
            ]),
        )}`;
      case 5:
        return table(
          ['Fecha', 'Cliente', 'Abono'],
          byDate(db.payments).map(([, p]) => [date(p.at), client(p.customerId), money(p.amount)]),
        );
      case 6:
        return table(
          ['Venta', 'Fecha', 'Detalle', 'Total', 'A deuda', 'Reembolso'],
          byDate(db.returns).map(([, r]) => [
            short(r.saleId),
            date(r.at),
            r.items
              .map((it) => it.quantity + ' × ' + db.sales?.[r.saleId].items[it.index].name)
              .join(', '),
            money(r.total),
            money(r.applied),
            money(r.refund),
          ]),
        );
      case 7:
        return html`${filter}${table(
            ['Producto', 'Talla', 'Color', 'Existencias', ''],
            products
              .filter(([, p]) => !p.archived)
              .flatMap(([id, p]) =>
                Object.entries(p.variants)
                  .filter(([, v]) => find([p.name, v.size, v.color].join(' ')))
                  .map(([k, v]) => [
                    p.name,
                    v.size || '—',
                    v.color || '—',
                    v.stock ?? 'Por contar',
                    html`<button class="outline mini" @click=${() => this.open('stock', id + ':' + k)}>
                      Ajustar
                    </button>`,
                  ]),
              ),
          )}
          <h2>Historial de existencias</h2>
          ${table(
            ['Fecha', 'Producto', 'Movimiento', 'Cambio', 'Existencias'],
            byDate(db.inventoryMovements)
              .filter(([, m]) => find(m.name))
              .map(([, m]) => [date(m.at), m.name, m.reason, m.delta, m.stock]),
          )}`;
    }
  }
}
