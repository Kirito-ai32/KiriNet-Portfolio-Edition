export type DemoEvent = { type: string; data: any; audience?: string[] };
const listeners = new Set<(event: DemoEvent) => void>();
let channel: BroadcastChannel | undefined;
function deliver(event: DemoEvent) { listeners.forEach(listener => listener(event)); }
export const localEvents = {
  start() { if (!channel && typeof BroadcastChannel !== 'undefined') { channel = new BroadcastChannel('kirinet-portfolio-events'); channel.onmessage = event => deliver(event.data); } },
  subscribe(listener: (event: DemoEvent) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  emit(event: DemoEvent) { deliver(event); channel?.postMessage(event); },
  stop() { channel?.close(); channel = undefined; },
};
