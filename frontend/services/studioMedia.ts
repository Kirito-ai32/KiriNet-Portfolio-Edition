import { Platform } from 'react-native';
import * as Picker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { api } from './api';
import { ControlCenterError } from './controlCenter';
import { guessMimeType } from './media';
import { preparePhoto } from './photoPicker';
import type { StudioAsset, StudioMedia } from './updatesStudio';

export async function pickStudioMedia(kind: 'image' | 'video'): Promise<StudioAsset | null> {
  const result = await Picker.launchImageLibraryAsync({ mediaTypes: kind === 'image' ? ['images'] : ['videos'],
    allowsEditing: false, allowsMultipleSelection: false, quality: 1, exif: false, base64: false });
  if (result.canceled || !result.assets[0]) return null;
  const a = result.assets[0];
  return { uri: a.uri, kind, name: a.fileName || (kind === 'image' ? 'photo.jpg' : 'video.mp4'), mime: a.mimeType,
    width: a.width, height: a.height, duration: a.duration || undefined };
}

export function createStudioMediaAdapter() {
  const prepared = new Map<string, string>();
  const remove = (uri: string) => {
    if (Platform.OS === 'web') { if (uri.startsWith('blob:')) URL.revokeObjectURL(uri); }
    else { try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* OS cache cleanup remains a fallback. */ } }
  };
  const release = (id?: string) => {
    for (const [key, uri] of prepared) if (!id || key === id) { prepared.delete(key); remove(uri); }
  };
  const upload = async (token: string, media: StudioMedia, signal: AbortSignal, progress: (sent: number, total: number) => void) => {
    try {
      if (signal.aborted) throw new ControlCenterError(0, 'network_error');
      if (media.kind === 'image') {
        let uri = prepared.get(media.uploadId);
        if (!uri) {
          const photo = await preparePhoto({ uri: media.uri, width: media.width || 0, height: media.height || 0, mimeType: media.mime, fileName: media.name });
          uri = photo.uri;
          if (signal.aborted) { if (uri !== media.uri) remove(uri); throw new ControlCenterError(0, 'network_error'); }
          if (uri !== media.uri) prepared.set(media.uploadId, uri);
        }
        if (signal.aborted) throw new ControlCenterError(0, 'network_error');
        return await api.uploadImage(token, uri, media.uploadId, progress, { signal, administrative: true });
      }
      return await api.uploadMedia(token, media.uri, media.uploadId, 'video', media.name,
        media.mime || guessMimeType(media.name, 'video/mp4'), progress, { signal, administrative: true });
    } catch (e) {
      const status = Number((e as { status?: number })?.status) || 0;
      throw new ControlCenterError(status, status === 401 ? 'authentication_required' : status === 403 ? 'not_permitted' : 'invalid_publication');
    }
  };
  return { upload, release };
}
