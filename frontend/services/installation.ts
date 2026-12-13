import AsyncStorage from '../portfolio/storage';
import * as Crypto from 'expo-crypto';

let installation: Promise<string> | null = null;
export const getInstallationId = () => {
  if (!installation) {
    installation = (async () => {
      const existing = await AsyncStorage.getItem('kirinet-installation-id');
      if (existing) return existing;
      const id = Crypto.randomUUID();
      await AsyncStorage.setItem('kirinet-installation-id', id);
      return id;
    })().catch(error => { installation = null; throw error; });
  }
  return installation;
};
