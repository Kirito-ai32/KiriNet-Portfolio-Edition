import { ChatAppearance, chatAppearance, customizationAppearance, colors } from '../constants/theme';
import { BubbleStyle } from './appearance';
const alpha = (hex: string, opacity: number) => hex + Math.round(opacity * 255).toString(16).padStart(2, '0');
export function resolveBubbleAppearance(style: BubbleStyle, base: ChatAppearance = chatAppearance): ChatAppearance {
  const radius = customizationAppearance.shapes[style.shape], color = customizationAppearance.palettes[style.palette];
  const outgoing = style.surface === 'outline' ? colors.surface : style.surface === 'default' && style.palette === 'purple' ? base.bubble.outgoing : color;
  const incoming = style.surface === 'solid' || style.surface === 'outline' ? colors.surface : style.surface === 'glass' ? colors.glass : base.bubble.incoming;
  return { ...base, bubble: { ...base.bubble, ...(style.spacing === 'compact' ? customizationAppearance.compact : {}),
    radius: style.shape === 'default' ? base.bubble.radius : radius, tailRadius: style.shape === 'default' ? base.bubble.tailRadius : radius,
    outgoing: style.opacity < 1 && outgoing.startsWith('#') && outgoing.length === 7 ? alpha(outgoing, style.opacity) : outgoing,
    incoming, outgoingBorder: style.surface === 'outline' ? colors.primary : base.bubble.outgoingBorder } };
}
