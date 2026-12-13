import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createRolesManagement } from '../services/rolesManagement';
export const rolesManagement = createRolesManagement({ session: controlCenter, api: controlCenterApi, uuid: () => Crypto.randomUUID() });
export function useRolesManagement() { return useSyncExternalStore(rolesManagement.subscribe, rolesManagement.getState, rolesManagement.getState); }
