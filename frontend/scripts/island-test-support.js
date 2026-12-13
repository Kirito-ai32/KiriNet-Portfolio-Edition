const {load,localization}=require('./test-localization-support');
const policy=load('services/gesturePolicy.ts'),core=load('services/islandCore.ts'),theme=load('constants/theme.ts');
const {miniPlayerLayout}=load('services/miniPlayerLayout.ts');
const islandVisual=load('services/islandAppearance.ts',{'../constants/theme':theme});
const appearanceModel=load('services/appearance.ts');
const geometry=load('services/islandGeometry.ts',{'./miniPlayerLayout':{miniPlayerLayout}});
const findGesture=(gesture,kind)=>gesture?.kind===kind && !(kind==='pan' && gesture.holdMs) ? gesture : gesture?.gestures?.map(g=>findGesture(g,kind)).find(Boolean);
const findDrag=gesture=>gesture?.holdMs ? gesture : gesture?.gestures?.map(findDrag).find(Boolean);
function harness() {
  let actor = { user: { id: 'alice' }, sessionRevision: 1 }, ui = { ...core.initialIslandUI }, hooks = [], cursor = 0, full = 0;
  const item = { key: 'client-id', messageId: 'server-id', conversationId: 'chat', kind: 'music', title: 'Real track', uri: '/media', timestamp: '' };
  const queue = ['before', 'client-id', 'after'].map(key => ({ ...item, key, uri: '/' + key })); queue[1] = item;
  let playingItem = item, currentQueue = queue, reduced = true; const calls = { toggle: 0, stop: 0, seek: 0, step: [], save: [], animations: [], notices: [] }; const locks = new policy.InteractionRegistry(), backs = [], listeners = new Set(), effects = [];
  const memo = (fn, deps) => { const i = cursor++, previous = hooks[i]; if (previous && deps?.every((d, j) => d === previous.deps[j])) return previous.value; const value = fn(); hooks[i] = { value, deps }; return value; };
  const effect = (fn, deps) => {
    const i = cursor++, previous = hooks[i];
    if (previous && deps?.every((d, j) => d === previous.deps[j])) return;
    const entry = { deps }; hooks[i] = entry;
    effects.push(() => { previous?.cleanup?.(); entry.cleanup = fn(); });
  };
  const react = { useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps), useRef(value) { const i = cursor++; return hooks[i] ||= { current: value }; }, useEffect: effect, useLayoutEffect: effect };
  const jsx = (type, props) => ({ type, props }); const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];
  const user = select => select(actor); user.getState = () => actor;
  const islandUI = { bind(owner, source) { ui = core.bindIsland(ui, owner, source); }, mode(owner, source, mode) { if (ui.owner === owner && ui.source === source) ui = { ...ui, mode }; } };
  const recognizer = kind => ({ kind, enabled(value) { this.isEnabled = value; return this; }, runOnJS() { return this; }, maxPointers(value) { this.pointers = value; return this; }, activeOffsetX(value) { this.x = value; return this; }, failOffsetY(value) { this.y = value; return this; }, maxDistance(value) { this.distance = value; return this; }, maxDuration(value) { this.duration = value; return this; }, activateAfterLongPress(value) { this.holdMs = value; return this; }, onBegin(fn) { this.begin = fn; return this; }, onStart(fn) { this.start = fn; return this; }, onUpdate(fn) { this.update = fn; return this; }, onEnd(fn) { this.end = fn; return this; }, onFinalize(fn) { this.final = fn; return this; } });
  const Gesture = { Tap: () => recognizer('tap'), Pan: () => recognizer('pan'), Exclusive: (...gestures) => ({ kind: 'exclusive', gestures }), Race: (...gestures) => ({ kind: 'race', gestures }) };
  const playback = { getState: () => ({ item: playingItem, queue: currentQueue }), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
  const service = { toggle() { calls.toggle++; }, stop() { calls.stop++; }, seek() { calls.seek++; }, step(direction) { calls.step.push(direction); } };
  const swipeCore = load('services/islandSwipe.ts', { './gesturePolicy': policy });
  const hook = load('hooks/useIslandSwipe.ts', { react, 'react-native-gesture-handler': { Gesture }, '../services/islandSwipe': swipeCore, '../services/playbackSessionState': { usePlaybackSession: playback }, '../services/mediaSession': { mediaSession: service }, '../stores/userStore': { useUserStore: user }, '../stores/interactionStore': { interactionLocks: locks } });
  let failSave = false;
  const appearance = { appearance: appearanceModel.defaultAppearance, update: async (change, allowed) => { if (!allowed()) throw Error('stale'); if (failSave) throw Error('disk full'); appearance.appearance=appearanceModel.normalizeAppearance(change(appearance.appearance)); calls.save.push(appearance.appearance); } };
  const appearanceStore = select => select(appearance); appearanceStore.getState=()=>appearance;
  const preferences = load('services/islandPositionPreferences.ts', { '../stores/appearanceStore': { useAppearanceStore: appearanceStore }, '../stores/userStore': { useUserStore: user }, './appearance': appearanceModel });
  const mutable=v=>({value:v,get(){return this.value;},set(value){this.value=value;}});
  const animated = { View:'Animated', makeMutable:mutable, useSharedValue:v=>react.useRef(mutable(v)).current, useAnimatedStyle:fn=>({get transform(){return fn().transform;}}), withTiming:(v,config)=>{calls.animations.push({value:v,...config});return v;}, cancelAnimation(){} };
  const dragHook = load('hooks/useIslandDrag.ts', { react, 'react-native-gesture-handler': { Gesture }, 'react-native-reanimated': animated, 'react-native-worklets': { scheduleOnRN: (fn,...args)=>fn(...args) }, '../services/islandGeometry':geometry, '../services/gesturePolicy':policy, '../services/islandPositionPreferences':preferences, '../services/islandSwipe':swipeCore, '../services/playbackSessionState':{usePlaybackSession:playback}, '../stores/noticeStore':{showNotice:notice=>calls.notices.push(notice)}, '../constants/motion':load('constants/motion.ts') });
  const Component = load('components/media/KiriIslandHost.tsx', {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': { Text: 'Text', View: 'View', BackHandler: { addEventListener(_name, fn) { backs.push(fn); return { remove() {} }; } } },
    'react-native-gesture-handler': { Gesture, GestureDetector: 'Detector' }, 'react-native-reanimated': animated,
    '../../services/playbackSessionState': { usePlaybackSession: playback }, '../../services/mediaSession': { mediaSession: service }, '../../hooks/useIslandSwipe': hook, '../../services/islandSwipe': swipeCore,
    '../../hooks/useIslandDrag':dragHook, '../../services/islandGeometry':geometry, '../../services/appearance':appearanceModel, '../../stores/appearanceStore':{useAppearanceStore:appearanceStore},
    '../../services/miniPlayerLayout': { miniPlayerLayout }, '../../services/islandCore': core, '../../services/islandAppearance': islandVisual, '../../stores/islandStore': { useIslandUI: () => ui, islandUI }, '../../stores/userStore': { useUserStore: user },
    '../../stores/interactionStore': { interactionLocks: locks, useInteractionStore: select => select({ reasons: locks.reasons(), epoch: locks.epoch }) }, '../../hooks/useReducedMotion': { useReducedMotion: () => reduced },
    '../../constants/theme': theme, '../../constants/motion': load('constants/motion.ts'), '../../services/mediaPresentation': load('services/mediaPresentation.ts'), '../../localization': localization,
    './MediaPlayerChrome': { MediaArtwork: 'Artwork', MediaButton: 'Button', MediaPlayerSurface: 'Surface', MiniWaveform: 'Waveform' }, '../chat/SeekTrack': { SeekTrack: 'Seek' },
  }).KiriIslandHost;
  const props = { item, state: { playing: true, time: 8, duration: 30, speed: 1, buffering: false, error: false }, appearance: theme.mediaAppearance, sourceChat: false, viewport: { width: 320, height: 700 }, insets: { top: 24, bottom: 24, left: 0, right: 0 }, inTabs: true, onFull: () => { full++; } };
  const publish = next => { const previous = playback.getState(); playingItem = next; listeners.forEach(fn => fn(playback.getState(), previous)); };
  return { render(patch) { cursor = 0; const result = nodes(Component({ ...props, ...patch })); while (effects.length) effects.shift()(); return result; }, calls, locks, backs, mode: () => ui.mode, full: () => full, item, queue,
    switchAccount() { actor = { user: { id: 'bob' }, sessionRevision: 2 }; }, revise() { actor = { ...actor, sessionRevision: actor.sessionRevision + 1 }; }, unmount() { hooks.forEach(h => h.cleanup?.()); }, sourceChange() { publish({ ...item, key: 'different' }); }, publish, setQueue(value) { currentQueue = value; }, reduced(value){reduced=value;}, failSave(value){failSave=value;}, appearance, setPosition(owner,position){appearance.appearance=appearanceModel.normalizeAppearance({...appearance.appearance,accountIslandPositions:{...appearance.appearance.accountIslandPositions,[owner]:position}});} };
}
const button = (tree, key) => tree.find(n => n.type === 'Button' && n.props.label === localization.t(key));
function expand(h) { const tree = h.render(), detector = tree.find(n => n.type === 'Detector'); if (detector) { const tap = findGesture(detector.props.gesture,'tap'); if(tap){tap.begin(); tap.end({}, true);} } return h.render(); }

module.exports={harness,button,expand,findGesture,findDrag};
