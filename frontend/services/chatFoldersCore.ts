export interface ChatFolder { id: string; name: string; conversation_ids: string[] }
export interface FolderSnapshot { version: number; folders: ChatFolder[] }
export interface FolderWrite { folders: ChatFolder[]; expected_version: number; operation_id: string }
export interface FolderState extends FolderSnapshot { loading: boolean; saving: boolean; loaded: boolean; error: unknown }

export function parseFolders(value: unknown): FolderSnapshot {
  const data = value as FolderSnapshot;
  if (!data || !Number.isSafeInteger(data.version) || data.version < 0 || !Array.isArray(data.folders) || data.folders.length > 50 ||
    data.folders.some(folder => !folder || typeof folder.id !== 'string' || !folder.id || typeof folder.name !== 'string' || !folder.name.trim() || folder.name.length > 32 ||
      !Array.isArray(folder.conversation_ids) || folder.conversation_ids.some(id => typeof id !== 'string' || !id) || new Set(folder.conversation_ids).size !== folder.conversation_ids.length) ||
    new Set(data.folders.map(folder => folder.id)).size !== data.folders.length) throw new Error('Invalid folder response');
  return { version: data.version, folders: data.folders.map(folder => ({ ...folder, conversation_ids: [...folder.conversation_ids] })) };
}

export function folderChats<T extends { id: string; archived?: boolean }>(chats: T[], folder: ChatFolder | undefined, archived: boolean) {
  const included = folder && new Set(folder.conversation_ids);
  return chats.filter(chat => Boolean(chat.archived) === archived && (archived || !included || included.has(chat.id)));
}

export function moveFolder(folders: ChatFolder[], id: string, direction: -1 | 1) {
  const index = folders.findIndex(folder => folder.id === id), next = index + direction;
  if (index < 0 || next < 0 || next >= folders.length) return folders;
  const result = [...folders]; [result[index], result[next]] = [result[next], result[index]]; return result;
}

type Transport = { read: () => Promise<unknown>; write: (value: FolderWrite) => Promise<unknown> };
const empty = (): FolderState => ({ version: 0, folders: [], loading: false, saving: false, loaded: false, error: null });

// Server snapshots are authoritative. A transient error is not an empty folder list.
export class FolderController {
  private state = empty();
  private owner: string | null = null;
  private generation = 0;
  private listeners = new Set<() => void>();
  private pending: { signature: string; request: FolderWrite } | null = null;
  private reading: Promise<void> | null = null;
  constructor(private transport: Transport, private uuid: () => string) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(changes: Partial<FolderState>) { this.state = { ...this.state, ...changes }; this.listeners.forEach(listener => listener()); }
  bind(owner: string | null) {
    if (owner === this.owner) return;
    this.owner = owner; this.generation++; this.pending = null; this.reading = null;
    this.state = empty(); this.listeners.forEach(listener => listener());
  }
  refresh = (): Promise<void> => {
    if (!this.owner) return Promise.resolve();
    if (this.reading) return this.reading;
    const generation = this.generation;
    this.update({ loading: true, error: null });
    const request = (async () => {
      try {
        // Publish the single-flight promise before a synchronous transport/token failure.
        await Promise.resolve();
        if (generation !== this.generation) return;
        const result = parseFolders(await this.transport.read());
        if (generation === this.generation && result.version >= this.state.version) this.update({ ...result, loaded: true });
      } catch (error) { if (generation === this.generation) this.update({ error }); }
      finally { if (generation === this.generation) { this.reading = null; this.update({ loading: false }); } }
    })();
    this.reading = request; return request;
  };
  invalidate = (): Promise<void> => {
    const generation = this.generation;
    // A WS event during a pending GET requires one post-GET refresh, not its old snapshot.
    return this.reading ? this.reading.then(() => { if (generation === this.generation) return this.refresh(); }) : this.refresh();
  };
  save = async (folders: ChatFolder[], expectedVersion: number): Promise<boolean> => {
    if (!this.owner || !this.state.loaded || this.state.saving) return false;
    const generation = this.generation, signature = JSON.stringify({ folders, expectedVersion });
    if (this.pending?.signature !== signature) this.pending = { signature, request: {
      folders: folders.map(folder => ({ ...folder, conversation_ids: [...folder.conversation_ids] })),
      expected_version: expectedVersion, operation_id: this.uuid() } };
    this.update({ saving: true, error: null });
    try {
      if (generation !== this.generation) return false;
      const result = parseFolders(await this.transport.write(this.pending.request));
      if (generation !== this.generation) return false;
      this.pending = null;
      if (result.version >= this.state.version) this.update({ ...result, loaded: true });
      return true;
    } catch (error) {
      if (generation === this.generation) {
        if ((error as { status?: number })?.status === 409) this.pending = null;
        this.update({ error });
      }
      return false;
    } finally { if (generation === this.generation) this.update({ saving: false }); }
  };
}
