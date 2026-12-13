import { ReactionEmoji, ReactionSummary, reactionRequest } from './messageInteractions';
type SetReactionRequest = ReturnType<typeof reactionRequest>;

type Message = { id: string; interaction_version?: number; own_reaction?: { emoji: string | null; version: number }; reactions?: ReactionSummary[] };
type Attempt = { request: SetReactionRequest; desired: ReactionEmoji | null; active: boolean; running: boolean; revision: number };
type Host = {
  read: (id: string) => Message | undefined; uuid: () => string;
  send: (id: string, request: SetReactionRequest) => Promise<any>; apply: (message: any) => void;
  changed: () => void; failed: (error: unknown, retry?: () => void) => void; resync: (id: string) => Promise<void>;
};

export function optimisticReaction(message: Message, desired: ReactionEmoji | null) {
  const before = message.own_reaction?.emoji || null;
  const counts = new Map((message.reactions || []).map(reaction => [reaction.emoji, { ...reaction, mine: false }]));
  if (before && counts.has(before)) counts.get(before)!.count -= 1;
  if (desired) { const row = counts.get(desired) || { emoji: desired, count: 0, mine: false }; row.count += 1; row.mine = true; counts.set(desired, row); }
  return { ...message, reactions: [...counts.values()].filter(row => row.count > 0).sort((a, b) => a.emoji.localeCompare(b.emoji)),
    own_reaction: { emoji: desired, version: message.own_reaction?.version || 0 } };
}

export class ReactionQueue {
  private attempts = new Map<string, Attempt>();
  private confirmed = new Map<string, Message>();
  private disposed = false;
  constructor(private host: Host) {}
  private read(id: string) {
    const current = this.host.read(id);
    if (!current) return undefined;
    const ack = this.confirmed.get(id);
    if (!ack || (current.interaction_version || 0) >= (ack.interaction_version || 0)) {
      this.confirmed.delete(id);
      return current;
    }
    return ack;
  }
  view<T extends Message>(message: T): T {
    const pending = this.attempts.get(message.id);
    return pending?.active ? optimisticReaction(message, pending.desired) as T : message;
  }
  snapshot() { return Object.fromEntries([...this.attempts].filter(([, value]) => value.active).map(([id, value]) => [id, value.desired])); }
  toggle(id: string, emoji: ReactionEmoji) {
    if (this.disposed) return;
    const message = this.read(id);
    if (!message) return;
    const previous = this.attempts.get(id);
    const shown = previous?.active ? previous.desired : message.own_reaction?.emoji || null;
    const desired = shown === emoji ? null : emoji;
    if (previous) {
      previous.desired = desired; previous.active = true; previous.revision += 1;
      this.host.changed(); if (!previous.running) void this.run(id, previous);
    } else {
      const attempt: Attempt = { request: { operation_id: this.host.uuid(), expected_reaction_version: message.own_reaction?.version || 0, emoji: desired }, desired, active: true, running: false, revision: 0 };
      this.attempts.set(id, attempt); this.host.changed(); void this.run(id, attempt);
    }
  }
  private async run(id: string, attempt: Attempt) {
    if (this.disposed || attempt.running) return;
    attempt.running = true;
    try {
      while (!this.disposed && this.attempts.get(id) === attempt) {
      const updated = await this.host.send(id, attempt.request);
      if (this.disposed || this.attempts.get(id) !== attempt || !this.host.read(id)) return;
      this.host.apply(updated);
      this.confirmed.set(id, updated);
      // Coalesce quick taps to the final absolute state, never replay toggles blindly.
      if (attempt.desired !== (updated.own_reaction?.emoji || null)) {
        attempt.request = { operation_id: this.host.uuid(), expected_reaction_version: updated.own_reaction?.version || 0, emoji: attempt.desired };
      } else { this.attempts.delete(id); this.host.changed(); return; }
      }
    } catch (error) {
      if (this.disposed || this.attempts.get(id) !== attempt) return;
      attempt.active = false; this.host.changed();
      const status = (error as { status?: number })?.status;
      if (status === 409 || status === 404 || status === 410 || status === 403) {
        this.confirmed.delete(id);
        this.attempts.delete(id); await this.host.resync(id).catch(() => {});
        if (!this.disposed) this.host.failed(error);
      } else this.host.failed(error, () => {
        if (this.disposed || this.attempts.get(id) !== attempt || !this.host.read(id)) return;
        attempt.active = true; this.host.changed(); void this.run(id, attempt);
      });
    } finally { attempt.running = false; }
  }
  remove(id: string) { this.attempts.delete(id); this.confirmed.delete(id); }
  dispose() { this.disposed = true; this.attempts.clear(); this.confirmed.clear(); }
}
