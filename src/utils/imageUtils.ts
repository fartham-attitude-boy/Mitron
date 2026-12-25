export interface CompressedImagePayload {
  base64: string;
  mimeType: string;
  preview: string;
}

/**
 * Compresses and resizes a camera photo or gallery image in the browser
 * so large mobile shots upload quickly and stay well under API limits.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1400,
  quality = 0.82
): Promise<CompressedImagePayload> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  // Fallback gracefully if canvas decoding fails for exotic formats
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image preview.'));
      el.src = dataUrl;
    });

    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) {
      throw new Error('Empty image dimensions');
    }

    const scale = Math.min(1, maxDimension / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }

    // Fill white background so transparent PNGs remain crisp as JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = compressedUrl.split(',')[1] || '';
    if (!base64) {
      throw new Error('Empty compressed output');
    }

    return {
      base64,
      mimeType: 'image/jpeg',
      preview: compressedUrl,
    };
  } catch {
    const [meta, base64] = dataUrl.split(',');
    const mimeMatch = meta?.match(/data:(.*?);base64/);
    if (!base64) {
      throw new Error('Could not process that photo. Please try another image.');
    }
    return {
      base64,
      mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
      preview: dataUrl,
    };
  }
}
