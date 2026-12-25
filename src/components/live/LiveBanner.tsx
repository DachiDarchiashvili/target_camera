import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { Link } from '@/camera/reconnect';
import { Button } from '@/components/Button';
import { Colors, Fonts } from '@/constants/theme';

type Props = {
  link: Link;
  /** The picture is steady but no longer matches the reference. */
  moved: boolean;
  /** Why pictures are not coming, while the video itself seems fine. */
  problem: string | null;
  onRetry: () => void;
  onResume: () => void;
  onRecalibrate: () => void;
  onRelearn: () => void;
};

/** What keeps holes from being found right now, and what to do about it. Empty when all is well. */
export function LiveBanner({ link, moved, problem, onRetry, onResume, onRecalibrate, onRelearn }: Props) {
  const { t } = useTranslation();
  if (link.state === 'stopped') {
    return (
      <Banner title={t('live.stopped')} text={t('live.stoppedText')}>
        <Button variant="primary" label={t('live.resume')} onPress={onResume} />
      </Banner>
    );
  }
  if (link.state === 'reconnecting') {
    return (
      <Banner
        title={t('live.reconnecting', { attempt: link.attempt })}
        text={t('live.reconnectingText', { detail: link.detail })}
      >
        <Button label={t('live.tryNow')} onPress={onRetry} />
      </Banner>
    );
  }
  if (moved) {
    return (
      <Banner
        title={t('live.movedTitle')}
        text={t('live.movedText')}
      >
        <Button variant="primary" label={t('common.recalibrate')} onPress={onRecalibrate} />
        <Button label={t('live.nothingMoved')} onPress={onRelearn} />
      </Banner>
    );
  }
  return problem ? <Banner title={t('live.noPicture')} text={problem} /> : null;
}

function Banner({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.banner}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.fail,
    backgroundColor: Colors.failSurface,
  },
  title: { color: Colors.fail, fontFamily: Fonts.semibold, fontSize: 14 },
  text: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
});
