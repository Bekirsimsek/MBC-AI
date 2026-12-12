import express, { type Request } from 'express';
import type { PhotoImage } from './index.js';

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
// Bounded multipart envelope, no compression and no temporary files.
export const photoBody = express.raw({ type: 'multipart/form-data', limit: MAX_PHOTO_BYTES + 64 * 1024, inflate: false });
export class PhotoInputError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export function validateImage(bytes: Buffer, mime: string): PhotoImage {
  if (bytes.length > MAX_PHOTO_BYTES) throw new PhotoInputError(413, 'PHOTO_TOO_LARGE', 'Fotoğraf en fazla 8 MB olabilir.');
  const jpeg = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  const png = bytes.length >= 20 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
    bytes.subarray(-12).equals(Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]));
  if ((mime === 'image/jpeg' && jpeg) || (mime === 'image/png' && png)) return { bytes, mime };
  throw new PhotoInputError(415, 'INVALID_PHOTO_TYPE', 'Geçerli JPEG veya PNG fotoğrafı yükleyin.');
}
export async function readPhoto(req: Request): Promise<PhotoImage> {
  const contentType = req.get('content-type') ?? '';
  if (!req.is('multipart/form-data') || !Buffer.isBuffer(req.body)) {
    throw new PhotoInputError(400, 'PHOTO_REQUIRED', 'multipart/form-data içinde photo dosyası gerekli.');
  }
  let form: FormData;
  try { form = await new Response(Uint8Array.from(req.body), { headers: { 'content-type': contentType } }).formData(); }
  catch { throw new PhotoInputError(400, 'INVALID_MULTIPART', 'Fotoğraf yükleme isteği geçersiz.'); }
  const values = form.getAll('photo');
  let partCount = 0;
  form.forEach(() => { partCount++; });
  const value = values[0];
  if (partCount !== 1 || values.length !== 1 || !value || typeof value === 'string') {
    throw new PhotoInputError(400, 'PHOTO_REQUIRED', 'Yalnız bir photo dosyası yükleyin.');
  }
  if (value.size > MAX_PHOTO_BYTES) throw new PhotoInputError(413, 'PHOTO_TOO_LARGE', 'Fotoğraf en fazla 8 MB olabilir.');
  return validateImage(Buffer.from(await value.arrayBuffer()), value.type);
}
