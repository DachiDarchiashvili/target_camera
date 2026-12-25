import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import type { ClickValue, groupCorrections } from '@/domain/sight';
import { describeCorrection } from '@/domain/sightText';

type Row = ReturnType<typeof groupCorrections>[number];

/** Every group with its size and sight correction, newest first. */
export function GroupList({ rows, click }: { rows: Row[]; click: ClickValue }) {
  if (rows.length === 0) return <Text style={styles.empty}>No hits yet. Shoot when the range is clear.</Text>;
  return [...rows]
    .reverse()
    .map((row, i) => <GroupCard key={row.group.number} row={row} newest={i === 0 && !row.group.cut} click={click} />);
}

type CardProps = { row: Row; newest: boolean; click: ClickValue };

function GroupCard({ row: { group, correction }, newest, click }: CardProps) {
  const text = correction && describeCorrection(correction, click);
  return (
    <View style={[styles.group, newest && styles.newest]}>
      <View style={styles.top}>
        <View>
          <Text style={[styles.name, newest && styles.newestName]}>Group {group.number}</Text>
          <Text style={styles.small}>
            {group.cut ? `${group.hits.length} ${group.hits.length === 1 ? 'shot' : 'shots'}` : `${group.hits.length} of ${group.size} shots`}
          </Text>
        </View>
        <View style={styles.size}>
          <Text style={styles.moa}>{group.moa === null ? '—' : `${group.moa.toFixed(2)} MOA`}</Text>
          <Text style={styles.small}>{group.sizeMm === null ? (group.cut ? '' : 'needs 2 shots') : `${Math.round(group.sizeMm)} mm`}</Text>
        </View>
      </View>
      {text && (
        <View style={styles.correction}>
          <Text style={styles.small}>
            {group.hits.length < group.size && !group.cut ? 'So far: ' : ''}{text.miss}
          </Text>
          <Text style={styles.small}>{text.angle}</Text>
          <Text style={styles.adjust}>{text.adjust}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    color: Colors.muted,
    fontFamily: Fonts.body,
    textAlign: 'center',
  },
  group: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  newest: { borderColor: Colors.accent },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  newestName: { color: Colors.accent },
  size: { alignItems: 'flex-end' },
  moa: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 20 },
  small: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  correction: { marginTop: 6, gap: 2 },
  adjust: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
});
