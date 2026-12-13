import { mergeMessage } from './messageState';
import { denialFromError, parseMessagingDenial, MessagingRestrictionError } from './messagingRestriction';
import type { MessagingDenial } from './messagingRestriction';

export type OutboxMessage = {
  id: string; client_id: string; conversation_id: string; sender_id: string; sender_nickname: string;
  content: string; message_type: 'text' | 'voice' | 'image' | 'video' | 'video_circle' | 'file' | 'music' | 'contact' | 'location' | 'poll' | 'sticker';
  timestamp: string; status: 'sending' | 'sent' | 'failed'; media_url?: string; attachment?: Record<string, any>;
  duration_ms?: number; image_width?: number; image_height?: number; reply_to_id?: string | null;
  row_key?: string; sort_timestamp?: string; layout_width?: number; layout_height?: number;
  upload_phase?: 'queued' | 'staging' | 'uploading' | 'processing' | 'creating' | 'ready' | 'interrupted' | 'cancelled';
  upload_progress?: number; outbox_error?: string; [field: string]: any;
  messaging_denial?: MessagingDenial;
};
export type OutboxJob = { message: OutboxMessage; staged?: string; uploaded?: Record<string, any>; attempt: number; localPrepared?: boolean };
export type OutboxOwner = { userId: string; revision: number };
export type OutboxPorts = {
  current(owner: OutboxOwner): boolean;
  load(userId: string): Promise<OutboxJob[]>; save(userId: string, jobs: OutboxJob[]): Promise<void>;
  stage(message: OutboxMessage, signal: AbortSignal): Promise<string | undefined>;
  cleanup(uri: string): Promise<void>;
  token(): Promise<string>;
  upload(token: string, message: OutboxMessage, signal: AbortSignal, progress: (sent: number, total: number) => void): Promise<Record<string, any>>;
  create(token: string, message: OutboxMessage, signal: AbortSignal): Promise<OutboxMessage>;
  failure(error: unknown): string;
};

const local = (uri?: string) => Boolean(uri && /^(file:|content:|blob:|data:)/i.test(uri));
const uploadKinds = new Set(['image', 'voice', 'video', 'video_circle', 'file', 'music']);

// Route-independent ownership; persistence contains payloads/relative references, never JWTs.
export class Outbox {
  private owner?: OutboxOwner;
  private epoch = 0;
  private paused = false;
  private jobs = new Map<string, OutboxJob>();
  private running = new Map<string, AbortController>();
  private listeners = new Set<(message: OutboxMessage) => void>();
  private writes: Promise<void> = Promise.resolve();
  private hydration: Promise<void> = Promise.resolve();
  private timings: { client_id: string; stage: 'staging' | 'upload' | 'create' | 'ack'; elapsedMs: number; result: 'ok' | 'failed'; source?: 'rest' | 'ws' | 'history' }[] = [];
  constructor(private ports: OutboxPorts, private concurrency = 2) {}

  // Account denial is not logout: retain ownership, UUIDs, ACKs and staged files.
  setPaused(value: boolean) {
    if (this.paused === value) return;
    this.paused = value;
    if (value) { this.running.forEach(controller => controller.abort()); this.journalAfterHydration(); }
    this.pump();
  }

  bind(owner?: OutboxOwner): Promise<void> {
    if (owner?.userId === this.owner?.userId && owner?.revision === this.owner?.revision) return this.hydration;
    const previous = this.owner, old = [...this.jobs.values()];
    ++this.epoch; this.running.forEach(controller => controller.abort()); this.running.clear(); this.jobs.clear(); this.timings = [];
    this.owner = owner;
    if (previous) {
      // Serialized after old journal writes, so logout cannot leave a recoverable old send.
      this.writes = this.writes.catch(() => {}).then(() => this.ports.save(previous.userId, [])).catch(() => {});
      old.forEach(job => { if (job.staged) void this.ports.cleanup(job.staged).catch(() => {}); });
    }
    const epoch = this.epoch;
    this.hydration = owner ? this.writes.catch(() => {}).then(() => this.ports.load(owner.userId)).then(rows => {
      if (!this.valid(epoch)) return;
      for (const row of rows.slice(0, 50)) {
        const message = row?.message;
        if (!message || message.sender_id !== owner.userId || !message.client_id || !message.conversation_id || message.status === 'sent' || this.jobs.has(message.client_id)) continue;
        const denial = parseMessagingDenial({ detail: message.messaging_denial });
        const job = { ...row, attempt: 0, message: { ...message, status: 'failed' as const, upload_phase: 'interrupted' as const, upload_progress: undefined,
          messaging_denial: denial, outbox_error: denial ? this.ports.failure(new MessagingRestrictionError(denial)) : undefined } };
        this.jobs.set(message.client_id, job); this.emit(job.message);
      }
    }).catch(() => {}).then(() => { this.pump(); }) : Promise.resolve();
    return this.hydration;
  }

  subscribe(listener: (message: OutboxMessage) => void) {
    this.listeners.add(listener); this.jobs.forEach(job => listener(job.message));
    return () => { this.listeners.delete(listener); };
  }
  messages(conversationId?: string) { return [...this.jobs.values()].map(job => job.message).filter(message => !conversationId || message.conversation_id === conversationId); }
  diagnostics() { return this.timings.map(row => ({ ...row })); }
  private measure(job: OutboxJob, stage: 'staging' | 'upload' | 'create' | 'ack', started: number, result: 'ok' | 'failed', source?: 'rest' | 'ws' | 'history') {
    this.timings.push({ client_id: job.message.client_id, stage, elapsedMs: Number.isFinite(started) ? Math.max(0, Date.now() - started) : 0, result, source });
    if (this.timings.length > 60) this.timings.shift();
  }
  private valid(epoch: number) { return epoch === this.epoch && Boolean(this.owner && this.ports.current(this.owner)); }
  private emit(message: OutboxMessage) { this.listeners.forEach(listener => listener(message)); }
  private update(job: OutboxJob, patch: Partial<OutboxMessage>) { job.message = { ...job.message, ...patch }; this.emit(job.message); }
  private persist() {
    const owner = this.owner, epoch = this.epoch;
    const rows = [...this.jobs.values()].filter(job => job.message.status !== 'sent').map(job => ({ ...job, message: { ...job.message } }));
    const write = this.writes.catch(() => {}).then(async () => { if (owner && this.valid(epoch)) await this.ports.save(owner.userId, rows); });
    this.writes = write; return write;
  }
  private journalAfterHydration() {
    const epoch = this.epoch;
    // Never snapshot an empty pre-hydration map over a durable queue.
    void this.hydration.then(() => { if (this.valid(epoch)) return this.persist(); }).catch(() => {});
  }
  enqueue(message: OutboxMessage) {
    if (!this.owner || !this.valid(this.epoch) || message.sender_id !== this.owner.userId) throw new Error('Outbox session changed');
    const previous = this.jobs.get(message.client_id);
    if (previous) return previous.message;
    if (this.messages().filter(row => row.status !== 'sent').length >= 50) throw new Error('Outbox full');
    const job: OutboxJob = { attempt: 0, message: { ...message, row_key: message.row_key || message.client_id, sort_timestamp: message.sort_timestamp || message.timestamp,
      layout_width: message.layout_width || message.image_width || 4, layout_height: message.layout_height || message.image_height || 3,
      status: 'sending', upload_phase: 'queued', upload_progress: undefined, outbox_error: undefined } };
    this.jobs.set(message.client_id, job); this.emit(job.message);
    this.journalAfterHydration();
    // Enqueue and close the sheet synchronously; staging/network work starts in a microtask.
    void Promise.resolve().then(() => this.pump());
    return job.message;
  }
  enqueueMany(messages: OutboxMessage[]) {
    if (!this.owner || !this.valid(this.epoch) || messages.some(message => message.sender_id !== this.owner!.userId)) throw new Error('Outbox session changed');
    const additions = new Set(messages.filter(message => !this.jobs.has(message.client_id)).map(message => message.client_id));
    if (this.messages().filter(row => row.status !== 'sent').length + additions.size > 50) throw new Error('Outbox full');
    return messages.map(message => this.enqueue(message));
  }
  retry(clientId: string) {
    const job = this.jobs.get(clientId);
    if (this.paused || !job || job.message.status !== 'failed' || !this.valid(this.epoch)) return;
    job.attempt++; this.update(job, { status: 'sending', upload_phase: 'queued', upload_progress: undefined, outbox_error: undefined, messaging_denial: undefined });
    this.pump();
  }
  cancel(clientId: string) {
    const job = this.jobs.get(clientId);
    if (!job || job.message.status === 'sent') return;
    job.attempt++; this.running.get(clientId)?.abort();
    this.update(job, { status: 'failed', upload_phase: 'cancelled', upload_progress: undefined });
    void this.persist().catch(() => {});
  }
  cancelConversation(id: string) { this.jobs.forEach(job => { if (job.message.conversation_id === id) this.cancel(job.message.client_id); }); }
  forgetMessage(message: { id?: string; client_id?: string }) {
    for (const [id, job] of this.jobs) if (job.message.id === message.id || message.client_id && id === message.client_id) {
      job.attempt++; this.running.get(id)?.abort(); this.jobs.delete(id);
      if (job.staged) void this.ports.cleanup(job.staged).catch(() => {});
    }
    void this.persist().catch(() => {});
  }
  forgetConversation(id: string) { [...this.jobs.values()].filter(job => job.message.conversation_id === id).forEach(job => this.forgetMessage(job.message)); }
  acknowledge(message: OutboxMessage, source: 'rest' | 'ws' | 'history' = 'ws') {
    const job = this.jobs.get(message.client_id);
    if (!job || message.sender_id !== this.owner?.userId || message.conversation_id !== job.message.conversation_id || !this.valid(this.epoch)) return;
    if (job.message.status === 'sent') return;
    this.measure(job, 'ack', Date.parse(job.message.timestamp), 'ok', source);
    job.message = { ...mergeMessage(job.message, message), status: 'sent', upload_phase: 'ready', upload_progress: undefined, outbox_error: undefined, messaging_denial: undefined };
    this.emit(job.message); void this.persist().catch(() => {});
    if (job.staged) { void this.ports.cleanup(job.staged).catch(() => {}); job.staged = undefined; }
    const confirmed = [...this.jobs.values()].filter(row => row.message.status === 'sent');
    confirmed.slice(0, Math.max(0, confirmed.length - 100)).forEach(row => this.jobs.delete(row.message.client_id));
  }
  private pump() {
    if (!this.valid(this.epoch)) return;
    const heavy = (job: OutboxJob) => !job.uploaded && uploadKinds.has(job.message.message_type) && local(job.message.media_url);
    for (const [id, job] of this.jobs) {
      if (job.message.status !== 'sending' || job.message.messaging_denial || this.running.has(id)) continue;
      if (this.paused && (!heavy(job) || job.staged || job.localPrepared)) continue;
      const running = [...this.running.keys()].map(key => this.jobs.get(key)).filter(Boolean) as OutboxJob[];
      // Large transfers never starve text/contact/poll sends behind them.
      if (heavy(job) ? running.filter(heavy).length >= this.concurrency : running.filter(row => !heavy(row)).length >= 4) continue;
      const controller = new AbortController(); this.running.set(id, controller);
      void this.run(job, controller, this.epoch, job.attempt);
    }
  }
  private async run(job: OutboxJob, controller: AbortController, epoch: number, attempt: number) {
    const id = job.message.client_id;
    const current = () => this.valid(epoch) && !this.paused && !controller.signal.aborted && job.attempt === attempt;
    const owned = () => this.valid(epoch) && !controller.signal.aborted && job.attempt === attempt;
    let newStage: string | undefined;
    let stage: 'staging' | 'upload' | 'create' = 'staging', started = Date.now();
    try {
      await this.hydration; if (!owned() || job.message.status === 'sent') return;
      // Refuse network work if restart recovery cannot be journaled safely.
      await this.persist(); if (!owned()) return;
      if (!job.uploaded && uploadKinds.has(job.message.message_type) && local(job.message.media_url)) {
        this.update(job, { upload_phase: 'staging' });
        started = Date.now();
        newStage = job.staged || await this.ports.stage(job.message, controller.signal);
        job.localPrepared = true;
        if (!current()) {
          if (this.paused && this.valid(epoch) && job.attempt === attempt && newStage) {
            job.staged = newStage; this.update(job, { media_url: newStage }); await this.persist();
          } else if (newStage) await this.ports.cleanup(newStage);
          return;
        }
        this.measure(job, 'staging', started, 'ok');
        job.staged = newStage;
        if (newStage) this.update(job, { media_url: newStage });
        await this.persist(); if (!current()) return;
        this.update(job, { upload_phase: 'uploading' });
        const token = await this.ports.token(); if (!current()) return;
        stage = 'upload'; started = Date.now();
        const uploaded = await this.ports.upload(token, job.message, controller.signal, (sent, total) => {
          if (current() && job.message.status !== 'sent' && total > 0) this.update(job, { upload_phase: sent >= total ? 'processing' : 'uploading', upload_progress: Math.min(1, sent / total) });
        });
        if (this.paused && this.valid(epoch) && job.attempt === attempt) {
          job.uploaded = uploaded;
          job.message = { ...mergeMessage(job.message, { ...job.message, ...uploaded }), status: 'sending', upload_phase: 'creating', upload_progress: undefined };
          this.emit(job.message); await this.persist(); return;
        }
        if (!current()) return;
        this.measure(job, 'upload', started, 'ok');
        job.uploaded = uploaded;
        job.message = { ...mergeMessage(job.message, { ...job.message, ...uploaded }), status: 'sending', upload_phase: 'creating', upload_progress: undefined };
        this.emit(job.message); await this.persist();
      }
      if (!current() || job.message.status === 'sent') return;
      this.update(job, { upload_phase: 'creating' });
      const token = await this.ports.token(); if (!current()) return;
      stage = 'create'; started = Date.now();
      const saved = await this.ports.create(token, job.message, controller.signal);
      if (this.valid(epoch) && job.attempt === attempt) { this.measure(job, 'create', started, 'ok'); this.acknowledge(saved, 'rest'); }
    } catch (error) {
      if (this.paused && this.valid(epoch) && !controller.signal.aborted && job.attempt === attempt && stage === 'staging') {
        this.update(job, { status: 'failed', upload_phase: 'interrupted', outbox_error: this.ports.failure(error) });
        await this.persist().catch(() => {});
      }
      // A WS ACK may precede a lost REST response; never regress confirmed persistence.
      if (current() && job.message.status !== 'sent') {
        this.measure(job, stage, started, 'failed');
        this.update(job, { status: 'failed', outbox_error: this.ports.failure(error), messaging_denial: denialFromError(error) });
        await this.persist().catch(() => {});
      }
    } finally {
      if (this.running.get(id) === controller) this.running.delete(id);
      if (!this.valid(epoch) && newStage) void this.ports.cleanup(newStage).catch(() => {});
      this.pump();
    }
  }
}
