import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { ImageViewer } from '@/components/ImageViewer';
import { Screen } from '@/components/Screen';
import { StorageNotice } from '@/components/StorageNotice';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { REDRAW_MS, Zoomable, type ZoomHandle } from '@/components/Zoomable';
import { Colors, Fonts } from '@/constants/theme';
import { caliberName, shownCaliber } from '@/domain/calibers';
import { groupHits } from '@/domain/grouping';
import { bestMoa, sessionTitle, shotCount, type SessionRecord } from '@/domain/session';
import { splitFor } from '@/domain/split';
import { deleteImage, keepImage, shareImage } from '@/persistence/sessionImage';
import { useAppStore } from '@/store/AppStore';
import { currentSession } from '@/store/reducer';

export default function SessionsScreen() {
  const { state, dispatch, camera } = useAppStore();
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const window = useWindowDimensions();
  const { t } = useTranslation();
  const card = useRef<ComponentRef<typeof View>>(null);
  const zoomable = useRef<ZoomHandle>(null);
  const [touching, setTouching] = useState(false);
  const [viewing, setViewing] = useState<SessionRecord | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<SessionRecord | null>(null);
  // The last picture made for sharing. The app it went to may still be reading it, so it goes with the next one.
  const shared = useRef<string | null>(null);

  const current = currentSession(state);
  const { calibration, setup, log, perGroup } = state;
  const showCard = current !== null && calibration !== null && setup !== null;
  const groups = setup ? groupHits(log.hits, perGroup, setup.distanceM, splitFor(log.hits, state.aims, state.sizeMarks)) : [];
  const maxSize = Math.min(window.width - 64, 420);
  const size = calibration && targetViewSize(calibration, maxSize);

  /** Takes a picture of the card, showing the whole target, and returns its file. */
  const snapshot = async () => {
    deleteImage(shared.current);
    shared.current = null;
    zoomable.current?.reset();
    await new Promise((resolve) => setTimeout(resolve, REDRAW_MS));
    return captureRef(card, { format: 'png', quality: 1 });
  };

  const share = async () => {
    setBusy(true);
    setMessage(null);
    try {
      shared.current = await snapshot();
      if (!(await shareImage(shared.current, t('sessions.shareDialog')))) setMessage(t('sessions.noSharing'));
    } catch {
      setMessage(t('sessions.shareFailed'));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!current) return;
    setBusy(true);
    setMessage(null);
    const now = new Date();
    const id = `session-${now.getTime()}`;
    try {
      const imageUri = keepImage(await snapshot(), id);
      dispatch({ type: 'sessionFinished', id, now: now.toISOString(), imageUri });
      setMessage(t('sessions.saved', { title: sessionTitle({ ...current, id }, t) }));
    } catch {
      setMessage(t('sessions.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const shareOld = async (s: SessionRecord) => {
    if (!s.imageUri) return;
    try {
      if (!(await shareImage(s.imageUri, sessionTitle(s, t)))) setMessage(t('sessions.noSharing'));
    } catch {
      setMessage(t('sessions.shareOldFailed'));
    }
  };

  const remove = (s: SessionRecord) => {
    setDeleting(null);
    deleteImage(s.imageUri);
    dispatch({ type: 'sessionDeleted', id: s.id });
  };

  return (
    <Screen
      title={t('sessions.title')}
      scrollEnabled={!touching}
      subtitle={t('sessions.subtitle')}
      footer={
        <>
          <Button variant="primary" label={t('sessions.shareImage')} disabled={!showCard || busy} onPress={share} />
          <Button label={t('sessions.finish')} disabled={!showCard || busy} onPress={finish} />
          <Button label={t('sessions.backToLive')} onPress={() => router.back()} />
        </>
      }
    >
      <StorageNotice />
      {message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}

      {showCard ? (
        <>
          {/* This card is what gets saved and shared. */}
          <View ref={card} collapsable={false} style={styles.card}>
            <Text style={styles.cardTitle}>
              {setup.distanceM} {t('units.m')} · {caliberName(setup.caliberId, setup.customMm, t)}
            </Text>
            <Zoomable
              ref={zoomable}
              view={size!}
              content={size!}
              label={t('live.target')}
              onInteracting={setTouching}
            >
              {(zoom) => (
                <TargetView
                  calibration={calibration}
                  scene={camera.scene}
                  maxSize={maxSize}
                  hits={log.hits}
                  photo={photo ?? null}
                  markScale={1 / zoom}
                />
              )}
            </Zoomable>
            <Text style={styles.small}>
              {groups.length
                ? groups
                    .map((g) => {
                      const line = t('sessions.groupLine', {
                        number: g.number,
                        shots: t('live.shots', { count: g.hits.length }),
                      });
                      return g.moa === null ? line : `${line}, ${g.moa.toFixed(2)} MOA`;
                    })
                    .join('\n')
                : t('sessions.noGroups')}
            </Text>
            {state.notes ? <Text style={styles.small}>{state.notes}</Text> : null}
          </View>
          <Text style={styles.hint}>{t('sessions.zoomHint')}</Text>
        </>
      ) : (
        <Text style={styles.small}>{t('sessions.empty')}</Text>
      )}

      <Field
        label={t('sessions.notes')}
        value={state.notes}
        onChangeText={(notes) => dispatch({ type: 'notesChanged', notes })}
        multiline
        style={styles.notes}
      />

      {current && <Row session={current} running />}
      {state.history.map((s) => (
        <Row
          key={s.id}
          session={s}
          onOpen={() => setViewing(s)}
          onShare={() => shareOld(s)}
          onDelete={() => setDeleting(s)}
        />
      ))}
      {!current && state.history.length === 0 && <Text style={styles.small}>{t('sessions.none')}</Text>}

      <ImageViewer uri={viewing?.imageUri ?? null} title={viewing ? sessionTitle(viewing, t) : ''} onClose={() => setViewing(null)} />

      <BottomSheet visible={deleting !== null} onClose={() => setDeleting(null)} title={t('sessions.deleteTitle')}>
        <Text style={styles.label}>
          {deleting && `${sessionTitle(deleting, t)} · ${t('live.shots', { count: shotCount(deleting) })}`}
        </Text>
        <Text style={styles.small}>{t('sessions.deleteText')}</Text>
        <Button variant="primary" label={t('common.delete')} onPress={() => deleting && remove(deleting)} />
        <Button label={t('sessions.keep')} onPress={() => setDeleting(null)} />
      </BottomSheet>
    </Screen>
  );
}

type RowProps = {
  session: SessionRecord;
  running?: boolean;
  onOpen?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
};

function Row({ session, running, onOpen, onShare, onDelete }: RowProps) {
  const { t } = useTranslation();
  const title = sessionTitle(session, t);
  const best = bestMoa(session, session.perGroup);
  const last = session.strings.at(-1)!;
  const shots = shotCount(session);
  return (
    <View style={styles.row}>
      {session.imageUri ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sessions.open', { title })}
          android_ripple={{ color: Colors.borderStrong, foreground: true }}
          onPress={onOpen}
        >
          <Image source={{ uri: session.imageUri }} contentFit="cover" style={styles.photo} />
        </Pressable>
      ) : (
        <Thumbnail string={last} />
      )}
      <View style={styles.main}>
        <Text style={styles.label}>{running ? t('sessions.running') : title}</Text>
        <Text style={styles.small}>
          {shownCaliber(session.caliber, t)} · {t('live.shots', { count: shots })}
        </Text>
        {session.notes ? <Text numberOfLines={1} style={styles.small}>{session.notes}</Text> : null}
        {!running && (
          <View style={styles.actions}>
            {session.imageUri && <Button label={t('common.share')} onPress={onShare ?? (() => {})} />}
            <Button label={t('common.delete')} accessibilityLabel={t('sessions.delete', { title })} onPress={onDelete ?? (() => {})} />
          </View>
        )}
      </View>
      <View style={styles.best}>
        <Text style={styles.moa}>{best === null ? '—' : best.toFixed(2)}</Text>
        <Text style={styles.small}>{t('sessions.best')}</Text>
      </View>
    </View>
  );
}

/** The latest string of shots, on a square of paper the size of its target. */
function Thumbnail({ string }: { string: SessionRecord['strings'][number] }) {
  const { width, height } = string.target;
  const side = Math.max(width, height);
  return (
    <Svg width={56} height={56} viewBox={`0 0 ${side} ${side}`}>
      <Rect width={width} height={height} rx={side * 0.1} fill={Colors.paper} />
      <Circle cx={width / 2} cy={height / 2} r={side * 0.18} fill={Colors.ink} />
      {string.hits.map((h) => (
        <Circle key={h.id} cx={h.x} cy={h.y} r={side * 0.05} fill={Colors.hit} fillOpacity={0.7} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  message: { color: Colors.accent, fontFamily: Fonts.medium, fontSize: 13 },
  card: {
    alignSelf: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hint: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12, textAlign: 'center' },
  cardTitle: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  photo: { width: 56, height: 56, borderRadius: 8 },
  main: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  label: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  small: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  best: { alignItems: 'flex-end' },
  moa: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 17 },
  notes: { minHeight: 90, paddingVertical: 12, textAlignVertical: 'top' },
});
