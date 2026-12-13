import { resolveMediaUrl } from './media';
import type { DownloadMessage } from './downloadActivity';
export async function saveChatMedia(message: DownloadMessage): Promise<boolean> {
  const uri = resolveMediaUrl(message.media_url); if (!uri) throw new Error('Local media is unavailable.');
  const response = await fetch(uri); if (!response.ok) throw new Error('Local media could not be read.');
  const url = URL.createObjectURL(await response.blob()), link = document.createElement('a');
  link.href = url; link.download = message.attachment?.file_name || `kirinet-${message.id}.${message.message_type === 'image' ? 'png' : message.message_type === 'video' ? 'mp4' : 'wav'}`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); return true;
}
