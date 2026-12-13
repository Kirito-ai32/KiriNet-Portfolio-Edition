import { getMessageActions, MessageAction } from './chatUx';

export const UPDATES_ID = 'kirinet-updates';
export const UPDATES_NAME = 'KiriNet Updates';
export type ReleaseMetadata = { version: string; size_bytes: number; sha256: string; file_url: string };

export function updatesPolicy(conversation: Record<string, any> | null | undefined, id?: string) {
  const official = (conversation?.id || id) === UPDATES_ID;
  // Only a fresh authorized conversation response grants composer/management UI access.
  const loaded = conversation?.id === UPDATES_ID && conversation?.type === 'channel' && conversation?.official_channel === true;
  return { official, publish: loaded && conversation.can_publish === true, manage: loaded && conversation.can_manage_publications === true, react: !official || loaded && conversation.can_react === true };
}

export function publicationActions(message: Parameters<typeof getMessageActions>[0], userId: string | undefined, manage: boolean): MessageAction[] {
  const sent = message.status === 'sent' && !message.id.startsWith('local-');
  const actions = getMessageActions(message, userId).filter(action => !['reply', 'pin', 'edit', 'delete', 'hide', 'retry'].includes(action));
  if (manage && sent) {
    actions.push('pin', 'delete');
    if (['text', 'image', 'video'].includes(message.message_type || 'text')) actions.push('edit');
  }
  if (manage && message.status === 'failed' && message.client_id && message.sender_id === userId) actions.push('retry');
  return actions;
}

export function conversationActions(message: Parameters<typeof getMessageActions>[0], userId: string | undefined, policy: ReturnType<typeof updatesPolicy>): MessageAction[] {
  return policy.official ? publicationActions(message, userId, policy.manage) : getMessageActions(message, userId);
}

export function releaseLink(metadata: ReleaseMetadata): string | undefined {
  if (!metadata.version || !Number.isSafeInteger(metadata.size_bytes) || metadata.size_bytes <= 0 || !/^[a-f\d]{64}$/i.test(metadata.sha256)) return;
  try {
    const url = new URL(metadata.file_url);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href;
  } catch { /* Untrusted/stale metadata never launches an installer or unsafe URL. */ }
}
