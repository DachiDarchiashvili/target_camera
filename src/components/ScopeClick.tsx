import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Popup } from '@/components/Popup';
import { Colors, Fonts } from '@/constants/theme';
import { CLICK_PRESETS, clickLabel, type ClickValue } from '@/domain/sight';

type Props = { value: ClickValue; onChange: (value: ClickValue) => void };

/** One row showing the scope's click value; pressing it opens a popup with the presets. */
export function ScopeClick({ value, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <View style={styles.clip}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('scope.change', { click: clickLabel(value) })}
          android_ripple={{ color: Colors.borderStrong }}
          onPress={() => setOpen(true)}
          style={styles.row}
        >
          <Text style={styles.name}>{t('scope.click')}</Text>
          <Text style={styles.value}>{clickLabel(value)} ▾</Text>
        </Pressable>
      </View>
      <Popup visible={open} onClose={close} title={t('scope.click')}>
        <View accessibilityRole="radiogroup">
          {CLICK_PRESETS.map((c) => {
            const checked = c.unit === value.unit && c.value === value.value;
            return (
              <Pressable
                key={clickLabel(c)}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                android_ripple={{ color: Colors.borderStrong }}
                onPress={() => {
                  onChange(c);
                  close();
                }}
                style={styles.option}
              >
                <View style={styles.radio}>{checked && <View style={styles.dot} />}</View>
                <Text style={styles.value}>{clickLabel(c)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Popup>
    </>
  );
}

const styles = StyleSheet.create({
  clip: { borderRadius: 12, overflow: 'hidden' },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  name: { flexShrink: 1, color: Colors.muted, fontFamily: Fonts.body, fontSize: 14 },
  value: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 4 },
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
});
