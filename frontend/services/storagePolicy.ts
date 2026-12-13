export const cacheLedgerKey = (owner: string) => 'kirinet.image.cache.ledger.v2:' + encodeURIComponent(owner);
export const imageCacheKey = (owner: string, uri: string) => `kirinet-image-v2:${encodeURIComponent(owner)}:${uri}`;
// SDK-resolved cache paths only: staging, document files and external exports are never candidates.
export function safeCacheFile(uri: string, root: string): boolean {
  try {
    const path = decodeURIComponent(uri), base = decodeURIComponent(root).replace(/\/+$/, '') + '/';
    return path.startsWith(base) && !/[\\\x00-\x1f]/.test(path) && !path.split('/').some(part => part === '..' || part === '.')
      && !/\/kirinet-(?:outbox|downloads)\//.test(path);
  } catch { return false; }
}
