import { appConfig } from '../config/appConfig';
import type { GeoPosition, Photo } from '../domain/types';

/** Verkleinert und komprimiert ein Foto auf dem Gerät, bevor es gespeichert/übertragen wird. */
export async function fileToPhoto(file: File, position?: GeoPosition): Promise<Photo> {
  const { maxDimension, jpegQuality } = appConfig.photos;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return {
    id: crypto.randomUUID(),
    fileName: `Besuch_${stamp}.jpg`,
    dataUrl,
    takenAt: now.toISOString(),
    latitude: position?.latitude,
    longitude: position?.longitude,
  };
}
