import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync } from 'expo-audio';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleRecordingSession, RecordingPhase } from '../../services/androidIntegration';
import { mediaPlayback } from '../../services/functionalChat';
import { colors } from '../../constants/theme';
import { t, useTranslation, userError } from '../../localization';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useInteractionBlocker } from '../../hooks/useInteractionBlocker';

export function CircleRecorder({ onClose, onRecorded }: { onClose: () => void; onRecorded: (uri: string) => void }) {
  useTranslation();
  useInteractionBlocker('recording');
  const reduced = useReducedMotion();
  const [camera, requestCamera] = useCameraPermissions(), [mic, requestMic] = useMicrophonePermissions();
  const view = useRef<CameraView>(null), active = useRef(true), starting = useRef(false);
  const setupGeneration = useRef(0), setupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onClose, onRecorded });
  useEffect(() => { callbacks.current = { onClose, onRecorded }; }, [onClose, onRecorded]);
  const session = useRef<CircleRecordingSession | null>(null);
  const [ready, setReady] = useState(false), [phase, setPhase] = useState<RecordingPhase>('idle'), [error, setError] = useState(''), [front, setFront] = useState(true);
  const [generation, setGeneration] = useState(0), [elapsed, setElapsed] = useState(0);
  const insets = useSafeAreaInsets(), viewport = useWindowDimensions();
  const discard = (uri: string) => { if (uri.startsWith('file:')) { try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* Cache cleanup must not turn cancellation into a crash. */ } } };
  const invalidateSetup = useCallback(() => { ++setupGeneration.current; starting.current = false; if (setupTimer.current) clearTimeout(setupTimer.current); }, []);
  const cancel = useCallback(() => { invalidateSetup(); session.current?.dispose(); callbacks.current.onClose(); }, [invalidateSetup]);
  useEffect(() => {
    active.current = true;
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') cancel(); });
    return () => { active.current = false; invalidateSetup(); session.current?.dispose(); sub.remove(); };
  }, [cancel, invalidateSetup]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.min(60, Math.floor((Date.now() - start) / 1000))), 250);
    return () => clearInterval(timer);
  }, [phase]);
  const permissions = async () => {
    try { const cam = await requestCamera(); const microphone = cam.granted ? await requestMic() : null;
      if (active.current && (!cam.granted || !microphone?.granted)) setError(t('functional.cameraPermission'));
    } catch(e) { if (active.current) setError(userError(e)); }
  };
  const reset = () => { ++setupGeneration.current; if (setupTimer.current) clearTimeout(setupTimer.current); session.current?.dispose(); session.current = null; starting.current = false; setPhase('idle'); setReady(false); setElapsed(0); setError(''); setGeneration(value => value + 1); };
  const record = async () => {
    if (!ready || !camera?.granted || !mic?.granted || starting.current || (session.current && session.current.phase !== 'idle')) return;
    const setup = ++setupGeneration.current;
    starting.current = true; setError(''); setPhase('preparing');
    setupTimer.current = setTimeout(() => { if (active.current && setupGeneration.current === setup) { ++setupGeneration.current; starting.current = false; setReady(false); setPhase('error'); setError(t('hotfix.recordingFailed')); } }, 8000);
    try {
      mediaPlayback.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!active.current || setupGeneration.current !== setup) return;
      if (!view.current) throw new Error(t('hotfix.recordingFailed'));
      const owner = new CircleRecordingSession({
        changed: value => { if (active.current) setPhase(value); },
        result: uri => { if (active.current) callbacks.current.onRecorded(uri); else discard(uri); }, discard,
        error: () => { if (active.current) { setReady(false); setError(t('hotfix.recordingFailed')); } },
      });
      session.current = owner; setElapsed(0); owner.start(view.current);
    } catch(e) { if (active.current && setupGeneration.current === setup) { setReady(false); setPhase('error'); setError(userError(e, t('hotfix.recordingFailed'))); } }
    finally { if (setupGeneration.current === setup) { starting.current = false; if (setupTimer.current) clearTimeout(setupTimer.current); } }
  };
  const busy = phase === 'preparing' || phase === 'recording' || phase === 'stopping';
  const size = Math.max(120, Math.min(240, viewport.width - 64, viewport.height - insets.top - insets.bottom - 230));
  return <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={cancel} animationType={reduced ? 'none' : 'slide'}><View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end', paddingHorizontal: 10 }}><View style={{ paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12), marginBottom: 10, borderRadius: 24, borderWidth: 1, borderColor: colors.secondary, backgroundColor: colors.surface, alignItems: 'center', gap: 8 }}>
    <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('functional.cancel')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }} onPress={cancel}><Ionicons name="close-outline" size={24} color={colors.text} /></TouchableOpacity>
      <Text style={{ flex: 1, textAlign: 'center', color: colors.text, fontSize: 14 }}>{t('functional.circle')}</Text>
      <TouchableOpacity disabled={busy || phase === 'error'} accessibilityRole="button" accessibilityLabel={t('functional.changeCamera')} accessibilityHint={busy ? t('pass3.cameraSwitchUnavailable') : undefined} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: busy || phase === 'error' ? 0.5 : 1 }} onPress={() => { reset(); setFront(value => !value); }}><Ionicons name="camera-reverse-outline" size={24} color={colors.secondary} /></TouchableOpacity>
    </View>
    {camera?.granted && mic?.granted && phase !== 'error' ? <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <CameraView key={`${generation}-${front}`} ref={view} style={{ flex: 1 }} mode="video" facing={front ? 'front' : 'back'} videoQuality="480p" mute={false} onCameraReady={() => setReady(true)} onMountError={() => { session.current?.dispose(); setPhase('error'); setReady(false); setError(t('hotfix.recordingFailed')); }} />
    </View> : !camera?.granted || !mic?.granted ? <TouchableOpacity style={{ minHeight: 48 }} onPress={() => { void permissions(); }}><Text style={{ color: colors.secondary }}>{t('functional.cameraPermission')}</Text></TouchableOpacity> : null}
    <Text accessibilityLiveRegion="polite" style={{ color: colors.text, height: 22, fontSize: 13 }}>{phase === 'preparing' ? t('hotfix.preparingRecording') : phase === 'stopping' ? t('hotfix.finishing') : `0:${String(elapsed).padStart(2, '0')} / 1:00`}</Text>
    {error ? <Text style={{ color: colors.error, paddingHorizontal: 20 }}>{error}</Text> : null}
    {phase === 'error' ? <TouchableOpacity accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center' }} onPress={reset}><Text style={{ color: colors.secondary }}>{t('functional.retry')}</Text></TouchableOpacity> : camera?.granted && mic?.granted && <TouchableOpacity accessibilityRole="button" accessibilityLabel={t(busy ? 'functional.finish' : 'functional.record')} disabled={!ready || phase === 'preparing' || phase === 'stopping'} style={{ minWidth: 56, minHeight: 56, borderRadius: 28, borderWidth: 2, borderColor: colors.secondary, backgroundColor: busy ? colors.error : colors.primary, alignItems: 'center', justifyContent: 'center', opacity: !ready || phase === 'preparing' || phase === 'stopping' ? 0.5 : 1 }} onPress={() => busy ? session.current?.stop() : void record()}><Ionicons name={busy ? 'stop' : 'radio-button-on'} size={28} color={colors.text} /></TouchableOpacity>}
    <Text numberOfLines={2} style={{ height: 32, color: colors.textSecondary, fontSize: 11, lineHeight: 15, paddingHorizontal: 20, textAlign: 'center' }}>{busy ? t('pass3.cameraSwitchUnavailable') : t('functional.videoLimits')}</Text>
  </View></View></Modal>;
}
