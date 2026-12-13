// Client projection of the existing server policy, never an authorization authority.
export type AccessScope = { userId: string; revision: number };
export type AccessPhase = 'checking' | 'allowed' | 'blocked' | 'unknown' | 'authentication';
export type AccessState = { phase: AccessPhase; checking: boolean; knownBlocked: boolean; scope?: AccessScope };
export class AccountAccessError extends Error {
  readonly name = 'AccountAccessError';
  constructor(public phase: AccessPhase) { super('Account access unavailable'); }
}
export const accessDenial = (status: number, body: any) => status === 403 &&
  ['ACCOUNT_SUSPENDED', 'ACCOUNT_BANNED'].includes(body?.detail?.code);
export const sameAccessScope = (a?: AccessScope, b?: AccessScope) => a?.userId === b?.userId && a?.revision === b?.revision;
export function accessReply(status: number, body: any): AccessPhase {
  if (accessDenial(status, body)) return 'blocked';
  if (status === 401) return 'authentication';
  if (status !== 200 || !body || typeof body.server_time !== 'string' || !Number.isFinite(Date.parse(body.server_time))) return 'unknown';
  if (body.access === 'allowed' && body.block === null) return 'allowed';
  if (body.access === 'blocked' && ['ACCOUNT_SUSPENDED', 'ACCOUNT_BANNED'].includes(body.block?.code)) return 'blocked';
  return 'unknown';
}
type Ports = {
  read(userId: string): Promise<string | null>;
  write(userId: string, value: string): Promise<void>;
  check(scope: AccessScope, signal: AbortSignal): Promise<AccessPhase>;
};
export class AccountAccess {
  private state: AccessState = { phase: 'checking', checking: false, knownBlocked: false };
  private listeners = new Set<() => void>();
  private operations = new Set<AbortController>();
  private generation = 0;
  private evidence = 0;
  private hydration: Promise<void> = Promise.resolve();
  private writes: Promise<void> = Promise.resolve();
  private check?: { controller: AbortController; promise: Promise<void> };
  constructor(private ports: Ports) {}
  getState = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  current(scope?: AccessScope) { return Boolean(scope && sameAccessScope(scope, this.state.scope)); }
  allowed() { return this.state.phase === 'allowed' && Boolean(this.state.scope); }
  private publish(patch: Partial<AccessState>) {
    this.state = { ...this.state, ...patch };
    if (!this.allowed()) { this.operations.forEach(c => c.abort()); this.operations.clear(); }
    this.listeners.forEach(listener => listener());
  }
  bind(scope?: AccessScope) {
    if (sameAccessScope(scope, this.state.scope)) return this.hydration;
    const generation = ++this.generation;
    this.check?.controller.abort(); this.check = undefined;
    this.evidence++;
    this.publish({ scope, phase: 'checking', checking: false, knownBlocked: false });
    this.hydration = scope ? this.writes.catch(() => {}).then(() => this.ports.read(scope.userId)).then(value => {
      if (generation !== this.generation) return;
      // Only denial is restored; an old 'allowed' bit never authorizes a new launch.
      if (value === 'blocked') this.publish({ phase: 'blocked', knownBlocked: true });
    }).catch(() => { if (generation === this.generation) this.publish({ phase: 'unknown' }); }) : Promise.resolve();
    return this.hydration;
  }
  private remember(scope: AccessScope, phase: AccessPhase) {
    if (phase !== 'allowed' && phase !== 'blocked') return;
    this.writes = this.writes.catch(() => {}).then(() => this.ports.write(scope.userId, phase === 'blocked' ? 'blocked' : 'unchecked'));
    void this.writes.catch(() => {});
  }
  observe(scope: AccessScope | undefined, phase: AccessPhase) {
    if (!this.current(scope) || phase === 'allowed') return;
    ++this.evidence;
    const blocked = this.state.knownBlocked || phase === 'blocked';
    this.publish({ phase: blocked ? 'blocked' : phase, knownBlocked: blocked });
    if (phase === 'blocked') this.remember(scope!, phase);
  }
  recheck = async () => {
    await this.hydration;
    const scope = this.state.scope;
    if (!scope) return;
    if (this.check) return this.check.promise;
    const generation = this.generation, evidence = this.evidence, controller = new AbortController();
    this.publish({ checking: true });
    const entry = { controller, promise: Promise.resolve() };
    this.check = entry;
    entry.promise = (async () => {
      let phase: AccessPhase;
      try { phase = await this.ports.check(scope, controller.signal); } catch (error) { phase = error instanceof AccountAccessError ? error.phase : 'unknown'; }
      if (generation !== this.generation || controller.signal.aborted) return;
      // A later typed denial wins over an already in-flight allowed response.
      if (phase === 'allowed' && evidence !== this.evidence) return;
      if (phase === 'allowed') {
        this.publish({ phase, knownBlocked: false }); this.remember(scope, phase);
      } else this.observe(scope, phase);
    })().finally(() => {
      if (this.check === entry) { this.check = undefined; this.publish({ checking: false }); }
    });
    return entry.promise;
  };
  async ensure() {
    await this.hydration;
    if (this.state.phase === 'checking') await this.recheck();
    this.require();
  }
  require() { if (!this.allowed()) throw new AccountAccessError(this.state.phase); }
  operation() {
    this.require();
    const scope = this.state.scope!, controller = new AbortController();
    this.operations.add(controller);
    return { scope, signal: controller.signal, release: () => this.operations.delete(controller) };
  }
}
