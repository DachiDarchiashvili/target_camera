import type { Dispatch } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import type { Action } from '@/store/reducer';

import { Icon, type IconName } from './Icon';

/** What the next tap on the target does; null selects a hit. */
export type TapMode = 'add' | 'move' | null;

type Props = {
  id: number;
  /** The hit's place among all `count` hits. */
  index: number;
  count: number;
  dispatch: Dispatch<Action>;
  onMove: () => void;
  onDelete: () => void;
};

/** What can be done with the selected hit. */
export function HitBar({ id, index, count, dispatch, onMove, onDelete }: Props) {
  const reorder = (step: -1 | 1) => dispatch({ type: 'hitReordered', id, step });
  return (
    <View style={styles.bar}>
      <Item icon="earlier" label="Earlier" disabled={index === 0} onPress={() => reorder(-1)} />
      <Item icon="move" label="Move" onPress={onMove} />
      <Item icon="bin" label="Delete" onPress={onDelete} />
      <Item icon="later" label="Later" disabled={index === count - 1} onPress={() => reorder(1)} />
    </View>
  );
}

type ItemProps = { icon: IconName; label: string; disabled?: boolean; onPress: () => void };

function Item({ icon, label, disabled = false, onPress }: ItemProps) {
  return (
    <View style={styles.clip}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        android_ripple={{ color: Colors.borderStrong }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.item, disabled && styles.disabled]}
      >
        <Icon name={icon} size={22} color={Colors.text} />
        <Text numberOfLines={1} style={styles.label}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.accent,
    backgroundColor: Colors.surface,
  },
  clip: { flex: 1, borderRadius: 14, overflow: 'hidden' },
  item: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  disabled: { opacity: 0.4 },
  label: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 11 },
});
