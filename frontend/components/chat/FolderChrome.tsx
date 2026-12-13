import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FolderAppearance, folderAppearance } from '../../constants/theme';
import { ChatFolder } from '../../services/chatFoldersCore';
import { useTranslation } from '../../localization';

export function folderStyles(appearance: FolderAppearance = folderAppearance) {
  return StyleSheet.create({
    rail: { paddingHorizontal: appearance.inset, gap: appearance.gap, alignItems: 'center' },
    target: { minHeight: appearance.target, justifyContent: 'center' },
    chip: { minHeight: appearance.chipHeight, paddingHorizontal: appearance.gap + 4, borderRadius: appearance.radius,
      borderWidth: 1, borderColor: appearance.border, backgroundColor: appearance.surface, justifyContent: 'center', maxWidth: 170 },
    selected: { backgroundColor: appearance.selectedSurface, borderColor: appearance.primary },
    title: { color: appearance.text, fontSize: appearance.titleSize },
    detail: { color: appearance.secondary, fontSize: appearance.detailSize },
    row: { minHeight: appearance.target, flexDirection: 'row', alignItems: 'center', gap: appearance.gap, padding: appearance.gap },
    iconButton: { minWidth: appearance.target - 4, minHeight: appearance.target, alignItems: 'center', justifyContent: 'center' },
  });
}

export function FolderRail({ folders, selected, onSelect, appearance = folderAppearance }: {
  folders: ChatFolder[]; selected: string | null; onSelect: (id: string | null) => void; appearance?: FolderAppearance;
}) {
  const { t } = useTranslation(), styles = folderStyles(appearance);
  const options = [{ id: null, name: t('folders.all') }, ...folders];
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.rail}>
    {options.map(folder => <TouchableOpacity key={folder.id || 'all'} accessibilityRole="tab" accessibilityLabel={folder.name}
      accessibilityState={{ selected: selected === folder.id }} onPress={() => onSelect(folder.id)} style={styles.target}>
      <View style={[styles.chip, selected === folder.id && styles.selected]}><Text numberOfLines={1} style={styles.title}>{folder.name}</Text></View>
    </TouchableOpacity>)}
  </ScrollView>;
}

export function FolderIconButton({ icon, label, onPress, disabled, appearance = folderAppearance }: {
  icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled?: boolean; appearance?: FolderAppearance;
}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[folderStyles(appearance).iconButton, disabled && { opacity: 0.3 }]}>
    <Ionicons name={icon} size={appearance.icon} color={appearance.primary} />
  </TouchableOpacity>;
}
