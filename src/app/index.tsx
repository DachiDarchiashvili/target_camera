import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { ManualDetails, StepId, StepStatus, StepUpdate } from '@/camera/types';
import type { Credentials } from '@/onvif/security';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { StepCard } from '@/components/StepCard';
import { Colors, Fonts } from '@/constants/theme';
import { CALIBERS, type CaliberId } from '@/domain/calibers';
import { parsePositive } from '@/domain/input';
import { useAppStore } from '@/store/AppStore';

type Steps = Record<StepId, { status: StepStatus; detail: string }>;
/** Which connection attempt is running; a new object restarts it. */
type Run = { manual: ManualDetails | null; credentials: Credentials | null };

const TITLES: Record<StepId, string> = {
  saved: 'Saved camera',
  discover: 'Searching the network',
  login: 'Camera login',
  video: 'Video check',
};
const STEP_IDS = Object.keys(TITLES) as StepId[];
const DISTANCES = ['100', '200', '300', '500', '600'].map((d) => ({ value: d, label: d }));

const initialSteps: Steps = {
  saved: { status: 'waiting', detail: 'The camera used last time' },
  discover: { status: 'waiting', detail: 'Looks for ONVIF cameras' },
  login: { status: 'waiting', detail: 'Only if the camera asks for one' },
  video: { status: 'waiting', detail: 'Waiting for the first frames' },
};

/** Marks the automatic steps as abandoned when the details are typed instead. */
const skipAutomatic = (steps: Steps): Steps => {
  const skip = (step: Steps[StepId]) =>
    step.status === 'done' ? step : { status: 'failed' as const, detail: 'Skipped' };
  return { ...steps, saved: skip(steps.saved), discover: skip(steps.discover) };
};

export default function StartScreen() {
  const { state, dispatch, camera } = useAppStore();
  const [run, setRun] = useState<Run | null>({ manual: null, credentials: null });
  const [steps, setSteps] = useState(initialSteps);
  const [sheet, setSheet] = useState<'manual' | 'login' | 'setup' | null>(null);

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
      if (id === 'video' && status === 'done') setSheet('setup');
    };
    return run.manual
      ? camera.connectManual(run.manual, on)
      : camera.connect(on, run.credentials ?? undefined);
  }, [run, camera]);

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
    setSteps(skipAutomatic);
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
    setSteps((s) => ({ ...s, login: { status: 'working', detail: 'Logging in…' } }));
    setNeedsLogin(false);
    setSheet(null);
    // A typed address goes round again with the new login; a found camera is not searched for again.
    setRun((r) => (r?.manual
      ? { manual: { ...r.manual, username, password }, credentials: null }
      : { manual: null, credentials: { username, password } }));
  };
  const saveSetup = () => {
    if (distance === null) return false;
    dispatch({ type: 'setupSaved', setup: { distanceM: distance, caliberId, customMm } });
    setSheet(null);
    return true;
  };
  const toCalibration = () => {
    if (saveSetup()) router.push('/calibrate/position');
  };
  // The calibration kept from last time is good while the camera and target have not moved.
  const useSavedCalibration = () => {
    if (saveSetup()) router.replace('/live');
  };

  return (
    <Screen
      header={<ProgressHeader step={videoReady ? 1 : 0} />}
      footer={<Button label="Enter camera details" onPress={enterManually} />}
    >
      <View style={styles.intro}>
        <Logo />
        <Text accessibilityRole="header" style={styles.appName}>Target Camera</Text>
        <Text style={styles.introText}>
          Getting your camera ready. Keep it powered and on the same Wi-Fi.
        </Text>
        <Text style={styles.simulated}>{camera.capture ? 'Live camera' : 'Simulated camera'}</Text>
      </View>

      {STEP_IDS.map((id) => (
        <StepCard
          key={id}
          title={TITLES[id]}
          {...steps[id]}
          onPress={id === 'login' && needsLogin ? () => setSheet('login') : undefined}
        />
      ))}
      <StepCard
        title="Shooting setup"
        detail="Distance and caliber"
        status={videoReady ? 'working' : 'waiting'}
        onPress={videoReady ? () => setSheet('setup') : undefined}
      />

      <BottomSheet visible={sheet === 'manual'} onClose={closeManual} title="Enter camera details">
        <Text style={styles.sheetText}>Use this if the camera is not found automatically.</Text>
        <Field label="IP address or stream URL" placeholder="192.168.1.64" value={address} onChangeText={setAddress} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        <Field label="Password" value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} secureTextEntry />
        <Button variant="primary" label="Connect and check video" disabled={!address.trim()} onPress={connectManually} />
        <Button label="Search again" onPress={restart} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'login'} onClose={() => setSheet(null)} title="Camera login">
        <Text style={styles.sheetText}>{steps.login.detail}.</Text>
        <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        <Field label="Password" value={password} onChangeText={setPassword} autoCapitalize="none" autoCorrect={false} secureTextEntry />
        <Button variant="primary" label="Log in" disabled={!username.trim()} onPress={logIn} />
        <Button label="Enter a different address" onPress={enterManually} />
      </BottomSheet>

      <BottomSheet visible={sheet === 'setup'} onClose={() => setSheet(null)} title="Shooting setup">
        <Text style={styles.sheetText}>Video is coming in. Two details before calibration.</Text>
        <Field label="Target distance, metres (required)" value={distanceText} onChangeText={setDistanceText} keyboardType="decimal-pad" />
        <Segmented options={DISTANCES} value={distanceText} onChange={setDistanceText} />
        <View accessibilityRole="radiogroup">
          <Text style={styles.listLabel}>Caliber (optional)</Text>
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
              <Text style={styles.radioText}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
        {caliberId === 'custom' && (
          <Field label="Bullet diameter, mm" value={customText} onChangeText={setCustomText} keyboardType="decimal-pad" />
        )}
        {state.calibration && (
          <Button variant="primary" label="Use saved calibration" disabled={!canContinue} onPress={useSavedCalibration} />
        )}
        <Button
          variant={state.calibration ? undefined : 'primary'}
          label={state.calibration ? 'Calibrate again' : 'Continue to calibration'}
          disabled={!canContinue}
          onPress={toCalibration}
        />
        {state.calibration && (
          <Text style={styles.sheetText}>Use the saved calibration only if the camera and target have not moved.</Text>
        )}
      </BottomSheet>
    </Screen>
  );
}

function Logo() {
  return (
    <Svg width={120} height={120} viewBox="0 0 120 120">
      <Circle cx={60} cy={60} r={56} fill="none" stroke={Colors.border} strokeWidth={1.5} />
      <Circle cx={60} cy={60} r={38} fill="none" stroke={Colors.borderStrong} strokeWidth={1.5} />
      <Circle cx={60} cy={60} r={20} fill="none" stroke={Colors.accent} strokeWidth={2} />
      <Path d="M60 0v34M60 86v34M0 60h34M86 60h34" stroke={Colors.accent} strokeWidth={2} />
      <Circle cx={66} cy={55} r={5} fill={Colors.hit} />
      <Circle cx={55} cy={66} r={5} fill={Colors.hit} fillOpacity={0.55} />
    </Svg>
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
