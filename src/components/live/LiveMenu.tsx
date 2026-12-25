import type { Dispatch, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import type { LiveLayers, LivePopup } from '@/domain/liveLayers';
import { languageName, type LanguageCode } from '@/i18n/languages';
import type { Action, HitEffect } from '@/store/reducer';

import { Icon, type IconName } from './Icon';

/** Side of the menu button, in dp. */
export const MENU_BUTTON = 64;

const EFFECT_KEY = {
  off: 'common.off',
  visual: 'menu.visual',
  audio: 'menu.effectVisualAudio',
} as const satisfies Record<HitEffect, string>;

export function MenuButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.buttonShadow}>
      <View style={styles.buttonClip}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(open ? 'menu.close' : 'menu.open')}
          accessibilityState={{ expanded: open }}
          android_ripple={{ color: Colors.accentDim }}
          onPress={onPress}
          style={styles.button}
        >
          <Icon name={open ? 'close' : 'menu'} size={28} color={Colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

type Props = {
  menu: NonNullable<LiveLayers['menu']>;
  setMenu: (menu: NonNullable<LiveLayers['menu']>) => void;
  openPopup: (popup: LivePopup) => void;
  dispatch: Dispatch<Action>;
  perGroup: number;
  lastGroupOnly: boolean;
  streamAudio: boolean;
  /** Whether the camera's stream carries sound; null while not known. */
  hasAudio: boolean | null;
  hitEffect: HitEffect;
  language: LanguageCode;
  onSight: () => void;
  onRecalibrate: () => void;
  maxHeight: number;
};

/** The panel above the menu button: the menu itself, or Options in its place. */
export function LiveMenu(props: Props) {
  const { menu, setMenu, openPopup, dispatch, perGroup, lastGroupOnly, streamAudio, hasAudio, hitEffect } = props;
  const { t } = useTranslation();
  if (menu === 'main') {
    return (
      <Panel maxHeight={props.maxHeight}>
        <Row icon="bin" label={t('menu.clear')} onPress={() => openPopup('clear')} />
        <Row icon="sight" label={t('sight.title')} onPress={props.onSight} />
        <Row icon="options" label={t('menu.options')} onPress={() => setMenu('options')} />
      </Panel>
    );
  }
  return (
    <Panel maxHeight={props.maxHeight}>
      <Row icon="back" label={t('menu.options')} accessibilityLabel={t('menu.back')} color={Colors.accent} onPress={() => setMenu('main')} />
      <View style={styles.line} />
      <Row icon="group" label={t('menu.groupSize')} value={String(perGroup)} onPress={() => openPopup('group')} />
      <Row
        icon="tick"
        label={t('menu.lastGroupOnly')}
        value={t(lastGroupOnly ? 'common.on' : 'common.off')}
        checked={lastGroupOnly}
        onPress={() => dispatch({ type: 'lastGroupOnlySet', value: !lastGroupOnly })}
      />
      <Row
        icon="audio"
        label={t('menu.streamAudio')}
        value={hasAudio === false ? undefined : t(streamAudio ? 'common.on' : 'common.off')}
        note={hasAudio === false ? t('menu.noSound') : undefined}
        checked={streamAudio && hasAudio !== false}
        disabled={hasAudio === false}
        onPress={() => dispatch({ type: 'streamAudioSet', value: !streamAudio })}
      />
      <Row icon="effects" label={t('menu.hitEffects')} value={t(EFFECT_KEY[hitEffect])} onPress={() => openPopup('effects')} />
      <Row icon="language" label={t('language.title')} value={languageName(props.language)} onPress={() => openPopup('language')} />
      <Row icon="recalibrate" label={t('common.recalibrate')} onPress={props.onRecalibrate} />
      <View style={[styles.line, styles.divider]} />
      <Row icon="reset" label={t('menu.reset')} color={Colors.fail} onPress={() => openPopup('reset')} />
    </Panel>
  );
}

function Panel({ maxHeight, children }: { maxHeight: number; children: ReactNode }) {
  return (
    <View style={[styles.panel, { maxHeight }]}>
      <ScrollView contentContainerStyle={styles.rows}>{children}</ScrollView>
    </View>
  );
}

type RowProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  value?: string;
  /** A line under the label. */
  note?: string;
  /** Given for a switch. */
  checked?: boolean;
  disabled?: boolean;
  color?: string;
  accessibilityLabel?: string;
};

function Row({ icon, label, onPress, value, note, checked, disabled = false, color = Colors.text, accessibilityLabel }: RowProps) {
  return (
    <View style={styles.rowClip}>
      <Pressable
        accessibilityRole={checked === undefined ? 'button' : 'switch'}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled, checked }}
        android_ripple={{ color: Colors.borderStrong }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.row, disabled && styles.disabled]}
      >
        <Icon name={icon} size={22} color={color} />
        <View style={styles.rowText}>
          <Text style={[styles.label, { color }]}>{label}</Text>
          {note && <Text style={styles.note}>{note}</Text>}
        </View>
        {value && <Text style={styles.value}>{value}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  buttonShadow: { borderRadius: 18, boxShadow: '0 8px 20px rgba(0,0,0,0.45)' },
  buttonClip: { borderRadius: 18, overflow: 'hidden' },
  button: {
    width: MENU_BUTTON,
    height: MENU_BUTTON,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  panel: {
    width: 278,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
  },
  rows: { padding: 6 },
  rowClip: { borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingVertical: 6, paddingHorizontal: 16 },
  rowText: { flex: 1 },
  disabled: { opacity: 0.5 },
  label: { fontFamily: Fonts.semibold, fontSize: 15 },
  note: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  value: { flexShrink: 1, maxWidth: '45%', color: Colors.muted, fontFamily: Fonts.semibold, fontSize: 13, textAlign: 'right' },
  line: { height: 1, backgroundColor: Colors.border },
  divider: { marginVertical: 4, marginHorizontal: 10 },
});
