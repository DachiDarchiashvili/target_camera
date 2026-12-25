import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Fonts } from '@/constants/theme';

type Props = { visible: boolean; onClose: () => void; title: string; children: ReactNode };

/** A popup from the bottom edge. Android back closes it. */
export function BottomSheet({ visible, onClose, title, children }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityLabel={t('common.close')} onPress={onClose} style={styles.scrim} />
        <View style={styles.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
          >
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: Colors.scrim },
  sheet: {
    maxHeight: '90%',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderColor: Colors.borderStrong,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  content: { paddingHorizontal: 20, paddingTop: 22, gap: 14 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 22 },
});
