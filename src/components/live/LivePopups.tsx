import { useState, type Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { LanguageList } from '@/components/LanguageList';
import { Popup } from '@/components/Popup';
import { Colors, Fonts } from '@/constants/theme';
import type { LivePopup } from '@/domain/liveLayers';
import type { LanguageCode } from '@/i18n/languages';
import { cameraNative } from '@/native/cameraNative';
import type { Action, HitEffect } from '@/store/reducer';

import { HitPulse } from './HitPulse';

const EFFECTS = [
  { value: 'off', label: 'common.off', text: 'menu.offText' },
  { value: 'visual', label: 'menu.visual', text: 'menu.visualText' },
  { value: 'audio', label: 'menu.visualAudio', text: 'menu.audioText' },
] as const;

type Props = {
  popup: LivePopup | null;
  onClose: () => void;
  dispatch: Dispatch<Action>;
  perGroup: number;
  hitEffect: HitEffect;
  language: LanguageCode;
  /** How many hits are on the target. */
  hits: number;
  onClear: () => void;
  onReset: () => void;
  /** True while the reset is being carried out. */
  resetting: boolean;
};

export function LivePopups({ popup, onClose, dispatch, perGroup, hitEffect, language, hits, onClear, onReset, resetting }: Props) {
  const { t } = useTranslation();
  const setPerGroup = (next: number) => dispatch({ type: 'perGroupChanged', perGroup: next });
  return (
    <>
      <Popup visible={popup === 'group'} onClose={onClose} title={t('menu.groupSize')}>
        <Text style={styles.muted}>{t('menu.groupHint')}</Text>
        <View style={styles.stepper}>
          <View style={styles.step}>
            <Button label="−" accessibilityLabel={t('menu.fewerShots')} disabled={perGroup <= 2} onPress={() => setPerGroup(perGroup - 1)} />
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.number}>{perGroup}</Text>
          <View style={styles.step}>
            <Button label="+" accessibilityLabel={t('menu.moreShots')} disabled={perGroup >= 20} onPress={() => setPerGroup(perGroup + 1)} />
          </View>
        </View>
        <Button variant="primary" label={t('common.done')} onPress={onClose} />
      </Popup>

      <Popup visible={popup === 'effects'} onClose={onClose} title={t('menu.hitEffects')}>
        <Effects value={hitEffect} onChange={(value) => dispatch({ type: 'hitEffectSet', value })} />
        <Button variant="primary" label={t('common.done')} onPress={onClose} />
      </Popup>

      <Popup visible={popup === 'language'} onClose={onClose} title={t('language.title')}>
        <LanguageList
          value={language}
          onChange={(next) => {
            dispatch({ type: 'languageSet', language: next });
            onClose();
          }}
        />
        <Button label={t('common.cancel')} onPress={onClose} />
      </Popup>

      <BottomSheet visible={popup === 'clear'} onClose={onClose} title={t('menu.clearTitle')}>
        <Text style={styles.sheetMuted}>
          {t('menu.clearText')}
        </Text>
        <Text style={styles.sheetText}>
          {t('menu.clearSaved', { count: hits })}
        </Text>
        <Button variant="primary" label={t('menu.clearConfirm')} onPress={onClear} />
        <Button label={t('common.cancel')} onPress={onClose} />
      </BottomSheet>

      <Popup visible={popup === 'reset'} onClose={onClose} title={t('menu.resetTitle')}>
        <Text style={styles.sheetMuted}>
          {t('menu.resetText')}
        </Text>
        <Button variant="primary" label={t('menu.resetConfirm')} disabled={resetting} onPress={onReset} />
        <Button label={t('common.cancel')} disabled={resetting} onPress={onClose} />
      </Popup>
    </>
  );
}

/** The choices, with a sample hit on which a choice is tried out: the popup covers the real ones. */
function Effects({ value, onChange }: { value: HitEffect; onChange: (value: HitEffect) => void }) {
  const { t } = useTranslation();
  /** Goes up with each preview, so choosing again starts over. */
  const [preview, setPreview] = useState({ run: 0, on: false });
  const choose = (next: HitEffect) => {
    onChange(next);
    setPreview(({ run }) => ({ run: run + 1, on: next !== 'off' }));
    if (next === 'audio') cameraNative?.playBeep().catch(() => {});
  };
  return (
    <>
      <View accessibilityRole="radiogroup">
        {EFFECTS.map((e) => (
          <Pressable
            key={e.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: e.value === value }}
            android_ripple={{ color: Colors.borderStrong }}
            onPress={() => choose(e.value)}
            style={styles.option}
          >
            <View style={styles.radio}>{e.value === value && <View style={styles.dot} />}</View>
            <View style={styles.optionMain}>
              <Text style={styles.optionLabel}>{t(e.label)}</Text>
              <Text style={styles.optionText}>{t(e.text)}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <View pointerEvents="none" style={styles.sample}>
        <View style={styles.sampleHit} />
        {preview.on && (
          <HitPulse
            key={preview.run}
            at={{ x: SAMPLE / 2, y: SAMPLE / 2 }}
            onEnd={() => setPreview(({ run }) => ({ run, on: false }))}
          />
        )}
      </View>
    </>
  );
}

const SAMPLE = 72;

const styles = StyleSheet.create({
  muted: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: { width: 64 },
  number: { flex: 1, color: Colors.accent, fontFamily: Fonts.heading, fontSize: 40, textAlign: 'center' },
  sheetMuted: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 14 },
  sheetText: { color: Colors.text, fontFamily: Fonts.body, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 4 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent },
  optionMain: { flex: 1 },
  optionLabel: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 15 },
  optionText: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  sample: { alignSelf: 'center', width: SAMPLE, height: SAMPLE, alignItems: 'center', justifyContent: 'center' },
  sampleHit: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#fff', backgroundColor: Colors.hit },
});
