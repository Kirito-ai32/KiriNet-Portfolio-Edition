import { t } from '../localization';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { PhotoAsset, PHOTO_MAX_BYTES, PhotoValidationError, photoPreparationPlan } from './imageMessages';

export class PhotoPickerError extends Error {
  constructor(message: string, public permissionDenied = false) { super(message); }
}

export function photoPickerError(error: unknown): PhotoPickerError {
  if (error instanceof PhotoPickerError) return error;
  if (error instanceof PhotoValidationError) return new PhotoPickerError(error.message);
  const details = error as { code?: string; message?: string } | null;
  const denied = /permission|access.*denied|denied.*access/i.test(`${details?.code || ''} ${details?.message || ''}`);
  return new PhotoPickerError(denied ? t('ui.photoAccessDeniedAllowAccessInPhoneSettings')
    : t('ui.couldNotReadThePhotoTheFileMayBeDeletedOrInaccessibleChooseAnotherPhoto'), denied);
}

export async function preparePhoto(asset: PhotoAsset) {
  const plan = photoPreparationPlan(asset);
  let context: ReturnType<typeof ImageManipulator.manipulate> | undefined;
  let rendered: Awaited<ReturnType<NonNullable<typeof context>['renderAsync']>> | undefined;
  try {
    context = ImageManipulator.manipulate(asset.uri);
    if (plan.resize) context.resize(plan.resize);
    rendered = await context.renderAsync();
    const result = await rendered.saveAsync({ format: plan.format === 'jpeg' ? SaveFormat.JPEG : SaveFormat.PNG, compress: 0.88, base64: false });
    const size = Platform.OS === 'web' ? (await (await fetch(result.uri)).blob()).size : new File(result.uri).size;
    if (!size || size > PHOTO_MAX_BYTES) throw new PhotoPickerError(t('ui.preparedPhotoTooLargeMaximum10MibChooseAnotherPhoto'));
    return { uri: result.uri, width: result.width, height: result.height };
  } catch (error) { throw photoPickerError(error); }
  finally { rendered?.release(); context?.release(); }
}

export function launchPhotoPicker() {
  // SDK 57's system photo picker grants access to the selected URI, not the whole library.
  return ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, allowsMultipleSelection: false,
    quality: 1, exif: false, base64: false, legacy: false });
}
