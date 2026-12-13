import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { cacheDirectory, copyAsync, deleteAsync, createUploadTask, FileSystemUploadType } from 'expo-file-system/legacy';
import { appendUploadFile, createUploadFilePart } from './media';
import { t } from '../localization';

export function mediaUploadTransport(uri: string, name: string, mime: string, parameters: Record<string, string>, progress?: (sent: number, total: number) => void, maxBytes = 50 * 1024 * 1024) {
  return async (url: string, options: RequestInit): Promise<Response> => {
    if (Platform.OS === 'web') {
      const form = new FormData();
      await appendUploadFile(form, uri, name, mime);
      Object.entries(parameters).forEach(([key, value]) => form.append(key, value));
      return fetch(url, { ...options, body: form });
    }
    let staged: string | undefined;
    try {
      if (/^content:/i.test(uri)) {
        if (!cacheDirectory) throw new Error(t('functional.mediaError'));
        staged = `${cacheDirectory}kirinet-upload-${(parameters.upload_id || Date.now().toString()).replace(/[^a-zA-Z0-9-]/g, '')}.${name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'}`;
        await copyAsync({ from: uri, to: staged });
      }
      const uploadUri = staged || uri;
      if (!/^file:/i.test(uploadUri)) throw new Error(t('functional.mediaError'));
      const file = new File(uploadUri);
      if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || !file.exists || file.size <= 0 || file.size > maxBytes) throw new Error(t('functional.mediaError'));
      const part = createUploadFilePart(uri, name, mime);
      const headers: Record<string, string> = {};
      new Headers(options.headers).forEach((value, key) => { if (key.toLowerCase() !== 'content-type') headers[key] = value; });
      // Android OkHttp streams from disk; never materialize video bytes in Hermes.
      let lastReported = 0;
      const task = createUploadTask(url, uploadUri, { httpMethod: 'POST', uploadType: FileSystemUploadType.MULTIPART, fieldName: 'file', mimeType: part.type, parameters, headers }, event => {
        const now = Date.now();
        if (event.totalBytesExpectedToSend > 0 && (now - lastReported >= 200 || event.totalBytesSent >= event.totalBytesExpectedToSend)) {
          lastReported = now; progress?.(event.totalBytesSent, event.totalBytesExpectedToSend);
        }
      });
      const abort = () => { void task.cancelAsync().catch(() => undefined); };
      if (options.signal?.aborted) throw new Error(t('functional.mediaError'));
      options.signal?.addEventListener('abort', abort, { once: true });
      try {
        const response = await task.uploadAsync();
        if (!response) throw new Error(t('functional.mediaError'));
        return new Response(response.body, { status: response.status, headers: response.headers });
      } finally {
        options.signal?.removeEventListener('abort', abort);
      }
    } finally { if (staged) await deleteAsync(staged, { idempotent: true }).catch(() => undefined); }
  };
}
