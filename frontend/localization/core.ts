import ru from './ru.json';
import en from './en.json';
import { denialFromError } from '../services/messagingRestriction';

export type Language = 'ru' | 'en';
export type TranslationKey = keyof typeof ru;
const english: Record<TranslationKey, string> = en;
export const catalogs = { ru, en: english };
const sourceKeys = new Map<string, TranslationKey>();
for (const locale of ['ru', 'en'] as const) {
  for (const [key, value] of Object.entries(catalogs[locale])) sourceKeys.set(value, key as TranslationKey);
}

export function systemLanguage(code?: string | null): Language {
  return code?.split(/[-_]/)[0].toLowerCase() === 'ru' ? 'ru' : 'en';
}

export function translate(locale: Language, key: TranslationKey, params?: Record<string, string | number>) {
  return catalogs[locale][key].replace(/\{(\w+)\}/g, (match, name) => params?.[name] == null ? match : String(params[name]));
}

// Only application-owned notices use this bridge. Never apply it to user messages/profile data.
export function noticeText(locale: Language, value: string) {
  const key = sourceKeys.get(value);
  return key ? translate(locale, key) : value;
}

const serverErrors: Record<string, TranslationKey> = {
  'Folders changed; refresh and retry': 'folders.conflict',
  'Folder operation already used': 'folders.conflict',
  'Official channel requires an administrator': 'updates.adminRequired',
  'Official channel is read-only': 'updates.readOnly',
  'Official channel is not enabled': 'updates.disabled',
  'Official channel cannot be removed': 'updates.readOnly',
  'Outbox full': 'pass3.outboxFull', 'Outbox session changed': 'ui.yourSessionExpiredSignInAgain',
  'Media processing timed out; retry': 'pass3.processingTimeout', 'Media processing busy; retry': 'pass3.processingBusy',
  'Invalid credentials': 'ui.invalidCredentials', 'Неверные учетные данные': 'ui.invalidCredentials',
  'Неверный пароль': 'ui.incorrectPasswordOrUsername', 'Invalid password': 'ui.incorrectPasswordOrUsername',
  'Nickname is already taken': 'ui.thisNicknameIsAlreadyTaken',
  'Никнейм уже занят': 'ui.thisNicknameIsAlreadyTaken', 'Этот никнейм уже занят': 'ui.thisNicknameIsAlreadyTaken',
  'Этот email уже зарегистрирован': 'ui.emailAlreadyRegistered', 'Укажите пароль': 'ui.enterPassword',
  'Недействительный refresh токен': 'ui.yourSessionExpiredSignInAgain',
  'SMS код не найден. Запросите новый': 'ui.requestNewSms', 'SMS код истек. Запросите новый': 'ui.requestNewSms',
  'Неверный SMS код': 'ui.invalidSms', 'Пользователь не найден': 'ui.userNotFound', 'Неверный метод авторизации': 'ui.invalidAuthMethod',
  'Nickname is too short': 'ui.nicknameMustContainAtLeast2Characters',
  'User not found': 'ui.userNotFound', 'Conversation not found': 'ui.chatUnavailable',
  'Message not found': 'ui.messageDeletedOrUnavailable',
  'Conversation deleted for everyone': 'ui.thisChatWasDeletedForEveryoneStartANewChatThroughSearch',
  'Invalid token': 'ui.yourSessionExpiredSignInAgain',
  'Недействительный токен или сессия истекла': 'ui.yourSessionExpiredSignInAgain',
  'Upload the voice file before sending': 'ui.audioFileNotFound',
};

export function errorText(locale: Language, error: unknown, fallback: string = translate(locale, 'ui.couldNotCompleteTheAction')) {
  if ((error as { name?: string })?.name === 'AccountAccessError') {
    const phase = (error as { phase?: string }).phase;
    return translate(locale, phase === 'blocked' ? 'access.blocked' : phase === 'authentication' ? 'access.authentication' : 'access.unknown');
  }
  const denial = denialFromError(error);
  if (denial) return translate(locale, 'restrictions.denied', { until: new Date(denial.expires_at).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-GB') });
  if ((error as { code?: string })?.code === 'MESSAGING_WRITE_UNCONFIRMED') return translate(locale, 'restrictions.unconfirmed');
  const details = error as { message?: string; status?: number } | null;
  const raw = details?.message || (typeof error === 'string' ? error : '');
  const key = serverErrors[raw] || sourceKeys.get(raw);
  if (key) return translate(locale, key);
  if (/network|failed to fetch|fetch failed|connection|offline/i.test(raw)) return translate(locale, 'ui.networkErrorCheckYourConnectionAndRetry');
  const statusKey: Partial<Record<number, TranslationKey>> = {
    401: 'ui.yourSessionExpiredSignInAgain', 403: 'ui.youDoNotHavePermissionForThisAction',
    409: 'ui.dataChangedRefreshAndTryAgain', 410: 'ui.thisChatWasDeletedForEveryoneStartANewChatThroughSearch',
    413: 'ui.fileTooLarge', 422: 'ui.checkTheEnteredDetails', 429: 'ui.serverBusyTryAgainLater',
  };
  const status = details?.status || 0;
  if (statusKey[status]) return translate(locale, statusKey[status]!);
  if (status >= 500) return translate(locale, 'ui.serviceTemporarilyUnavailableTryAgainLater');
  return noticeText(locale, fallback);
}

export function messagePreview(locale: Language, message?: { message_type?: string; content?: string } | null, fallback = '') {
  if (!message) return fallback;
  if (message.message_type === 'voice') return translate(locale, 'ui.voiceMessage');
  if (message.message_type === 'sticker') return translate(locale, 'stickers.title');
  if (message.message_type === 'image') return translate(locale, 'ui.photovalue', { p0: message.content ? ': ' + message.content : '' });
  const mediaKeys: Record<string, TranslationKey> = { video: 'functional.video', video_circle: 'functional.circle', file: 'functional.file', music: 'functional.music', contact: 'functional.contact', location: 'functional.location', poll: 'functional.poll' };
  if (message.message_type && mediaKeys[message.message_type]) return translate(locale, mediaKeys[message.message_type]) + (message.content ? ': ' + message.content : '');
  return message.content || '';
}
