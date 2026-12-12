import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getStorage } from 'firebase-admin/storage';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { createHash } from 'node:crypto';
import { applyCommand, check, key, ShopError } from './shop.js';

if (process.env.FUNCTIONS_EMULATOR === 'true' && process.env.GCLOUD_PROJECT === 'demo-tienda') {
  initializeApp({
    projectId: 'demo-tienda',
    databaseURL: 'https://demo-tienda-default-rtdb.firebaseio.com',
    storageBucket: 'demo-tienda.appspot.com',
  });
} else initializeApp();
export const shopCommand = onCall({ maxInstances: 5 }, async ({ auth, data }) => {
  if (auth?.token.admin !== true) throw new HttpsError('permission-denied', 'Acceso restringido.');
  try {
    check(data?.data && typeof data.data === 'object', 'Solicitud inválida.');
    key(data.requestId);
    if (data.type === 'product' && data.data.photo) {
      const file = getStorage()
        .bucket()
        .file('private/' + key(data.data.photo));
      check((await file.exists())[0], 'No se encontró la imagen.');
    }
    const ref = getDatabase().ref('shop');
    const now = Date.now();
    const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex');
    let failure;
    const result = await ref.transaction(
      (current) => {
        if (current === null) return null;
        try {
          return applyCommand(current, data, auth.uid, now, digest);
        } catch (error) {
          failure = error;
          return undefined;
        }
      },
      undefined,
      false,
    );
    if (failure) throw failure;
    check(result.committed && result.snapshot.exists(), 'Falta inicializar la tienda.');
    return { id: data.requestId };
  } catch (e) {
    if (e instanceof ShopError) throw new HttpsError('failed-precondition', e.message);
    throw e;
  }
});
// Only a currently published cover may be read without an admin session.
export const catalogPhoto = onRequest({ maxInstances: 5 }, async (req, res) => {
  const match = /^\/media\/([\w-]+)\/([\w-]+)$/.exec(req.path);
  res.set('Cache-Control', 'private, no-store');
  if (!match || !['GET', 'HEAD'].includes(req.method)) return res.sendStatus(404);
  const [, id, photo] = match;
  const current = await getDatabase()
    .ref('shop/public/products/' + id + '/photo')
    .get();
  if (current.val() !== photo) return res.sendStatus(404);
  const file = getStorage()
    .bucket()
    .file('private/' + photo);
  const [meta] = await file.getMetadata();
  if (!/^image\/(jpeg|webp|png|avif)$/.test(meta.contentType)) return res.sendStatus(404);
  res.set('X-Content-Type-Options', 'nosniff').type(meta.contentType);
  file
    .createReadStream()
    .on('error', () => res.destroy())
    .pipe(res);
});
