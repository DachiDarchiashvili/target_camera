import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { setLanguage } from '@/i18n';
import { nativeMessage, worded } from '@/native/nativeErrors';

const KOTLIN = readFileSync(
  'modules/camera-native/android/src/main/java/expo/modules/cameranative/AppError.kt',
  'utf8',
);
/** Every code and English message the native module words itself. */
const OURS = [...KOTLIN.matchAll(/AppError\("(E_\w+)", "([^"]+)"/g)].map(([, code, message]) => ({
  code,
  message: message.replace('$seconds', '5'),
}));

afterEach(() => setLanguage('en'));

describe('native failures', () => {
  it('keeps the English wording of every code the native module has', () => {
    expect(OURS.length).toBeGreaterThan(0);
    for (const { code, message } of OURS) {
      expect(nativeMessage({ code, message: 'unused', seconds: 5 })).toBe(message);
    }
  });

  it('translates every one of them', () => {
    setLanguage('ka');
    for (const { code, message } of OURS) {
      const shown = nativeMessage({ code, message, seconds: 5 });
      expect(shown).not.toBe(message);
      expect(shown).not.toContain('camera.');
    }
    expect(nativeMessage({ code: 'E_VIDEO_STALLED', message: '', seconds: 5 })).toContain('5');
  });

  it('passes other text through unchanged', () => {
    setLanguage('ka');
    // Even when the words match one of ours: only the code counts.
    expect(nativeMessage({ code: 'E_VIDEO', message: 'The video stopped' })).toBe('The video stopped');
    expect(nativeMessage({ message: 'Source error' })).toBe('Source error');
  });

  it('words the failure of a native call', async () => {
    setLanguage('ka');
    const ours = Object.assign(new Error('The video stopped'), { code: 'E_VIDEO_STOPPED' });
    await expect(worded(Promise.reject(ours))).rejects.toThrow(nativeMessage(ours));
    const raw = Object.assign(new Error('Source error'), { code: 'E_VIDEO' });
    await expect(worded(Promise.reject(raw))).rejects.toThrow('Source error');
    await expect(worded(Promise.resolve(1))).resolves.toBe(1);
  });
});
