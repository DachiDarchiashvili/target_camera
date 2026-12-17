import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import type { SavedCamera } from '@/camera/connector';
import { parseSettings, serializeSettings, type SavedSettings } from '@/domain/saved';
import { parseRun, serializeRun, type SavedRun } from '@/domain/savedSessions';

const SETTINGS_KEY = 'settings.v1';
// The camera's login goes to the encrypted store; the rest could live anywhere.
const RUN_KEY = 'run.v1';
const CAMERA_KEY = 'camera_v1';

export type Loaded = { settings: Partial<SavedSettings>; run: Partial<SavedRun>; camera: SavedCamera | null };

const isText = (v: unknown): v is string => typeof v === 'string';

function parseCamera(text: string | null): SavedCamera | null {
  if (!text) return null;
  try {
    const c = JSON.parse(text) as Partial<SavedCamera>;
    if (!isText(c.id) || !isText(c.serviceUrl) || !isText(c.username) || !isText(c.password)) return null;
    return { id: c.id, name: isText(c.name) ? c.name : null, serviceUrl: c.serviceUrl, username: c.username, password: c.password };
  } catch {
    return null;
  }
}

/** Reads what was kept last time. Storage that fails to read counts as empty, so the app still starts. */
export async function load(): Promise<Loaded> {
  const [settings, run, camera] = await Promise.all([
    AsyncStorage.getItem(SETTINGS_KEY).catch(() => null),
    AsyncStorage.getItem(RUN_KEY).catch(() => null),
    SecureStore.getItemAsync(CAMERA_KEY).catch(() => null),
  ]);
  return { settings: parseSettings(settings), run: parseRun(run), camera: parseCamera(camera) };
}

export const saveSettings = (settings: SavedSettings): Promise<void> =>
  AsyncStorage.setItem(SETTINGS_KEY, serializeSettings(settings));

export const saveRun = (run: SavedRun): Promise<void> => AsyncStorage.setItem(RUN_KEY, serializeRun(run));

export const saveCamera = (camera: SavedCamera): Promise<void> =>
  SecureStore.setItemAsync(CAMERA_KEY, JSON.stringify(camera));
