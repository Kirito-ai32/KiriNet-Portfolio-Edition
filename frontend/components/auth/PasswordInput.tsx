import React, { useRef, useState } from 'react';
import { TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';
import { t, useTranslation } from '../../localization';

export function PasswordInput({ style, onSelectionChange, ...props }: TextInputProps) {
  useTranslation();
  const [visible, setVisible] = useState(false);
  const input = useRef<TextInput>(null), selection = useRef({ start: 0, end: 0 });
  const toggle = () => {
    const current = { ...selection.current };
    setVisible(value => !value);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setNativeProps({ selection: current }); });
  };
  return <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' }}>
    <TextInput {...props} ref={input} autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} style={[style, { flex: 1, minWidth: 0 }]} onSelectionChange={event => { selection.current = event.nativeEvent.selection; onSelectionChange?.(event); }} />
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t(visible ? 'pass3.hidePassword' : 'pass3.showPassword')} onPress={toggle} hitSlop={4} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.secondary} />
    </TouchableOpacity>
  </View>;
}
