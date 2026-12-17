import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Path } from 'react-native-svg';

import { Button } from '@/components/Button';
import { FrameView } from '@/components/FrameView';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { Colors, Fonts } from '@/constants/theme';
import { positionGuides } from '@/domain/calibration';
import { useCapture } from '@/hooks/useCapture';
import { useAppStore } from '@/store/AppStore';

const REFRESH_MS = 700;

const TIPS = [
  'Fill most of the picture with the target. The closer the camera, the sharper the holes.',
  'Keep the camera level and straight on to the target. A steep angle stretches the picture.',
  'Keep the whole target inside the picture, with a little room around it.',
];

export default function PositionScreen() {
  const { state, camera } = useAppStore();
  const window = useWindowDimensions();
  const live = useCapture(camera, undefined, REFRESH_MS);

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
      title="Position the camera"
      subtitle={real ? 'Live view. Move the camera or its stand until the target looks right.' : 'Simulated camera. A real camera shows its live view here.'}
      footer={
        <Button
          variant="primary"
          label="Take frame and mark the target"
          onPress={() => router.push('/calibrate/shape')}
        />
      }
    >
      <View style={{ width, alignSelf: 'center' }}>
        <FrameView scene={scene} frame={frame} width={width} height={height} photo={live.uri}>
          <Path d={toPath(guides.thirds)} stroke="#fff" strokeOpacity={0.35} strokeWidth={stroke} />
          <Path d={toPath(guides.cross)} stroke={Colors.accent} strokeWidth={stroke * 2} />
        </FrameView>
        {real && live.uri === null && (
          <View pointerEvents="none" style={styles.waiting}>
            <Text style={styles.waitingText}>Waiting for the camera…</Text>
          </View>
        )}
      </View>
      {live.error && <Text style={styles.error}>{live.error}</Text>}
      {real && <Text style={styles.size}>{frame.width}×{frame.height} pixels</Text>}
      <View style={styles.tips}>
        {TIPS.map((tip) => (
          <Text key={tip} style={styles.tip}>• {tip}</Text>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  waiting: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  waitingText: { color: Colors.text, fontFamily: Fonts.medium, fontSize: 15 },
  error: { color: Colors.accent, fontSize: 14 },
  size: { color: Colors.muted, fontSize: 13, textAlign: 'center' },
  tips: { gap: 8 },
  tip: { color: Colors.muted, fontSize: 15, lineHeight: 21 },
});
