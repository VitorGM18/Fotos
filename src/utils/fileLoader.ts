import type { LocalMediaFile } from '../types/swipe';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi']);

function detectKind(file: File): 'photo' | 'video' | null {
  if (file.type.startsWith('image/')) return 'photo';
  if (file.type.startsWith('video/')) return 'video';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (IMAGE_EXTS.has(ext)) return 'photo';
  if (VIDEO_EXTS.has(ext)) return 'video';
  return null;
}

async function readDimensions(
  objectUrl: string,
  kind: 'photo' | 'video'
): Promise<{ width: number; height: number; durationSeconds?: number }> {
  if (kind === 'photo') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 1200, height: img.naturalHeight || 900 });
      img.onerror = () => resolve({ width: 1200, height: 900 });
      img.src = objectUrl;
    });
  }
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    const timer = window.setTimeout(() => resolve({ width: 1920, height: 1080 }), 2000);
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      resolve({
        width: video.videoWidth || 1920,
        height: video.videoHeight || 1080,
        durationSeconds: Number.isFinite(video.duration) ? Math.round(video.duration) : undefined,
      });
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      resolve({ width: 1920, height: 1080 });
    };
    video.src = objectUrl;
  });
}

async function buildMediaItem(
  file: File,
  relativePath: string,
  parentDirHandle?: FileSystemDirectoryHandle,
  entryName?: string
): Promise<LocalMediaFile | null> {
  const kind = detectKind(file);
  if (!kind) return null;

  const objectUrl = URL.createObjectURL(file);
  const dims = await readDimensions(objectUrl, kind);
  const ext = (file.name.split('.').pop() ?? (kind === 'video' ? 'MP4' : 'JPG')).toUpperCase();

  return {
    id: `${relativePath}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    relativePath,
    kind,
    mimeType: file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
    format: ext,
    sizeBytes: file.size,
    width: dims.width,
    height: dims.height,
    durationSeconds: dims.durationSeconds,
    createdAt: new Date(file.lastModified || Date.now()).toISOString(),
    objectUrl,
    file,
    parentDirHandle,
    entryName,
  };
}

export async function loadFromFileList(fileList: FileList | File[]): Promise<LocalMediaFile[]> {
  const files = Array.from(fileList);
  const results: LocalMediaFile[] = [];
  for (const f of files) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const item = await buildMediaItem(f, rel);
    if (item) results.push(item);
  }
  return results;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export async function loadFromDirectoryPicker(): Promise<{
  items: LocalMediaFile[];
  hasWriteAccess: boolean;
  folderName: string;
}> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) {
    throw new Error('Seletor de pastas não suportado neste navegador.');
  }

  let dirHandle: FileSystemDirectoryHandle;
  let hasWriteAccess = false;
  try {
    dirHandle = await picker({ mode: 'readwrite' });
    hasWriteAccess = true;
  } catch (err) {
    // If user aborted, propagate; if readwrite not allowed, try read
    if ((err as DOMException)?.name === 'AbortError') throw err;
    dirHandle = await picker({ mode: 'read' });
    hasWriteAccess = false;
  }

  const collected: LocalMediaFile[] = [];
  const MAX_FILES = 400;

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    if (collected.length >= MAX_FILES) return;
    // @ts-expect-error values() exists on FileSystemDirectoryHandle in Chromium
    for await (const entry of handle.values() as AsyncIterable<FileSystemHandle>) {
      if (collected.length >= MAX_FILES) break;
      if (entry.kind === 'file') {
        const fileHandle = entry as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        const item = await buildMediaItem(
          file,
          prefix ? `${prefix}/${entry.name}` : entry.name,
          hasWriteAccess ? handle : undefined,
          entry.name
        );
        if (item) collected.push(item);
      } else if (entry.kind === 'directory' && !entry.name.startsWith('.')) {
        await walk(
          entry as FileSystemDirectoryHandle,
          prefix ? `${prefix}/${entry.name}` : entry.name
        );
      }
    }
  }

  await walk(dirHandle, dirHandle.name);

  return {
    items: collected,
    hasWriteAccess,
    folderName: dirHandle.name,
  };
}
