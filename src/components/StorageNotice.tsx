import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useAppStore } from '@/store/AppStore';

/** Shown when what was kept last time could not be read, and so is not being written over. */
export function StorageNotice() {
  const { t } = useTranslation();
  const { storageFailed } = useAppStore();
  if (!storageFailed) return null;
  return (
    <Text accessibilityRole="alert" style={styles.notice}>
      {t('common.storageFailed')}
    </Text>
  );
}

const styles = StyleSheet.create({
  notice: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.fail,
    backgroundColor: Colors.failSurface,
    color: Colors.fail,
    fontFamily: Fonts.body,
    fontSize: 13,
  },
});
