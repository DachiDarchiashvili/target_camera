import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { StepStatus } from '@/camera/types';
import { Colors, Fonts } from '@/constants/theme';

type Props = { title: string; detail: string; status: StepStatus; onPress?: () => void };

function StatusIcon({ status }: { status: StepStatus }) {
  if (status === 'working') return <ActivityIndicator size={28} color={Colors.accent} />;
  return (
    <Svg width={28} height={28} viewBox="0 0 28 28">
      {status === 'waiting' && (
        <Circle cx={14} cy={14} r={12} fill="none" stroke={Colors.borderStrong} strokeWidth={2} />
      )}
      {status === 'done' && (
        <>
          <Circle cx={14} cy={14} r={13} fill={Colors.okSurface} />
          <Path d="M8 14l4 4 8-8" fill="none" stroke={Colors.ok} strokeWidth={2.5} />
        </>
      )}
      {status === 'failed' && (
        <>
          <Circle cx={14} cy={14} r={13} fill={Colors.failSurface} />
          <Path d="M9 9l10 10M19 9L9 19" stroke={Colors.fail} strokeWidth={2.5} />
        </>
      )}
    </Svg>
  );
}

export function StepCard({ title, detail, status, onPress }: Props) {
  const { t } = useTranslation();
  return (
    <View style={[styles.clip, (status === 'waiting' || status === 'failed') && styles.faded]}>
      <Pressable
        accessibilityLabel={`${title}: ${t(`status.${status}`)}. ${detail}`}
        android_ripple={onPress ? { color: Colors.borderStrong } : undefined}
        disabled={!onPress}
        onPress={onPress}
        style={[styles.card, status === 'working' && styles.active]}
      >
        <StatusIcon status={status} />
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { borderRadius: 16, overflow: 'hidden' },
  faded: { opacity: 0.7 },
  card: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
  },
  active: { borderColor: Colors.accent },
  text: { flex: 1 },
  title: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 15 },
  detail: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
});
