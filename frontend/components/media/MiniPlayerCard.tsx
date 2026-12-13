import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { mediaAppearance, MediaAppearance } from '../../constants/theme';
import { PlaybackItem } from '../../services/playbackSessionCore';
import { PlaybackState } from '../../services/audioSession';
import { playbackProgress } from '../../services/mediaPresentation';
import { MediaArtwork, MediaButton, MediaPlayerSurface, MediaStatus, MiniWaveform, mediaPlayerStyles } from './MediaPlayerChrome';
import { t } from '../../localization';

export function MiniPlayerCard({ item, state, onSource, onExpand, onToggle, onStop, preview, appearance = mediaAppearance }: {
  item: PlaybackItem; state: PlaybackState; onSource(): void; onExpand(): void; onToggle(): void; onStop(): void; preview?: boolean; appearance?: MediaAppearance;
}) {
  const styles = mediaPlayerStyles(appearance), progress = playbackProgress(state.time, state.duration);
  return <MediaPlayerSurface appearance={appearance} style={styles.mini}>
    <TouchableOpacity disabled={preview} accessibilityRole="button" accessibilityState={{ disabled: Boolean(preview) }} accessibilityLabel={t('pass5.sourceMessage')} onPress={onSource} style={{ width: appearance.control, minHeight: appearance.control, alignItems: 'center', justifyContent: 'center' }}>
      <MediaArtwork item={item} size={appearance.miniArtwork} appearance={appearance} />
    </TouchableOpacity>
    <TouchableOpacity disabled={preview} accessibilityRole="button" accessibilityState={{ disabled: Boolean(preview) }} accessibilityLabel={t('pass5.expandPlayer')} onPress={onExpand} style={{ flex: 1, minWidth: 0, minHeight: appearance.control, justifyContent: 'center' }}>
      {item.kind === 'voice' && Boolean(item.waveform?.length) && !state.error && !state.buffering ? <MiniWaveform values={item.waveform!} progress={progress} appearance={appearance} /> : <Text numberOfLines={1} style={styles.title}>{item.title}</Text>}
      {item.kind === 'music' && item.artist && !state.error && !state.buffering ? <Text numberOfLines={1} style={styles.detail}>{item.artist}</Text> : <MediaStatus state={state} appearance={appearance} />}
    </TouchableOpacity>
    <MediaButton disabled={preview} icon={state.error ? 'refresh' : state.playing ? 'pause' : 'play'} label={t(state.error ? 'functional.retry' : state.playing ? 'functional.pause' : 'functional.play')} onPress={onToggle} appearance={appearance} />
    <MediaButton disabled={preview} icon="close" label={t('pass5.stopPlayer')} onPress={onStop} appearance={appearance} />
    <View pointerEvents="none" style={{ position: 'absolute', left: appearance.inset, right: appearance.inset, bottom: 0, height: appearance.railHeight, backgroundColor: appearance.border }}>
      <View style={{ width: `${progress * 100}%`, height: appearance.railHeight, backgroundColor: appearance.primary }} />
    </View>
  </MediaPlayerSurface>;
}
