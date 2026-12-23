import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Detection } from '@/camera/detectionLoop';
import type { Link } from '@/camera/reconnect';
import { Colors, Fonts } from '@/constants/theme';

const DETECTION_TEXT: Record<Detection['status'], string> = {
  off: 'starting detection',
  learning: 'learning the clean target',
  watching: 'watching for holes',
  paused: 'paused, something moved',
};

type Props = {
  title: string;
  simulated: boolean;
  link: Link;
  detection: Detection;
  onSessions: () => void;
};

function statusText({ simulated, link, detection }: Omit<Props, 'title' | 'onSessions'>): string {
  if (simulated) return 'Simulated';
  if (link.state === 'reconnecting') return 'Video lost';
  if (link.state === 'stopped') return 'Stopped';
  return `Live video · ${DETECTION_TEXT[detection.status]}`;
}

export function LiveHeader({ title, onSessions, ...state }: Props) {
  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={[styles.status, state.link.state !== 'live' && styles.lost]}>● {statusText(state)}</Text>
      </View>
      <Pressable accessibilityRole="button" android_ripple={{ color: Colors.borderStrong }} onPress={onSessions} style={styles.link}>
        <Text style={styles.linkText}>Sessions</Text>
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
