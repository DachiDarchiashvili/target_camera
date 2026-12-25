import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ManualDetails, StepId, StepStatus, StepUpdate } from '@/camera/types';
import type { Credentials } from '@/onvif/security';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Logo } from '@/components/Logo';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { StepCard } from '@/components/StepCard';
import { StorageNotice } from '@/components/StorageNotice';
import { Colors, Fonts } from '@/constants/theme';
import { CALIBERS, shownCaliber, type CaliberId } from '@/domain/calibers';
import { fitsFrame } from '@/domain/calibration';
import type { Size } from '@/domain/geometry';
import { parsePositive } from '@/domain/input';
import { shotCount } from '@/domain/session';
import { useAppStore } from '@/store/AppStore';
import { currentSession, setupChangeAffectsShots } from '@/store/reducer';

/**
 * `detail` is what the camera reported. Without it the screen words its own line: the `note`, or what
 * the step is for. Own lines are not kept as text, so that they follow the language.
 */
type Step = { status: StepStatus; detail?: string; note?: 'skipped' | 'loggingIn' };
type Steps = Record<StepId, Step>;
/** Which connection attempt is running; a new object restarts it. */
type Run = { manual: ManualDetails | null; credentials: Credentials | null };

const initialSteps: Steps = {
  saved: { status: 'waiting' },
  discover: { status: 'waiting' },
  login: { status: 'waiting' },
  video: { status: 'waiting' },
};
const STEP_IDS = Object.keys(initialSteps) as StepId[];
const DISTANCES = ['100', '200', '300', '500', '600'].map((d) => ({ value: d, label: d }));

/** Marks the automatic steps as abandoned when the details are typed instead; the rest starts over. */
const skipAutomatic = (steps: Steps): Steps => {
  const skip = (step: Step): Step => (step.status === 'done' ? step : { status: 'failed', note: 'skipped' });
  return { ...initialSteps, saved: skip(steps.saved), discover: skip(steps.discover) };
};

export default function Index() {
  const { state } = useAppStore();
  // The start screen is not rendered before then, so no camera is looked for behind the selector.
  if (state.language === null) return <Redirect href="/language" />;
  return <StartScreen />;
}

function StartScreen() {
  const { state, dispatch, camera } = useAppStore();
  const { t } = useTranslation();
  const [run, setRun] = useState<Run | null>({ manual: null, credentials: null });
  const [steps, setSteps] = useState(initialSteps);
  const [sheet, setSheet] = useState<'manual' | 'login' | 'setup' | 'changed' | null>(null);
  /** Size of the camera's picture, once video plays. */
  const [frame, setFrame] = useState<Size | null>(null);
  /** Where to go once the changed distance or caliber has been settled. */
  const [next, setNext] = useState<'calibrate' | 'live'>('calibrate');

  const [needsLogin, setNeedsLogin] = useState(false);

  const [address, setAddress] = useState('');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');

  const [distanceText, setDistanceText] = useState(String(state.setup?.distanceM ?? 200));
  const [caliberId, setCaliberId] = useState<CaliberId>(state.setup?.caliberId ?? '6.5cm');
  const [customText, setCustomText] = useState(String(state.setup?.customMm ?? ''));

  useEffect(() => {
    if (!run) return;
    const on = ({ id, status, detail, needsLogin: asked }: StepUpdate) => {
      setSteps((s) => ({ ...s, [id]: { status, detail } }));
      if (asked) {
        setNeedsLogin(true);
        setSheet('login');
      }
      if (id === 'video' && status === 'done') {
        setFrame(camera.frame);
        setSheet('setup');
      }
    };
    return run.manual
      ? camera.connectManual(run.manual, on)
      : camera.connect(on, run.credentials ?? undefined);
  }, [run, camera]);

  const detailOf = (id: StepId) => {
    const { detail, note } = steps[id];
    return detail ?? t(note ? `connect.${note}` : `connect.idle.${id}`);
  };
  const videoReady = steps.video.status === 'done';
  const distance = parsePositive(distanceText);
  const customMm = caliberId === 'custom' ? parsePositive(customText) : null;
  const canContinue = distance !== null && (caliberId !== 'custom' || customMm !== null);

  const restart = () => {
    setSteps(initialSteps);
    setNeedsLogin(false);
    setSheet(null);
    setRun({ manual: null, credentials: null });
  };
  const enterManually = () => {
    setRun(null);
    // A video that already plays goes on until other details are used.
    if (!videoReady) setSteps(skipAutomatic);
    setSheet('manual');
  };
  const closeManual = () => (videoReady ? setSheet(null) : restart());
  const connectManually = () => {
    setSteps(skipAutomatic);
    setNeedsLogin(false);
    setSheet(null);
    setRun({ manual: { address: address.trim(), username, password }, credentials: null });
  };
  const logIn = () => {
    setSteps((s) => ({ ...s, login: { status: 'working', note: 'loggingIn' } }));
    setNeedsLogin(false);
    setSheet(null);
    // A typed address goes round again with the new login; a found camera is not searched for again.
    setRun((r) => (r?.manual
      ? { manual: { ...r.manual, username, password }, credentials: null }
      : { manual: null, credentials: { username, password } }));
  };
  const calibration = state.calibration;
  // The calibration kept from last time is good while the camera and target have not moved.
  const canReuse = calibration !== null && frame !== null && fitsFrame(calibration, frame);
  const session = currentSession(state);
  const setup = distance === null ? null : { distanceM: distance, caliberId, customMm };

  const saveSetup = (to: 'calibrate' | 'live') => {
    if (!setup) return;
    dispatch({ type: 'setupSaved', setup });
    setSheet(null);
    if (to === 'live') router.replace('/live');
    else router.push('/calibrate/position');
  };
  /** Shots already on record were measured at the old distance and caliber, so ask what to do with them. */
  const goOn = (to: 'calibrate' | 'live') => {
    if (!setup || !setupChangeAffectsShots(state, setup)) {
      saveSetup(to);
      return;
    }
    setNext(to);
    setSheet('changed');
  };
  const startNewSession = () => {
    const now = new Date();
    dispatch({ type: 'sessionFinished', id: `session-${now.getTime()}`, now: now.toISOString(), imageUri: null });
    saveSetup(next);
  };

  return (
    <Screen
      header={<ProgressHeader step={videoReady ? 1 : 0} />}
      footer={<Button label={t('connect.enterDetails')} onPress={enterManually} />}
    >
      <View style={styles.intro}>
        <Logo />
        <Text accessibilityRole="header" style={styles.appName}>Target Camera</Text>
        <Text style={styles.introText}>
          {t('connect.intro')}
        </Text>
        <Text style={styles.simulated}>{t(camera.capture ? 'connect.liveCamera' : 'connect.simulatedCamera')}</Text>
      </View>

      <StorageNotice />
      {STEP_IDS.map((id) => (
        <StepCard
          key={id}
          title={t(`connect.step.${id}`)}
          status={steps[id].status}
          detail={detailOf(id)}
          onPress={id === 'login' && needsLogin ? () => setSheet('login') : undefined}
        />
      ))}
      <StepCard
        title={t('connect.setupTitle')}
        detail={t('connect.setupDetail')}
        status={videoReady ? 'working' : 'waiting'}
        onPress={videoReady ? () => setSheet('setup') : undefined}
      />

      <BottomSheet visible={sheet === 'manual'} onClose={closeManual} title={t('connect.enterDetails')}>
        <Text style={styles.sheetText}>{t('connect.manualText')}</Text>
        <Field label={t('connect.address')} placeholder="192.168.1.64" value={address} onChangeText={setAddress} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Field label={t('connect.username')} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        <Field label={t('connect.password')} value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} secureTextEntry />
        <Button variant="primary" label={t('connect.check')} disabled={!address.trim()} onPress={connectManually} />
        <Button label={t('connect.searchAgain')} onPress={restart} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'login'} onClose={() => setSheet(null)} title={t('connect.step.login')}>
        <Text style={styles.sheetText}>{detailOf('login')}.</Text>
        <Field label={t('connect.username')} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        <Field label={t('connect.password')} value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} secureTextEntry />
        <Button variant="primary" label={t('connect.logIn')} disabled={!username.trim()} onPress={logIn} />
        <Button label={t('connect.otherAddress')} onPress={enterManually} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'setup'} onClose={() => setSheet(null)} title={t('connect.setupTitle')}>
        <Text style={styles.sheetText}>{t('connect.setupText')}</Text>
        <Field label={t('connect.distance')} value={distanceText} onChangeText={setDistanceText} keyboardType="decimal-pad" />
        <Segmented options={DISTANCES} value={distanceText} onChange={setDistanceText} />
        <View accessibilityRole="radiogroup">
          <Text style={styles.listLabel}>{t('connect.caliber')}</Text>
          {CALIBERS.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: c.id === caliberId }}
              android_ripple={{ color: Colors.borderStrong }}
              onPress={() => setCaliberId(c.id)}
              style={styles.radioRow}
            >
              <View style={styles.radio}>{c.id === caliberId && <View style={styles.radioDot} />}</View>
              <Text style={styles.radioText}>{c.id === 'custom' ? t('connect.customCaliber') : c.name}</Text>
            </Pressable>
          ))}
        </View>
        {caliberId === 'custom' && (
          <Field label={t('connect.bullet')} value={customText} onChangeText={setCustomText} keyboardType="decimal-pad" />
        )}
        {canReuse && (
          <Button variant="primary" label={t('connect.useSaved')} disabled={!canContinue} onPress={() => goOn('live')} />
        )}
        <Button
          variant={canReuse ? undefined : 'primary'}
          label={t(calibration ? 'connect.calibrateAgain' : 'connect.toCalibration')}
          disabled={!canContinue}
          onPress={() => goOn('calibrate')}
        />
        {calibration && (
          <Text style={styles.sheetText}>
            {t(canReuse ? 'connect.savedOk' : 'connect.savedOtherSize')}
          </Text>
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'changed'} onClose={() => setSheet('setup')} title={t('connect.changedTitle')}>
        <Text style={styles.sheetText}>
          {session &&
            t('connect.changedText', {
              shots: t('live.shots', { count: shotCount(session) }),
              distance: session.distanceM,
              caliber: shownCaliber(session.caliber, t),
            })}
        </Text>
        <Button variant="primary" label={t('connect.newSession')} onPress={startNewSession} />
        <Text style={styles.sheetText}>{t('connect.newSessionText')}</Text>
        <Button label={t('connect.recalculate')} onPress={() => saveSetup(next)} />
        <Text style={styles.sheetText}>{t('connect.recalculateText')}</Text>
        <Button label={t('common.back')} onPress={() => setSheet('setup')} />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 8 },
  appName: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 28 },
  introText: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 14, textAlign: 'center' },
  simulated: { color: Colors.accent, fontFamily: Fonts.medium, fontSize: 12 },
  sheetText: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  listLabel: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.accent },
  radioText: { color: Colors.text, fontFamily: Fonts.medium, fontSize: 15 },
});
