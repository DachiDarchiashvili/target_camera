import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';

type Props = {
  title?: string;
  subtitle?: string;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, subtitle, header, footer, children }: Props) {
  return (
    <SafeAreaView style={styles.root}>
      {header}
      {title ? (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  heading: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 22 },
  subtitle: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 10 },
});
