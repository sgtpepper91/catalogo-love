import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCommand, projectCatalog } from '../functions/shop.js';
import { prepare } from '../scripts/import.js';
export const catalog = {
  categories: { ropa: { name: 'Ropa', active: true, order: 1 } },
  products: {
    p: {
      name: 'Blusa',
      categoryId: 'ropa',
      price: 15.5,
      currency: 'MXN',
      updatedAt: 2,
      createdAt: 1,
      visible: true,
      available: true,
      attributes: { size: 'M', color: 'Rojo' },
      coverImageUrl:
        'https://firebasestorage.googleapis.com/v0/b/demo/o/products%2Fp%2Fmain.png?token=test',
    },
  },
};
const command = (shop, type, data, requestId = crypto.randomUUID()) =>
  applyCommand(
    structuredClone(shop),
    { type, data, requestId },
    'admin',
    1,
    JSON.stringify({ type, data }),
  );
const line = { productId: 'p', variantId: 'main', quantity: 2, price: 1550 };
const sale = { items: [line], customerId: 'c', credit: true };
function setup() {
  let shop = prepare(catalog).shop;
  shop = command(shop, 'stock', { ...line, mode: 'count', expected: null, reason: 'Inicial' });
  return command(shop, 'customer', { name: 'Ana' }, 'c');
}
test('migración conserva foto, evita vender sin conteo y separa datos', () => {
  const { shop, photos } = prepare(catalog);
  assert.equal(photos[0].path, 'products/p/main.png');
  assert.equal(shop.public.products.p.photo, photos[0].photo);
  assert.equal(shop.public.products.p.available, true);
  assert.throws(() => command(shop, 'sale', { items: [line] }), /conteo/);
  shop.private.products.p.cost = 100;
  shop.private.products.p.variants.main.stock = 15;
  assert.doesNotMatch(JSON.stringify(projectCatalog(shop.private)), /stock|cost|token|balance/);
  assert.deepEqual(projectCatalog({ ...shop.private, categories: {} }).products, {});
});
test('última pieza, reintento idempotente, abono y devoluciones', () => {
  let shop = command(setup(), 'sale', sale, 's');
  assert.deepEqual(command(shop, 'sale', sale, 's'), shop);
  assert.throws(() => command(shop, 'sale', { ...sale, credit: false }, 's'), /duplicada/);
  assert.throws(() => command(shop, 'sale', sale), /insuficientes/);
  assert.equal(shop.public.products.p.available, false);
  assert.equal(shop.private.customers.c.balance, 3100);
  assert.throws(() => command(shop, 'payment', { customerId: 'c', amount: 3200 }), /supera/);
  shop = command(shop, 'payment', { customerId: 'c', amount: 2000 });
  const ret = { saleId: 's', items: [{ index: 0, quantity: 1 }] };
  shop = command(shop, 'return', ret, 'r');
  assert.equal(shop.private.customers.c.balance, 0);
  assert.equal(shop.private.returns.r.refund, 450);
  assert.equal(shop.public.products.p.available, true);
  shop = command(shop, 'return', ret, 'r2');
  assert.equal(shop.private.returns.r2.refund, 1550);
  assert.throws(() => command(shop, 'return', ret), /excede/);
  assert.equal(shop.private.products.p.variants.main.stock, 2);
});
test('evita ajustes obsoletos, ventas sin cliente y precios manipulados', () => {
  const shop = setup();
  assert.throws(() => command(shop, 'stock', { ...line, mode: 'count', expected: 0 }), /cambiaron/);
  assert.throws(() => command(shop, 'sale', { items: [line], credit: true }), /cliente/);
  assert.throws(() => command(shop, 'sale', { items: [{ ...line, price: 0 }] }), /precio/);
  assert.throws(() => command(shop, 'sale', { items: [line, line] }), /insuficientes/);
});
test('da de alta un producto con existencias por variante en un movimiento inicial', () => {
  const before = setup();
  const product = { name: 'Camisa', categoryId: 'ropa', price: 1500, cost: 800, visible: true };
  const small = { id: 'small', size: 'Chica', stock: 0 };
  const large = { id: 'large', size: 'Grande', stock: 1 };
  assert.throws(
    () => command(before, 'product', { ...product, variants: [{ id: 'small' }] }),
    /cantidad|importe/i,
  );
  assert.throws(
    () => command(before, 'product', { ...product, variants: [small] }),
    /al menos una unidad/,
  );
  const single = command(before, 'product', { ...product, variants: [large] }, 'shirt');
  assert.equal(single.private.products.shirt.variants.large.stock, 1);
  const shop = command(before, 'product', { ...product, variants: [small, large] }, 'shirt');
  assert.equal(shop.private.products.shirt.variants.small.stock, 0);
  assert.equal(shop.private.products.shirt.variants.large.stock, 1);
  assert.equal(shop.private.inventoryMovements.shirt_1.reason, 'Conteo inicial');
  assert.equal(shop.private.inventoryMovements.shirt_1.delta, 1);
  assert.equal(shop.public.products.shirt.available, true);
  assert.deepEqual(
    shop.public.products.shirt.variants.map((v) => v.available),
    [false, true],
  );
});
test('clasifica los ajustes de existencias sin pedir motivo', () => {
  const target = { productId: 'p', variantId: 'main' };
  const count = { ...target, mode: 'count' };
  let shop = command(prepare(catalog).shop, 'stock', { ...count, expected: null, quantity: 1 }, 'count');
  shop = command(shop, 'stock', { ...count, expected: 1, quantity: 0 }, 'correction');
  assert.equal(shop.public.products.p.available, false);
  shop = command(shop, 'stock', { ...target, mode: 'entry', expected: 0, quantity: 2 }, 'entry');
  assert.equal(shop.public.products.p.available, true);
  assert.deepEqual(
    Object.values(shop.private.inventoryMovements).map(({ reason, delta, stock }) => [
      reason,
      delta,
      stock,
    ]),
    [
      ['Conteo inicial', 1, 1],
      ['Ajuste por conteo', -1, 0],
      ['Entrada de mercancía', 2, 2],
    ],
  );
});
test('registra un saldo inicial privado y permite abonarlo sin generar una venta', () => {
  const before = setup();
  const data = { name: 'Elena', openingBalance: 12345 };
  const type = 'customerWithOpeningBalance';
  let shop = command(before, type, data, 'elena');

  assert.equal(shop.private.customers.c.balance, 0);
  assert.equal(shop.private.customers.elena.balance, 12345);
  assert.deepEqual(shop.private.openingBalances, {
    elena: { at: 1, uid: 'admin', customerId: 'elena', amount: 12345 },
  });
  assert.deepEqual(shop.private.sales, before.private.sales);
  assert.deepEqual(shop.private.inventoryMovements, before.private.inventoryMovements);
  assert.deepEqual(shop.public, before.public);
  assert.deepEqual(command(shop, type, data, 'elena'), shop);
  for (const invalid of [-1, 1.5, '200']) {
    assert.throws(() => command(before, type, { ...data, openingBalance: invalid }), /importe/);
  }
  assert.throws(() => command(shop, type, { ...data, id: 'elena', version: 1 }), /dar de alta/);

  shop = command(shop, 'payment', { customerId: 'elena', amount: 2345 });
  shop = command(shop, 'customer', { id: 'elena', version: 1, name: 'Elena García' });
  assert.equal(shop.private.customers.elena.balance, 10000);
  assert.equal(shop.private.openingBalances.elena.amount, 12345);
});
test('importa historial, comprueba saldos y duplicados', () => {
  const legacy = {
    clientes: [{ nombreCliente: 'Ana', numCliente: 1, acumuladoCliente: 7 }],
    categoria: [{ id: 1, descripcion: 'Ropa' }],
    productos: [
      {
        claveProd: 1,
        descripcionProd: 'Blusa',
        categoria: 1,
        existencias: 3,
        costoUnitario: 5,
        precioUnitario: 10,
      },
    ],
    ventas: [{ numVenta: 1, numCliente: 1, totalVenta: 10, fechaVenta: '2020-01-01 00:00:00.0' }],
    detalleVentas: [
      { numVenta: 1, claveProd: 1, detVentaPrecio: 10, detVentaCantidad: 1, detVentaSubtotal: 10 },
    ],
    pagos: [{ numCliente: 1, pago: 3, fecha: '2020-01-02 00:00:00.0' }],
  };
  const { shop } = prepare(catalog, legacy);
  assert.equal(shop.private.customers.hl_1.balance, 700);
  assert.equal(shop.private.sales.hl_1.items[0].price, 1000);
  assert.throws(() => prepare({ shop }, legacy), /duplicada/);
  legacy.clientes[0].acumuladoCliente = 0;
  assert.throws(() => prepare(catalog, legacy), /Saldo/);
});
