const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./test-localization-support');
const { harness, expand, button, findGesture } = require('./island-test-support');
const policy = load('services/gesturePolicy.ts');
const { IslandSwipe } = load('services/islandSwipe.ts', { './gesturePolicy': policy });
const pan = tree => findGesture(tree.find(n => n.type === 'Detector').props.gesture,'pan');
const finish = (g, dx = 36, dy = 0, success = true) => { g.update({ translationX: dx, translationY: dy, numberOfPointers: 1 }); g.end({ translationX: dx, translationY: dy }, success); g.final(); };

test('actual compact and expanded Island swipe right Next, left Previous, once at release', () => {
  for (const expanded of [false, true]) for (const direction of [-1, 1]) {
    const h = harness(), tree = expanded ? expand(h) : h.render(), g = pan(tree);
    assert(g.isEnabled); assert.equal(g.pointers, 1); g.begin();
    g.update({ translationX: direction * 20, translationY: 1, numberOfPointers: 1 }); assert.equal(h.calls.step.length, 0);
    finish(g, direction * 36, 1); g.end({ translationX: 36, translationY: 0 }, true);
    assert.deepEqual(h.calls.step, [direction]); assert.equal(h.calls.toggle, 0);
  }
});
test('real queue edges, missing source, deleted or replaced neighbor never skip', () => {
  for (const value of [[], 'single', 'missing', 'removed', 'replaced']) {
    const h = harness();
    if (value === 'single') h.setQueue([h.item]);
    if (value === 'missing') h.setQueue([h.queue[0], h.queue[2]]);
    if (Array.isArray(value)) h.setQueue(value);
    const g = pan(h.render()); g.begin();
    if (value === 'removed') h.setQueue([h.queue[0], h.item]);
    if (value === 'replaced') h.setQueue([h.queue[0], h.item, { ...h.queue[2], uri: '/changed' }]);
    finish(g); assert.equal(h.calls.step.length, 0);
  }
  for (const direction of [-1, 1]) { const h = harness(); h.setQueue(direction === 1 ? [h.queue[0], h.item] : [h.item, h.queue[2]]); const g = pan(h.render()); g.begin(); finish(g, direction * 40); assert.equal(h.calls.step.length, 0); }
});
test('tap, short/vertical/diagonal/invalid/multitouch/cancelled gestures cannot skip', () => {
  for (const [x, y, success] of [[0, 0, true], [15, 0, true], [40, 12, true], [20, 20, true], [NaN, 0, true], [40, NaN, true], [40, 0, false]]) {
    const h = harness(), g = pan(h.render()); g.begin(); finish(g, x, y, success); assert.equal(h.calls.step.length, 0);
  }
  const h = harness(), g = pan(h.render()); g.begin(); g.update({ translationX: 30, translationY: 0, numberOfPointers: 2 }); finish(g); assert.equal(h.calls.step.length, 0);
  g.begin(); g.update({ translationX: 30, translationY: 20, numberOfPointers: 1 }); finish(g); assert.equal(h.calls.step.length, 0);
  g.begin(); g.final(); finish(g); assert.equal(h.calls.step.length, 0);
});
test('hold/long movement is never short-swipe navigation', () => {
  let time = 0; const h = harness(), source = { owner: 'alice:1', item: h.item, queue: h.queue }, calls = [];
  const controller = new IslandSwipe(() => source, () => true, () => () => true, d => calls.push(d), () => time);
  for (const end of [451, -1]) { time = 0; controller.begin(); time = end; controller.end(36, 0, true); }
  assert.equal(calls.length, 0); time = 0; controller.begin(); time = 300; controller.end(36, 0, true); assert.deepEqual(calls, [1]);
});
test('all InteractionRegistry locks invalidate pending swipes even after immediate release', () => {
  for (const reason of ['menu', 'modal', 'recording', 'seek']) {
    const h = harness(), g = pan(h.render()); g.begin(); const release = h.locks.acquire(reason); release(); finish(g); assert.equal(h.calls.step.length, 0);
    const current = pan(h.render()); current.begin(); finish(current); assert.deepEqual(h.calls.step, [1]);
  }
});
test('account/source/URI replacement and A-B-A cancel; ACK metadata alone preserves a gesture', () => {
  for (const change of ['account', 'source', 'uri', 'return']) {
    const h = harness(), g = pan(h.render()); g.begin();
    if (change === 'account') h.switchAccount();
    else if (change === 'uri') h.publish({ ...h.item, uri: '/replacement' });
    else { h.sourceChange(); if (change === 'return') h.publish(h.item); }
    finish(g); assert.equal(h.calls.step.length, 0);
  }
  const h = harness(), g = pan(h.render()); g.begin(); h.publish({ ...h.item, messageId: 'ack-id', duration: 50 }); finish(g); assert.deepEqual(h.calls.step, [1]);
});
test('playback ticks keep recognizer instance; source chat/hidden overlay cannot commit old callbacks', () => {
  const h = harness(), first = pan(h.render()); first.begin();
  const next = pan(h.render({ state: { playing: true, time: 9, duration: 30 } })); assert.equal(next, first); finish(first); assert.deepEqual(h.calls.step, [1]);
  next.begin(); h.render({ sourceChat: true }); finish(next); assert.deepEqual(h.calls.step, [1]);
});
test('SeekTrack and every button are outside the detector; interactions do not navigate', () => {
  const h = harness(), tree = expand(h), detector = tree.find(n => n.type === 'Detector');
  const walk = n => Array.isArray(n) ? n.flatMap(walk) : n?.props ? [n, ...walk(n.props.children)] : [];
  assert(!walk(detector).some(n => n.type === 'Button' || n.type === 'Seek'));
  tree.find(n => n.type === 'Seek').props.onSeek(.7); button(tree, 'functional.pause').props.onPress(); assert.equal(h.calls.seek, 1); assert.equal(h.calls.toggle, 1); assert.equal(h.calls.step.length, 0);
  const compact = harness(), compactTree = compact.render(); assert(!walk(compactTree.find(n => n.type === 'Detector')).some(n => n.type === 'Button'));
});
test('voice/circle gestures disabled even if queue data incorrectly contains neighbors', () => {
  for (const kind of ['voice', 'circle']) {
    const h = harness(), tree = h.render({ item: { ...h.item, kind } });
    if (kind === 'circle') assert.equal(tree.length, 0); else {
      const gestures = tree.find(n => n.type === 'Detector').props.gesture, tap = findGesture(gestures,'tap');
      assert.equal(findGesture(gestures,'pan'),undefined);
      assert.equal(tap.kind, 'tap'); tap.begin(); tap.end({}, true); assert.equal(h.mode(), 'expanded'); assert.equal(h.calls.step.length, 0);
    }
  }
});
test('unmount and same-account session replacement invalidate old native callbacks', () => {
  for (const change of ['unmount', 'revision']) {
    const h = harness(), g = pan(h.render()); g.begin();
    if (change === 'unmount') h.unmount(); else h.revise();
    finish(g); assert.equal(h.calls.step.length, 0);
  }
});
test('native/web absolute displacement is stable when platform translation resets on activation', () => {
  const h = harness(), g = pan(h.render()); g.begin({ absoluteX: 100, absoluteY: 200 });
  const event = { absoluteX: 140, absoluteY: 200, translationX: 26, translationY: 0, numberOfPointers: 1 };
  g.update(event); g.end(event, true); assert.deepEqual(h.calls.step, [1]);
});
