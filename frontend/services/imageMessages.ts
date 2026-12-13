import { t } from '../localization';
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_PIXELS = 24_000_000;
export const PHOTO_EDGE = 2048;
export type PhotoAsset = { uri: string; width: number; height: number; mimeType?: string | null; fileName?: string | null; type?: string | null };
export type PreparedPhoto = { uri: string; width: number; height: number; client_id: string };
export type ImageMetadata = { media_url: string; thumbnail_url: string; image_width: number; image_height: number };
export type ImagePhase = 'uploading' | 'sending';
export const isLocalPhoto = (uri: string) => /^(file:|content:|blob:|data:)/i.test(uri);
export class PhotoValidationError extends Error {}

export function photoPreparationPlan(asset: PhotoAsset) {
  if (!asset.uri || !isLocalPhoto(asset.uri) || (asset.type && asset.type !== 'image')) throw new PhotoValidationError(t('ui.chooseAPhotoFromGallery2'));
  if (!Number.isFinite(asset.width) || !Number.isFinite(asset.height) || asset.width < 1 || asset.height < 1) throw new PhotoValidationError(t('ui.couldNotReadPhotoDimensions'));
  if (asset.width * asset.height > PHOTO_MAX_PIXELS || Math.max(asset.width, asset.height) > 12000) throw new PhotoValidationError(t('ui.photoTooLargeChooseAPhotoUpTo24Megapixels'));
  const extension = (asset.fileName || asset.uri.split('?')[0]).split('.').pop()?.toLowerCase();
  if (asset.mimeType && !['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(asset.mimeType.toLowerCase())) throw new PhotoValidationError(t('ui.jpegPngWebpAndHeicPhotosAreSupportedAnimationsAreNot'));
  if (!asset.mimeType && ['gif', 'svg', 'pdf', 'avif', 'mp4'].includes(extension || '')) throw new PhotoValidationError(t('ui.thisImageFormatIsNotSupportedYet'));
  const mime = asset.mimeType?.toLowerCase();
  const jpeg = mime ? ['image/jpeg', 'image/heic', 'image/heif'].includes(mime) : ['jpg', 'jpeg', 'heic', 'heif'].includes(extension || '');
  return { resize: Math.max(asset.width, asset.height) > PHOTO_EDGE ? (asset.width >= asset.height ? { width: PHOTO_EDGE } : { height: PHOTO_EDGE }) : null,
    format: jpeg ? 'jpeg' as const : 'png' as const };
}

export function fitImage(width: number | undefined, height: number | undefined, maxWidth: number, maxHeight: number) {
  const w = width && Number.isFinite(width) && width > 0 ? width : 4, h = height && Number.isFinite(height) && height > 0 ? height : 3;
  const ratio = Math.min(maxWidth / w, maxHeight / h);
  return { width: w * ratio, height: h * ratio };
}

export function photoBubbleSize(width: number | undefined, height: number | undefined, viewportWidth: number) {
  const maxWidth = Math.max(96, Math.min(268, (viewportWidth - 32) * 0.8 - 34));
  const size = fitImage(width, height, maxWidth, 320);
  return { width: Math.min(maxWidth, Math.max(128, size.width)), height: Math.max(96, size.height) };
}

type OutgoingPhoto = { client_id: string; conversation_id: string; sender_id: string; sender_nickname: string; content: string; media_url: string; reply_to_id?: string | null };
type Transport = {
  upload: (token: string, uri: string, uploadId: string) => Promise<ImageMetadata>;
  create: (token: string, data: OutgoingPhoto & { message_type: 'image' }) => Promise<any>;
};

export class ImageSendManager {
  private uploads = new Map<string, ImageMetadata>();
  constructor(private transport: Transport) {}
  async send(token: string, message: OutgoingPhoto, phase: (value: ImagePhase) => void, uploaded: (value: ImageMetadata) => void, current: () => boolean = () => true) {
    let mediaUrl = message.media_url;
    if (isLocalPhoto(mediaUrl)) {
      phase('uploading');
      const media = this.uploads.get(message.client_id) || await this.transport.upload(token, mediaUrl, message.client_id);
      this.uploads.set(message.client_id, media);
      if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
      mediaUrl = media.media_url;
      uploaded(media);
    }
    phase('sending');
    if (!current()) throw new Error(t('ui.accountChangedTryAgain'));
    const result = await this.transport.create(token, { ...message, media_url: mediaUrl, message_type: 'image' });
    this.uploads.delete(message.client_id);
    return result;
  }
}
