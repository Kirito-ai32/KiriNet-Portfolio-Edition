const { load, localization } = require('./test-localization-support');
const appearance = load('services/appearance.ts');
const reply = load('services/replyGesture.ts');
const horizontal = load('services/horizontalGesture.ts', { './replyGesture': reply });
const policy = load('services/gesturePolicy.ts');
const theme = load('constants/theme.ts');

function gestureHarness(kind = 'reply', overrides = {}) {
  let cursor = 0, effects = [], handlers, api, focusedCleanup, backgroundCallback;
  let state = { user: { id: 'alice' }, sessionRevision: 1 };
  let saved = appearance.defaultAppearance, reduced = true, deferred = false;
  const slots = [], calls = { reply: 0, haptics: 0, springs: 0, controls: [] };
  const locks = new policy.InteractionRegistry();
  const effect = (callback, deps) => {
    const index = cursor++, previous = slots[index];
    if (previous && deps && deps.length === previous.deps?.length && deps.every((value, i) => Object.is(value, previous.deps[i]))) return;
    effects.push(() => { previous?.cleanup?.(); slots[index] = { deps, cleanup: callback() }; });
  };
  const react = {
    useRef(value) { const index = cursor++; return slots[index] ||= { current: value }; },
    useState(value) { const index = cursor++; if (!(index in slots)) slots[index] = typeof value === 'function' ? value() : value; return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }]; },
    useLayoutEffect: effect, useEffect: effect,
    useCallback(callback, deps) { const index = cursor++, previous = slots[index]; if (!previous || !deps.every((value, i) => value === previous.deps[i])) slots[index] = { deps, callback }; return slots[index].callback; },
  };
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    stopAnimation() { const pending = this.pending; this.pending = null; pending?.({ finished: false }); }
    interpolate(config) { return { value: this, ...config }; }
  }
  const Animated = { Value, View: 'AnimatedView', spring(value, options) { return { start(callback) {
    calls.springs++; value.setValue(options.toValue);
    if (deferred) value.pending = callback; else callback?.({ finished: true });
  } }; } };
  const appState = { currentState: 'active', addEventListener(_event, callback) { backgroundCallback = callback; return { remove() {} }; } };
  const useUserStore = Object.assign(selector => selector(state), { getState: () => state });
  const useAppearanceStore = Object.assign(selector => selector({ appearance: saved, ready: true }), { getState: () => ({ appearance: saved, ready: true }) });
  const hook = load('hooks/useHorizontalGesture.ts', {
    react, 'expo-router': { useFocusEffect(callback) { effect(() => { focusedCleanup = callback(); return focusedCleanup; }, [callback]); } },
    'react-native': { Animated, AppState: appState, Dimensions: { get: () => ({ width: 390 }) }, PanResponder: { create(value) { handlers = value; return { panHandlers: value }; } } },
    'expo-haptics': { selectionAsync: async () => { calls.haptics++; } },
    '../constants/motion': load('constants/motion.ts'), '../services/horizontalGesture': horizontal,
    '../stores/interactionStore': { interactionLocks: locks, useInteractionStore: selector => selector({ epoch: locks.epoch }) },
    '../stores/userStore': { useUserStore }, '../stores/appearanceStore': { useAppearanceStore },
    './useReducedMotion': { useReducedMotion: () => reduced },
  });
  const jsx = (type, props) => ({ type, props });
  const modules = { react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Animated, View: 'View', Text: 'Text', StyleSheet: { create: value => value } }, '@expo/vector-icons': { Ionicons: 'Icon' },
    '../../constants/theme': theme, '../../localization': localization, '../../services/horizontalGesture': horizontal,
    '../../services/gesturePreferences': { useGestureSettings: () => appearance.gestureSettingsFor(saved, state.user?.id) },
    '../../hooks/useHorizontalGesture': { useHorizontalGesture(options) { api = hook.useHorizontalGesture(options); return api; } },
  };
  const component = kind === 'reply' ? load('components/chat/SwipeReply.tsx', modules).SwipeReply : load('components/chat/ChatSwipeRow.tsx', modules).ChatSwipeRow;
  let props = kind === 'reply' ? { enabled: true, testID: 'message-client-key', onReply: () => calls.reply++ } : {
    id: 'conversation', enabled: true, pinned: false, archived: false, official: false, allowed: () => true,
    onControl: changes => calls.controls.push(changes), children: pressAllowed => ({ type: 'Touchable', props: { onPress: () => pressAllowed() } }),
  };
  function render(patch = {}) { props = { ...props, ...patch }; cursor = 0; effects = []; const tree = component(props); effects.forEach(fn => fn()); return tree; }
  const start = (x = 100) => handlers.onStartShouldSetPanResponderCapture({ nativeEvent: { pageX: x } });
  const recognize = (dx, dy = 1, touches = 1) => handlers.onMoveShouldSetPanResponderCapture(null, { dx, dy, numberActiveTouches: touches });
  const move = (dx, touches = 1) => handlers.onPanResponderMove(null, { dx, dy: 1, numberActiveTouches: touches });
  const finish = dx => handlers.onPanResponderRelease(null, { dx, dy: 1, numberActiveTouches: 0 });
  render(overrides);
  return { render, calls, locks, start, recognize, move, finish, grant: () => handlers.onPanResponderGrant(),
    cancel: () => handlers.onPanResponderTerminate(), api: () => api, handlers: () => handlers,
    swipe(direction = 1) { start(); if (recognize(direction * 16)) { handlers.onPanResponderGrant(); move(direction * 55); finish(direction * 55); } },
    reduce(value) { reduced = value; render(); }, defer(value = true) { deferred = value; },
    settle() { const callback = api.shift.pending; api.shift.pending = null; callback?.({ finished: true }); },
    switchAccount(id = 'bob') { state = { user: id ? { id } : null, sessionRevision: state.sessionRevision + 1 }; },
    settings(value) { saved = appearance.normalizeAppearance({ ...saved, accountGestureSettings: { ...saved.accountGestureSettings, [state.user.id]: value } }); },
    blur() { focusedCleanup?.(); }, background() { appState.currentState = 'background'; backgroundCallback('background'); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}
module.exports = { gestureHarness, appearance, horizontal, reply, policy, theme };
