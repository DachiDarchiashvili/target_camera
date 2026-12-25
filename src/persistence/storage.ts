import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import type { SavedCamera } from '@/camera/connector';
import { parseSettings, serializeSettings, type SavedSettings } from '@/domain/saved';
import { parseRun, serializeRun, type SavedRun } from '@/domain/savedSessions';
import { later } from '@/timers';

const SETTINGS_KEY = 'settings.v1';
const RUN_KEY = 'run.v1';
// The camera's login goes to the encrypted store; the rest could live anywhere.
const CAMERA_KEY = 'camera_v1';

export type Loaded = {
  settings: Partial<SavedSettings>;
  run: Partial<SavedRun>;
  camera: SavedCamera | null;
  /** What is stored but could not be read. It must not be written over. */
  unreadable: { settings: boolean; run: boolean };
};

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

const RETRY_MS = 200;

/** A stored text, or `failed` when it still cannot be read on the second try. */
async function read(key: string): Promise<{ text: string | null; failed: boolean }> {
  for (const last of [false, true]) {
    try {
      return { text: await AsyncStorage.getItem(key), failed: false };
    } catch {
      if (!last) await new Promise<void>((resolve) => later(resolve, RETRY_MS));
    }
  }
  return { text: null, failed: true };
}

/** Reads what was kept last time. The app starts even when that fails; see `unreadable`. */
export async function load(): Promise<Loaded> {
  const [settings, run, camera] = await Promise.all([
    read(SETTINGS_KEY),
    read(RUN_KEY),
    SecureStore.getItemAsync(CAMERA_KEY).catch(() => null),
  ]);
  return {
    settings: parseSettings(settings.text),
    run: parseRun(run.text),
    camera: parseCamera(camera),
    unreadable: { settings: settings.failed, run: run.failed },
  };
}

export const saveSettings = (settings: SavedSettings): Promise<void> =>
  AsyncStorage.setItem(SETTINGS_KEY, serializeSettings(settings));

export const saveRun = (run: SavedRun): Promise<void> => AsyncStorage.setItem(RUN_KEY, serializeRun(run));

export const saveCamera = (camera: SavedCamera): Promise<void> =>
  SecureStore.setItemAsync(CAMERA_KEY, JSON.stringify(camera));

export const forgetCamera = (): Promise<void> => SecureStore.deleteItemAsync(CAMERA_KEY);
