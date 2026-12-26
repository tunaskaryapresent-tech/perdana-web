/**
 * Utilitas kompresi gambar otomatis & unggah dokumen aman untuk batas payload Vercel (4.5 MB).
 * Gambar besar (PNG/JPG/WEBP > 600KB) dikompres otomatis di browser ke JPEG tajam <= ~450KB.
 */
async function compressImageToDataUrl(
  file: File,
  { skipBelow = 600 * 1024, maxDim = 1600 }: { skipBelow?: number; maxDim?: number } = {}
): Promise<{ dataUrl: string; mimeType: string; fileName: string }> {
  const isImage = /^image\/(jpeg|jpg|png|webp)$/i.test(file.type);
  if (!isImage || file.size <= skipBelow) {
    const dataUrl = await fileToDataUrl(file);
    return { dataUrl, mimeType: file.type || 'application/octet-stream', fileName: file.name };
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          fileToDataUrl(file)
            .then((dataUrl) => resolve({ dataUrl, mimeType: file.type, fileName: file.name }))
            .catch(reject);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Jika hasil base64 masih > 2 MB, turunkan kualitas bertahap agar selalu lolos batas server
        while (dataUrl.length > 2 * 1024 * 1024 && quality > 0.45) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        const baseName = file.name.replace(/\.[^.]+$/, '');
        resolve({
          dataUrl,
          mimeType: 'image/jpeg',
          fileName: `${baseName}.jpg`,
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      fileToDataUrl(file)
        .then((dataUrl) => resolve({ dataUrl, mimeType: file.type, fileName: file.name }))
        .catch(reject);
    };
    img.src = objectUrl;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Gagal membaca berkas "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function uploadDocumentSafe(
  file: File,
  category: string,
  options: { refCode?: string; skipBelow?: number; maxDim?: number } = {}
): Promise<{ id: number; fileName: string; mimeType: string }> {
  const isImage = /^image\/(jpeg|jpg|png|webp)$/i.test(file.type);
  if (!isImage && file.size > 3 * 1024 * 1024) {
    throw new Error(`Berkas PDF "${file.name}" melebihi batas 3 MB. Silakan kompres PDF terlebih dahulu.`);
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error(`Ukuran berkas "${file.name}" terlalu besar (maks. 15 MB sebelum kompresi).`);
  }

  const prepared = await compressImageToDataUrl(file, options);
  if (prepared.dataUrl.length > 4 * 1024 * 1024) {
    throw new Error(`Berkas "${file.name}" masih melebihi batas unggah server (3 MB).`);
  }

  const res = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: prepared.fileName,
      mimeType: prepared.mimeType,
      base64Data: prepared.dataUrl,
      category,
      refCode: options.refCode,
    }),
  });

  const rawText = await res.text();
  let json: { ok?: boolean; message?: string; data?: { id: number; fileName: string; mimeType: string } } = {};
  try {
    json = JSON.parse(rawText);
  } catch {
    if (res.status === 413 || /entity too large/i.test(rawText)) {
      throw new Error(`Ukuran berkas "${file.name}" melebihi batas server. Gunakan file di bawah 3 MB.`);
    }
    throw new Error(`Gagal mengunggah "${file.name}" (HTTP ${res.status}).`);
  }

  if (!res.ok || !json.ok || !json.data) {
    throw new Error(json.message || `Gagal mengunggah berkas "${file.name}".`);
  }

  return { id: json.data.id, fileName: json.data.fileName, mimeType: json.data.mimeType };
}
