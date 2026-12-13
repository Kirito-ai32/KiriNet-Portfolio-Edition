const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { load, setLocale } = require('./test-localization-support');
const policy = load('services/gesturePolicy.ts'), core = load('services/islandCore.ts'), theme = load('constants/theme.ts');
const { miniPlayerLayout } = load('services/miniPlayerLayout.ts');
const islandVisual = load('services/islandAppearance.ts', { '../constants/theme': theme });

test('gesture contract matches approved directions; policy does not replace native Back or reply', () => {
  assert.equal(policy.islandStep(20), 1); assert.equal(policy.islandStep(-20), -1);
  assert.equal(policy.islandStep(NaN), 0); assert.equal(policy.islandGestureContract.move, 'hold-then-drag');
  assert(policy.gesturePriority.systemBack > policy.gesturePriority.island);
  assert(policy.gesturePriority.seek > policy.gesturePriority.reply);
  assert(policy.gesturePriority.scroll > policy.gesturePriority.reply);
});
test('nested blocker leases cancel pending taps; releasing cannot revive a cancelled interaction', () => {
  const locks = new policy.InteractionRegistry(), before = locks.ticket();
  const menu = locks.acquire('menu'), modal = locks.acquire('modal'); assert.equal(before(), false);
  menu(); menu(); assert.deepEqual([...locks.reasons()], ['modal']); modal(); assert.equal(before(), false); assert(locks.ticket()());
});
test('account reset and old cleanup cannot release a new recording lock', () => {
  const locks = new policy.InteractionRegistry(), old = locks.acquire('modal'); locks.reset();
  const recording = locks.acquire('recording'); old(); assert.deepEqual([...locks.reasons()], ['recording']);
  const pending = locks.ticket(); recording(); assert(!pending());
});
test('island UI state is source/session-scoped; ACK preserves mode, account change does not', () => {
  const state = { owner: 'alice:1', source: 'client-id', mode: 'hidden' };
  assert.equal(core.bindIsland(state, 'alice:1', 'client-id'), state);
  assert.equal(core.bindIsland(state, 'alice:2', 'client-id').mode, 'compact');
  assert.equal(core.bindIsland(state, 'bob:1', 'client-id').mode, 'compact');
  assert.equal(core.bindIsland(state, 'alice:1', 'next-track').mode, 'compact');
  assert(core.canIslandStep(['a', 'b'], 'a', 1)); assert(!core.canIslandStep(['a'], 'a', 1));
});
test('visibility excludes circles/source chat/blocked/insufficient space; layout preserves IME correction', () => {
  const valid = { audio: true, sourceChat: false, blocked: false, fits: true, owner: true }; assert(core.islandVisible(valid));
  for (const patch of [{ audio: false }, { sourceChat: true }, { blocked: true }, { fits: false }, { owner: false }]) assert(!core.islandVisible({ ...valid, ...patch }));
  for (const width of [320, 390]) for (const height of [theme.islandAppearance.target, theme.islandAppearance.expandedHeight]) {
    const appearance = { ...theme.mediaAppearance, miniHeight: height }, base = { top: 24, bottom: 24, composer: 60, inTabs: false, appearance };
    const resized = miniPlayerLayout({ ...base, height: 440, keyboardTop: 440 }), overlay = miniPlayerLayout({ ...base, height: 740, keyboardTop: 440 });
    assert(resized.fits); assert.equal(440 - resized.bottom, 740 - overlay.bottom); assert(width >= theme.islandAppearance.expandedWidth + 24);
    assert(!miniPlayerLayout({ ...base, height: 150, composer: 100 }).fits);
  }
});
const {harness,button,expand,findGesture}=require('./island-test-support');
test('actual island expands/collapses/hides/restores without touching playback; stop is explicit', () => {
  setLocale('en'); const h = harness(); let tree = expand(h); assert.equal(h.mode(), 'expanded');
  button(tree, 'island.hide').props.onPress(); assert.equal(h.mode(), 'hidden'); assert.equal(h.calls.stop, 0); assert.equal(h.calls.toggle, 0);
  tree = h.render(); button(tree, 'island.restore').props.onPress(); assert.equal(h.mode(), 'compact');
  tree = expand(h); button(tree, 'island.full').props.onPress(); assert.equal(h.full(), 1); assert.equal(h.calls.stop, 0);
  assert(h.backs.at(-1)()); assert.equal(h.mode(), 'compact'); tree = expand(h); button(tree, 'pass5.stopPlayer').props.onPress(); assert.equal(h.calls.stop, 1);
});
test('actual island rejects late taps/controls after menu cancellation, source or account replacement', () => {
  const h = harness(); let tree = h.render(), tap = findGesture(tree.find(n => n.type === 'Detector').props.gesture,'tap'); tap.begin(); const release = h.locks.acquire('menu'); release(); tap.end({}, true); assert.equal(h.mode(), 'compact');
  tree = expand(h); const play = button(tree, 'functional.pause').props.onPress, modal = h.locks.acquire('modal'); assert.equal(h.render().length, 0); modal(); play(); assert.equal(h.calls.toggle, 0);
  tree = expand(h); const stop = button(tree, 'pass5.stopPlayer').props.onPress; h.switchAccount(); stop(); assert.equal(h.calls.stop, 0);
  const other = harness(); tree = expand(other); const seek = tree.find(n => n.type === 'Seek').props.onSeek; other.sourceChange(); seek(.5); assert.equal(other.calls.seek, 0);
});
test('voice view is real waveform data; hidden/source states never create a second audio resource', () => {
  const h = harness(), voice = { key: 'voice-id', messageId: 'voice-server', conversationId: 'chat', kind: 'voice', title: 'Alice', uri: '/voice', timestamp: '', waveform: [.2, .8] };
  assert(h.render({ item: voice }).some(n => n.type === 'Waveform')); assert.equal(h.render({ sourceChat: true }).length, 0);
  const source = fs.readFileSync('components/media/KiriIslandHost.tsx', 'utf8'); assert.doesNotMatch(source, /createAudioPlayer|useAudioPlayer|createVideoPlayer/);
  const host = fs.readFileSync('components/media/MediaSessionHost.tsx', 'utf8'); assert.match(host, /if \(!isCircle\) return <KiriIslandHost/); assert.match(host, /const compact = <MiniPlayerCard/);
});
test('dimensions, accessible targets and RU/EN contracts reuse the current appearance system', () => {
  const tokens = theme.islandAppearance; assert(tokens.compactWidth >= 110 && tokens.compactWidth <= 125); assert(tokens.compactHeight >= 36 && tokens.compactHeight <= 40);
  assert(tokens.expandedWidth >= 220 && tokens.expandedWidth <= 250); assert(tokens.expandedHeight >= 105 && tokens.expandedHeight <= 123); assert(tokens.target >= 44);
  for (const lang of ['ru', 'en']) for (const key of ['expand','collapse','hide','restore','full','voice','music']) assert(require('../localization/' + lang + '.json')['island.' + key]);
  assert.equal(tokens.target, theme.mediaAppearance.control);
});
test('real blocker hook holds nested leases only for mounted active scopes', () => {
  const locks = new policy.InteractionRegistry(), cleanups = [];
  const { useInteractionBlocker } = load('hooks/useInteractionBlocker.ts', { react: { useLayoutEffect: fn => cleanups.push(fn()) }, '../stores/interactionStore': { interactionLocks: locks }, '../stores/userStore': { useUserStore: select => select({ user: { id: 'alice' }, sessionRevision: 1 }) } });
  useInteractionBlocker('menu'); useInteractionBlocker('modal'); useInteractionBlocker('recording', false);
  assert.deepEqual([...locks.reasons()], ['menu', 'modal']); assert.equal(cleanups[2], undefined); cleanups[0](); assert.deepEqual([...locks.reasons()], ['modal']); cleanups[1](); assert.equal(locks.reasons().length, 0);
});
test('existing compact density changes Island size, while reserved list inset stays stable', () => {
  const regular = islandVisual.resolveIslandAppearance(theme.mediaAppearance), appearance = { ...theme.mediaAppearance, miniHeight: 48 };
  const compact = islandVisual.resolveIslandAppearance(appearance); assert(compact.compactWidth < regular.compactWidth); assert(compact.compactHeight < regular.compactHeight);
  assert(compact.compactWidth >= 110); assert(compact.compactHeight >= 36);
  assert.equal(islandVisual.islandReservedInset(appearance), islandVisual.islandReservedInset(theme.mediaAppearance));
  assert(islandVisual.islandReservedInset(appearance) >= regular.expandedHeight);
});
test('actual Island exposes accessible expansion, authoritative errors and guarded Retry/seek', () => {
  const h = harness(); let tree = h.render();
  tree.find(n => n.type === 'Animated' && n.props.accessibilityActions).props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } });
  assert.equal(h.mode(), 'expanded'); tree = h.render({ state: { playing: false, time: 0, duration: 0, speed: 1, buffering: false, error: true } });
  assert(tree.find(n => n.type === 'Seek').props.disabled); button(tree, 'functional.retry').props.onPress(); assert.equal(h.calls.toggle, 1);
  tree = h.render(); tree.find(n => n.type === 'Seek').props.onSeek(.5); assert.equal(h.calls.seek, 1);
});
