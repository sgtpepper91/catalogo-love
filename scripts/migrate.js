import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { cert, initializeApp, deleteApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getStorage } from 'firebase-admin/storage';
import { prepare } from './import.js';
import { check } from '../functions/shop.js';

const args = process.argv.slice(2);
const legacyPath = args.find((x) => x.startsWith('--legacy='))?.slice(9);
const legacy = legacyPath ? JSON.parse(readFileSync(legacyPath, 'utf8')) : undefined;
const credentials = JSON.parse(
  readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS || 'secrets/service-account.json', 'utf8'),
);
check(
  credentials.project_id === 'tienda-virtual-68d1a' &&
    process.env.VITE_FIREBASE_DATABASE_URL ===
      'https://tienda-virtual-68d1a-default-rtdb.firebaseio.com' &&
    process.env.VITE_FIREBASE_STORAGE_BUCKET === 'tienda-virtual-68d1a.firebasestorage.app',
  'Destino incorrecto',
);
const app = initializeApp({
  credential: cert(credentials),
  databaseURL: process.env.VITE_FIREBASE_DATABASE_URL,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
});
try {
  const root = getDatabase(app).ref();
  const before = (await root.get()).val() || {};
  const { shop, photos } = prepare(before, legacy);
  const apply = args.includes('--apply');
  console.log(
    apply ? 'Aplicación' : 'Simulación',
    Object.fromEntries(Object.entries(shop.private).map(([k, v]) => [k, Object.keys(v).length])),
    { photos: photos.length },
  );
  const bucket = getStorage(app).bucket();
  for (const { path, photo } of photos) {
    const file = bucket.file(path),
      dest = bucket.file('private/' + photo);
    const [m] = await file.getMetadata();
    check(/^image\/(png|jpeg|webp|avif)$/.test(m.contentType), 'Tipo de imagen no compatible');
    if (apply) {
      if (!(await dest.exists())[0]) {
        const [bytes] = await file.download();
        await dest.save(bytes, {
          contentType: m.contentType,
          preconditionOpts: { ifGenerationMatch: 0 },
        });
      }
      const [copy] = await dest.getMetadata();
      check(copy.md5Hash === m.md5Hash, 'No se pudo verificar la fotografía');
    }
  }
  if (apply && (!before.shop || legacy)) {
    mkdirSync('secrets', { recursive: true });
    const backup = 'secrets/pre-shop-' + Date.now() + '.json';
    writeFileSync(backup, JSON.stringify(before), { mode: 0o600, flag: 'wx' });
    console.log('Respaldo', backup);
    const result = await root.transaction((value) =>
      value === null ? null : isDeepStrictEqual(value, before) ? { ...value, shop } : undefined,
    );
    check(
      result.committed && result.snapshot.child('shop/version').val() === 1,
      'Los datos cambiaron. Repite la simulación.',
    );
    console.log('Migración verificada');
  }
} finally {
  await deleteApp(app);
}
