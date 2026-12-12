import { check, key, projectCatalog } from '../functions/shop.js';
import { createHash } from 'node:crypto';

const rows = (collection) => Object.values(collection || {}).filter(Boolean);
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const cents = (value) => {
  const n = Number(value);
  check(
    value != null &&
      String(value).trim() &&
      n >= 0 &&
      Number.isSafeInteger(Math.round(n * 100)) &&
      Math.abs(n * 100 - Math.round(n * 100)) < 0.00001,
    'Importe inválido',
  );
  return Math.round(n * 100);
};
const name = (value) => {
  check(typeof value === 'string' && value.trim(), 'Nombre ausente');
  return value.trim();
};
const date = (value) => {
  const n = Date.parse(
    String(value)
      .trim()
      .replace(' ', 'T')
      .replace(/(T\d\d:\d\d:\d\d(?:\.\d+)?)$/, '$1-06:00'),
  );
  check(Number.isFinite(n), 'Fecha inválida');
  return n;
};
const id = (value) => {
  check(value != null && String(value).trim(), 'Falta clave anterior');
  return 'hl_' + key(String(value).trim());
};
const add = (map, k, value) => {
  check(!map[k], 'Clave duplicada: ' + k);
  map[k] = value;
};
const base = { version: 1, archived: false, updatedAt: 0 };
export function prepare(root, legacy) {
  const shop = structuredClone(root.shop || { version: 1, private: {} });
  const db = (shop.private ??= {});
  for (const field of [
    'categories',
    'products',
    'customers',
    'sales',
    'payments',
    'returns',
    'inventoryMovements',
  ])
    db[field] ??= {};
  const photos = [];
  check(shop.version === 1, 'Versión no compatible');
  if (!root.shop) {
    for (const [k, c] of Object.entries(root.categories ?? {})) {
      add(db.categories, key(k), { ...base, name: name(c.name), order: c.order, active: !!c.active });
    }
    for (const [k, p] of Object.entries(root.products ?? {})) {
      const a = p.attributes ?? {};
      check(db.categories[key(p.categoryId)] && p.currency === 'MXN', 'Revisa categoría o moneda');
      const photo = p.coverImageUrl ? hash(p.coverImageUrl) : '';
      if (photo) {
        const u = new URL(p.coverImageUrl);
        const path = decodeURIComponent(u.pathname.split('/o/')[1] || '');
        check(
          path.startsWith('products/' + key(k) + '/') && !path.includes('..'),
          'Ruta de imagen inválida',
        );
        photos.push({ path, photo });
      }
      add(db.products, key(k), {
        ...base,
        name: name(p.name),
        categoryId: p.categoryId,
        description: p.description || '',
        price: cents(p.price),
        cost: 0,
        brand: a.brand || '',
        scent: a.scent || '',
        material: a.material || '',
        featured: !!p.featured,
        visible: !!p.visible,
        photo,
        updatedAt: p.updatedAt,
        createdAt: p.createdAt,
        variants: { main: { size: a.size || '', color: a.color || '', legacyAvailable: !!p.available } },
      });
    }
  }
  if (legacy) {
    check(
      ['clientes', 'categoria', 'productos', 'ventas', 'pagos', 'detalleVentas'].every((k) => legacy[k]),
      'Formato de respaldo incompleto',
    );
    check(!rows(legacy.devoluciones).length, 'El respaldo contiene devoluciones sin mapear');
    for (const c of rows(legacy.categoria))
      add(db.categories, id(c.id), {
        ...base,
        name: name(c.descripcion),
        active: true,
        order: Object.keys(db.categories).length + 1,
      });
    for (const p of rows(legacy.productos)) {
      const categoryId = id(p.categoria),
        stock = Number(p.existencias);
      check(
        db.categories[categoryId] && Number.isSafeInteger(stock) && stock >= 0,
        'Producto con categoría o existencia inválida',
      );
      add(db.products, id(p.claveProd), {
        ...base,
        name: name(p.descripcionProd),
        categoryId,
        price: cents(p.precioUnitario),
        cost: cents(p.costoUnitario),
        visible: false,
        featured: false,
        photo: '',
        brand: '',
        description: '',
        material: '',
        scent: '',
        variants: { main: { stock, size: '', color: '' } },
      });
    }
    for (const c of rows(legacy.clientes))
      add(db.customers, id(c.numCliente), {
        ...base,
        name: name(c.nombreCliente),
        phone: '',
        email: '',
        balance: 0,
      });
    const details = {};
    for (const d of rows(legacy.detalleVentas)) {
      const productId = id(d.claveProd),
        price = cents(d.detVentaPrecio),
        quantity = Number(d.detVentaCantidad);
      check(
        db.products[productId] &&
          Number.isSafeInteger(quantity) &&
          quantity > 0 &&
          quantity * price === cents(d.detVentaSubtotal),
        'Detalle inválido',
      );
      const list = (details[id(d.numVenta)] ??= []);
      check(
        !list.some(
          (item) => item.productId === productId && item.price === price && item.quantity === quantity,
        ),
        'Detalle duplicado',
      );
      list.push({
        productId,
        variantId: 'main',
        price,
        quantity,
        returned: 0,
        name: db.products[productId].name,
      });
    }
    for (const v of rows(legacy.ventas)) {
      const k = id(v.numVenta),
        customerId = id(v.numCliente),
        items = details[k],
        total = cents(v.totalVenta);
      check(
        db.customers[customerId] && items?.reduce((s, l) => s + l.quantity * l.price, 0) === total,
        'Venta sin cliente o con total incorrecto',
      );
      add(db.sales, k, {
        customerId,
        items,
        total,
        at: date(v.fechaVenta),
        credit: true,
        uid: 'import',
      });
      db.customers[customerId].balance += total;
    }
    check(
      Object.keys(details).every((k) => db.sales[k]),
      'Hay detalles sin venta',
    );
    for (const p of rows(legacy.pagos)) {
      const customerId = id(p.numCliente),
        amount = cents(p.pago),
        at = date(p.fecha);
      check(db.customers[customerId] && amount > 0, 'Abono inválido');
      add(db.payments, 'hl_' + hash([customerId, amount, at]), {
        customerId,
        amount,
        at,
        uid: 'import',
      });
      db.customers[customerId].balance -= amount;
    }
    for (const c of rows(legacy.clientes))
      check(
        db.customers[id(c.numCliente)].balance === cents(c.acumuladoCliente),
        'Saldo inconsistente: ' + id(c.numCliente),
      );
  }
  shop.public = projectCatalog(db);
  return { shop, photos };
}
