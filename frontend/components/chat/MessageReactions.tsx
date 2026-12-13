import { t, useTranslation } from '../../localization';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../constants/theme';
import { MORE_REACTIONS, QUICK_REACTIONS, ReactionEmoji, ReactionSummary } from '../../services/messageInteractions';

export function MessageReactions({ reactions, disabled, onReact }: { reactions?: ReactionSummary[]; disabled: boolean; onReact: (emoji: ReactionEmoji) => void }) {
  useTranslation();
  if (!reactions?.length) return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxWidth: 160, flexShrink: 1 }} contentContainerStyle={styles.row}>{reactions.map(reaction => (
    <TouchableOpacity key={reaction.emoji} style={styles.target} hitSlop={{ top: 10, bottom: 10 }} disabled={disabled || ![...QUICK_REACTIONS, ...MORE_REACTIONS].includes(reaction.emoji as ReactionEmoji)}
      onPress={() => onReact(reaction.emoji as ReactionEmoji)} accessibilityRole="button" accessibilityLabel={`${reaction.emoji}: ${reaction.count}${reaction.mine ? t('ui.yourReactionTapToRemove') : t('ui.tapToReact')}`}>
      <View style={[styles.chip, reaction.mine && styles.mine]}><Text style={styles.emoji}>{reaction.emoji}</Text><Text style={styles.count}>{reaction.count}</Text></View>
    </TouchableOpacity>
  ))}</ScrollView>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  target: { minWidth: 44, height: 24, justifyContent: 'center', alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 23, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceLight },
  mine: { borderColor: colors.primary, backgroundColor: colors.outgoing },
  emoji: { fontSize: 13 }, count: { color: colors.text, fontSize: 10, fontWeight: '600' },
});
