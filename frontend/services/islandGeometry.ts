import type { IslandPosition } from './appearance';
import { miniPlayerLayout } from './miniPlayerLayout';

export type IslandBounds = { left: number; right: number; top: number; bottom: number; fits: boolean };
export type IslandPoint = { x: number; y: number };
export function islandBounds(input: Parameters<typeof miniPlayerLayout>[0] & { width: number; left: number; right: number; islandWidth: number; edgeClearance?: number }): IslandBounds {
  const layout = miniPlayerLayout(input), { appearance } = input;
  const margin = Math.max(appearance.miniMargin, input.edgeClearance || 0);
  const left = input.left + margin, right = input.width - input.right - margin - input.islandWidth;
  const top = input.top + appearance.inset, bottom = input.height - layout.bottom - appearance.miniHeight;
  const valid = [left, right, top, bottom].every(Number.isFinite);
  return valid ? { left, right: Math.max(left, right), top, bottom: Math.max(top, bottom), fits: layout.fits && right >= left && bottom >= top }
    : { left: 0, right: 0, top: 0, bottom: 0, fits: false };
}
export function clampIsland(point: IslandPoint, bounds: IslandBounds): IslandPoint {
  'worklet';
  return { x: Math.max(bounds.left, Math.min(bounds.right, Number.isFinite(point.x) ? point.x : bounds.right)),
    y: Math.max(bounds.top, Math.min(bounds.bottom, Number.isFinite(point.y) ? point.y : bounds.bottom)) };
}
export function projectIsland(position: IslandPosition, bounds: IslandBounds): IslandPoint {
  'worklet';
  return clampIsland({ x: position.edge === 'left' ? bounds.left : bounds.right, y: bounds.top + (bounds.bottom - bounds.top) * position.y }, bounds);
}
export function snapIsland(point: IslandPoint, bounds: IslandBounds, previousEdge: IslandPosition['edge']): IslandPosition {
  'worklet';
  const safe = clampIsland(point, bounds), midpoint = (bounds.left + bounds.right) / 2;
  return { edge: safe.x === midpoint ? previousEdge : safe.x < midpoint ? 'left' : 'right',
    y: bounds.bottom > bounds.top ? (safe.y - bounds.top) / (bounds.bottom - bounds.top) : 1 };
}
