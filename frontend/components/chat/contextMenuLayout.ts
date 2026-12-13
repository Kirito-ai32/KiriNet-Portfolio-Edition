import { MessageAnchor } from '../../services/chatUx';

// Keep the concept's reaction / preview / actions hierarchy even near a screen edge.
export function contextMenuLayout(anchor: MessageAnchor, viewport: { width: number; height: number; topInset: number; bottomInset: number }, menuHeight: number, reactions = false, own = false) {
  const margin = 12, gap = 8, reactionHeight = reactions ? 56 : 0;
  const top = viewport.topInset + margin, bottom = viewport.height - viewport.bottomInset - margin;
  const width = Math.min(280, viewport.width - margin * 2);
  const height = Math.min(menuHeight, Math.max(48, bottom - top - reactionHeight - gap * 2 - 60));
  const previewHeight = Math.max(44, Math.min(anchor.height, bottom - top - reactionHeight - gap * 2 - height));
  const previewWidth = Math.min(anchor.width, viewport.width - margin * 2);
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const left = clamp(own ? anchor.x + anchor.width - width : anchor.x, margin, viewport.width - width - margin);
  const start = clamp(anchor.y - reactionHeight - (reactions ? gap : 0), top, bottom - reactionHeight - previewHeight - height - gap * (reactions ? 2 : 1));
  const previewTop = start + reactionHeight + (reactions ? gap : 0);
  return { left, width, height, previewLeft: clamp(anchor.x, margin, viewport.width - previewWidth - margin), previewTop, previewWidth, previewHeight,
    menuTop: previewTop + previewHeight + gap, reactionTop: start, reactionWidth: Math.min(340, viewport.width - margin * 2), reactionHeight };
}
