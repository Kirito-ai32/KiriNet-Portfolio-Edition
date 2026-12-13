export type MessageAction = 'reply' | 'copy' | 'edit' | 'forward' | 'delete' | 'retry' | 'select' | 'pin' | 'hide' | 'save' | 'report';

type ActionMessage = {
  id: string;
  client_id?: string;
  sender_id: string;
  message_type?: string;
  content?: string;
  status: string;
};

export function getMessageActions(message: ActionMessage, userId?: string): MessageAction[] {
  const actions: MessageAction[] = [];
  const sent = message.status === 'sent' && !message.id.startsWith('local-');
  if (sent) actions.push('reply', 'select', 'pin', 'hide');
  if (sent && ['image', 'video', 'video_circle', 'file', 'music'].includes(message.message_type || '')) actions.push('save');
  if (message.message_type !== 'voice' && message.content?.trim()) actions.push('copy');
  if (sent && message.sender_id === userId && (!message.message_type || message.message_type === 'text')) actions.push('edit');
  if (sent) actions.push('forward');
  if (message.sender_id === userId) {
    if (message.status === 'failed' && message.client_id) actions.push('retry');
    if (message.status === 'sent' && !message.id.startsWith('local-')) actions.push('delete');
  }
  return actions;
}

export function getComposerSize(contentHeight: number, viewportHeight: number) {
  const maxHeight = Math.max(96, Math.min(160, viewportHeight * 0.25));
  const measured = Number.isFinite(contentHeight) ? contentHeight : 48;
  return { height: Math.max(48, Math.min(maxHeight, measured)), scrollEnabled: measured > maxHeight };
}

export type MessageAnchor = { x: number; y: number; width: number; height: number };
type MenuViewport = { width: number; height: number; topInset: number; bottomInset: number };

export function getMessageMenuLayout(anchor: MessageAnchor, viewport: MenuViewport, requestedMenuHeight: number, own: boolean) {
  const margin = 12;
  const gap = 8;
  const top = viewport.topInset + margin;
  const bottom = viewport.height - viewport.bottomInset - margin;
  const available = bottom - top;
  const maxWidth = Math.max(48, viewport.width - margin * 2);
  const menuWidth = Math.min(280, maxWidth);
  const menuHeight = Math.min(requestedMenuHeight, Math.max(48, available - 56));
  const previewWidth = Math.max(48, Math.min(anchor.width, maxWidth));
  const previewHeight = Math.max(44, Math.min(anchor.height, available - menuHeight - gap));
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const previewLeft = clamp(anchor.x, margin, viewport.width - previewWidth - margin);
  const menuLeft = clamp(own ? anchor.x + anchor.width - menuWidth : anchor.x, margin, viewport.width - menuWidth - margin);
  let previewTop = clamp(anchor.y, top, bottom - previewHeight);
  let menuTop = previewTop + previewHeight + gap;
  if (menuTop + menuHeight > bottom) {
    if (previewTop - gap - menuHeight >= top) menuTop = previewTop - gap - menuHeight;
    else {
      // Keep tall messages and the action menu inside even a small safe viewport.
      previewTop = clamp(anchor.y, top, bottom - previewHeight - gap - menuHeight);
      menuTop = previewTop + previewHeight + gap;
    }
  }
  return { previewLeft, previewTop, previewWidth, previewHeight, menuLeft, menuTop, menuWidth, menuHeight };
}
