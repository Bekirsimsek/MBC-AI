export const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png'] as const;

/** Only JPEG and PNG are accepted (the server checks the same); returns a Turkish message or null. */
export function photoTypeError(file: Pick<File, 'type'>): string | null {
  return (ACCEPTED_PHOTO_TYPES as readonly string[]).includes(file.type)
    ? null
    : 'Yalnız JPEG veya PNG fotoğraf yükleyin.';
}

/**
 * Re-encodes the photo through a canvas as JPEG with the longest edge at most `maxEdge` px.
 * Re-encoding drops EXIF (including GPS). Errors are always Turkish.
 */
export async function resizeImageForUpload(file: File, maxEdge = 1600): Promise<Blob> {
  const typeError = photoTypeError(file);
  if (typeError) throw new Error(typeError);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Fotoğraf okunamadı. Geçerli bir JPEG veya PNG dosyası seçin.');
  }
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Görsel hazırlanamadı.');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Görsel JPEG olarak hazırlanamadı.')), 'image/jpeg', 0.88);
  });
}
