import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Screen } from '@/components/Screen';
import { Colors, Fonts } from '@/constants/theme';
import { bestMoa, EXAMPLE_SESSIONS, shotCount, type SessionRecord } from '@/domain/session';
import { currentSession } from '@/store/reducer';
import { useAppStore } from '@/store/AppStore';

export default function SessionsScreen() {
  const { state, dispatch } = useAppStore();
  const current = currentSession(state);
  const sessions = current ? [current, ...EXAMPLE_SESSIONS] : EXAMPLE_SESSIONS;

  return (
    <Screen
      title="Sessions"
      subtitle="Simulated shots. Kept only until the app closes."
      footer={
        <>
          <Button variant="primary" label="Save and share target image (coming later)" disabled onPress={() => {}} />
          <Button label="Back to live view" onPress={() => router.back()} />
        </>
      }
    >
      {sessions.map((s) => (
        <Row key={s.id} session={s} perGroup={state.perGroup} />
      ))}
      <Field
        label="Notes for today"
        value={state.notes}
        onChangeText={(notes) => dispatch({ type: 'notesChanged', notes })}
        multiline
        style={styles.notes}
      />
    </Screen>
  );
}

function Row({ session, perGroup }: { session: SessionRecord; perGroup: number }) {
  const best = bestMoa(session, perGroup);
  const last = session.strings.at(-1)!;
  const shots = shotCount(session);
  return (
    <View style={styles.row}>
      <Thumbnail string={last} />
      <View style={styles.main}>
        <Text style={styles.label}>{session.label}</Text>
        <Text style={styles.small}>
          {session.caliber} · {shots} {shots === 1 ? 'shot' : 'shots'}
        </Text>
        {session.example && <Text style={styles.example}>Example</Text>}
      </View>
      <View style={styles.best}>
        <Text style={styles.moa}>{best === null ? '—' : best.toFixed(2)}</Text>
        <Text style={styles.small}>best MOA</Text>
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
  main: { flex: 1 },
  label: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  small: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  example: { color: Colors.accent, fontFamily: Fonts.medium, fontSize: 11 },
  best: { alignItems: 'flex-end' },
  moa: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 17 },
  notes: { minHeight: 90, paddingVertical: 12, textAlignVertical: 'top' },
});
