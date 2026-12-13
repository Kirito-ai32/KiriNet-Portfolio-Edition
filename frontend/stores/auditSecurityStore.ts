import { useSyncExternalStore } from 'react';
import { controlCenter } from './controlCenterStore';
import { controlCenterApi } from '../services/controlCenter';
import { createAuditSecurity } from '../services/auditSecurity';

export const auditSecurity = createAuditSecurity({ session: controlCenter, api: controlCenterApi });
export function useAuditSecurity() {
  return useSyncExternalStore(auditSecurity.subscribe, auditSecurity.getState, auditSecurity.getState);
}
