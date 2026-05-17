import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured, missingFirebaseConfigKeys } from '../firebase-config';
import type { Category, Product, ProductDraft } from '../models/catalog';
import { getCategories } from '../services/categoryService';
import { signInWithGoogle, signOutAdmin, subscribeAuthSession } from '../services/authService';
import {
  createProduct,
  deleteProduct,
  getProducts,
  updateProduct,
} from '../services/productService';
import { removeProductImage, uploadProductImage } from '../services/productImageService';
import { formatMxn } from '../utils/formatters';

interface ProductFormState {
  name: string;
  description: string;
  categoryId: string;
  price: string;
  available: boolean;
  visible: boolean;
  featured: boolean;
  brand: string;
  color: string;
  size: string;
  material: string;
  scent: string;
}

const emptyForm: ProductFormState = {
  name: '',
  description: '',
  categoryId: '',
  price: '',
  available: true,
  visible: true,
  featured: false,
  brand: '',
  color: '',
  size: '',
  material: '',
  scent: '',
};

@customElement('admin-products-page')
export class AdminProductsPage extends LitElement {
  @state()
  private user: User | null = null;

  @state()
  private isAdmin = false;

  @state()
  private isAuthReady = false;

  @state()
  private categories: Category[] = [];

  @state()
  private products: Product[] = [];

  @state()
  private form: ProductFormState = { ...emptyForm };

  @state()
  private editingProductId = '';

  @state()
  private selectedImage?: File;

  @state()
  private selectedImagePreviewUrl = '';

  @state()
  private isSaving = false;

  @state()
  private message = '';

  @state()
  private errorMessage = '';

  @state()
  private adminSearchText = '';

  @state()
  private adminCategoryId = '';

  @state()
  private adminVisibilityFilter = 'all';

  private unsubscribeAuth?: () => void;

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

    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 18px 0;
    }

    a,
    button {
      font: inherit;
    }

    a {
      color: #314139;
      font-weight: 800;
      text-decoration: none;
    }

    button {
      min-height: 40px;
      border: 1px solid #bdc8bf;
      border-radius: 8px;
      padding: 0 12px;
      background: #ffffff;
      color: #26372f;
      font-weight: 800;
      cursor: pointer;
    }

    button.primary {
      border-color: #1f6d43;
      background: #1f6d43;
      color: #ffffff;
    }

    button.danger {
      color: #9b4228;
    }

    button:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }

    main {
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 36px 0 64px;
    }

    h1 {
      margin: 0 0 12px;
      color: #17211d;
      font-size: clamp(2rem, 5vw, 3.8rem);
      line-height: 1;
      letter-spacing: 0;
    }

    p {
      margin: 0;
      color: #526159;
      line-height: 1.6;
    }

    .panel {
      margin-top: 24px;
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 22px;
      background: #ffffff;
    }

    .layout {
      display: grid;
      grid-template-columns: minmax(320px, 420px) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }

    form {
      display: grid;
      gap: 14px;
    }

    label {
      display: grid;
      gap: 6px;
      color: #526159;
      font-size: 0.84rem;
      font-weight: 800;
    }

    input,
    select,
    textarea {
      width: 100%;
      min-height: 42px;
      border: 1px solid #cbd6cd;
      border-radius: 8px;
      padding: 0 12px;
      background: #ffffff;
      color: #17211d;
      font: inherit;
    }

    textarea {
      min-height: 94px;
      padding: 10px 12px;
      resize: vertical;
    }

    .checks {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }

    .check {
      display: flex;
      min-height: 42px;
      align-items: center;
      gap: 8px;
      border: 1px solid #cbd6cd;
      border-radius: 8px;
      padding: 0 10px;
      color: #314139;
      font-size: 0.88rem;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .image-preview {
      display: grid;
      gap: 10px;
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 12px;
      background: #f8faf7;
    }

    .image-preview img {
      width: 100%;
      max-height: 220px;
      border-radius: 8px;
      object-fit: cover;
    }

    .image-preview span {
      color: #526159;
      font-size: 0.85rem;
      font-weight: 800;
    }

    .list-header {
      display: grid;
      gap: 12px;
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 14px;
      background: #ffffff;
    }

    .admin-filters {
      display: grid;
      grid-template-columns: minmax(180px, 1fr) minmax(140px, 180px) minmax(140px, 180px);
      gap: 10px;
    }

    .message {
      margin-top: 14px;
      color: #1f6d43;
      font-weight: 700;
    }

    .error {
      margin-top: 14px;
      color: #9b4228;
      font-weight: 700;
    }

    .products {
      display: grid;
      gap: 12px;
    }

    .product-row {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr) auto;
      gap: 14px;
      align-items: center;
      border: 1px solid #dce4dd;
      border-radius: 8px;
      padding: 10px;
      background: #ffffff;
    }

    .thumb {
      display: grid;
      width: 72px;
      height: 72px;
      place-items: center;
      overflow: hidden;
      border-radius: 8px;
      background: #edf2eb;
      color: #66756d;
      font-size: 0.72rem;
      text-align: center;
    }

    .thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .product-row h2 {
      margin: 0 0 4px;
      color: #17211d;
      font-size: 1rem;
      letter-spacing: 0;
    }

    .meta {
      color: #637269;
      font-size: 0.9rem;
    }

    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }

    .row-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }

    .badge {
      border-radius: 999px;
      padding: 4px 8px;
      background: #edf3ee;
      color: #314139;
      font-size: 0.75rem;
      font-weight: 800;
    }

    .empty {
      border: 1px solid #d8e1d9;
      border-radius: 8px;
      padding: 22px;
      background: #ffffff;
      color: #526159;
    }

    @media (max-width: 860px) {
      .layout,
      .checks,
      .product-row,
      .admin-filters {
        grid-template-columns: 1fr;
      }

      .product-row {
        align-items: stretch;
      }

      .row-actions {
        justify-content: flex-start;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();

    if (!isFirebaseConfigured) {
      this.isAuthReady = true;
      return;
    }

    this.unsubscribeAuth = subscribeAuthSession((session) => {
      this.user = session.user;
      this.isAdmin = session.isAdmin;
      this.isAuthReady = true;

      if (session.isAdmin) {
        void this.loadAdminData();
      }
    });
  }

  disconnectedCallback() {
    this.unsubscribeAuth?.();
    this.revokeSelectedImagePreview();
    super.disconnectedCallback();
  }

  render() {
    return html`
      <header>
        <nav class="nav" aria-label="Navegacion admin">
          <a href="/">Catalogo Familiar</a>
          ${this.user
            ? html`<button type="button" @click=${this.handleSignOut}>Salir</button>`
            : nothing}
        </nav>
      </header>
      <main>${this.renderContent()}</main>
    `;
  }

  private renderContent() {
    if (!isFirebaseConfigured) {
      return html`
        <h1>Administrador</h1>
        <div class="panel">
          Falta configurar Firebase: ${missingFirebaseConfigKeys.join(', ')}.
        </div>
      `;
    }

    if (!this.isAuthReady) {
      return html`
        <h1>Administrador</h1>
        <div class="panel">Revisando sesion...</div>
      `;
    }

    if (!this.user) {
      return html`
        <h1>Administrador</h1>
        <p>Inicia sesion para administrar productos del catalogo.</p>
        <div class="panel">
          <button class="primary" type="button" @click=${this.handleSignIn}>
            Iniciar sesion con Google
          </button>
          ${this.renderMessages()}
        </div>
      `;
    }

    if (!this.isAdmin) {
      return html`
        <h1>Administrador</h1>
        <div class="panel">
          <p>
            Tu sesion esta activa como ${this.user.email ?? 'usuario'}, pero no tiene
            permisos de admin.
          </p>
          ${this.renderMessages()}
        </div>
      `;
    }

    return html`
      <h1>Productos</h1>
      <p>Agrega, edita y publica productos visibles en el catalogo publico.</p>
      ${this.renderMessages()}
      <div class="layout">
        <section class="panel" aria-label="Formulario de producto">
          ${this.renderProductForm()}
        </section>
        <section class="products" aria-label="Productos administrables">
          ${this.renderAdminList()}
        </section>
      </div>
    `;
  }

  private renderAdminList() {
    const products = this.filteredAdminProducts;

    return html`
      <div class="list-header">
        <strong>${products.length} productos en lista</strong>
        <div class="admin-filters" aria-label="Filtros administrativos">
          <label>
            Buscar
            <input
              type="search"
              .value=${this.adminSearchText}
              placeholder="Nombre, marca, color..."
              @input=${this.handleAdminSearchInput}
            />
          </label>
          <label>
            Categoria
            <select .value=${this.adminCategoryId} @change=${this.handleAdminCategoryChange}>
              <option value="">Todas</option>
              ${this.categories.map(
                (category) => html`<option value=${category.id}>${category.name}</option>`,
              )}
            </select>
          </label>
          <label>
            Estado
            <select
              .value=${this.adminVisibilityFilter}
              @change=${this.handleAdminVisibilityChange}
            >
              <option value="all">Todos</option>
              <option value="visible">Visibles</option>
              <option value="hidden">Ocultos</option>
              <option value="available">Disponibles</option>
              <option value="unavailable">No disponibles</option>
            </select>
          </label>
        </div>
      </div>
      ${products.length > 0
        ? products.map((product) => this.renderProductRow(product))
        : html`<div class="empty">No hay productos que coincidan con los filtros.</div>`}
    `;
  }

  private renderProductForm() {
    return html`
      <form @submit=${this.handleSubmit}>
        <label>
          Nombre
          <input
            required
            .value=${this.form.name}
            @input=${(event: Event) => this.updateField('name', event)}
          />
        </label>
        <label>
          Categoria
          <select
            required
            .value=${this.form.categoryId}
            @change=${(event: Event) => this.updateField('categoryId', event)}
          >
            <option value="">Selecciona una categoria</option>
            ${this.categories.map(
              (category) => html`<option value=${category.id}>${category.name}</option>`,
            )}
          </select>
        </label>
        <label>
          Precio
          <input
            required
            min="0"
            step="1"
            type="number"
            .value=${this.form.price}
            @input=${(event: Event) => this.updateField('price', event)}
          />
        </label>
        <label>
          Descripcion
          <textarea
            .value=${this.form.description}
            @input=${(event: Event) => this.updateField('description', event)}
          ></textarea>
        </label>
        <div class="checks">
          <label class="check">
            <input
              type="checkbox"
              .checked=${this.form.available}
              @change=${(event: Event) => this.updateCheckedField('available', event)}
            />
            Disponible
          </label>
          <label class="check">
            <input
              type="checkbox"
              .checked=${this.form.visible}
              @change=${(event: Event) => this.updateCheckedField('visible', event)}
            />
            Visible
          </label>
          <label class="check">
            <input
              type="checkbox"
              .checked=${this.form.featured}
              @change=${(event: Event) => this.updateCheckedField('featured', event)}
            />
            Destacado
          </label>
        </div>
        <label>
          Foto principal
          <input type="file" accept="image/*" @change=${this.handleImageChange} />
        </label>
        ${this.renderImagePreview()}
        <label>
          Marca
          <input
            .value=${this.form.brand}
            @input=${(event: Event) => this.updateField('brand', event)}
          />
        </label>
        <label>
          Color
          <input
            .value=${this.form.color}
            @input=${(event: Event) => this.updateField('color', event)}
          />
        </label>
        <label>
          Talla / medida
          <input
            .value=${this.form.size}
            @input=${(event: Event) => this.updateField('size', event)}
          />
        </label>
        <label>
          Material
          <input
            .value=${this.form.material}
            @input=${(event: Event) => this.updateField('material', event)}
          />
        </label>
        <label>
          Aroma
          <input
            .value=${this.form.scent}
            @input=${(event: Event) => this.updateField('scent', event)}
          />
        </label>
        <div class="actions">
          <button class="primary" type="submit" ?disabled=${this.isSaving}>
            ${this.saveButtonLabel}
          </button>
          ${this.editingProductId
            ? html`
                <button type="button" @click=${this.resetForm} ?disabled=${this.isSaving}>
                  Cancelar
                </button>
              `
            : nothing}
        </div>
      </form>
    `;
  }

  private renderImagePreview() {
    const currentProduct = this.products.find((product) => product.id === this.editingProductId);
    const previewUrl = this.selectedImagePreviewUrl || currentProduct?.coverImageUrl;

    if (!previewUrl) {
      return nothing;
    }

    return html`
      <div class="image-preview">
        <span>${this.selectedImagePreviewUrl ? 'Nueva imagen seleccionada' : 'Imagen actual'}</span>
        <img src=${previewUrl} alt="Preview del producto" />
        <button type="button" @click=${this.handleRemoveImage} ?disabled=${this.isSaving}>
          ${this.selectedImagePreviewUrl ? 'Quitar seleccion' : 'Quitar imagen'}
        </button>
      </div>
    `;
  }

  private get saveButtonLabel() {
    if (this.isSaving) {
      return this.selectedImage ? 'Guardando y subiendo imagen...' : 'Guardando...';
    }

    return this.editingProductId ? 'Guardar cambios' : 'Crear producto';
  }

  private renderProductRow(product: Product) {
    const category = this.categories.find((item) => item.id === product.categoryId);

    return html`
      <article class="product-row">
        <div class="thumb">
          ${product.coverImageUrl
            ? html`<img src=${product.coverImageUrl} alt=${product.name} />`
            : html`Sin foto`}
        </div>
        <div>
          <h2>${product.name}</h2>
          <div class="meta">
            ${category?.name ?? 'Sin categoria'} · ${formatMxn(product.price)}
          </div>
          <div class="badges">
            <span class="badge">${product.visible ? 'Visible' : 'Oculto'}</span>
            <span class="badge">${product.available ? 'Disponible' : 'No disponible'}</span>
            ${product.featured ? html`<span class="badge">Destacado</span>` : nothing}
          </div>
        </div>
        <div class="row-actions">
          <button type="button" @click=${() => this.editProduct(product)}>Editar</button>
          <button
            class="danger"
            type="button"
            @click=${() => this.handleDeleteProduct(product)}
            ?disabled=${this.isSaving}
          >
            Eliminar
          </button>
        </div>
      </article>
    `;
  }

  private renderMessages() {
    return html`
      ${this.message ? html`<div class="message">${this.message}</div>` : nothing}
      ${this.errorMessage ? html`<div class="error">${this.errorMessage}</div>` : nothing}
    `;
  }

  private async loadAdminData() {
    try {
      const [categories, products] = await Promise.all([
        getCategories(),
        getProducts({ includeHidden: true }),
      ]);

      this.categories = categories;
      this.products = products;

      if (!this.form.categoryId && categories.length > 0) {
        this.form = { ...this.form, categoryId: categories[0].id };
      }
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'No se pudo cargar el administrador.';
    }
  }

  private async handleSignIn() {
    this.errorMessage = '';
    this.message = '';

    try {
      await signInWithGoogle();
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'No se pudo iniciar sesion.';
    }
  }

  private async handleSignOut() {
    await signOutAdmin();
    this.products = [];
    this.resetForm();
  }

  private async handleSubmit(event: Event) {
    event.preventDefault();

    const validationError = this.validateForm();

    if (validationError) {
      this.errorMessage = validationError;
      this.message = '';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.message = 'Eliminando producto...';

    try {
      this.message = this.selectedImage
        ? 'Guardando producto y subiendo imagen...'
        : 'Guardando producto...';
      const draft = this.buildDraft();
      const productId = this.editingProductId || (await createProduct(draft));

      if (this.editingProductId) {
        await updateProduct(productId, draft);
      }

      if (this.selectedImage) {
        await uploadProductImage(productId, 'main', this.selectedImage);
      }

      await this.loadAdminData();
      this.resetForm();
      this.message = 'Producto guardado.';
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'No se pudo guardar el producto.';
    } finally {
      this.isSaving = false;
    }
  }

  private buildDraft(): ProductDraft {
    const currentProduct = this.products.find((product) => product.id === this.editingProductId);

    return {
      name: this.form.name.trim(),
      description: this.form.description.trim(),
      categoryId: this.form.categoryId,
      price: Number(this.form.price),
      currency: 'MXN',
      available: this.form.available,
      visible: this.form.visible,
      featured: this.form.featured,
      attributes: {
        brand: this.form.brand.trim(),
        color: this.form.color.trim(),
        size: this.form.size.trim(),
        material: this.form.material.trim(),
        scent: this.form.scent.trim(),
      },
      imageIds: this.selectedImage ? ['main'] : (currentProduct?.imageIds ?? []),
      coverImageUrl: currentProduct?.coverImageUrl,
    };
  }

  private validateForm() {
    const name = this.form.name.trim();
    const price = Number(this.form.price);

    if (name.length < 2) {
      return 'El nombre debe tener al menos 2 caracteres.';
    }

    if (!this.categories.some((category) => category.id === this.form.categoryId)) {
      return 'Selecciona una categoria valida.';
    }

    if (!Number.isFinite(price) || price <= 0) {
      return 'El precio debe ser mayor a 0.';
    }

    return '';
  }

  private editProduct(product: Product) {
    this.editingProductId = product.id;
    this.selectedImage = undefined;
    this.revokeSelectedImagePreview();
    this.form = {
      name: product.name,
      description: product.description ?? '',
      categoryId: product.categoryId,
      price: String(product.price),
      available: product.available,
      visible: product.visible,
      featured: product.featured,
      brand: product.attributes.brand ?? '',
      color: product.attributes.color ?? '',
      size: product.attributes.size ?? '',
      material: product.attributes.material ?? '',
      scent: product.attributes.scent ?? '',
    };
  }

  private resetForm = () => {
    this.editingProductId = '';
    this.selectedImage = undefined;
    this.revokeSelectedImagePreview();
    this.form = {
      ...emptyForm,
      categoryId: this.categories[0]?.id ?? '',
    };
  };

  private get filteredAdminProducts() {
    const searchText = this.adminSearchText.trim().toLowerCase();

    return this.products.filter((product) => {
      if (this.adminCategoryId && product.categoryId !== this.adminCategoryId) {
        return false;
      }

      if (this.adminVisibilityFilter === 'visible' && !product.visible) {
        return false;
      }

      if (this.adminVisibilityFilter === 'hidden' && product.visible) {
        return false;
      }

      if (this.adminVisibilityFilter === 'available' && !product.available) {
        return false;
      }

      if (this.adminVisibilityFilter === 'unavailable' && product.available) {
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

  private async handleDeleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Eliminar "${product.name}" del catalogo? Esta accion no se puede deshacer.`,
    );

    if (!confirmed) {
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.message = '';

    try {
      await deleteProduct(product.id);

      if (this.editingProductId === product.id) {
        this.resetForm();
      }

      await this.loadAdminData();
      this.message = 'Producto eliminado.';
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'No se pudo eliminar el producto.';
    } finally {
      this.isSaving = false;
    }
  }

  private updateField(field: keyof ProductFormState, event: Event) {
    this.form = {
      ...this.form,
      [field]: (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)
        .value,
    };
  }

  private updateCheckedField(field: keyof ProductFormState, event: Event) {
    this.form = {
      ...this.form,
      [field]: (event.target as HTMLInputElement).checked,
    };
  }

  private handleImageChange(event: Event) {
    this.revokeSelectedImagePreview();
    this.selectedImage = (event.target as HTMLInputElement).files?.[0];

    if (this.selectedImage) {
      this.selectedImagePreviewUrl = URL.createObjectURL(this.selectedImage);
    }
  }

  private async handleRemoveImage() {
    const currentProduct = this.products.find((product) => product.id === this.editingProductId);

    if (this.selectedImagePreviewUrl) {
      this.selectedImage = undefined;
      this.revokeSelectedImagePreview();
      return;
    }

    if (!currentProduct?.coverImageUrl) {
      return;
    }

    const confirmed = window.confirm(`Quitar la imagen de "${currentProduct.name}"?`);

    if (!confirmed) {
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.message = 'Quitando imagen...';

    try {
      await removeProductImage(currentProduct.id, currentProduct.coverImageUrl);
      await this.loadAdminData();
      this.message = 'Imagen removida.';
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : 'No se pudo quitar la imagen.';
    } finally {
      this.isSaving = false;
    }
  }

  private revokeSelectedImagePreview() {
    if (this.selectedImagePreviewUrl) {
      URL.revokeObjectURL(this.selectedImagePreviewUrl);
      this.selectedImagePreviewUrl = '';
    }
  }

  private handleAdminSearchInput = (event: Event) => {
    this.adminSearchText = (event.target as HTMLInputElement).value;
  };

  private handleAdminCategoryChange = (event: Event) => {
    this.adminCategoryId = (event.target as HTMLSelectElement).value;
  };

  private handleAdminVisibilityChange = (event: Event) => {
    this.adminVisibilityFilter = (event.target as HTMLSelectElement).value;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'admin-products-page': AdminProductsPage;
  }
}
