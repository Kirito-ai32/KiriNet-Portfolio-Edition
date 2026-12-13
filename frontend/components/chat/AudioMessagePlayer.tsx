import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { audioSession, idleAudio, useAudioSession } from '../../services/audioSession';
import { mediaName, mediaTime, nextPlaybackSpeed } from '../../services/mediaPresentation';
import { useMediaSettingsStore } from '../../stores/mediaSettingsStore';
import { colors } from '../../constants/theme';
import { t, useTranslation } from '../../localization';
import { SeekTrack } from './SeekTrack';
import { PlaybackItem } from '../../services/playbackSessionCore';

export function AudioMessagePlayer({ messageKey, uri, durationMs, attachment, music, disabled, onLongPress, source }: { messageKey: string; uri?: string; durationMs?: number; attachment?: Record<string, any>; music?: boolean; disabled?: boolean; onLongPress?: () => void; source?: PlaybackItem }) {
  useTranslation();
  const playback = useAudioSession(state => state.key === messageKey ? state.state : idleAudio);
  const active = useAudioSession(state => state.key === messageKey);
  const defaultSpeed = useMediaSettingsStore(state => state.value.voiceSpeed);
  const [speed, setSpeed] = useState(() => audioSession.preferredSpeed(messageKey, defaultSpeed));
  const total = playback.duration || (durationMs || attachment?.duration_ms || 0) / 1000;
  const title = music ? attachment?.title || mediaName(attachment, t('functional.music')) : t('ui.voiceMessage');
  const toggle = () => { if (uri) void audioSession.toggle({ key: messageKey, uri, title, artist: attachment?.artist, duration: total, source }); };
  const changeSpeed = () => { const value = nextPlaybackSpeed(active ? playback.speed : speed); setSpeed(value); audioSession.speed(messageKey, value); };
  const play = <TouchableOpacity disabled={disabled || !uri} onPress={toggle} onLongPress={onLongPress} style={styles.playTarget} accessibilityRole="button" accessibilityLabel={t(playback.error ? 'functional.retry' : playback.playing ? 'functional.pause' : 'functional.play')}><View style={styles.play}>
    {playback.buffering ? <ActivityIndicator color={colors.text} size="small" /> : <Ionicons name={playback.error ? 'refresh' : playback.playing ? 'pause' : 'play'} color={colors.text} size={19} />}
  </View></TouchableOpacity>;
  return <View testID={`audio-${messageKey}`} style={music ? styles.music : styles.voice}>
    {music && <View style={styles.heading}><View style={styles.art}><Ionicons name="musical-notes" size={28} color={colors.secondary} /></View><View style={{ flex: 1, minWidth: 0 }}><Text style={styles.title} numberOfLines={2}>{title}</Text><Text style={styles.artist} numberOfLines={1}>{attachment?.artist || mediaName(attachment, t('functional.music'))}</Text></View></View>}
    <View style={styles.controls}>{!music && play}<View style={{ flex: 1, minWidth: 0, paddingBottom: music ? 0 : 8 }}><SeekTrack label={t('media.seek')} progress={total ? playback.time / total : 0} onSeek={fraction => { void audioSession.seek(messageKey, fraction); }} disabled={disabled || !active} waveform={!music ? attachment?.waveform : undefined} />
      <View style={[styles.times, !music && { position: 'absolute', bottom: 0, left: 0, right: 0 }]}><Text style={styles.small}>{mediaTime(playback.time)} / {total > 0 ? mediaTime(total) : '--:--'}</Text><Text style={styles.small}>{playback.error ? t('media.failed') : playback.buffering ? t('media.buffering') : ''}</Text></View></View>
      {!music && <TouchableOpacity disabled={disabled} accessibilityRole="button" accessibilityLabel={t('media.speed')} onPress={changeSpeed} style={styles.speed}><Text style={styles.speedText}>{t('media.rate', { value: active ? playback.speed : speed })}</Text></TouchableOpacity>}
    </View>
    {music && <View style={styles.musicControls}><View style={{ width: 44 }} />{play}<TouchableOpacity disabled={disabled} accessibilityRole="button" accessibilityLabel={t('media.speed')} onPress={changeSpeed} style={styles.speed}><Text style={styles.speedText}>{t('media.rate', { value: active ? playback.speed : speed })}</Text></TouchableOpacity></View>}
  </View>;
}
const styles = StyleSheet.create({ voice: { width: '100%', minHeight: 48 }, music: { width: '100%', minHeight: 168 }, heading: { flexDirection: 'row', gap: 10, alignItems: 'center' }, art: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontWeight: '600', fontSize: 14, lineHeight: 18 }, artist: { color: colors.textSecondary, fontSize: 11, marginTop: 4 }, controls: { flexDirection: 'row', alignItems: 'center', gap: 4 }, playTarget: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }, play: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryDeep, alignItems: 'center', justifyContent: 'center' }, times: { height: 16, flexDirection: 'row', justifyContent: 'space-between' }, small: { color: colors.textSecondary, fontSize: 10, fontVariant: ['tabular-nums'] }, speed: { minWidth: 44, height: 48, alignItems: 'center', justifyContent: 'center' }, speedText: { color: colors.text, fontSize: 11, backgroundColor: colors.glass, borderRadius: 12, padding: 5 }, musicControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 } });
