import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createUpdatesStudio } from '../services/updatesStudio';
import { pickStudioMedia, createStudioMediaAdapter } from '../services/studioMedia';

const media = createStudioMediaAdapter();
export const updatesStudio = createUpdatesStudio({ session: controlCenter, api: controlCenterApi, uuid: () => Crypto.randomUUID(),
  pick: pickStudioMedia, upload: media.upload, cleanupMedia: media.release });
export function useUpdatesStudio() {
  return useSyncExternalStore(updatesStudio.subscribe, updatesStudio.getState, updatesStudio.getState);
}
