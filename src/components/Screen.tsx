import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';

type Props = {
  title?: string;
  subtitle?: string;
  header?: ReactNode;
  footer?: ReactNode;
  /** Stays in place between the header and the part that scrolls. */
  fixed?: ReactNode;
  children: ReactNode;
  /** False while something on the screen is being dragged. */
  scrollEnabled?: boolean;
};

export function Screen({ title, subtitle, header, footer, fixed, children, scrollEnabled }: Props) {
  return (
    <SafeAreaView style={styles.root}>
      {/* Edge to edge, Android does not resize for the keyboard by itself. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {header}
      {title ? (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
      {fixed ? <View style={styles.fixed}>{fixed}</View> : null}
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={[styles.content, fixed ? styles.underFixed : null]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  heading: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 22 },
  subtitle: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  fixed: { paddingHorizontal: 16, gap: 8 },
  underFixed: { paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 10 },
});
