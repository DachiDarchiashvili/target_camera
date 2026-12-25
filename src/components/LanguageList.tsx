import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { LANGUAGES, languageName, type LanguageCode } from '@/i18n/languages';

type Props = { value: LanguageCode; onChange: (language: LanguageCode) => void };

/** Every language under its own name, to pick one of. */
export function LanguageList({ value, onChange }: Props) {
  return (
    <View accessibilityRole="radiogroup" style={styles.list}>
      {LANGUAGES.map(({ code }) => (
        // The wrapper clips the ripple to the rounded corners.
        <View key={code} style={styles.clip}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: code === value }}
            android_ripple={{ color: Colors.borderStrong }}
            onPress={() => onChange(code)}
            style={[styles.row, code === value && styles.chosen]}
          >
            <View style={styles.radio}>{code === value && <View style={styles.dot} />}</View>
            <Text style={styles.name}>{languageName(code)}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  clip: { borderRadius: 14, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  chosen: { borderColor: Colors.accent },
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
  name: { flex: 1, color: Colors.text, fontFamily: Fonts.semibold, fontSize: 16 },
});
