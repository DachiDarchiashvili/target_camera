import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.root}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={Colors.muted}
        cursorColor={Colors.accent}
        style={[styles.input, style]}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4 },
  label: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.background,
    color: Colors.text,
    fontFamily: Fonts.medium,
    fontSize: 16,
    paddingHorizontal: 14,
  },
});
