import { t } from '../localization';
import { resolveLocalMedia } from '../portfolio/media';
import { Platform } from 'react-native';
import { File } from 'expo-file-system';


const extensionToMime: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  '3gp': 'audio/3gpp',
  wav: 'audio/wav',
  webm: 'audio/webm',
  mp3: 'audio/mpeg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  pdf: 'application/pdf',
  txt: 'text/plain',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const resolveMediaUrl = (value?: string | null): string => {
  return value ? resolveLocalMedia(value.trim()) : '';
};

export const getFileExtension = (uri: string, fallback = 'bin'): string => {
  const cleanUri = uri.split('?')[0].split('#')[0];
  const fileName = cleanUri.split('/').pop() || '';
  const extension = fileName.includes('.') ? fileName.split('.').pop() : '';
  return (extension || fallback).toLowerCase();
};

export const guessMimeType = (uri: string, fallback: string): string => {
  const extension = getFileExtension(uri, '');
  if (extension === 'mp4' && fallback.startsWith('video/')) return 'video/mp4';
  if (extension === 'webm' && fallback.startsWith('video/')) return 'video/webm';
  return extensionToMime[extension] || fallback;
};

export const createUploadFilePart = (
  uri: string,
  fallbackName: string,
  fallbackMimeType: string
) => {
  const extension = getFileExtension(uri, fallbackName.split('.').pop() || 'bin');
  const type = guessMimeType(uri, fallbackMimeType);
  const baseName = fallbackName.replace(/\.[^.]+$/, '');
  const name = `${baseName}.${extension}`;

  return {
    uri,
    name,
    type,
  };
};

export const appendUploadFile = async (
  form: FormData,
  uri: string,
  name: string,
  mimeType: string
) => {
  const file = createUploadFilePart(uri, name, mimeType);
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) throw new Error(t('ui.couldNotReadTheSelectedFile'));
    form.append('file', await response.blob(), file.name);
  } else {
    // Expo's native fetch accepts File blobs, not React Native URI descriptors.
    form.append('file', new File(file.uri), file.name);
  }
};
