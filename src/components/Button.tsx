import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outlineAccent';
  disabled?: boolean;
  flex?: number;
  accessibilityLabel?: string;
};

export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled = false,
  flex,
  accessibilityLabel,
}: Props) {
  return (
    // The wrapper clips the ripple to the rounded corners.
    <View style={[styles.clip, flex === undefined ? null : { flex }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        android_ripple={{ color: Colors.borderStrong }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.base, styles[variant], disabled && styles.disabled]}
      >
        <Text style={[styles.label, variant === 'primary' && styles.primaryLabel, variant === 'outlineAccent' && styles.accentLabel]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { borderRadius: 14, overflow: 'hidden' },
  base: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  primary: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  secondary: { borderColor: Colors.borderStrong },
  outlineAccent: { borderColor: Colors.accent, borderWidth: 2 },
  disabled: { opacity: 0.4 },
  label: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 15, textAlign: 'center' },
  primaryLabel: { color: Colors.onAccent },
  accentLabel: { color: Colors.accent },
});
