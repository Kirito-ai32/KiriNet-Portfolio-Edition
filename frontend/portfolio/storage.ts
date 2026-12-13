import { database, read, write, remove } from './database';
const storage = {
  getItem: async (key: string) => (await read<string>('preferences', key)) ?? null,
  setItem: (key: string, value: string) => write('preferences', key, value),
  removeItem: (key: string) => remove('preferences', key),
  async getAllKeys(): Promise<string[]> {
    const db = await database(); return new Promise((resolve, reject) => {
      const request = db.transaction('preferences').objectStore('preferences').getAllKeys();
      request.onsuccess = () => resolve(request.result.map(String)); request.onerror = () => reject(request.error);
    });
  },
  async multiGet(keys: string[]) { return Promise.all(keys.map(async key => [key, await storage.getItem(key)] as [string, string | null])); },
  async multiSet(rows: [string, string][]) { await Promise.all(rows.map(([key, value]) => storage.setItem(key, value))); },
  async multiRemove(keys: string[]) { await Promise.all(keys.map(storage.removeItem)); },
};
export default storage;
