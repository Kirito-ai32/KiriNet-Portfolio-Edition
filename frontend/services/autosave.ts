export type SavePhase = 'idle' | 'pending' | 'saving' | 'saved' | 'failed';
export type SaveSnapshot<T> = { value: T; phase: SavePhase; error?: unknown; dirty: boolean };

// One in-flight write, one latest draft. ACKs never replace a newer local edit.
export function createAutosave<T>(initial: T, persist: (value: T) => Promise<void>, delay = 650) {
  let value = initial, committed = initial, phase: SavePhase = 'idle', error: unknown;
  let running = false, uncertain = false, revision = 0, timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const equal = (a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);
  const notify = () => listeners.forEach(listener => listener());
  const snapshot = (): SaveSnapshot<T> => ({ value, phase, error, dirty: uncertain || !equal(value, committed) });
  const flush = async () => {
    clearTimeout(timer); timer = undefined;
    if (running) return;
    if (!uncertain && equal(value, committed)) { phase = 'saved'; error = undefined; notify(); return; }
    const sent = value, sentRevision = revision;
    running = true; phase = 'saving'; error = undefined; notify();
    try {
      await persist(sent);
      committed = sent;
      uncertain = false;
      phase = equal(value, committed) ? 'saved' : 'pending';
    } catch (cause) {
      // A timeout can happen after the server/storage already committed this write.
      uncertain = true; phase = 'failed'; error = cause;
    }
    finally {
      running = false; notify();
      // Only continue automatically if a genuinely newer edit arrived during this request.
      if (revision !== sentRevision && (uncertain || !equal(value, committed)) && !timer) void flush();
    }
  };
  return {
    snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    rebase(next: T, preserveSaved = false) {
      if (running || uncertain || !equal(value, committed) || equal(next, value)) return;
      value = committed = next; phase = preserveSaved && phase === 'saved' ? 'saved' : 'idle'; error = undefined; notify();
    },
    edit(next: T) {
      if (equal(next, value)) return;
      value = next; ++revision; error = undefined; phase = 'pending'; notify();
      clearTimeout(timer); timer = setTimeout(() => { void flush(); }, delay);
    },
    flushPending() { return phase === 'pending' ? flush() : Promise.resolve(); },
    flush,
  };
}
