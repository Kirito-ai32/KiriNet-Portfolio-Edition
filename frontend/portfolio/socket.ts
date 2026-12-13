import { localEvents, DemoEvent } from './events';
import { demoSession } from './session';
import { localFetch } from './provider';
type Callback = (data: any) => void;
const callbacks = new Map<string, Set<Callback>>();
const connections = new Set<(connected: boolean) => void>();
let userId: string | null = null, activeConversation: string | null = null, foreground = true;
const on = (type: string, callback: Callback) => { const set = callbacks.get(type) || new Set<Callback>(); callbacks.set(type, set); set.add(callback); return () => { set.delete(callback); }; };
async function receive(event: DemoEvent) {
  const scope = demoSession.current();
  if (!scope || userId !== scope.userId || event.audience && !event.audience.includes(scope.userId)) return;
  let data = event.data;
  if (event.type === 'new_message' || event.type === 'message_updated') {
    const response = await localFetch('/api/messages/' + data.id + '/details', { headers: { Authorization: 'Bearer ' + demoSession.token(scope.userId) } });
    if (!response.ok || !demoSession.matches(scope)) return; data = await response.json();
  }
  if (!demoSession.matches(scope)) return;
  callbacks.get(event.type)?.forEach(fn => fn(data));
}
localEvents.subscribe(event => { void receive(event); });
export const socketService = {
  async connect(id: string) { userId = id; localEvents.start(); connections.forEach(fn => fn(true)); },
  disconnect() { userId = null; activeConversation = null; connections.forEach(fn => fn(false)); },
  suspend() { this.disconnect(); },
  isConnected: () => Boolean(userId && demoSession.current()?.userId === userId),
  onNewMessage: (fn: Callback) => on('new_message', fn), onMessageUpdated: (fn: Callback) => on('message_updated', fn),
  onMessageDeleted: (fn: Callback) => on('message_deleted', fn), onConversationChange: (fn: Callback) => on('conversation_changed', fn),
  onFoldersChanged: (fn: Callback) => on('folders_changed', fn), onTyping: (fn: Callback) => on('typing', fn), onReadReceipt: (fn: Callback) => on('read_receipt', fn),
  onConnectionChange(fn: (connected: boolean) => void) { connections.add(fn); fn(this.isConnected()); return () => { connections.delete(fn); }; },
  refreshSubscribers() { connections.forEach(fn => fn(this.isConnected())); },
  setActiveConversation(id: string | null) { activeConversation = id; }, getActiveConversation: () => activeConversation,
  setForeground(value: boolean) { foreground = value; }, isForeground: () => foreground,
  sendTyping(data: any) { localEvents.emit({ type: 'typing', data: { ...data, user_id: userId } }); },
  sendReadReceipt(data: any) { localEvents.emit({ type: 'read_receipt', data: { ...data, user_id: userId } }); },
  sendMessage() { /* MessageOutbox commits through Local Data Provider; no second writer. */ },
};
