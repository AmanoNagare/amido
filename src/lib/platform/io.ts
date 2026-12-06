export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function sanitizeFilename(rawName: string, extension: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_');
  const base = cleaned.length > 0 ? cleaned : 'amido-presentation';
  const ext = extension.startsWith('.') ? extension : `.${extension}`;
  return base.toLowerCase().endsWith(ext.toLowerCase()) ? base : `${base}${ext}`;
}

function triggerBrowserDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function pickBrowserTextFile(accept: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        resolve(await file.text());
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

export async function saveTextFile(
  defaultFilename: string,
  content: string,
  filterName: string,
  extensions: string[],
): Promise<boolean> {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    const filePath = await save({
      defaultPath: defaultFilename,
      filters: [{ name: filterName, extensions }],
    });
    if (!filePath) return false;
    await writeTextFile(filePath, content);
    return true;
  }

  triggerBrowserDownload(
    defaultFilename,
    new Blob([content], { type: 'application/json;charset=utf-8' }),
  );
  return true;
}

export async function openTextFile(
  filterName: string,
  extensions: string[],
): Promise<string | null> {
  if (isTauriRuntime()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const selected = await open({
      multiple: false,
      filters: [{ name: filterName, extensions }],
    });
    if (!selected || Array.isArray(selected)) return null;
    return await readTextFile(selected);
  }

  const accept = extensions.map((ext) => `.${ext}`).join(',');
  return await pickBrowserTextFile(accept);
}

export async function saveBinaryFile(
  defaultFilename: string,
  bytes: Uint8Array,
  filterName: string,
  extensions: string[],
  mimeType: string,
): Promise<boolean> {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    const filePath = await save({
      defaultPath: defaultFilename,
      filters: [{ name: filterName, extensions }],
    });
    if (!filePath) return false;
    await writeFile(filePath, bytes);
    return true;
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  triggerBrowserDownload(defaultFilename, new Blob([copy.buffer], { type: mimeType }));
  return true;
}

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i;

export function isImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  return IMAGE_EXTENSION_RE.test(file.name);
}

export function hasImageDragPayload(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        if (!item.type || item.type.toLowerCase().startsWith('image/')) {
          return true;
        }
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      if (isImageFile(dt.files[i])) return true;
    }
  }
  return Array.from(dt.types ?? []).includes('Files');
}

export function extractImageFileFromDataTransfer(dt: DataTransfer | null): File | null {
  if (!dt) return null;

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file && isImageFile(file)) {
          return file;
        }
      }
    }
  }

  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      const file = dt.files[i];
      if (isImageFile(file)) {
        return file;
      }
    }
  }

  return null;
}

export function readImageFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file as Data URL.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Failed to read image file.'));
    };
    reader.readAsDataURL(file);
  });
}
