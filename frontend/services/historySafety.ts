type HistoryRow = { id: string; timestamp: string; conversation_id: string; status?: string };
type Trace = { event: string; scope: number; generation: number; before?: number; received?: number; after?: number };
let nextScope = 0;
const transitions: Trace[] = [];
// Counts only: no JWTs, message content, account IDs or media URLs.
export const historyDiagnostics = () => transitions.map(row => ({ ...row }));

export class HistoryScope {
  private scope = ++nextScope;
  private generation = 0;
  private request = 0;
  private active = false;
  activate() { this.active = true; ++this.generation; this.record('focus'); }
  invalidate() { this.active = false; ++this.generation; this.record('invalidate'); }
  ticket(latest = false) {
    const generation = this.generation, request = latest ? ++this.request : this.request;
    return () => this.active && generation === this.generation && (!latest || request === this.request);
  }
  record(event: string, counts: Omit<Trace, 'event' | 'scope' | 'generation'> = {}) {
    transitions.push({ event, scope: this.scope, generation: this.generation, ...counts });
    if (transitions.length > 120) transitions.shift();
  }
}

export function validateHistoryPage<T extends HistoryRow>(value: unknown, conversationId: string): T[] {
  if (!Array.isArray(value) || value.some(row => !row || typeof row.id !== 'string' || !row.id || row.id.startsWith('local-') ||
    row.conversation_id !== conversationId || typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp)))) {
    throw new Error('Invalid history response');
  }
  return value as T[];
}

export async function confirmEmptyHistory(snapshot: HistoryRow[], previous: HistoryRow[], conversationId: string,
  fetchConversation: () => Promise<any>, current: () => boolean) {
  if (!current()) return false;
  if (snapshot.length || !previous.some(row => row.status === 'sent' && !row.id.startsWith('local-'))) return true;
  const conversation = await fetchConversation();
  if (!current()) return false;
  // Empty is authoritative only with explicit, fresh server evidence, not missing fields.
  if (conversation?.id !== conversationId || conversation.last_message_obj !== null || conversation.last_message_time !== null) {
    throw new Error('History inconsistent with conversation');
  }
  return true;
}
