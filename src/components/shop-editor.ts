import { html, nothing } from 'lit';
import { property, state, customElement } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { Plus, X } from 'lucide';
import { View, icon } from './ui';
import type { Shop, Action } from '../models/catalog';
import { date, money } from '../utils/formatters';
import { preview, submit, upload } from '../services/commands';

const names = {
  product: 'producto',
  customer: 'cliente',
  category: 'categoría',
  stock: 'existencias',
  sale: 'venta',
  payment: 'abono',
  return: 'devolución',
};
const uid = () => crypto.randomUUID();
const row = () => ({ key: uid(), value: '', qty: 1 });
const field = (
  label: string,
  name: string,
  value: string | number = '',
  type = 'text',
  required = false,
) =>
  html`<label
    >${label}
    <input
      name=${name}
      type=${type === 'money' ? 'number' : type}
      value=${value}
      ?required=${required}
      min=${type === 'money' && (name === 'price' || name === 'amount') ? 0.01 : 0}
      step=${type === 'money' ? '0.01' : '1'}
      maxlength="150"
  /></label>`;
const toggle = (label: string, name: string, v = false) =>
  html`<label class="check"><input type="checkbox" name=${name} ?checked=${v} /> ${label}</label>`;
const getValue = (e: Event) => (e.target as HTMLInputElement).value;

@customElement('shop-editor')
export class ShopEditor extends View {
  @property({ attribute: false }) config!: { db: Shop; type: Action; id: string };
  @state() private busy = false;
  @state() private error = '';
  @state() private selection = '';
  @state() private mode = 'count';
  @state() private variants: string[] = [];
  @state() private cart = [row()];
  @state() private quantities: Record<number, number> = {};
  @state() private image = '';
  private uploaded = '';
  private request = uid();
  private last = '';
  private get db() {
    return this.config.db;
  }
  private get product() {
    return this.db.products?.[this.config.id];
  }
  private get options() {
    return Object.entries(this.db.products ?? {})
      .filter(([, p]) => !p.archived)
      .flatMap(([id, p]) =>
        Object.entries(p.variants).map(([k, v]) => ({
          value: id + ':' + k,
          name: [p.name, v.size, v.color].filter(Boolean).join(' · '),
          price: p.price,
          stock: v.stock,
        })),
      );
  }
  private option(id: string) {
    return this.options.find((o) => o.value === id);
  }
  protected firstUpdated() {
    const { id, type } = this.config;
    if (type === 'product') {
      this.variants = this.product ? Object.keys(this.product.variants) : [uid()];
      if (this.product?.photo)
        preview(this.product.photo)
          .then((url) => {
            if (!this.isConnected || this.image) URL.revokeObjectURL(url);
            else this.image = url;
          })
          .catch(() => (this.error = 'No se pudo previsualizar la foto guardada.'));
    }
    if (type === 'stock' || type === 'return') this.selection = id;
    this.querySelector('dialog')!.showModal();
  }
  disconnectedCallback() {
    URL.revokeObjectURL(this.image);
    super.disconnectedCallback();
  }
  private close() {
    if (!this.busy) this.dispatchEvent(new CustomEvent('cancel-editor'));
  }
  render() {
    const { id, type } = this.config;
    const edit = ['category', 'customer', 'product'].includes(type);
    return html`<dialog
      aria-labelledby="editor-title"
      @cancel=${(e: Event) => {
        e.preventDefault();
        this.close();
      }}
    >
      <form @submit=${this.save}>
        <div class="row apart modal-head">
          <h2 id="editor-title">
            ${edit ? (id ? 'Editar' : 'Agregar') : type === 'stock' ? 'Ajustar' : 'Registrar'}
            ${names[type]}
          </h2>
          <button type="button" class="link" aria-label="Cerrar" @click=${this.close}>${icon(X)}</button>
        </div>
        <fieldset ?disabled=${this.busy}>
          ${this.fields(type, id)}
          ${edit && id ? toggle('Archivar registro', 'archived', this.db[type === 'category' ? 'categories' : type === 'customer' ? 'customers' : 'products']?.[id].archived) : nothing}
        </fieldset>
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
        <div class="row modal-foot">
          <button class="outline" type="button" @click=${this.close}>Cancelar</button>
          <button type="submit" ?disabled=${this.busy}>
            ${this.busy ? 'Guardando…' : type === 'sale' ? 'Confirmar venta' : 'Guardar'}
          </button>
        </div>
      </form>
    </dialog>`;
  }
  private fields(type: Action, id: string) {
    const db = this.db;
    switch (type) {
      case 'category': {
        const c = db.categories?.[id];
        return html`${field('Nombre', 'name', c?.name, 'text', true)}${field('Orden', 'order', c?.order ?? Object.keys(db.categories ?? {}).length + 1, 'number', true)}${toggle('Activa en el catálogo', 'active', c?.active ?? true)}`;
      }
      case 'customer': {
        const c = db.customers?.[id];
        return html`
          ${field('Nombre', 'name', c?.name, 'text', true)}
          ${field('Teléfono', 'phone', c?.phone, 'tel')}
          ${field('Correo electrónico', 'email', c?.email, 'email')}
          ${
            id
              ? nothing
              : html`
                  ${field('Saldo pendiente de compras anteriores (MXN)', 'openingBalance', '', 'money')}
                  <small>Es opcional. Déjalo vacío si el cliente no tiene saldo pendiente.</small>
                `
          }
        `;
      }
      case 'product':
        return this.productForm();
      case 'sale':
        return this.saleForm();
      case 'payment':
        return html`${this.clients(true)}${field('Importe del abono', 'amount', '', 'money', true)}`;
      case 'return':
        return this.returnForm();
      case 'stock': {
        const v = this.option(this.selection);
        return html`<label
            >Producto y variante<select
              required
              name="variant"
              @change=${(e: Event) => {
                this.selection = getValue(e);
                this.mode = 'count';
              }}
            >
              <option value="">Selecciona un producto</option>
              ${this.options.map((o) => html`<option value=${o.value} ?selected=${o.value === this.selection}>${o.name} · ${o.stock ?? 'Por contar'}</option>`)}
            </select></label
          >
          <label
            >Movimiento<select
              name="mode"
              .value=${this.mode}
              @change=${(e: Event) => (this.mode = getValue(e))}
            >
              <option value="count">Conteo físico / ajuste</option>
              <option value="entry" ?disabled=${v?.stock == null}>Entrada de mercancía</option>
            </select></label
          >
          ${field(this.mode === 'count' ? 'Existencia final' : 'Unidades recibidas', 'quantity', '', 'number', true)}`;
      }
    }
  }
  private productForm() {
    const p = this.product;
    return html`<div class="pair">
        ${field('Nombre', 'name', p?.name, 'text', true)}
        <label
          >Categoría<select name="categoryId" required>
            <option value="">Selecciona una categoría</option>
            ${Object.entries(this.db.categories ?? {})
              .filter(([id, c]) => !c.archived || p?.categoryId === id)
              .map(
                ([id, c]) =>
                  html`<option value=${id} ?selected=${id === p?.categoryId}>${c.name}</option>`,
              )}
          </select></label
        >
        ${field('Costo (MXN)', 'cost', p ? p.cost / 100 : 0, 'money', true)}
        ${field('Precio (MXN)', 'price', p ? p.price / 100 : '', 'money', true)}
      </div>
      <h3>${p ? 'Variantes' : 'Existencias por variante'}</h3>
      ${repeat(
        this.variants,
        (k) => k,
        (k) => {
          const v = p?.variants[k];
          return html`<div class="variant-line">
            ${v ? html`<small>Existencias<br />${v.stock ?? 'Por contar'}</small>` : field('Existencias iniciales', 'stock' + k, '', 'number', true)}
            ${field('Talla / medida', 'size' + k, v?.size)}${field('Color', 'color' + k, v?.color)}
            ${!v && this.variants.length > 1 ? html`<button class="link" type="button" aria-label="Quitar variante" @click=${() => (this.variants = this.variants.filter((v) => v !== k))}>${icon(X)}</button>` : nothing}
          </div>`;
        },
      )}
      <button type="button" class="outline" @click=${() => (this.variants = [...this.variants, uid()])}>
        ${icon(Plus)} Agregar variante
      </button>
      ${p ? html`<small>Actualiza las existencias de variantes guardadas en Inventario.</small>` : nothing}
      <div class="pair">
        ${field('Marca', 'brand', p?.brand)}${field('Material', 'material', p?.material)}${field('Aroma', 'scent', p?.scent)}
      </div>
      <label
        >Descripción<textarea name="description" maxlength="2000" rows="3">
${p?.description || ''}</textarea>
      </label>
      <label
        >Fotografía · máximo 5 MB<input
          type="file"
          name="image"
          accept="image/png,image/jpeg,image/webp,image/avif"
          @change=${(e: Event) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (file) {
              URL.revokeObjectURL(this.image);
              this.image = URL.createObjectURL(file);
              this.uploaded = '';
            }
          }}
      /></label>
      ${this.image ? html`<img class="thumbnail" src=${this.image} alt="Vista previa" />` : nothing}
      ${p?.photo ? toggle('Quitar fotografía actual', 'remove') : nothing}
      <div class="row">
        ${toggle('Publicar en catálogo', 'visible', p?.visible)}${toggle('Destacar', 'featured', p?.featured)}
      </div>`;
  }
  private clients(payment: boolean) {
    return html`<label
      >Cliente<select name="customerId" ?required=${payment}>
        <option value="">${payment ? 'Selecciona un cliente con saldo' : 'Público general'}</option>
        ${Object.entries(this.db.customers ?? {})
          .filter(([, c]) => !c.archived && (!payment || c.balance > 0))
          .map(([id, c]) => html`<option value=${id}>${c.name} · Saldo ${money(c.balance)}</option>`)}
      </select></label
    >`;
  }
  private saleForm() {
    const available = this.options.filter((o) => o.stock);
    return html`${this.clients(false)}
      <label
        >Forma de venta<select name="method">
          <option value="cash">Contado</option>
          <option value="credit">Crédito</option>
        </select></label
      >
      ${!available.length ? html`<p>Registra existencias en Inventario para poder vender.</p>` : nothing}
      ${repeat(
        this.cart,
        (r) => r.key,
        (r) =>
          html`<div class="sale-line">
            <label
              >Producto<select
                required
                @change=${(e: Event) => {
                  r.value = getValue(e);
                  this.requestUpdate();
                }}
              >
                <option value="">Selecciona una variante</option>
                ${available.map((o) => html`<option value=${o.value}>${o.name} · ${money(o.price)} · ${o.stock} disp.</option>`)}
              </select></label
            >
            <label
              >Cantidad<input
                type="number"
                required
                min="1"
                max=${this.option(r.value)?.stock ?? 0}
                value="1"
                @input=${(e: Event) => {
                  r.qty = Number(getValue(e));
                  this.requestUpdate();
                }}
            /></label>
            ${this.cart.length > 1 ? html`<button class="link" type="button" aria-label="Quitar partida" @click=${() => (this.cart = this.cart.filter((l) => r !== l))}>${icon(X)}</button>` : nothing}
          </div>`,
      )}
      <button type="button" class="outline" @click=${() => (this.cart = [...this.cart, row()])}>
        ${icon(Plus)} Agregar producto
      </button>
      <strong
        >Total ·
        ${money(this.cart.reduce((n, r) => n + r.qty * (this.option(r.value)?.price ?? 0), 0))}</strong
      >`;
  }
  private returnForm() {
    const sale = this.db.sales?.[this.selection];
    const total = sale?.items.reduce((n, l, i) => n + l.price * (this.quantities[i] || 0), 0) ?? 0;
    const applied = Math.min(total, this.db.customers?.[sale?.customerId || '']?.balance ?? 0);
    return html`<label
        >Venta<select
          name="saleId"
          required
          @change=${(e: Event) => {
            this.selection = getValue(e);
            this.quantities = {};
          }}
        >
          <option value="">Selecciona una venta</option>
          ${Object.entries(this.db.sales ?? {})
            .sort(([, a], [, b]) => b.at - a.at)
            .map(
              ([k, s]) =>
                html`<option value=${k} ?selected=${this.selection === k}>
                  #${k.slice(-7).toUpperCase()} · ${date(s.at)} ·
                  ${this.db.customers?.[s.customerId]?.name || 'Público general'} · ${money(s.total)}
                </option>`,
            )}
        </select></label
      >
      ${
        sale
          ? html`<small>Indica cuántas piezas regresan al inventario.</small>
              ${sale.items.map(
                (l, i) =>
                  html`<label
                    >${l.name} · ${l.quantity - l.returned} por devolver
                    <input
                      type="number"
                      min="0"
                      max=${l.quantity - l.returned}
                      .value=${String(this.quantities[i] || 0)}
                      @input=${(e: Event) => (this.quantities = { ...this.quantities, [i]: Number(getValue(e)) })}
                  /></label>`,
              )}
              <strong>A deuda · ${money(applied)} &nbsp; Reembolso · ${money(total - applied)}</strong>`
          : nothing
      }`;
  }
  private async build(f: FormData) {
    const { id, type, db } = this.config;
    const value = (k: string) => String(f.get(k) ?? '').trim();
    const cents = (k: string) => Math.round(Number(value(k)) * 100);
    const base = { id, name: value('name'), archived: f.has('archived') };
    switch (type) {
      case 'customer': {
        const openingBalance = id ? 0 : cents('openingBalance');
        return {
          ...base,
          version: db.customers?.[id]?.version ?? 0,
          phone: value('phone'),
          email: value('email'),
          ...(openingBalance ? { openingBalance } : {}),
        };
      }
      case 'category':
        return {
          ...base,
          version: db.categories?.[id]?.version ?? 0,
          order: Number(value('order')),
          active: f.has('active'),
        };
      case 'product': {
        const p = this.product;
        const variants = this.variants.map((k) => {
          const details = { id: k, size: value('size' + k), color: value('color' + k) };
          if (p?.variants[k]) return details;
          const input = value('stock' + k);
          const stock = Number(input);
          if (!input || !Number.isInteger(stock) || stock < 0 || stock > 1e7) {
            throw new Error('Indica una cantidad entera de existencias para cada variante nueva.');
          }
          return { ...details, stock };
        });
        if (!p && !variants.some((v) => 'stock' in v && v.stock > 0)) {
          throw new Error('Registra al menos una unidad para dar de alta el producto.');
        }
        const file = f.get('image') as File;
        if (file.size && !this.uploaded) this.uploaded = await upload(file);
        return {
          ...base,
          version: this.product?.version ?? 0,
          categoryId: value('categoryId'),
          description: value('description'),
          photo: this.uploaded || (f.has('remove') ? '' : this.product?.photo || ''),
          price: cents('price'),
          cost: cents('cost'),
          brand: value('brand'),
          material: value('material'),
          scent: value('scent'),
          visible: f.has('visible'),
          featured: f.has('featured'),
          variants,
        };
      }
      case 'sale':
        return {
          customerId: value('customerId'),
          credit: value('method') === 'credit',
          items: this.cart.map((r) => {
            const [productId, variantId] = r.value.split(':');
            return { productId, variantId, quantity: r.qty, price: this.option(r.value)!.price };
          }),
        };
      case 'stock': {
        const [productId, variantId] = this.selection.split(':');
        return {
          productId,
          variantId,
          quantity: Number(value('quantity')),
          mode: value('mode'),
          expected: this.option(this.selection)?.stock ?? null,
        };
      }
      case 'payment':
        return { amount: cents('amount'), customerId: value('customerId') };
      case 'return':
        return {
          saleId: this.selection,
          items: Object.entries(this.quantities)
            .filter(([, n]) => n > 0)
            .map(([i, quantity]) => ({ index: Number(i), quantity })),
        };
    }
  }
  private async save(e: SubmitEvent) {
    e.preventDefault();
    if (this.busy) return;
    const form = new FormData(e.target as HTMLFormElement);
    this.busy = true;
    this.error = '';
    try {
      const data = await this.build(form);
      const signature = JSON.stringify(data);
      if (this.last !== signature) this.request = uid();
      this.last = signature;
      const type = 'openingBalance' in data ? 'customerWithOpeningBalance' : this.config.type;
      await submit(type, data, this.request);
      this.dispatchEvent(new CustomEvent('saved', { detail: 'Cambios guardados correctamente.' }));
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo guardar.';
    } finally {
      this.busy = false;
    }
  }
}
