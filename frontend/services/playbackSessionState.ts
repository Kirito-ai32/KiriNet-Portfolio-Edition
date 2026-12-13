import { create } from 'zustand';
import { PlaybackItem, PlaybackLibrary } from './playbackSessionCore';

export const playbackLibrary = new PlaybackLibrary();
export const usePlaybackSession = create<{ item?: PlaybackItem; queue: PlaybackItem[]; expanded: boolean }>(() => ({ queue: [], expanded: false }));
export function activatePlayback(item: PlaybackItem) {
  usePlaybackSession.setState({ item, queue: playbackLibrary.queue(item) });
}
export function clearPlayback(key?: string) {
  if (!key || usePlaybackSession.getState().item?.key === key) usePlaybackSession.setState({ item: undefined, queue: [], expanded: false });
}
