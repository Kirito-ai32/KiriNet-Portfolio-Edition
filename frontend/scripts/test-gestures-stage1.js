const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { load, localization, setLocale } = require('./test-localization-support');
const { gestureHarness, appearance, horizontal, policy } = require('./gestures-test-support');
const plain = value => JSON.parse(JSON.stringify(value));

test('chat right pins/unpins; left archives using real existing control values, once on release', () => {
  for (const pinned of [false, true]) {
    const h = gestureHarness('chat', { pinned }); h.swipe(1);
    assert.deepEqual(plain(h.calls.controls), [{ pinned: !pinned }]); h.finish(60); assert.equal(h.calls.controls.length, 1);
  }
  const h = gestureHarness('chat'); h.swipe(-1); assert.deepEqual(plain(h.calls.controls), [{ archived: true }]);
});
test('official and already-archived chats never fake forbidden archive actions', () => {
  const h = gestureHarness('chat', { official: true }); h.swipe(); h.swipe(-1); assert.equal(h.calls.controls.length, 0);
  const archived = gestureHarness('chat', { archived: true }); archived.swipe(-1); assert.equal(archived.calls.controls.length, 0);
  archived.swipe(); assert.deepEqual(plain(archived.calls.controls), [{ pinned: true }]);
});
test('real SwipeReply follows finger, compensates grant dx and replies once in both directions', () => {
  for (const sign of [-1, 1]) {
    const h = gestureHarness(); h.start(); assert(h.recognize(14 * sign)); h.grant(); assert.equal(h.api().shift.value, 14 * sign);
    h.move(33 * sign); assert.equal(h.api().shift.value, 47 * sign); assert.equal(h.calls.haptics, 0);
    h.move(34 * sign); assert.equal(h.calls.haptics, 1); h.move(45 * sign); assert.equal(h.calls.haptics, 1);
    h.finish(34 * sign); h.finish(34 * sign); assert.equal(h.calls.reply, 1); assert.equal(h.api().shift.value, 0);
  }
});
test('tap, short, vertical and diagonal movements preserve scrolling and ordinary presses', () => {
  for (const [dx, dy] of [[0, 0], [5, 1], [11, 0], [30, 30], [3, 14]]) {
    const h = gestureHarness('chat'); h.start(); assert(!h.recognize(dx, dy)); if (Math.abs(dx) < 12 && Math.abs(dy) < 10) assert(h.api().pressAllowed()); h.finish(80); assert.equal(h.calls.controls.length, 0);
  }
  const h = gestureHarness(); h.start(); assert(!h.recognize(3, 15)); assert(!h.recognize(80, 18)); h.finish(80); assert.equal(h.calls.reply, 0);
});
test('captured swipe suppresses chat presses/long-press; new touch restores ordinary navigation', () => {
  const h = gestureHarness('chat'); h.start(); assert(h.recognize(16)); h.grant(); assert(!h.api().pressAllowed()); h.finish(60);
  assert(!h.api().pressAllowed()); h.start(); assert(h.api().pressAllowed());
});
test('a no-op archive swipe and vertical scroll cannot become accidental row navigation', () => {
  const h = gestureHarness('chat', { archived: true }); h.start(); assert(!h.recognize(-30)); assert(!h.api().pressAllowed()); h.finish(-60); assert.equal(h.calls.controls.length, 0);
  h.start(); assert(!h.recognize(2, 20)); assert(!h.api().pressAllowed());
});
test('multitouch, non-finite coordinates, cancel and direction reversal never commit', () => {
  for (const end of ['multi', 'nan', 'cancel', 'reverse']) {
    const h = gestureHarness(); h.start(); assert(h.recognize(16)); h.grant();
    if (end === 'multi') h.move(50, 2); else if (end === 'nan') h.move(NaN); else if (end === 'cancel') h.cancel();
    h.finish(end === 'reverse' ? -80 : 60); assert.equal(h.calls.reply, 0);
  }
});
test('all existing registry locks cancel even when opened and closed before release', () => {
  for (const reason of ['menu', 'modal', 'recording', 'seek']) {
    const h = gestureHarness(); h.start(); assert(h.recognize(16)); h.grant(); const release = h.locks.acquire(reason); release(); h.finish(60); assert.equal(h.calls.reply, 0);
    h.swipe(); assert.equal(h.calls.reply, 1);
  }
  assert(policy.gesturePriority.systemBack > policy.gesturePriority.reply);
});
test('account A-B-A, logout, target replacement, disable, blur, background and unmount cancel stale events', () => {
  for (const change of ['account', 'return', 'logout', 'target', 'disabled', 'blur', 'background', 'unmount']) {
    const h = gestureHarness(); h.start(); assert(h.recognize(16)); h.grant();
    if (change === 'account') h.switchAccount();
    if (change === 'return') { h.switchAccount(); h.switchAccount('alice'); }
    if (change === 'logout') h.switchAccount(null);
    if (change === 'target') h.render({ testID: 'message-other' });
    if (change === 'disabled') h.render({ enabled: false });
    if (change === 'blur') h.blur(); if (change === 'background') h.background(); if (change === 'unmount') h.unmount();
    h.finish(60); assert.equal(h.calls.reply, 0, change);
  }
});
test('Android edge starts are left to system navigation; interior swipes still work', () => {
  for (const x of [0, 12, 380, 390]) { const h = gestureHarness(); h.start(x); assert(!h.recognize(20)); h.finish(60); assert.equal(h.calls.reply, 0); }
  const h = gestureHarness(); h.swipe(); assert.equal(h.calls.reply, 1);
});
test('return animation respects Reduce Motion; deferred chat action cannot survive cancellation', () => {
  const h = gestureHarness('chat'); h.swipe(); assert.equal(h.calls.springs, 0);
  const animated = gestureHarness('chat'); animated.reduce(false); animated.defer(); animated.swipe(); assert.equal(animated.calls.springs, 1); assert.equal(animated.calls.controls.length, 0);
  animated.settle(); assert.equal(animated.calls.controls.length, 1);
  for (const cancel of ['account', 'lock', 'blur', 'unmount', 'new-touch', 'preferences']) {
    const a = gestureHarness('chat'); a.reduce(false); a.defer(); a.swipe();
    if (cancel === 'account') a.switchAccount(); if (cancel === 'lock') a.locks.acquire('menu')(); if (cancel === 'blur') a.blur(); if (cancel === 'unmount') a.unmount(); if (cancel === 'new-touch') a.start();
    if (cancel === 'preferences') a.settings({ enabled: false });
    a.settle(); assert.equal(a.calls.controls.length, 0, cancel);
  }
});
test('busy controls/focus predicates and preference changes invalidate an ongoing gesture before React rerenders', () => {
  let available = true;
  const h = gestureHarness('chat', { allowed: () => available }); h.start(); assert(h.recognize(16)); h.grant(); available = false; h.finish(60); assert.equal(h.calls.controls.length, 0);
  const r = gestureHarness(); r.start(); assert(r.recognize(16)); r.grant(); r.settings({ haptics: false }); r.move(60); r.finish(60);
  assert.equal(r.calls.haptics, 0); assert.equal(r.calls.reply, 0);
});
test('per-account preferences normalize, isolate, roundtrip and never introduce unsupported actions', () => {
  const settings = appearance.normalizeGestureSettings({ enabled: false, haptics: false, sensitivity: 'high', chats: { right: 'archive', left: 'none' }, messages: { reply: 'left' } });
  const saved = appearance.normalizeAppearance({ ...appearance.defaultAppearance, accountGestureSettings: { alice: settings, '__proto__': { enabled: false } } });
  assert.deepEqual(plain(appearance.gestureSettingsFor(saved, 'alice')), plain(settings));
  assert(appearance.gestureSettingsFor(saved, 'bob').enabled); assert(appearance.gestureSettingsFor(saved).enabled);
  assert.deepEqual(plain(appearance.normalizeAppearance(JSON.parse(JSON.stringify(saved)))), plain(saved));
  assert.equal(appearance.normalizeGestureSettings({ chats: { right: 'delete' }, sensitivity: Infinity }).chats.right, 'pin');
});
test('assignment, direction, enable, sensitivity and haptic preferences are actually applied', () => {
  for (const value of [{ enabled: false }, { chats: { enabled: false } }]) { const h = gestureHarness('chat'); h.settings(value); h.render(); h.swipe(); assert.equal(h.calls.controls.length, 0); }
  const h = gestureHarness('chat'); h.settings({ chats: { right: 'archive', left: 'none' }, haptics: false }); h.render(); h.swipe(); h.swipe(-1);
  assert.deepEqual(plain(h.calls.controls), [{ archived: true }]); assert.equal(h.calls.haptics, 0);
  const r = gestureHarness(); r.settings({ messages: { reply: 'left' } }); r.render(); r.swipe(); assert.equal(r.calls.reply, 0); r.swipe(-1); assert.equal(r.calls.reply, 1);
  for (const kind of ['chat', 'reply']) {
    const threshold = sensitivity => horizontal.gestureThresholds(appearance.normalizeGestureSettings({ sensitivity }), kind);
    assert(threshold('low').commit > threshold('normal').commit); assert(threshold('normal').commit > threshold('high').commit);
    assert(threshold('low').travel >= threshold('low').commit);
  }
});
test('preference writes use serialized appearance updates and reject stale/accountless saves', async () => {
  let state = { user: { id: 'alice' }, sessionRevision: 1 }, saved = appearance.defaultAppearance, pending;
  const api = load('services/gesturePreferences.ts', {
    '../services/appearance': appearance, './appearance': appearance,
    '../stores/userStore': { useUserStore: { getState: () => state } },
    '../stores/appearanceStore': { useAppearanceStore: { getState: () => ({ hydrate: async () => {}, update: (fn, allowed) => { pending = () => { if (!allowed()) throw Error('Account changed'); saved = appearance.normalizeAppearance(fn(saved)); }; return Promise.resolve(); } }) } },
  });
  await api.saveGestureSettings(appearance.normalizeGestureSettings({ haptics: false })); pending(); assert(!appearance.gestureSettingsFor(saved, 'alice').haptics);
  await api.saveGestureSettings(appearance.normalizeGestureSettings({ enabled: false })); state = { user: { id: 'bob' }, sessionRevision: 2 }; assert.throws(pending, /Account changed/);
  state.user = null; await assert.rejects(api.saveGestureSettings({}), /Account required/);
});
test('real RU/EN indicators are translated and chat/message contracts preserve keyboard, selection and seek ownership', () => {
  for (const locale of ['ru', 'en']) {
    setLocale(locale); const h = gestureHarness('chat'), tree = h.render();
    const labels = tree.props.children.slice(0, 2).map(node => node.props.children[1].props.children);
    assert(labels.every(label => label && !/functional\.|consistency\./.test(label)));
    assert(labels.includes(localization.t('functional.archive')));
  }
  const hook = fs.readFileSync('hooks/useHorizontalGesture.ts', 'utf8');
  assert.doesNotMatch(hook, /Keyboard.*dismiss|BackHandler|setGestureExclusion/);
  assert.match(fs.readFileSync('components/chat/SeekTrack.tsx', 'utf8'), /onResponderTerminationRequest=\{\(\) => false\}/);
  const chat = fs.readFileSync('app/chat/[id].tsx', 'utf8');
  assert.match(chat, /enabled=\{!official && !onSelect && item.status === 'sent'/);
  const list = fs.readFileSync('app/(tabs)/chats.tsx', 'utf8'); assert.match(list, /onControl=\{changes => \{ void control\(item.id, changes\); \}\}/);
});
