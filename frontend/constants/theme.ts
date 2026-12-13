export const colors = {
  background: '#08080e',
  surface: '#14131f',
  surfaceLight: '#211e30',
  primary: '#a76af5',
  secondary: '#cbb9e9',
  accent: '#9170c5',
  text: '#f6f2ff',
  textSecondary: '#a19ab3',
  border: '#302a40',
  success: '#81c5b2',
  warning: '#e1b97c',
  error: '#f0798e',
  online: '#81c5b2',
  offline: '#6a6279',
  glass: 'rgba(19, 17, 29, 0.86)',
  glassHighlight: 'rgba(255, 255, 255, 0.07)',
  scrim: 'rgba(4, 3, 10, 0.78)',
  incoming: 'rgba(27, 24, 39, 0.96)',
  outgoing: '#58318b',
  outgoingBorder: '#784bad',
  primaryDeep: '#7131ba',
};

// Shared presentation contract; lifecycle/policy never depends on these tokens.
export const accountAccessAppearance = {
  text: colors.text, secondary: colors.textSecondary, accent: colors.secondary, scrim: colors.scrim,
  width: 340, padding: 20, gap: 14, icon: 30, title: 20, body: 14, lineHeight: 21,
};
export type AccountAccessAppearance = typeof accountAccessAppearance;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const borderRadius = {
  sm: 10,
  md: 16,
  lg: 18,
  xl: 24,
};

export const fonts = {
  regular: 'System',
  bold: 'System',
  sizes: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 24,
    xxl: 32,
  },
};

// Chat presentation only. Gesture thresholds and message state are intentionally separate.
export const chatAppearance = {
  bubble: { horizontal: 12, vertical: spacing.sm, radius: 17, tailRadius: 6, gap: spacing.xs, maxWidth: '86%' as `${number}%`,
    incoming: colors.incoming, outgoing: colors.outgoing, border: colors.border, outgoingBorder: colors.outgoingBorder },
  sender: { fontFamily: fonts.regular, fontSize: fonts.sizes.xs, lineHeight: 16, color: colors.secondary, gap: spacing.xs },
  pinned: { height: 36, horizontal: 12, gap: spacing.sm, fontSize: fonts.sizes.xs, color: colors.secondary, surface: colors.glass },
  latest: { size: 44, inset: 12, radius: 22, iconSize: 22, surface: colors.surfaceLight, color: colors.secondary, border: colors.accent },
  policyNotice: { inset: 12, bottom: spacing.sm, padding: spacing.sm, gap: spacing.sm, radius: borderRadius.md,
    target: 48, textSize: fonts.sizes.sm, lineHeight: 20, surface: colors.surfaceLight, text: colors.text, accent: colors.secondary, border: colors.border },
};
export type ChatAppearance = typeof chatAppearance;
export const gestureAppearance = {
  icon: 22, accent: colors.secondary, surface: colors.glass, radius: borderRadius.sm,
  actionWidth: 80, inset: 14, gap: spacing.xs, label: 10, replyTop: 12,
};

// Same theme, independent presentation contract. Playback/lifecycle policy is not a preset.
export const mediaAppearance = {
  primary: colors.primary, secondary: colors.secondary, text: colors.text, muted: colors.textSecondary,
  background: colors.background, glass: colors.glass, border: colors.border, error: colors.error,
  radius: borderRadius.sm, control: 44, icon: 22, inset: spacing.sm, gap: spacing.xs,
  footer: 44, timeSize: 10, noticeSize: 11, overlayOpacity: 0.9,
  railHeight: 3, thumb: 9, ringWidth: 3, ringSegments: 96, circleSize: 184,
  miniHeight: 56, miniRadius: borderRadius.md, miniArtwork: 38, miniMargin: 12, miniWaveformHeight: 12, expandedMaxWidth: 540,
  playerTitleSize: fonts.sizes.sm, playerDetailSize: fonts.sizes.xs,
  expandedArtwork: 280, floatingCircle: 88, queueRow: 56, navigationClearance: 72, composerClearance: 88,
};
export type MediaAppearance = typeof mediaAppearance;

// Island geometry is visual; gesture thresholds and playback ownership are separate contracts.
export const islandAppearance = {
  compactWidth: 120, compactHeight: 40, expandedWidth: 248, expandedHeight: 123,
  denseWidth: 112, denseHeight: 36,
  target: mediaAppearance.control, artwork: 24, inset: spacing.xs, gap: spacing.xs,
  radius: borderRadius.xl, title: fonts.sizes.xs, detail: 10, layer: 50, headerHeight: 27, edgeClearance: spacing.lg,
};

// Sticker presentation extends shared tokens; preferences/delivery are not styling.
export const stickerAppearance = {
  message: 176, thumbnail: 72, preview: 188, target: mediaAppearance.control,
  gap: spacing.sm, inset: spacing.md, radius: borderRadius.md, icon: mediaAppearance.icon,
  label: fonts.sizes.xs, accent: colors.secondary, surface: colors.glass, border: colors.border,
  title: fonts.sizes.lg, body: fonts.sizes.sm, scrim: colors.scrim, selected: colors.outgoing,
  maxWidth: mediaAppearance.expandedMaxWidth, sheetRatio: .78,
  bubble: { backgroundColor: 'transparent', borderWidth: 0, padding: 0 },
};

// Publication presentation extends the same bubble/theme contract, not message state.
export const channelAppearance = {
  avatarSize: 40, avatarIcon: 20, avatarRadius: borderRadius.lg,
  gap: spacing.sm, inset: spacing.md, footerHeight: 48, labelSize: fonts.sizes.xs,
  identityColor: colors.secondary, identitySurface: colors.surfaceLight,
  post: { ...chatAppearance, bubble: { ...chatAppearance.bubble, maxWidth: '94%' as `${number}%`,
    incoming: colors.glass, tailRadius: chatAppearance.bubble.radius } },
};
export type ChannelAppearance = typeof channelAppearance;

// Organization chrome shares the theme; folder membership never depends on appearance.
export const folderAppearance = {
  gap: spacing.sm, inset: 14, radius: borderRadius.md, target: 48, chipHeight: 32,
  icon: 20, titleSize: fonts.sizes.sm, detailSize: fonts.sizes.xs,
  primary: colors.primary, text: colors.text, secondary: colors.textSecondary,
  surface: colors.glass, selectedSurface: colors.outgoing, border: colors.border,
};
export type FolderAppearance = typeof folderAppearance;

// Administrative presentation shares the app theme, never permission or session policy.
export const adminAppearance = {
  background: colors.background, surface: colors.glass, border: colors.border, accent: colors.primary, actionSurface: colors.primaryDeep,
  text: colors.text, secondary: colors.textSecondary, success: colors.success, warning: colors.warning, error: colors.error,
  radius: borderRadius.lg, inset: 14, gap: spacing.sm, sectionGap: spacing.md, maxWidth: 620,
  target: 48, icon: 20, emblem: 30, title: fonts.sizes.lg, heading: fonts.sizes.md,
  body: fonts.sizes.sm, detail: fonts.sizes.xs, fontFamily: fonts.regular, enterDuration: 160,
  studio: { thumbnail: 52, previewHeight: 200, editorHeight: 180, contentLineHeight: 21, previewRadius: borderRadius.md,
    contentGap: spacing.sm, maxPreviewLines: 3, galleryColumns: 3, galleryTile: 80, dialogWidth: 420 },
  users: { avatar: 38, profileAvatar: 68, rowHeight: 58, badgeRadius: borderRadius.sm, badgeInset: spacing.xs,
    searchHeight: 48, nameLines: 2, profileGap: spacing.md },
  moderation: { rowHeight: 72, badgeRadius: borderRadius.sm, badgeInset: spacing.xs, filterWidth: 106,
    reasonHeight: 96, reasonMaxHeight: 190, dialogWidth: 420, contentGap: spacing.sm },
  audit: { eventInset: spacing.sm, filterWidth: 120, fieldHeight: 48, badgeRadius: borderRadius.sm,
    badgeInset: spacing.xs, valueGap: spacing.xs, eventRadius: borderRadius.md,
    actionGap: spacing.xs, actionInset: spacing.sm, actionMarkWidth: 2 },
  monitoring: { cardRadius: borderRadius.md, cardInset: spacing.sm },
  configuration: { rowInset: spacing.xs, fieldGap: spacing.sm, badgeInset: spacing.xs,
    badgeRadius: borderRadius.sm, diffInset: spacing.sm, diffRadius: borderRadius.md },
  roles: { reasonHeight: 72, permissionInset: spacing.sm },
  reports: { dialogWidth: 440, reasonHeight: 100, reasonMaxHeight: 200 },
  sanctions: { recordInset: spacing.sm, recordRadius: borderRadius.md, recordGap: spacing.xs, durationGap: spacing.xs,
    reasonHeight: 96, reasonMaxHeight: 190, decisionGap: spacing.sm, durationMinWidth: 80 },
};
export type AdminAppearance = typeof adminAppearance;

// Options resolve to the existing visual contracts, never messaging/gesture state.
export const customizationAppearance = {
  shapes: { default: chatAppearance.bubble.radius, rounded: borderRadius.xl, sharp: borderRadius.sm },
  palettes: { purple: colors.outgoing, violet: '#48316d', plum: '#542b58' },
  compact: { horizontal: 10, vertical: 6 },
  previewHeight: 196, target: 48, gap: spacing.sm, radius: borderRadius.md,
  player: { compactHeight: 48, compactArtwork: 32, compactCircle: 72,
    palettes: { purple: colors.primary, violet: colors.secondary, plum: '#c58ed5' } },
};
