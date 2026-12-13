import { create } from 'zustand';

type Composer = { path: string; height: number; lease: number };
export const usePlaybackLayout = create<{ composer?: Composer }>(() => ({}));
let serial = 0;
export function composerLayout(path: string) {
  const lease = ++serial;
  let disposed = false;
  return {
    measure(height: number) {
      if (disposed || !Number.isFinite(height) || height < 0) return;
      const old = usePlaybackLayout.getState().composer;
      if (old?.lease === lease && old.height === height) return;
      usePlaybackLayout.setState({ composer: { path, height, lease } });
    },
    dispose() { disposed = true; if (usePlaybackLayout.getState().composer?.lease === lease) usePlaybackLayout.setState({ composer: undefined }); },
  };
}
