export function mediaName(attachment?: Record<string, any>, fallback = 'Media') {
  const name = attachment?.original_filename || attachment?.file_name;
  return typeof name === 'string' && name.trim() && !/^[a-f0-9-]{32,36}\.[a-z0-9]+$/i.test(name) ? name : fallback;
}
export function mediaTime(seconds?: number) {
  if (!seconds || !Number.isFinite(seconds)) return '0:00';
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
export function mediaSize(bytes?: number) {
  if (!bytes || !Number.isFinite(bytes)) return '';
  return bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}
export function seekFraction(x: number, width: number) { return width > 0 ? Math.max(0, Math.min(1, x / width)) : 0; }
export function nextPlaybackSpeed(speed: number) { return speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; }
export const playbackProgress = (time: number, duration: number) => Number.isFinite(time) && Number.isFinite(duration) && duration > 0 ? Math.max(0, Math.min(1, time / duration)) : 0;
export function mediaFailure(error: unknown): 'network' | 'server' | 'playback' {
  const reason = typeof error === 'string' ? error : error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (/\b(?:401|403|404|410|416|5\d\d)\b|permission denied|file not found/i.test(reason)) return 'server';
  if (/network|timeout|timed out|connect|unknownhost|socket|ioexception/i.test(reason)) return 'network';
  return 'playback';
}
