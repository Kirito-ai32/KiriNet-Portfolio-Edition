import { localFetch } from '../portfolio/provider';
import { resolveLocalMedia } from '../portfolio/media';
export function mediaUploadTransport(uri: string, name: string, mime: string, parameters: Record<string, string>, progress?: (sent: number, total: number) => void, maxBytes = 50 * 1024 * 1024) {
  return async (url: string, options: RequestInit) => {
    const safe = resolveLocalMedia(uri); if (!safe) throw new Error('Only local media can be attached.');
    const blob = await (await fetch(safe, { signal: options.signal })).blob();
    if (!blob.size || blob.size > maxBytes) throw new Error('Media file must be non-empty and smaller than 50 MB.');
    const form = new FormData(); form.append('file', blob, name);
    Object.entries(parameters).forEach(([key, value]) => form.append(key, value));
    const response = await localFetch(url, { ...options, body: form }); progress?.(blob.size, blob.size); return response;
  };
}
