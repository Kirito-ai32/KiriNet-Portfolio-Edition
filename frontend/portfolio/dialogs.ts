import { Alert, Platform } from 'react-native';
import { showNotice } from '../stores/noticeStore';
if (Platform.OS === 'web') {
  // React Native Web's Alert is a no-op. Keep the original callbacks/scopes in a
  // real shared glass dialog rather than silently dropping destructive confirms.
  Alert.alert = (title, message, buttons) => showNotice({ title, message,
    actions: (buttons?.length ? buttons : [{ text: 'OK' }]).map(button => ({ text: button.text, style: button.style, onPress: button.onPress })) });
}
