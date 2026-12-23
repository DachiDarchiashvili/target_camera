import { StyleSheet, Text } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { useAppStore } from '@/store/AppStore';

/** Shown when what was kept last time could not be read, and so is not being written over. */
export function StorageNotice() {
  const { storageFailed } = useAppStore();
  if (!storageFailed) return null;
  return (
    <Text accessibilityRole="alert" style={styles.notice}>
      Your saved data could not be read. It is left untouched, so what you do now will not be saved. Close the
      app and open it again.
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
