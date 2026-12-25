import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { Zoomable } from '@/components/Zoomable';
import { Colors, Fonts } from '@/constants/theme';
import { bulletMm } from '@/domain/calibers';
import { isSilhouette, MIN_PIXELS_PER_HOLE, pixelsPerHole, warpFor, type Calibration, type Shape } from '@/domain/calibration';
import type { Quad } from '@/domain/geometry';
import { parsePositive } from '@/domain/input';
import { ZOOM_PIXELS } from '@/domain/viewport';
import { useCapture } from '@/hooks/useCapture';
import { useAppStore } from '@/store/AppStore';

export default function SizeScreen() {
  const { state, dispatch, camera } = useAppStore();
  const window = useWindowDimensions();
  const params = useLocalSearchParams<{ shape: Shape; handles: string }>();
  const last = state.calibration;
  const [widthText, setWidthText] = useState(last ? String(last.widthCm) : '');
  const [heightText, setHeightText] = useState(last ? String(last.heightCm) : '');

  const { setup } = state;
  const { shape, handles } = params;
  const widthCm = parsePositive(widthText);
  const heightCm = shape === 'square' ? widthCm : parsePositive(heightText);
  const calibration: Calibration | null =
    shape && handles && widthCm && heightCm
      ? { shape, handles: JSON.parse(handles) as Quad, widthCm, heightCm, frame: camera.frame }
      : null;
  const [zoom, setZoom] = useState(1);
  const [touching, setTouching] = useState(false);
  const photo = useCapture(camera, calibration ? warpFor(calibration, zoom > 1 ? ZOOM_PIXELS : 600) : undefined, 1000);
  if (!setup || !shape || !handles) return <Redirect href="/" />;

  const bullet = bulletMm(setup.caliberId, setup.customMm)!;
  const pixels = calibration ? pixelsPerHole(calibration, bullet) : null;
  const sharp = pixels !== null && pixels >= MIN_PIXELS_PER_HOLE;

  const setWidth = (text: string) => {
    setWidthText(text);
    if (shape === 'square') setHeightText(text);
  };
  const setHeight = (text: string) => {
    setHeightText(text);
    if (shape === 'square') setWidthText(text);
  };
  const start = () => {
    if (!calibration) return;
    dispatch({ type: 'calibrated', calibration });
    // Live becomes the only screen, so back does not return to setup.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/live');
  };

  const diameter = shape === 'circle' ? ' (diameter)' : '';
  const maxSize = Math.min(window.width - 90, 360);
  const preview = calibration && targetViewSize(calibration, maxSize);

  return (
    <Screen
      header={<ProgressHeader step={2} />}
      scrollEnabled={!touching}
      title="Real size"
      subtitle={`${camera.capture ? 'Live camera.' : 'Simulated camera.'} ${isSilhouette(shape) ? 'Measure the box around the figure, from shoulder to shoulder and from the top of the head to the bottom, and enter it.' : 'Measure the outlined area and enter it.'}`}
      footer={
        <View style={styles.row}>
          <Button flex={1} label="Adjust shape" onPress={() => router.back()} />
          <Button flex={2} variant="primary" label="Start camera" disabled={!calibration} onPress={start} />
        </View>
      }
    >
      <View style={styles.row}>
        <View style={styles.field}>
          <Field label={`Width, cm${diameter}`} value={widthText} onChangeText={setWidth} keyboardType="decimal-pad" />
        </View>
        <View style={styles.field}>
          <Field
            label={`Height, cm${diameter}`}
            value={shape === 'square' ? widthText : heightText}
            onChangeText={setHeight}
            keyboardType="decimal-pad"
          />
        </View>
      </View>
      {calibration && preview && (
        <>
          <View style={styles.preview}>
            <Text style={styles.caption}>Corrected preview</Text>
            <Zoomable
              view={preview}
              content={preview}
              label="Corrected preview. Pinch or double tap to zoom, drag to move."
              onInteracting={setTouching}
              onZoom={setZoom}
            >
              {(z) => (
                <TargetView calibration={calibration} scene={camera.scene} maxSize={maxSize} photo={photo.uri} markScale={1 / z} />
              )}
            </Zoomable>
          </View>
          <Text style={[styles.notice, !sharp && styles.warning]}>
            {sharp
              ? `Sharp enough: a ${bullet} mm hole is about ${Math.round(pixels!)} pixels wide.`
              : `A ${bullet} mm hole is only about ${Math.round(pixels!)} pixels wide. Move the camera closer to the target.`}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  field: { flex: 1 },
  preview: { alignItems: 'center', gap: 6 },
  caption: { alignSelf: 'flex-start', color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  notice: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.noticeBorder,
    backgroundColor: Colors.noticeSurface,
    color: Colors.noticeText,
    fontFamily: Fonts.body,
    fontSize: 13,
  },
  warning: { borderColor: Colors.fail, backgroundColor: Colors.failSurface, color: Colors.fail },
});
