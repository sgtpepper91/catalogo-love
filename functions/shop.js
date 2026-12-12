// Amounts are integer centavos. All changes run on a single RTDB transaction snapshot.
export class ShopError extends Error {}
export function check(condition, message) {
  if (!condition) throw new ShopError(message);
}
export function key(value) {
  check(
    typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value) && !(value in Object.prototype),
    'Identificador inválido.',
  );
  return value;
}
function text(value, required = false, max = 150) {
  check(typeof (value ?? '') === 'string', 'Texto inválido.');
  const result = (value ?? '').trim();
  check((!required || result) && result.length <= max, 'Revisa los campos obligatorios y su longitud.');
  return result;
}
function integer(value, min = 0, max = 1e12) {
  check(
    Number.isSafeInteger(value) && value >= min && value <= max,
    'Cantidad o importe fuera de rango.',
  );
  return value;
}
function lines(items) {
  check(Array.isArray(items) && items.length && items.length <= 100, 'Agrega entre 1 y 100 partidas.');
  return items;
}
export function projectCatalog(db) {
  const categories = {},
    products = {};
  for (const [id, c] of Object.entries(db.categories ?? {})) {
    if (c.active && !c.archived) categories[id] = { name: c.name, order: c.order };
  }
  for (const [id, p] of Object.entries(db.products ?? {})) {
    if (!p.visible || p.archived || !categories[p.categoryId]) continue;
    const variants = Object.values(p.variants).map((v) => ({
      size: v.size,
      color: v.color,
      available: v.stock == null ? !!v.legacyAvailable : v.stock > 0,
    }));
    const { name, description, price, categoryId, featured, brand, scent, material, updatedAt } = p;
    products[id] = {
      name,
      description,
      price,
      categoryId,
      featured,
      brand,
      scent,
      material,
      updatedAt,
      variants,
      available: variants.some((v) => v.available),
      photo: p.photo || '',
    };
  }
  return { categories, products };
}
function existing(map, id) {
  const item = map[key(id)];
  check(item, 'No se encontró el registro.');
  return item;
}
export function applyCommand(shop, command, uid, now, digest) {
  check(shop?.version === 1, 'Tienda pendiente de inicialización.');
  const db = (shop.private ??= {});
  for (const name of [
    'categories',
    'products',
    'customers',
    'openingBalances',
    'sales',
    'payments',
    'returns',
    'inventoryMovements',
    'operations',
  ])
    db[name] ??= {};
  const { type, data: d, requestId } = command;
  const op = key(requestId);
  const previous = db.operations[op];
  if (previous) {
    check(
      previous.digest === digest && previous.uid === uid,
      'Solicitud duplicada con datos distintos.',
    );
    return shop;
  }
  const event = { uid, at: now };
  const id = d.id ? key(d.id) : op;
  function save(map, fields) {
    const old = map[id];
    check(
      d.id ? old && old.version === d.version : !old,
      'El registro cambió. Actualiza y vuelve a intentarlo.',
    );
    map[id] = {
      ...fields,
      version: (old?.version ?? 0) + 1,
      updatedAt: now,
      archived: d.archived === true,
    };
  }
  function move(productId, variantId, delta, reason, index, initial = false) {
    const product = existing(db.products, productId);
    const variant = existing(product.variants, variantId);
    check(initial || variant.stock != null, 'Falta registrar el conteo inicial.');
    const stock = (variant.stock ?? 0) + delta;
    check(stock >= 0, 'Existencias insuficientes para ' + product.name + '.');
    variant.stock = integer(stock, 0, 1e7);
    delete variant.legacyAvailable;
    db.inventoryMovements[op + '_' + index] = {
      ...event,
      productId,
      variantId,
      reason,
      delta,
      stock,
      name: [product.name, variant.size, variant.color].filter(Boolean).join(' · '),
      operation: op,
    };
  }
  function customer(id) {
    const c = existing(db.customers, id);
    check(!c.archived, 'El cliente está archivado.');
    return c;
  }
  switch (type) {
    case 'category': {
      const name = text(d.name, true);
      check(
        !Object.entries(db.categories).some(
          ([k, c]) => k !== id && c.name.toLowerCase() === name.toLowerCase(),
        ),
        'La categoría ya existe.',
      );
      save(db.categories, { name, order: integer(d.order), active: d.active === true });
      break;
    }
    case 'customer':
    case 'customerWithOpeningBalance': {
      const withOpeningBalance = type === 'customerWithOpeningBalance';
      check(
        !withOpeningBalance || !d.id,
        'El saldo inicial solo se puede registrar al dar de alta al cliente.',
      );
      const openingBalance = withOpeningBalance ? integer(d.openingBalance, 1) : 0;
      const balance = db.customers[id]?.balance ?? openingBalance;
      check(!d.archived || !balance, 'Hay un saldo pendiente.');
      save(db.customers, {
        name: text(d.name, true),
        phone: text(d.phone),
        email: text(d.email),
        balance,
      });
      if (openingBalance) {
        db.openingBalances[id] = { ...event, customerId: id, amount: openingBalance };
      }
      break;
    }
    case 'product': {
      existing(db.categories, d.categoryId);
      const prior = db.products[id];
      const variants = {},
        names = new Set();
      const initial = [];
      for (const v of lines(d.variants)) {
        const variantId = key(v.id);
        const old = prior?.variants[variantId];
        const size = text(v.size),
          color = text(v.color);
        const label = JSON.stringify([size, color]).toLowerCase();
        check(!names.has(label) && !variants[variantId], 'Hay variantes repetidas.');
        names.add(label);
        variants[variantId] = { ...old, size, color };
        if (!old) initial.push([variantId, integer(v.stock, 0, 1e7)]);
      }
      check(
        d.id || initial.some(([, stock]) => stock > 0),
        'Registra al menos una unidad para dar de alta el producto.',
      );
      check(
        Object.keys(prior?.variants ?? {}).every((k) => variants[k]),
        'Conserva las variantes existentes para mantener su historial.',
      );
      const photo = d.photo ? key(d.photo) : '';
      save(db.products, {
        name: text(d.name, true),
        description: text(d.description, false, 2000),
        brand: text(d.brand),
        material: text(d.material),
        scent: text(d.scent),
        photo,
        variants,
        categoryId: d.categoryId,
        price: integer(d.price, 1),
        cost: integer(d.cost),
        visible: d.visible === true,
        featured: d.featured === true,
      });
      initial.forEach(([v, n], i) => move(id, v, n, 'Conteo inicial', i, true));
      break;
    }
    case 'stock': {
      const p = existing(db.products, d.productId);
      const v = existing(p.variants, d.variantId);
      const n = integer(d.quantity, 0, 1e7);
      check(!p.archived && (d.mode === 'count' || d.mode === 'entry'), 'Movimiento inválido.');
      check((v.stock ?? null) === d.expected, 'Las existencias cambiaron. Revisa el conteo.');
      const count = d.mode === 'count';
      check(count || n > 0, 'La entrada debe ser positiva.');
      const reason = count
        ? v.stock == null
          ? 'Conteo inicial'
          : 'Ajuste por conteo'
        : 'Entrada de mercancía';
      move(d.productId, d.variantId, count ? n - (v.stock ?? 0) : n, reason, 0, count);
      break;
    }
    case 'sale': {
      const credit = d.credit === true;
      const client = d.customerId ? customer(d.customerId) : null;
      check(!credit || client, 'Selecciona un cliente para vender a crédito.');
      let total = 0;
      const items = lines(d.items).map(({ productId, variantId, quantity, price }, i) => {
        const p = existing(db.products, productId);
        const v = existing(p.variants, variantId);
        check(!p.archived && p.price === price, 'Cambió el precio o el producto ya no está activo.');
        integer(quantity, 1, 1e7);
        total = integer(total + quantity * price, 1);
        move(productId, variantId, -quantity, 'Venta', i);
        return {
          productId,
          variantId,
          quantity,
          price,
          returned: 0,
          name: [p.name, v.size, v.color].filter(Boolean).join(' · '),
        };
      });
      if (credit) client.balance = integer(client.balance + total);
      db.sales[op] = { ...event, credit, customerId: d.customerId || '', items, total };
      break;
    }
    case 'payment': {
      const c = customer(d.customerId);
      check(integer(d.amount, 1) <= c.balance, 'El abono supera el saldo pendiente.');
      c.balance -= d.amount;
      db.payments[op] = { ...event, customerId: d.customerId, amount: d.amount };
      break;
    }
    case 'return': {
      const sale = existing(db.sales, d.saleId);
      let total = 0;
      const items = lines(d.items).map(({ index, quantity }, i) => {
        const item = sale.items[integer(index)];
        check(
          item && integer(quantity, 1) <= item.quantity - item.returned,
          'La devolución excede la cantidad vendida.',
        );
        item.returned += quantity;
        total += item.price * quantity;
        move(item.productId, item.variantId, quantity, 'Devolución', i);
        return { index, quantity };
      });
      const c = db.customers[sale.customerId];
      const applied = Math.min(c?.balance ?? 0, total);
      if (c) c.balance -= applied;
      db.returns[op] = {
        ...event,
        saleId: d.saleId,
        customerId: sale.customerId,
        items,
        total,
        applied,
        refund: total - applied,
      };
      break;
    }
    default:
      throw new ShopError('Operación desconocida.');
  }
  db.operations[op] = { ...event, type, digest };
  shop.public = projectCatalog(db);
  return shop;
}
