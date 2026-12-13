import { all, database } from './database';
import { publicPath } from './deployment';
export type LocalBlob = { id: string; owner: string; blob: Blob; name: string };
const urls = new Map<string, string>();
export async function hydrateBlobs() { for (const row of await all<LocalBlob>('blobs')) if (!urls.has(row.id)) urls.set(row.id, URL.createObjectURL(row.blob)); }
export async function saveBlob(id: string, owner: string, blob: Blob, name: string, guard: () => boolean) {
  if (!blob.size || blob.size > 50 * 1024 * 1024) throw new Error('Choose a non-empty file smaller than 50 MB.');
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) throw new Error('Invalid local upload identity');
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join('');
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('blobs', 'readwrite'), store = transaction.objectStore('blobs'), existing = store.get(id);
    let failure: Error | undefined;
    existing.onsuccess = () => {
      if (!guard() || existing.result && existing.result.owner !== owner) { failure = new Error('Local upload no longer belongs to this demo account'); transaction.abort(); return; }
      if (existing.result && (existing.result.sha256 !== digest || existing.result.blob.type !== blob.type)) { failure = new Error('An existing local attachment cannot be replaced with different bytes'); transaction.abort(); return; }
      store.put({ id, owner, blob, sha256: digest, name: name.slice(0, 256) }, id);
    };
    transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(failure || transaction.error);
  });
  const old = urls.get(id); if (old) URL.revokeObjectURL(old);
  urls.set(id, URL.createObjectURL(blob)); return '/api/media-assets/' + id;
}
export function resolveLocalMedia(value: string) {
  if (!value) return '';
  if (value.startsWith('/api/media-assets/')) return urls.get(value.split('/')[3]) || '';
  if (value.startsWith('/api/stickers/media/')) return publicPath('/demo/stickers/' + value.split('/').slice(-2).join('-') + '.svg');
  if (value.startsWith('/uploads/avatars/')) return publicPath('/demo/avatars/' + value.split('/').pop());
  if (value.startsWith('//') || value.includes('\\')) return '';
  if (/^(?:blob:|data:)/.test(value)) return value;
  if (value.startsWith('/')) return publicPath(value);
  if (typeof location !== 'undefined') { const url = new URL(value, location.href); if (url.origin === location.origin) return url.href; }
  return '';
}
export function releaseBlobs() { urls.forEach(URL.revokeObjectURL); urls.clear(); }
export async function measuredMetadata(blob: Blob): Promise<Record<string, number>> {
  if (typeof document === 'undefined') return {};
  const uri = URL.createObjectURL(blob);
  try {
    if (blob.type.startsWith('image/')) return await new Promise((resolve, reject) => {
      const image = new window.Image(); image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight, image_width: image.naturalWidth, image_height: image.naturalHeight });
      image.onerror = () => reject(new Error('Image format is not supported by this browser')); image.src = uri;
    });
    if (!/^(?:audio|video)\//.test(blob.type)) return {};
    return await new Promise((resolve, reject) => {
      const media = document.createElement(blob.type.startsWith('video/') ? 'video' : 'audio');
      const timer = setTimeout(() => { media.removeAttribute('src'); resolve({}); }, 4000);
      media.onloadedmetadata = () => { clearTimeout(timer); const result: Record<string, number> = {};
        if (Number.isFinite(media.duration)) result.duration_ms = Math.round(media.duration * 1000);
        if (media instanceof HTMLVideoElement) { result.width = media.videoWidth; result.height = media.videoHeight; }
        media.removeAttribute('src'); resolve(result);
      };
      media.onerror = () => { clearTimeout(timer); reject(new Error('Media format is not supported by this browser')); };
      media.preload = 'metadata'; media.src = uri;
    });
  } finally { URL.revokeObjectURL(uri); }
}
