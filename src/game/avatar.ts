import { MAX_AVATAR_URL_LENGTH } from '../shared/catalog';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

/**
 * Center-crops an uploaded image into a compact square JPEG Data URL
 * small enough to fit safely in localStorage and Firestore documents.
 */
export async function resizeImageFileToAvatarDataUrl(file: File): Promise<string> {
  if (!file || (!ALLOWED_MIME_TYPES.has(file.type) && !file.type.startsWith('image/'))) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image must be smaller than 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Selected image appears empty.');
    }

    const side = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - side) / 2);
    const sy = Math.floor((srcH - side) / 2);

    const attempts: Array<{ size: number; quality: number }> = [
      { size: 160, quality: 0.8 },
      { size: 144, quality: 0.72 },
      { size: 128, quality: 0.65 },
      { size: 112, quality: 0.56 },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    for (const attempt of attempts) {
      canvas.width = attempt.size;
      canvas.height = attempt.size;
      ctx.fillStyle = '#07101c';
      ctx.fillRect(0, 0, attempt.size, attempt.size);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, attempt.size, attempt.size);
      const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (dataUrl.length <= MAX_AVATAR_URL_LENGTH - 2000) {
        return dataUrl;
      }
    }

    throw new Error('Image could not be compressed small enough for your profile card.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
