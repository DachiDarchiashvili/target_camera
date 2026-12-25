import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Colors, Fonts } from '@/constants/theme';
import type { Size } from '@/domain/geometry';

import { Zoomable } from './Zoomable';

type Props = {
  /** The picture to show, or null to show nothing. */
  uri: string | null;
  title: string;
  onClose: () => void;
};

/** A picture on the whole screen, to zoom into. Android back closes it. */
export function ImageViewer({ uri, title, onClose }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={uri !== null} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* A Modal is a window of its own, which the app's gesture root does not reach. */}
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            android_ripple={{ color: Colors.borderStrong, borderless: true }}
            onPress={onClose}
            style={styles.close}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <Path d="M6 6l12 12M18 6L6 18" stroke={Colors.text} strokeWidth={2} strokeLinecap="round" />
            </Svg>
          </Pressable>
        </View>
        {/* Keyed, so that each picture opens whole. */}
        {uri !== null && <Picture key={uri} uri={uri} title={title} />}
      </GestureHandlerRootView>
    </Modal>
  );
}

function Picture({ uri, title }: { uri: string; title: string }) {
  const { t } = useTranslation();
  const [view, setView] = useState<Size | null>(null);
  const [picture, setPicture] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  // Until the picture's shape is known it is given the whole window.
  const fit = view && picture ? Math.min(view.width / picture.width, view.height / picture.height) : null;
  const content = picture && fit ? { width: picture.width * fit, height: picture.height * fit } : view;
  return (
    <>
      <View style={styles.area} onLayout={(e) => setView(e.nativeEvent.layout)}>
        {view && content && (
          <Zoomable view={view} content={content} label={t('zoom.picture', { title })}>
            {() => (
              <Image
                source={{ uri }}
                contentFit="contain"
                // Kept at full size, so that zooming in does not show a shrunken copy.
                allowDownscaling={false}
                style={content}
                onLoad={(e) => setPicture(e.source)}
                onError={() => setFailed(true)}
              />
            )}
          </Zoomable>
        )}
      </View>
      <Text style={styles.hint}>{t(failed ? 'zoom.pictureFailed' : 'zoom.pictureHint')}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  title: { flex: 1, color: Colors.text, fontFamily: Fonts.heading, fontSize: 18 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  area: { flex: 1, justifyContent: 'center' },
  hint: { padding: 12, color: Colors.muted, fontFamily: Fonts.body, fontSize: 12, textAlign: 'center' },
});
