import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createModeration } from '../services/moderation';
import { createWarnings } from '../services/warnings';

export const warningCenter = createWarnings({ session: controlCenter, api: controlCenterApi, uuid: () => Crypto.randomUUID() });
export const moderationCenter = createModeration({ session: controlCenter, api: controlCenterApi, uuid: () => Crypto.randomUUID(), warnings: warningCenter });
export function useModerationCenter() {
  return useSyncExternalStore(moderationCenter.subscribe, moderationCenter.getState, moderationCenter.getState);
}
