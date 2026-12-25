import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { QUICK_MS, quickPressable, quickVisible } from '@/domain/quickButtons';
import { DOUBLE_TAP_MS } from '@/domain/viewport';
import { useScreenReader } from '@/hooks/useScreenReader';

import { Icon, type IconName } from './Icon';

/** When Add hit and Undo show. `busy`: a menu or popup is open, or a tap on the target is awaited. */
export function useQuickButtons(busy: boolean) {
  const screenReader = useScreenReader();
  const [tappedAt, setTappedAt] = useState<number | null>(null);
  /** When a tap last made them appear, rather than stay. */
  const [shownAt, setShownAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (tappedAt === null || held) return;
    const timer = setTimeout(() => setNow(tappedAt + QUICK_MS), QUICK_MS);
    return () => clearTimeout(timer);
  }, [tappedAt, held]);
  useEffect(() => {
    if (shownAt === null) return;
    const end = shownAt + DOUBLE_TAP_MS;
    const timer = setTimeout(() => setNow((n) => Math.max(n, end)), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [shownAt]);

  const visible = quickVisible({ tappedAt, now, busy, screenReader });

  /** Shows them, or keeps them for another while. */
  const show = () => {
    const time = Date.now();
    if (!visible) setShownAt(time);
    setTappedAt(time);
    setNow(time);
  };
  /** A finger went down on the target, or the last one left it. Only keeps them if they show already. */
  const touch = (on: boolean) => {
    setHeld(on);
    if (quickVisible({ tappedAt, now, busy: false, screenReader: false })) show();
  };
  return { visible, pressable: quickPressable({ shownAt, now, screenReader }), show, touch };
}

type Props = {
  canUndo: boolean;
  /** False lets touches through to the target. */
  pressable: boolean;
  /** A finger touches either button, dimmed or not. */
  onTouch: () => void;
  onAdd: () => void;
  onUndo: () => void;
};

/** Add hit over Undo, at the middle of the right edge of the target. Place beside a Zoomable, not in it. */
export function QuickButtons({ canUndo, pressable, onTouch, onAdd, onUndo }: Props) {
  const { t } = useTranslation();
  return (
    <View pointerEvents={pressable ? 'box-none' : 'none'} onTouchStart={onTouch} style={styles.column}>
      <Quick icon="add" label={t('live.addHit')} onPress={onAdd} />
      <Quick icon="undo" label={t('live.undo')} disabled={!canUndo} onPress={onUndo} />
    </View>
  );
}

type QuickProps = { icon: IconName; label: string; disabled?: boolean; onPress: () => void };

function Quick({ icon, label, disabled = false, onPress }: QuickProps) {
  return (
    // The wrapper clips the ripple to the rounded corners.
    <View style={styles.clip}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        android_ripple={{ color: Colors.borderStrong }}
        disabled={disabled}
        onPress={onPress}
        style={styles.button}
      >
        <View style={[styles.face, disabled && styles.disabled]}>
          <Icon name={icon} size={20} color={Colors.text} />
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{label}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center', gap: 4 },
  clip: { borderRadius: 14, overflow: 'hidden' },
  button: {
    width: 52,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(242,245,243,0.28)',
    backgroundColor: 'rgba(15,19,17,0.55)',
    justifyContent: 'center',
  },
  face: { alignItems: 'center', gap: 1, paddingHorizontal: 2 },
  disabled: { opacity: 0.4 },
  label: { alignSelf: 'stretch', color: Colors.text, fontFamily: Fonts.semibold, fontSize: 10, textAlign: 'center' },
});
