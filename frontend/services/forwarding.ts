// One forwarding attempt per destination, including retries after a lost ACK.
export class ForwardAttempts {
  private ids = new Map<string, string>();
  constructor(private createId: () => string) {}
  forConversation(id: string): string {
    let clientId = this.ids.get(id);
    if (!clientId) { clientId = this.createId(); this.ids.set(id, clientId); }
    return clientId;
  }
}
