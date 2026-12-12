import { httpsCallable, getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { ref, uploadBytes, getBlob } from 'firebase/storage';
import { app, emulate } from '../firebase-config';
import { requireStorage } from './firebaseGuards';
import type { Action } from '../models/catalog';

const functions = getFunctions(app);
if (emulate) connectFunctionsEmulator(functions, '127.0.0.1', 5001);
const command = httpsCallable(functions, 'shopCommand');
export async function submit(
  type: Action | 'customerWithOpeningBalance',
  data: object,
  requestId: string,
) {
  await command({ type, data, requestId });
}
export async function upload(file: File) {
  if (file.size > 5 * 1024 * 1024) throw Error('La imagen debe pesar como máximo 5 MB.');
  const id = crypto.randomUUID();
  await uploadBytes(ref(requireStorage(), 'private/' + id), file, { contentType: file.type });
  return id;
}
export async function preview(id: string) {
  return URL.createObjectURL(await getBlob(ref(requireStorage(), 'private/' + id)));
}
