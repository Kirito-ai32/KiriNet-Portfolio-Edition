export const QUICK_REACTIONS = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F525}', '\u{1F622}', '\u{1F389}'] as const;
export const MORE_REACTIONS = ['\u{1F44F}', '\u{1F60D}', '\u{1F914}', '\u{1F44E}', '\u{1F680}', '\u{1F4AF}'] as const;
export type ReactionEmoji = typeof QUICK_REACTIONS[number] | typeof MORE_REACTIONS[number];
export type ReactionSummary = { emoji: string; count: number; mine: boolean };
type MessageKind = 'text' | 'voice' | 'image' | 'video' | 'video_circle' | 'file' | 'music' | 'contact' | 'location' | 'poll' | 'sticker';
export type ReplyPreview = { sender_nickname: string; content: string; message_type: MessageKind; available: boolean };
export type MessageInteractions = {
  reply_to_id?: string | null;
  reply_preview?: ReplyPreview | null;
  forwarded_from?: { sender_nickname: string; message_type: MessageKind } | null;
  edited_at?: string | null;
  content_version?: number;
  interaction_version?: number;
  reactions?: ReactionSummary[];
  own_reaction?: { emoji: string | null; version: number };
};

export function normalizeInteractions(raw: MessageInteractions): MessageInteractions {
  return {
    reply_to_id: raw.reply_to_id || null, reply_preview: raw.reply_preview || null,
    forwarded_from: raw.forwarded_from || null, edited_at: raw.edited_at || null,
    content_version: raw.content_version || 0, interaction_version: raw.interaction_version || 0,
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    own_reaction: raw.own_reaction || { emoji: null, version: 0 },
  };
}

export function replyPreview(message: { sender_nickname: string; content: string; message_type?: string }): ReplyPreview {
  return { sender_nickname: message.sender_nickname, message_type: (message.message_type || 'text') as MessageKind,
    content: message.message_type === 'voice' ? '' : message.content.slice(0, 160), available: true };
}

export function markReplyUnavailable<T extends MessageInteractions>(message: T, originalId: string): T {
  if (message.reply_to_id !== originalId) return message;
  return { ...message, reply_preview: { sender_nickname: '', content: '', message_type: message.reply_preview?.message_type || 'text', available: false } };
}

export function reactionRequest(message: MessageInteractions, emoji: ReactionEmoji, operationId: string) {
  const own = message.own_reaction || { emoji: null, version: 0 };
  return { operation_id: operationId, expected_reaction_version: own.version, emoji: own.emoji === emoji ? null : emoji };
}
