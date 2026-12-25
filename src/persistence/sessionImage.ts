import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Moves a picture made in the cache into the app's own folder, so it lasts. Returns its address. */
export function keepImage(tempUri: string, id: string): string {
  const folder = new Directory(Paths.document, 'sessions');
  folder.create({ idempotent: true, intermediates: true });
  const target = new File(folder, `${id.replace(/[^\w-]/g, '_')}.png`);
  new File(tempUri).copySync(target, { overwrite: true });
  deleteImage(tempUri);
  return target.uri;
}

export function deleteImage(uri: string | null): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A picture that is already gone needs no deleting.
  }
}

/** Opens the share sheet for a picture. Resolves false when this device cannot share. */
export async function shareImage(uri: string, title: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: title });
  return true;
}
