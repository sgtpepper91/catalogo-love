import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type { ProductId } from '../models/catalog';
import { updateProduct } from './productService';
import { requireStorage } from './firebaseGuards';

export async function uploadProductImage(
  productId: ProductId,
  imageId: string,
  file: File,
): Promise<string> {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const imageRef = ref(requireStorage(), `products/${productId}/${imageId}.${extension}`);
  const result = await uploadBytes(imageRef, file, {
    contentType: file.type || undefined,
  });

  const downloadUrl = await getDownloadURL(result.ref);

  await updateProduct(productId, {
    coverImageUrl: downloadUrl,
    imageIds: [imageId],
  });

  return downloadUrl;
}

export async function removeProductImage(
  productId: ProductId,
  imageUrl?: string,
): Promise<void> {
  if (imageUrl) {
    try {
      await deleteObject(ref(requireStorage(), imageUrl));
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? error.code : '';

      if (code !== 'storage/object-not-found') {
        throw error;
      }
    }
  }

  await updateProduct(productId, {
    coverImageUrl: null,
    imageIds: [],
  });
}
