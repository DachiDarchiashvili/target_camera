import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Path } from 'react-native-svg';

import { Button } from '@/components/Button';
import { FrameView } from '@/components/FrameView';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { Zoomable } from '@/components/Zoomable';
import { Colors } from '@/constants/theme';
import { positionGuides } from '@/domain/calibration';
import { useCapture } from '@/hooks/useCapture';
import { useAppStore } from '@/store/AppStore';

const REFRESH_MS = 700;

const TIPS = ['tipFill', 'tipLevel', 'tipWhole'] as const;

export default function PositionScreen() {
  const { state, camera } = useAppStore();
  const window = useWindowDimensions();
  const { t } = useTranslation();
  const live = useCapture(camera, undefined, REFRESH_MS);
  const [touching, setTouching] = useState(false);

  if (!state.setup) return <Redirect href="/" />;

  const { frame, scene } = camera;
  const real = camera.capture !== undefined;
  const width = Math.min(window.width - 40, 560, window.height * 0.45 * (frame.width / frame.height));
  const height = width * (frame.height / frame.width);
  const guides = positionGuides(frame);
  const stroke = frame.width / 600;
  const toPath = (lines: number[][]) => lines.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('');

  return (
    <Screen
      header={<ProgressHeader step={2} />}
      scrollEnabled={!touching}
      title={t('calibrate.positionTitle')}
      subtitle={t(real ? 'calibrate.positionLive' : 'calibrate.positionSimulated')}
      footer={
        <Button
          variant="primary"
          label={t('calibrate.takeFrame')}
          onPress={() => router.push('/calibrate/shape')}
        />
      }
    >
      <Zoomable
        view={{ width, height }}
        content={{ width, height }}
        label={t('calibrate.picture')}
        onInteracting={setTouching}
      >
        {(zoom) => (
          <FrameView scene={scene} frame={frame} width={width} height={height} photo={live.uri}>
            <Path d={toPath(guides.thirds)} stroke="#fff" strokeOpacity={0.35} strokeWidth={stroke / zoom} />
            <Path d={toPath(guides.cross)} stroke={Colors.accent} strokeWidth={(stroke * 2) / zoom} />
          </FrameView>
        )}
      </Zoomable>
      {live.error && <Text style={styles.error}>{live.error}</Text>}
      {real && <Text style={styles.size}>{t('calibrate.pixels', { width: frame.width, height: frame.height })}</Text>}
      <View style={styles.tips}>
        {TIPS.map((tip) => (
          <Text key={tip} style={styles.tip}>• {t(`calibrate.${tip}`)}</Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  error: { color: Colors.accent, fontSize: 14 },
  size: { color: Colors.muted, fontSize: 13, textAlign: 'center' },
  tips: { gap: 8 },
  tip: { color: Colors.muted, fontSize: 15, lineHeight: 21 },
});
