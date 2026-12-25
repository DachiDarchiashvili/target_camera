import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import type { ClickValue, groupCorrections } from '@/domain/sight';
import { describeCorrection } from '@/domain/sightText';

type Row = ReturnType<typeof groupCorrections>[number];

/** Every group with its size and sight correction, newest first. */
export function GroupList({ rows, click }: { rows: Row[]; click: ClickValue }) {
  const { t } = useTranslation();
  if (rows.length === 0) return <Text style={styles.empty}>{t('live.noHits')}</Text>;
  return [...rows]
    .reverse()
    .map((row, i) => <GroupCard key={row.group.number} row={row} newest={i === 0 && !row.group.cut} click={click} />);
}

type CardProps = { row: Row; newest: boolean; click: ClickValue };

function GroupCard({ row: { group, correction }, newest, click }: CardProps) {
  const { t } = useTranslation();
  const text = correction && describeCorrection(correction, click, t);
  return (
    <View style={[styles.group, newest && styles.newest]}>
      <View style={styles.top}>
        <View style={styles.counts}>
          <Text style={[styles.name, newest && styles.newestName]}>{t('live.group', { number: group.number })}</Text>
          <Text style={styles.small}>
            {group.cut
              ? t('live.shots', { count: group.hits.length })
              : t('live.shotsOf', { fired: group.hits.length, count: group.size })}
          </Text>
        </View>
        <View style={styles.size}>
          <Text style={styles.moa}>{group.moa === null ? '—' : `${group.moa.toFixed(2)} MOA`}</Text>
          <Text style={styles.small}>{group.sizeMm === null
              ? group.cut ? '' : t('live.needsShots', { count: 2 })
              : `${Math.round(group.sizeMm)} ${t('units.mm')}`}</Text>
        </View>
      </View>
      {text && (
        <View style={styles.correction}>
          <Text style={styles.small}>
            {group.hits.length < group.size && !group.cut ? t('live.soFar', { miss: text.miss }) : text.miss}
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  counts: { flexShrink: 1 },
  name: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  newestName: { color: Colors.accent },
  size: { alignItems: 'flex-end' },
  moa: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 20 },
  small: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  correction: { marginTop: 6, gap: 2 },
  adjust: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
});
