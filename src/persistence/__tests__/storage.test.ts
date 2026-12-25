import { beforeEach, describe, expect, it, vi } from 'vitest';

import { load, saveRun } from '@/persistence/storage';

const store = vi.hoisted(() => ({ values: {} as Record<string, string>, failures: 0, reads: 0 }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => {
      store.reads++;
      if (store.failures > 0) {
        store.failures--;
        throw new Error('disk busy');
      }
      return store.values[key] ?? null;
    },
    setItem: async (key: string, value: string) => {
      store.values[key] = value;
    },
  },
}));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {} }));

const run = { hits: [{ id: 1, x: 1, y: 2 }], nextId: 2, strings: [], aims: [], sizeMarks: [], notes: 'windy', history: [] };

beforeEach(() => {
  store.values = {};
  store.failures = 0;
});

describe('loading', () => {
  it('starts empty, and may save, when nothing was kept yet', async () => {
    expect(await load()).toMatchObject({ settings: {}, run: {}, unreadable: { settings: false, run: false } });
  });

  it('tries again when a read fails once', async () => {
    await saveRun(run);
    store.failures = 2; // the first read of both keys
    const loaded = await load();
    expect(loaded.run).toEqual(run);
    expect(loaded.unreadable).toEqual({ settings: false, run: false });
  });

  it('says so when the data cannot be read, so it is not overwritten', async () => {
    await saveRun(run);
    store.failures = 100;
    expect(await load()).toMatchObject({ run: {}, unreadable: { settings: true, run: true } });
  });
});
