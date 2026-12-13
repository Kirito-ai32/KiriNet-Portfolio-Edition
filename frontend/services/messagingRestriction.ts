// Safe ordinary-user DTO. Never retain arbitrary moderation response fields.
export type MessagingDenial = Readonly<{ code: 'MESSAGING_RESTRICTED'; sanction_type: 'messaging_restriction';
  expires_at: string; retry_eligible: true; request_id: string }>;
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export function parseMessagingDenial(value: any): MessagingDenial | undefined {
  const row = value?.detail;
  if (!row || row.code !== 'MESSAGING_RESTRICTED' || row.sanction_type !== 'messaging_restriction' || row.retry_eligible !== true ||
      typeof row.expires_at !== 'string' || row.expires_at.length > 40 || !/(?:Z|\+00:00)$/.test(row.expires_at) || !Number.isFinite(Date.parse(row.expires_at)) ||
      typeof row.request_id !== 'string' || !uuid.test(row.request_id)) return;
  return Object.freeze({ code: 'MESSAGING_RESTRICTED', sanction_type: 'messaging_restriction', expires_at: row.expires_at, retry_eligible: true, request_id: row.request_id });
}
export class MessagingRestrictionError extends Error {
  readonly status = 403;
  readonly code = 'MESSAGING_RESTRICTED';
  constructor(readonly restriction: MessagingDenial) { super('MESSAGING_RESTRICTED'); this.name = 'MessagingRestrictionError'; }
}
export class MessagingWriteUnconfirmedError extends Error {
  readonly status = 503;
  readonly code = 'MESSAGING_WRITE_UNCONFIRMED';
  constructor() { super('MESSAGING_WRITE_UNCONFIRMED'); this.name = 'MessagingWriteUnconfirmedError'; }
}
export const denialFromError = (error: unknown) => parseMessagingDenial({ detail: (error as { restriction?: unknown })?.restriction });
