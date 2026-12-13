import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createSystemConfiguration } from '../services/systemConfiguration';

export const systemConfiguration = createSystemConfiguration({ session: controlCenter, api: controlCenterApi, uuid: () => Crypto.randomUUID() });
export function useSystemConfiguration() {
  return useSyncExternalStore(systemConfiguration.subscribe, systemConfiguration.getState, systemConfiguration.getState);
}
