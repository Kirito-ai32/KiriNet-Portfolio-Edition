import { useSyncExternalStore } from 'react';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createUsersManagement } from '../services/usersManagement';

export const usersManagement = createUsersManagement({ session: controlCenter, api: controlCenterApi });
export function useUsersManagement() {
  return useSyncExternalStore(usersManagement.subscribe, usersManagement.getState, usersManagement.getState);
}
