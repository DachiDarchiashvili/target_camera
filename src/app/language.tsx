import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { LanguageList } from '@/components/LanguageList';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Colors, Fonts } from '@/constants/theme';
import { setLanguage } from '@/i18n';
import type { LanguageCode } from '@/i18n/languages';
import { useAppStore } from '@/store/AppStore';

/** Shown on first run, until a language has been chosen. */
export default function LanguageScreen() {
  const { dispatch } = useAppStore();
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<LanguageCode>('en');

  // The screen is re-labelled at once; nothing is saved until Continue.
  const preview = (language: LanguageCode) => {
    setChosen(language);
    setLanguage(language);
  };
  const confirm = () => {
    dispatch({ type: 'languageSet', language: chosen });
    router.replace('/');
  };

  return (
    <Screen footer={<Button variant="primary" label={t('common.continue')} onPress={confirm} />}>
      <View style={styles.body}>
        <View style={styles.intro}>
          <Logo size={96} hits={false} />
          <Text accessibilityRole="header" style={styles.title}>{t('language.choose')}</Text>
          <Text style={styles.hint}>{t('language.hint')}</Text>
        </View>
        <LanguageList value={chosen} onChange={preview} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: 24 },
  intro: { alignItems: 'center', gap: 8 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 28, textAlign: 'center' },
  hint: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 14, textAlign: 'center' },
});
