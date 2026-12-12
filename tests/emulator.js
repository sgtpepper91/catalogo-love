import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { prepare } from '../scripts/import.js';
import { projectCatalog } from '../functions/shop.js';
const projectId = 'demo-tienda',
  host = '127.0.0.1';
const databaseURL = 'https://demo-tienda-default-rtdb.firebaseio.com';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = host + ':9000';
process.env.FIREBASE_AUTH_EMULATOR_HOST = host + ':9099';
const app = initializeApp({ projectId, databaseURL });
const auth = getAuth(app);
const db = getDatabase(app);
const env = await initializeTestEnvironment({
  projectId,
  database: { host, port: 9000 },
  storage: { host, port: 9199 },
});
async function user(admin) {
  const email = (admin ? 'admin' : 'staff') + '@example.test';
  const password = 'demo-only-123';
  const account = await auth
    .getUserByEmail(email)
    .catch(() => auth.createUser({ email, password, emailVerified: true }));
  await auth.setCustomUserClaims(account.uid, { admin });
  const login = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const token = (await login.json()).idToken;
  assert.ok(token);
  return token;
}
async function call(token, requestId) {
  const response = await fetch('http://127.0.0.1:5001/demo-tienda/us-central1/shopCommand', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify({
      data: {
        type: 'sale',
        requestId,
        data: { items: [{ productId: 'p', variantId: 'main', quantity: 1, price: 150000 }] },
      },
    }),
  });
  const result = await response.json();
  console.log(JSON.stringify(result).slice(0, 150));
  return result.error?.message || result.result?.id || result.data?.id || 'unexpected';
}
try {
  const { shop } = prepare({
    categories: JSON.parse(readFileSync('firebase.seed.categories.json')),
    products: {
      p: {
        name: 'Aqua Deep Blue',
        categoryId: 'perfumes',
        featured: true,
        visible: true,
        price: 1500,
        currency: 'MXN',
        updatedAt: 1,
        createdAt: 1,
        description: 'Fragancia fresca para uso diario.',
        attributes: { brand: 'Fragance Couture', size: '100 ml', color: 'Azul' },
      },
    },
  });
  shop.private.products.p.variants.main.stock = 1;
  shop.private.customers = {
    c: { name: 'Ana', phone: '', email: '', balance: 0, version: 1, archived: false },
  };
  shop.public = projectCatalog(shop.private);
  await db.ref('shop').set(shop);
  const admin = env.authenticatedContext('testAdmin', { admin: true });
  const guest = env.unauthenticatedContext();
  const photo = crypto.randomUUID();
  const storage = 'gs://demo-tienda.appspot.com';
  const object = 'private/' + photo;
  const file = process.env.TEST_PHOTO
    ? readFileSync(process.env.TEST_PHOTO)
    : Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDFAAAAAASUVORK5CYII=',
        'base64',
      );
  await assertSucceeds(admin.storage(storage).ref(object).put(file, { contentType: 'image/png' }));
  for (const c of [guest, env.authenticatedContext('notAdmin')]) {
    const r = c.database(databaseURL);
    await assertSucceeds(r.ref('shop/public').once('value'));
    for (const path of [
      '/',
      'shop',
      'shop/private',
      'shop/private/customers',
      'shop/private/products/p/cost',
      'shop/private/sales',
      'products',
    ])
      await assertFails(r.ref(path).once('value'));
    await assertFails(r.ref('shop/public').set(true));
    await assertFails(c.storage(storage).ref(object).getDownloadURL());
    await assertFails(c.storage(storage).ref('private/test').put(file, { contentType: 'image/png' }));
  }
  await assertSucceeds(admin.database(databaseURL).ref('shop/private').once('value'));
  await assertFails(admin.database(databaseURL).ref('shop/private').set(true));
  const token = await user(true);
  assert.equal(await call('', 'a'), 'Acceso restringido.');
  assert.equal(await call(await user(false), 'b'), 'Acceso restringido.');
  const result = await Promise.all([call(token, 'one'), call(token, 'two')]);
  console.log('Última unidad', result);
  assert.equal(result.filter((x) => x === 'one' || x === 'two').length, 1);
  assert.ok(result.some((x) => x.includes('insuficientes')));
  assert.equal((await db.ref('shop/public/products/p/available').get()).val(), false);
  const url = 'http://127.0.0.1:5055/media/p/' + photo;
  assert.equal((await fetch(url)).status, 404);
  shop.private.products.p.photo = photo;
  shop.public = projectCatalog(shop.private);
  await db.ref('shop').set(shop);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal((await response.arrayBuffer()).byteLength, file.length);
  console.log('Permisos, operaciones concurrentes y fotografía verificados.');
} finally {
  await env.cleanup();
  await deleteApp(app);
}
