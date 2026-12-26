import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';

type Props<T> = {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
};

export function Segmented<T extends string | number>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.row}>
      {options.map((o) => (
        <View key={o.value} style={styles.clip}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: o.value === value }}
            android_ripple={{ color: Colors.borderStrong }}
            onPress={() => onChange(o.value)}
            style={[styles.option, o.value === value && styles.selected]}
          >
            <Text style={styles.label}>{o.label}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  // Room in proportion to the words, so that a long one is not broken in the middle.
  clip: { flexGrow: 1, flexShrink: 1, borderRadius: 10, overflow: 'hidden' },
  option: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  selected: { backgroundColor: Colors.accentDim },
  label: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14, textAlign: 'center' },
});
