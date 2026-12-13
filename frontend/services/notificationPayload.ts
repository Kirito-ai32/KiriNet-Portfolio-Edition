export function getNotificationChat(data: Record<string, unknown> | undefined, userId: string | undefined) {
  if (!data || !userId || !['new_message', 'reaction'].includes(String(data.type)) || data.recipient_id !== userId || data.sender_id === userId) return null;
  if (typeof data.conversation_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(data.conversation_id)) return null;
  return data.conversation_id;
}

export function shouldShowNotification(data: Record<string, unknown> | undefined, userId: string | undefined, activeChat: string | null, foreground: boolean, preferences?: { enabled: boolean; preview: boolean; reactions: boolean; global_messages: boolean; mentions: boolean }) {
  const chat = getNotificationChat(data, userId);
  if (!chat || (foreground && chat === activeChat)) return false;
  if (preferences) {
    if (!preferences.enabled || (!preferences.preview && data?.preview !== false)) return false;
    if (data?.type === 'reaction' && !preferences.reactions) return false;
    if (data?.type === 'new_message' && data?.conversation_type === 'global') {
      if (data.category === 'mention' ? !preferences.mentions : data.category === 'global' ? !preferences.global_messages : !preferences.mentions || !preferences.global_messages) return false;
    }
  }
  return true;
}
