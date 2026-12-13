const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, Map, Set });
  return exports;
}
const { normalizeInteractions, replyPreview, markReplyUnavailable, reactionRequest, QUICK_REACTIONS } = load('services/messageInteractions.ts');
const { mergeMessage } = load('services/messageState.ts');

test('legacy messages default to no reply/forward/edit/reactions and zero versions', () => {
  const result = normalizeInteractions({});
  assert.equal(result.reply_to_id, null); assert.equal(result.forwarded_from, null); assert.equal(result.edited_at, null);
  assert.equal(result.reactions.length, 0); assert.equal(result.content_version, 0);
  assert.equal(result.own_reaction.emoji, null); assert.equal(result.own_reaction.version, 0);
});
test('reply preview snapshots short text or voice type and masks deleted source without mutating originals', () => {
  const preview = replyPreview({ sender_nickname: 'Alice', content: 'x'.repeat(500) });
  assert.equal(preview.content.length, 160);
  assert.equal(replyPreview({ sender_nickname: 'Alice', content: 'Voice message', message_type: 'voice' }).content, '');
  const reply = { id: 'reply', reply_to_id: 'original', reply_preview: preview };
  const missing = markReplyUnavailable(reply, 'original');
  assert.equal(missing.reply_preview.available, false); assert.equal(missing.reply_preview.content, '');
  assert.equal(missing.reply_preview.sender_nickname, ''); assert.equal(reply.reply_preview.available, true);
  assert.equal(markReplyUnavailable(reply, 'other'), reply);
});
test('reactions use absolute add/remove/switch state, user version and reusable operation ID', () => {
  const emoji = QUICK_REACTIONS[0], other = QUICK_REACTIONS[1];
  assert.equal(reactionRequest({}, emoji, 'add').emoji, emoji);
  const message = { own_reaction: { emoji, version: 7 } };
  const remove = reactionRequest(message, emoji, 'same-id');
  assert.equal(remove.emoji, null); assert.equal(remove.expected_reaction_version, 7); assert.equal(remove.operation_id, 'same-id');
  assert.equal(reactionRequest(message, other, 'switch').emoji, other);
  assert.equal(message.own_reaction.emoji, emoji);
});
test('older REST ACK or repeated/out-of-order WS frames cannot undo edits/reactions/read state', () => {
  const current = { id: 'id', content: 'Edited', interaction_version: 4, content_version: 1, edited_at: 'now',
    reactions: [{ emoji: QUICK_REACTIONS[0], count: 2, mine: true }], own_reaction: { emoji: QUICK_REACTIONS[0], version: 3 }, is_read: true, read_by: ['bob'] };
  const older = { ...current, content: 'Original', edited_at: null, interaction_version: 0, reactions: [], own_reaction: { emoji: null, version: 0 }, is_read: false, read_by: ['alice'] };
  const result = mergeMessage(current, older);
  assert.equal(result.content, 'Edited'); assert.equal(result.edited_at, 'now'); assert.equal(result.reactions[0].count, 2);
  assert.equal(result.own_reaction.version, 3); assert.equal(result.is_read, true); assert(result.read_by.includes('alice') && result.read_by.includes('bob'));
  assert.equal(mergeMessage(result, current).reactions[0].count, 2);
  assert.equal(mergeMessage(result, { ...current, interaction_version: 5, reactions: [] }).reactions.length, 0);
});
test('forward retries reuse destination UUID while separate destinations get separate messages', () => {
  const { ForwardAttempts } = load('services/forwarding.ts');
  let next = 0;
  const attempts = new ForwardAttempts(() => `uuid-${++next}`);
  assert.equal(attempts.forConversation('chat-a'), 'uuid-1');
  assert.equal(attempts.forConversation('chat-a'), 'uuid-1');
  assert.equal(attempts.forConversation('chat-b'), 'uuid-2');
  assert.equal(attempts.forConversation('chat-a'), 'uuid-1');
});
test('chat UI wires real APIs, reply in text/voice sends, context cancel and persistent forward screen', () => {
  const chat = source('app/chat/[id].tsx');
  assert.match(chat, /api.editMessage/); assert.match(chat, /api.setReaction/); assert.match(chat, /onMessageUpdated/);
  assert.match(source('services/messageOutbox.ts'), /reply_to_id: message.reply_to_id/);
  assert.equal((chat.match(/reply_to_id: replyTo\?\.id/g) || []).length, 3);
  assert.match(chat, /const cancelEditing/); assert.match(chat, /t\('ui.edited'\)/); assert.match(chat, /markReplyUnavailable/);
  const forward = source('app/forward/[id].tsx');
  assert.match(forward, /api.forwardMessage/); assert.match(forward, /api.searchUsers/); assert.match(forward, /api.createConversation/);
  assert.match(forward, /attempts.current.forConversation\(conversation.id \+ ':' \+ source\)/); assert.doesNotMatch(forward, /Alert.alert/);
});
