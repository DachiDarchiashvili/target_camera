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

const EFFECTS: { value: HitEffect; label: string; text: string }[] = [
  { value: 'off', label: 'Off', text: 'Only the red marker appears.' },
  { value: 'visual', label: 'Visual', text: 'The new hit pulses in yellow, with a puff of smoke.' },
  { value: 'audio', label: 'Visual & audio', text: 'Pulse, plus a short sound.' },
];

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
      <Popup visible={popup === 'group'} onClose={onClose} title="Group size">
        <Text style={styles.muted}>A new group starts after this many shots.</Text>
        <View style={styles.stepper}>
          <View style={styles.step}>
            <Button label="−" accessibilityLabel="Fewer shots per group" disabled={perGroup <= 2} onPress={() => setPerGroup(perGroup - 1)} />
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.number}>{perGroup}</Text>
          <View style={styles.step}>
            <Button label="+" accessibilityLabel="More shots per group" disabled={perGroup >= 20} onPress={() => setPerGroup(perGroup + 1)} />
          </View>
        </View>
        <Button variant="primary" label="Done" onPress={onClose} />
      </Popup>

      <Popup visible={popup === 'effects'} onClose={onClose} title="Hit effects">
        <Effects value={hitEffect} onChange={(value) => dispatch({ type: 'hitEffectSet', value })} />
        <Button variant="primary" label="Done" onPress={onClose} />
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

      <BottomSheet visible={popup === 'clear'} onClose={onClose} title="Clear and keep shooting?">
        <Text style={styles.sheetMuted}>
          Patched or replaced your paper? Step away from the target first. The app then takes a new
          reference photo, so taped holes are not counted.
        </Text>
        <Text style={styles.sheetText}>
          Your {hits} hits are saved in Sessions. Numbering restarts at 1. Calibration stays.
        </Text>
        <Button variant="primary" label="Target is ready: clear" onPress={onClear} />
        <Button label="Cancel" onPress={onClose} />
      </BottomSheet>

      <Popup visible={popup === 'reset'} onClose={onClose} title="Reset setup?">
        <Text style={styles.sheetMuted}>
          The camera and its login, distance, caliber and calibration are set up again from the start.
          Saved sessions are kept, and the hits on this target are saved first.
        </Text>
        <Button variant="primary" label="Reset and start again" disabled={resetting} onPress={onReset} />
        <Button label="Cancel" disabled={resetting} onPress={onClose} />
      </Popup>
    </>
  );
}

/** The choices, with a sample hit on which a choice is tried out: the popup covers the real ones. */
function Effects({ value, onChange }: { value: HitEffect; onChange: (value: HitEffect) => void }) {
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
              <Text style={styles.optionLabel}>{e.label}</Text>
              <Text style={styles.optionText}>{e.text}</Text>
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
