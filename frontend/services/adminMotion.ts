// A reattached Animated graph can interrupt entrance; current content must stay readable.
export function adminEntrance(value: { setValue: (value: number) => void }, reduced: boolean,
  create: () => { start: (done: (result: { finished: boolean }) => void) => void; stop: () => void }) {
  let current = true;
  value.setValue(reduced ? 1 : 0);
  if (reduced) return () => { current = false; };
  const animation = create();
  animation.start(() => { void Promise.resolve().then(() => { if (current) value.setValue(1); }); });
  return () => { current = false; animation.stop(); };
}
