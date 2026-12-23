import type { Dispatch } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Colors, Fonts } from '@/constants/theme';
import type { Hit } from '@/domain/hits';
import type { Action } from '@/store/reducer';

/** What the next tap on the target does; null selects a hit. */
export type TapMode = 'add' | 'move' | 'aim' | null;

type Props = {
  dispatch: Dispatch<Action>;
  perGroup: number;
  hits: Hit[];
  /** The selected hit and its place in `hits`. */
  selected: { hit: Hit; index: number } | null;
  canUndo: boolean;
  setMode: (mode: TapMode) => void;
  deselect: () => void;
  onClear: () => void;
  onRecalibrate: () => void;
  onSight: () => void;
};

export function LiveControls(props: Props) {
  const { dispatch, perGroup, hits, selected, canUndo, setMode, deselect, onClear, onRecalibrate, onSight } = props;
  const setPerGroup = (next: number) => dispatch({ type: 'perGroupChanged', perGroup: next });
  return (
    <>
      <View style={styles.row}>
        <Text style={styles.stepperText}>New group every {perGroup} shots</Text>
        <View style={styles.stepperButton}>
          <Button label="−" accessibilityLabel="Fewer shots per group" onPress={() => setPerGroup(perGroup - 1)} />
        </View>
        <View style={styles.stepperButton}>
          <Button label="+" accessibilityLabel="More shots per group" onPress={() => setPerGroup(perGroup + 1)} />
        </View>
      </View>
      {selected ? (
        <View style={styles.row}>
          <Button flex={1} label="Delete" onPress={() => { dispatch({ type: 'hitDeleted', id: selected.hit.id }); deselect(); }} />
          <Button flex={1} label="Move" onPress={() => setMode('move')} />
          <Button flex={1} label="Earlier" disabled={selected.index === 0} onPress={() => dispatch({ type: 'hitReordered', id: selected.hit.id, step: -1 })} />
          <Button flex={1} label="Later" disabled={selected.index === hits.length - 1} onPress={() => dispatch({ type: 'hitReordered', id: selected.hit.id, step: 1 })} />
        </View>
      ) : (
        <View style={styles.row}>
          <Button flex={1} label="Add hit" onPress={() => setMode('add')} />
          <Button flex={1} label="Undo" disabled={!canUndo} onPress={() => { dispatch({ type: 'undone' }); deselect(); }} />
          <Button flex={1.4} variant="outlineAccent" label="Clear" onPress={onClear} />
        </View>
      )}
      <View style={styles.row}>
        <Button flex={1} label="Aim" onPress={() => { deselect(); setMode('aim'); }} />
        <Button flex={1.3} label="Recalibrate" onPress={onRecalibrate} />
        <Button flex={1.6} variant="primary" label="Sight" onPress={onSight} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperText: { flex: 1, color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  stepperButton: { width: 52 },
});
