// Local Portfolio transport. No JWT, refresh, remote REST or production identity.
import { t, userError } from '../localization';
import { API_URL } from './backend';
import { mediaUploadTransport } from './nativeMediaUpload';
import { appendUploadFile } from './media';
import { useUserStore } from '../stores/userStore';
import type { ReleaseMetadata } from './officialUpdates';
import { parseMessagingDenial, MessagingRestrictionError, MessagingWriteUnconfirmedError } from './messagingRestriction';
import { setAccountAccessChecker } from './accountAccess';
import { accessDenial, AccountAccessError } from './accountAccessCore';
import { localFetch } from '../portfolio/provider';
type Transport = (url: string, options: RequestInit) => Promise<Response>;
export type TransferControl = { signal?: AbortSignal; administrative?: boolean };
export class ApiTimeoutError extends Error { constructor(public stage: 'upload' | 'request', public elapsedMs: number) { super('Local operation did not complete'); } }
export const getMediaDiagnostics = () => [];
export async function getFreshAccessToken(_force = false) { const value = useUserStore.getState().getAccessToken(); if (!value) throw new Error('Choose a demo account'); return value; }
const fetchWithTimeout = (url: string, options: RequestInit, transport: Transport = localFetch) => transport(url, options);
const apiFetch = fetchWithTimeout;
setAccountAccessChecker(async () => useUserStore.getState().user ? 'allowed' : 'authentication');

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const getAuthHeaders = (token?: string) => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const getUploadHeaders = (token?: string) => {
  const headers: Record<string, string> = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

// Same ordinary transport/refresh boundary; POST retries always retain its UUID/body.
export const reportingFetch = (token: string, body?: object, signal?: AbortSignal) => apiFetch(`${API_URL}/reports${body ? '' : '/options'}`, {
  method: body ? 'POST' : 'GET', headers: getAuthHeaders(token), signal, cache: 'no-store', body: body ? JSON.stringify(body) : undefined,
});
export const warningInboxFetch = (token: string, signal?: AbortSignal) => apiFetch(`${API_URL}/moderation/warnings`, { headers: getAuthHeaders(token), signal, cache: 'no-store' });
export const sanctionInboxFetch = (token: string, signal?: AbortSignal) => apiFetch(`${API_URL}/moderation/sanctions`, { headers: getAuthHeaders(token), signal, cache: 'no-store' });

// Elevated credentials are bound to this exact bearer. An admin 401 is NOT an
// instruction to refresh ordinary auth (it may be a rejected password/grant).
export const administrationFetch = (path: string, token: string, options: {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: object; elevated?: string; signal?: AbortSignal;
} = {}): Promise<Response> => {
  const [route, query] = path.split('?');
  const ordinary = /^\/(capabilities|status|sessions(?:\/[a-f\d-]{36})?)$/.test(route);
  const studio = /^\/updates\/channels(?:\/kirinet-updates\/publications(?:\/[a-f\d-]{36})?)?$/.test(route);
  const users = /^\/users(?:\/[A-Za-z0-9_.-]{1,128})?$/.test(route) && !['/users/.', '/users/..'].includes(route);
  const moderation = /^\/moderation\/cases(?:\/[a-f\d-]{36}(?:\/actions)?)?$/.test(route);
  const auditCenter = /^\/audit\/events(?:\/[a-f\d-]{36})?$/.test(route);
  const securityCenter = /^\/security\/(session|events)$/.test(route);
  const monitoring = /^\/monitoring\/(overview|components)$/.test(route);
  const warnings = /^\/moderation\/cases\/[a-f\d-]{36}\/sanctions(?:\/[a-f\d-]{36}\/revoke)?$/.test(route);
  const configuration = /^\/configuration(?:\/(?:revisions|rollback|operations\/[a-f\d-]{36}))?$/.test(route);
  const roles = /^\/roles(?:\/users\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}(?:\/(?:history|rollback|operations\/[a-f\d-]{36}))?)?$/.test(route);
  const visibility = /^\/visibility\/users\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}(?:\/(?:history|operations\/[a-f\d-]{36}))?$/.test(route);
  if (visibility && ((options.method || 'GET') === 'GET' ? Boolean(options.body) :
    options.method !== 'PATCH' || !options.body || !/^\/visibility\/users\/[^/]+$/.test(route))) throw new Error('Invalid visibility method');
  if (roles && ((options.method || 'GET') === 'GET' ? Boolean(options.body) || route.endsWith('/rollback') :
    options.method !== 'POST' || !options.body || !/^\/roles\/users\/[^/]+(?:\/rollback)?$/.test(route))) throw new Error('Invalid roles method');
  if (configuration && ((options.method || 'GET') === 'GET' ? Boolean(options.body) || route.endsWith('/rollback') :
    route === '/configuration' ? options.method !== 'PATCH' || !options.body : route !== '/configuration/rollback' || options.method !== 'POST' || !options.body)) throw new Error('Invalid configuration method');
  if (!ordinary && !studio && !users && !moderation && !auditCenter && !securityCenter && !monitoring && !warnings && !configuration && !roles && !visibility ||
    warnings && (query !== undefined || (options.method || 'GET') !== 'GET' && options.method !== 'POST' || route.endsWith('/revoke') && options.method !== 'POST' || options.method === 'POST' && !options.body || (!options.method || options.method === 'GET') && options.body) ||
    monitoring && query !== undefined || (auditCenter || securityCenter || monitoring) && (options.method && options.method !== 'GET' || options.body) ||
    path.split('?').length > 2 || users && (options.method && options.method !== 'GET' || options.body) ||
    moderation && (route.endsWith('/actions') ? options.method !== 'POST' || !options.body : options.method && options.method !== 'GET' || options.body)) throw new Error('Invalid administrative path');
  if (query !== undefined) {
    const params = new URLSearchParams(query), keys = [...params.keys()];
    if (roles || visibility) {
      if (!route.endsWith('/history') || keys.length !== 1 || keys[0] !== 'before' ||
        !/^[1-9][0-9]{0,9}$/.test(params.get('before') || '') || Number(params.get('before')) >= 2147483647) throw new Error('Invalid roles query');
    } else if (configuration) {
      if (route !== '/configuration/revisions' || keys.length !== 1 || keys[0] !== 'before' ||
        !/^[1-9][0-9]{0,9}$/.test(params.get('before') || '') || Number(params.get('before')) > 2147483647) throw new Error('Invalid configuration query');
    } else if (auditCenter || securityCenter) {
      if (route !== '/audit/events' || new Set(keys).size !== keys.length || keys.some(key => !['days', 'since', 'until', 'action', 'category', 'outcome', 'actor_id', 'cursor'].includes(key)) ||
        !['1', '7', '30'].includes(params.get('days') || '') || params.has('since') !== params.has('until') ||
        keys.some(key => (params.get(key) || '').length > (key === 'cursor' ? 2048 : 128))) throw new Error('Invalid administrative query');
    } else if (moderation) {
      if (route !== '/moderation/cases' || new Set(keys).size !== keys.length || keys.some(key => !['status', 'object_type', 'cursor'].includes(key)) ||
        !['open', 'in_review', 'resolved', 'dismissed'].includes(params.get('status') || '') ||
        params.has('object_type') && !['user', 'message', 'channel'].includes(params.get('object_type')!) || (params.get('cursor') || '').length > 1024) throw new Error('Invalid administrative query');
    } else if (users) {
      if (route !== '/users' || new Set(keys).size !== keys.length || keys.some(key => !['q', 'by', 'limit', 'cursor'].includes(key)) ||
        !['nickname', 'id'].includes(params.get('by') || '') || (params.get('q') || '').length > 160 ||
        !/^(?:[1-9]|[12]\d|30)$/.test(params.get('limit') || '') || (params.get('cursor') || '').length > 2048) throw new Error('Invalid administrative query');
    } else {
    if (options.method && options.method !== 'GET' || route !== '/updates/channels/kirinet-updates/publications' ||
      new Set(keys).size !== keys.length || keys.some(key => !['limit', 'before_timestamp', 'before_id'].includes(key)) ||
      !/^(?:[1-9]\d?|100)$/.test(params.get('limit') || '') ||
      params.has('before_timestamp') !== params.has('before_id') ||
      params.has('before_id') && (!/^[a-f\d-]{36}$/i.test(params.get('before_id')!) || !Number.isFinite(Date.parse(params.get('before_timestamp')!)))) throw new Error('Invalid administrative query');
    }
  }
  const headers = getAuthHeaders(token);
  // audit_center.compatible explicitly supports this token on audit list/details.
  headers['X-Kiri-Admin-Features'] = 'security-v1,sanctions-v1,messaging-v1' + (warnings || auditCenter ? ',account-sanctions-v1' : '');
  headers['X-Kiri-Admin-Features'] += ',configuration-v1,roles-v1,visibility-v1';
  if (options.elevated) headers['X-Kiri-Admin-Session'] = options.elevated;
  return fetchWithTimeout(`${API_URL}/control-center${path}`, {
    method: options.method || 'GET', headers, signal: options.signal, cache: 'no-store',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
};

const getErrorMessage = async (response: Response, fallback: string) => {
  const text = await response.text();
  if (!text) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(text);
    if (typeof parsed?.detail === 'string') {
      return parsed.detail;
    }
  } catch {
    return text;
  }

  return text;
};

const throwApiError = async (
  response: Response,
  fallback: string
): Promise<never> => {
  if (response.status === 403 || response.status === 503) {
    try {
      const body = await response.clone().json(), denial = parseMessagingDenial(body);
      if (accessDenial(response.status, body)) throw new AccountAccessError('blocked');
      if (response.status === 503 && body?.detail?.code === 'ACCOUNT_POLICY_UNAVAILABLE') throw new AccountAccessError('unknown');
      if (response.status === 403 && denial) throw new MessagingRestrictionError(denial);
      if (response.status === 503 && body?.detail?.code === 'MESSAGING_WRITE_UNCONFIRMED') throw new MessagingWriteUnconfirmedError();
    } catch (error) {
      if (error instanceof AccountAccessError || error instanceof MessagingRestrictionError || error instanceof MessagingWriteUnconfirmedError) throw error;
    }
  }
  throw new ApiError(userError({ message: await getErrorMessage(response, fallback), status: response.status }, fallback), response.status);
};

export const register = async (data: any) => {
  const response = await apiFetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.registrationError'));
  }

  return await response.json();
};

export const login = async (data: any) => {
  const response = await apiFetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.loginError'));
  }

  return await response.json();
};

export const sendSMS = async (phone: string) => {
  const query = new URLSearchParams({ phone: phone.trim() }).toString();
  const response = await apiFetch(`${API_URL}/auth/send-sms?${query}`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotCompleteTheAction'));
  }

  return await response.json();
};

export const refreshToken = async (refreshTokenValue: string) => {
  const response = await apiFetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ refresh_token: refreshTokenValue }),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotRefreshYourSession'));
  }

  return await response.json();
};

export const logout = async (token: string) => {
  const response = await apiFetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    headers: getAuthHeaders(token),
  });

  if (response.status === 401) {
    return { success: true, message: 'Session already expired' };
  }

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotSignOut'));
  }

  return await response.json();
};

export const getProfile = async (token: string) => {
  const response = await apiFetch(`${API_URL}/users/me`, {
    method: 'GET',
    headers: getAuthHeaders(token),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotGetProfile'));
  }

  return await response.json();
};

export const updateProfile = async (
  token: string,
  data: {
    nickname?: string;
    status?: string;
    theme?: string;
    avatar?: string;
  }
) => {
  const response = await apiFetch(`${API_URL}/users/me`, {
    method: 'PUT',
    headers: getAuthHeaders(token),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotSaveProfile'));
  }

  return await response.json();
};

export const uploadAvatar = async (token: string, imageUri: string) => {
  const formData = new FormData();
  await appendUploadFile(formData, imageUri, 'avatar.jpg', 'image/jpeg');

  const response = await apiFetch(`${API_URL}/uploads/avatar`, {
    method: 'POST',
    headers: getUploadHeaders(token),
    body: formData,
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotUploadAvatar'));
  }

  return await response.json();
};

export const getUser = async (token: string, userId: string) => {
  const response = await apiFetch(`${API_URL}/users/${encodeURIComponent(userId)}`, {
    method: 'GET',
    headers: getAuthHeaders(token),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotLoadProfile2'));
  }

  return await response.json();
};

export const getUsers = async (token: string, search?: string) => {
  const query = search?.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : '';

  const response = await apiFetch(`${API_URL}/users${query}`, {
    method: 'GET',
    headers: getAuthHeaders(token),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotLoadUsers'));
  }

  return await response.json();
};

export const searchUsers = async (token: string, search: string) => {
  return await getUsers(token, search);
};

export const getConversations = async (token: string, userId: string) => {
  const response = await apiFetch(
    `${API_URL}/conversations?user_id=${encodeURIComponent(userId)}`,
    {
      method: 'GET',
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotLoadChats'));
  }

  return await response.json();
};

export const markConversationRead = async (
  token: string,
  conversationId: string,
  userId: string
) => {
  const response = await apiFetch(
    `${API_URL}/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: 'POST',
      headers: getAuthHeaders(token),
      body: JSON.stringify({ user_id: userId }),
    }
  );

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotMarkMessagesRead'));
  }

  return await response.json();
};

export const createConversation = async (
  token: string,
  data: {
    type: string;
    participants: string[];
  }
) => {
  const response = await apiFetch(`${API_URL}/conversations`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotCreateChat'));
  }

  return await response.json();
};

export const getMessages = async (token: string, conversationId: string, page?: { limit: number; before?: { timestamp: string; id: string } }) => {
  const query = page ? `?limit=${page.limit}${page.before ? `&before_timestamp=${encodeURIComponent(page.before.timestamp)}&before_id=${encodeURIComponent(page.before.id)}` : ''}` : '';
  const response = await apiFetch(
    `${API_URL}/messages/${encodeURIComponent(conversationId)}${query}`,
    {
      method: 'GET',
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotLoadMessages'));
  }

  return await response.json();
};

export const publicationPins = async (token: string, conversationId: string, data: { ids: string[]; expected_version: number; operation_id: string }) => {
  const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(conversationId)}/publications/pins`, {
    method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data),
  });
  if (!response.ok) await throwApiError(response, t('ui.couldNotCompleteTheAction'));
  return await response.json();
};

export const createMessage = async (
  token: string,
  data: {
    client_id: string;
    conversation_id: string;
    sender_id: string;
    sender_nickname: string;
    content: string;
    message_type?: 'text' | 'voice' | 'image' | 'video' | 'video_circle' | 'file' | 'music' | 'contact' | 'location' | 'poll' | 'sticker';
    attachment?: Record<string, any>;
    release?: ReleaseMetadata;
    release_id?: string;
    media_url?: string;
    duration_ms?: number;
    image_width?: number; image_height?: number;
    reply_to_id?: string | null;
  },
  control: TransferControl = {}
) => {
  const response = await apiFetch(`${API_URL}/messages`, {
    method: 'POST',
    headers: getAuthHeaders(token),
    body: JSON.stringify(data),
    signal: control.signal,
  });

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotSendTheMessage'));
  }

  return await response.json();
};

export const uploadVoice = async (
  token: string,
  audioUri: string,
  durationMs: number,
  uploadId?: string,
  progress?: (sent: number, total: number) => void,
  control: TransferControl = {}
) => {
  const transport = mediaUploadTransport(audioUri, 'voice.m4a', 'audio/mp4', { duration_ms: String(Math.max(0, Math.round(durationMs))), ...(uploadId ? { upload_id: uploadId } : {}) }, progress);
  const response = await apiFetch(`${API_URL}/uploads/voice`, {
    method: 'POST',
    headers: getUploadHeaders(token),
    signal: control.signal,
  }, transport);

  if (!response.ok) {
    await throwApiError(response, t('ui.couldNotUploadVoiceMessage'));
  }

  return await response.json();
};

export const api = {
  getStickerPacks: async (token: string) => {
    const response = await apiFetch(`${API_URL}/stickers/packs`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, response.status === 404 ? t('stickers.backendRequired') : t('stickers.loadFailed'));
    return response.json();
  },
  apkConfiguration: async (token: string) => {
    const response = await apiFetch(`${API_URL}/updates/apk/config`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('apk.configurationRequired'));
    return response.json() as Promise<{ ready: boolean; max_bytes: number | null }>;
  },
  uploadAPK: async (token: string, uri: string, uploadId: string, maxBytes: number, progress?: (sent: number, total: number) => void, control: TransferControl = {}) => {
    const transport = mediaUploadTransport(uri, 'KiriNet.apk', 'application/vnd.android.package-archive', { upload_id: uploadId }, progress, maxBytes);
    const response = await apiFetch(`${API_URL}/updates/apk/uploads`, { method: 'POST', headers: getUploadHeaders(token), signal: control.signal }, transport);
    if (!response.ok) await throwApiError(response, t('apk.verificationFailed'));
    return response.json();
  },
  getChatFolders: async (token: string) => {
    const response = await apiFetch(`${API_URL}/users/me/chat-folders`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('folders.loadFailed'));
    return response.json();
  },
  setChatFolders: async (token: string, data: object) => {
    const response = await apiFetch(`${API_URL}/users/me/chat-folders`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('folders.saveFailed'));
    return response.json();
  },
  controls: async (token: string, id: string, data: object) => {
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}/controls`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotCompleteTheAction'));
    return response.json();
  },
  hideMessages: async (token: string, id: string, ids: string[]) => {
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}/hide-messages`, { method: 'POST', headers: getAuthHeaders(token), body: JSON.stringify({ ids }) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotDeleteTheMessage'));
    return response.json();
  },
  searchChat: async (token: string, id: string, q: string, offset = 0) => {
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}/search?q=${encodeURIComponent(q)}&offset=${offset}`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotLoadMessages'));
    return response.json();
  },
  expiration: async (token: string, id: string, seconds: number) => {
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}/expiration`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify({ seconds }) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotCompleteTheAction'));
    return response.json();
  },
  vote: async (token: string, id: string, data: object) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}/vote`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotCompleteTheAction'));
    return response.json();
  },
  uploadMedia: async (token: string, uri: string, uploadId: string, kind: string, name: string, mime?: string, progress?: (sent: number, total: number) => void, control: TransferControl = {}) => {
    const transport = mediaUploadTransport(uri, name, mime || (kind === 'video' || kind === 'video_circle' ? 'video/mp4' : kind === 'music' ? 'audio/mpeg' : 'application/octet-stream'), { upload_id: uploadId, kind, original_filename: name }, progress);
    const response = await (control.administrative ? fetchWithTimeout : apiFetch)(`${API_URL}/uploads/media`, { method: 'POST', headers: { ...getUploadHeaders(token), 'X-KiriNet-Transfer-Id': uploadId }, signal: control.signal }, transport);
    if (!response.ok) await throwApiError(response, t('ui.couldNotSendTheMessage'));
    return response.json();
  },
  getAccountSettings: async (token: string) => {
    const response = await apiFetch(`${API_URL}/users/me/settings`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('settings.loadFailed'));
    return response.json();
  },
  updateAccountSettings: async (token: string, data: object) => {
    const response = await apiFetch(`${API_URL}/users/me/settings`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('settings.saveFailed'));
    return response.json();
  },
  uploadImage: async (token: string, uri: string, uploadId: string, progress?: (sent: number, total: number) => void, control: TransferControl = {}) => {
    const transport = mediaUploadTransport(uri, 'image.jpg', 'image/jpeg', { upload_id: uploadId }, progress);
    const response = await (control.administrative ? fetchWithTimeout : apiFetch)(`${API_URL}/uploads/image`, { method: 'POST', headers: { ...getUploadHeaders(token), 'X-KiriNet-Transfer-Id': uploadId }, signal: control.signal }, transport);
    if (!response.ok) await throwApiError(response, t('ui.couldNotUploadPhoto'));
    return response.json();
  },
  register,
  login,
  sendSMS,
  refreshToken,
  logout,
  getProfile,
  updateProfile,
  uploadAvatar,
  getUser,
  getConversations,
  getUsers,
  searchUsers,
  markConversationRead,
  createConversation,
  getMessages,
  publicationPins,
  createMessage,
  uploadVoice,
  getMessage: async (token: string, id: string) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}/details`, { headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.messageUnavailable2'));
    return response.json();
  },
  editMessage: async (token: string, id: string, data: { operation_id: string; expected_content_version: number; content: string }) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}`, { method: 'PATCH', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotEditMessage'));
    return response.json();
  },
  setReaction: async (token: string, id: string, data: { operation_id: string; expected_reaction_version: number; emoji: string | null }) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}/reaction`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotChangeTheReaction'));
    return response.json();
  },
  forwardMessage: async (token: string, id: string, data: { client_id: string; conversation_id: string }) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}/forward`, { method: 'POST', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotForwardMessage'));
    return response.json();
  },
  getConversation: async (token: string, id: string) => {
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}`, { method: 'GET', headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotOpenChat'));
    return response.json();
  },
  deleteMessage: async (token: string, id: string) => {
    const response = await apiFetch(`${API_URL}/messages/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotDeleteMessage'));
    return response.json();
  },
  deleteConversation: async (token: string, id: string, scope: 'me' | 'all' = 'me', operationId?: string) => {
    const query = `scope=${scope}${operationId ? `&operation_id=${encodeURIComponent(operationId)}` : ''}`;
    const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}?${query}`, { method: 'DELETE', headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotDeleteChat'));
    const result = await response.json();
    if (scope === 'all' && (result.deleted_for_all !== true || result.conversation_id !== id)) {
      throw new ApiError(t('ui.serverDidNotConfirmDeletionForEveryoneUpdateBackendBeforeRetry'), 503);
    }
    return result;
  },
  registerPushDevice: async (token: string, data: { device_id: string; token: string; platform: 'android'; language?: 'ru' | 'en'; settings_version?: 1 }) => {
    const response = await apiFetch(`${API_URL}/users/me/push-device`, { method: 'PUT', headers: getAuthHeaders(token), body: JSON.stringify(data) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotEnableNotifications'));
    return response.json();
  },
  unregisterPushDevice: async (token: string, id: string) => {
    const response = await apiFetch(`${API_URL}/users/me/push-device/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getAuthHeaders(token) });
    if (!response.ok) await throwApiError(response, t('ui.couldNotDisableNotifications'));
    return response.json();
  },
};
