import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Detection } from '@/camera/detectionLoop';
import type { Link } from '@/camera/reconnect';
import { Colors, Fonts } from '@/constants/theme';

const DETECTION_KEY = {
  off: 'live.detectionOff',
  learning: 'live.detectionLearning',
  watching: 'live.detectionWatching',
  paused: 'live.detectionPaused',
} as const satisfies Record<Detection['status'], string>;

type Props = {
  title: string;
  simulated: boolean;
  link: Link;
  detection: Detection;
  onSessions: () => void;
};

function statusText(t: TFunction, { simulated, link, detection }: Omit<Props, 'title' | 'onSessions'>): string {
  if (simulated) return t('common.simulated');
  if (link.state === 'reconnecting') return t('live.videoLost');
  if (link.state === 'stopped') return t('live.stopped');
  return t('live.videoStatus', { detection: t(DETECTION_KEY[detection.status]) });
}

export function LiveHeader({ title, onSessions, ...state }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={[styles.status, state.link.state !== 'live' && styles.lost]}>● {statusText(t, state)}</Text>
      </View>
      <Pressable accessibilityRole="button" android_ripple={{ color: Colors.borderStrong }} onPress={onSessions} style={styles.link}>
        <Text style={styles.linkText}>{t('live.sessions')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 18 },
  status: { color: Colors.ok, fontFamily: Fonts.body, fontSize: 12 },
  lost: { color: Colors.fail },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  linkText: { color: Colors.accent, fontFamily: Fonts.semibold, fontSize: 14 },
});
