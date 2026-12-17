import { caliberName, type CaliberId } from '@/domain/calibers';
import { frameToTarget, type Calibration } from '@/domain/calibration';
import { applyHomography, type Point } from '@/domain/geometry';
import { addHit, deleteHit, emptyLog, moveHit, reorderHit, undo, type HitLog } from '@/domain/hits';
import type { SessionRecord, ShotString } from '@/domain/session';
import type { ClickUnit } from '@/domain/sight';

export type Setup = { distanceM: number; caliberId: CaliberId; customMm: number | null };

export type AppState = {
  setup: Setup | null;
  calibration: Calibration | null;
  log: HitLog;
  /** Strings already cleared from the board. */
  strings: ShotString[];
  perGroup: number;
  /** In target millimetres; null means the target centre. */
  aim: Point | null;
  clickUnit: ClickUnit;
  notes: string;
};

export const initialState: AppState = {
  setup: null,
  calibration: null,
  log: emptyLog,
  strings: [],
  perGroup: 5,
  aim: null,
  clickUnit: 'moa',
  notes: '',
};

export type Action =
  | { type: 'setupSaved'; setup: Setup }
  | { type: 'calibrated'; calibration: Calibration }
  | { type: 'hitDetected'; framePoint: Point }
  | { type: 'hitAdded'; point: Point }
  | { type: 'hitMoved'; id: number; point: Point }
  | { type: 'hitDeleted'; id: number }
  | { type: 'hitReordered'; id: number; step: -1 | 1 }
  | { type: 'undone' }
  | { type: 'cleared' }
  | { type: 'perGroupChanged'; perGroup: number }
  | { type: 'aimSet'; point: Point }
  | { type: 'clickUnitSet'; unit: ClickUnit }
  | { type: 'notesChanged'; notes: string };

const liveString = ({ calibration, log }: AppState): ShotString[] =>
  calibration && log.hits.length
    ? [{ target: { width: calibration.widthCm * 10, height: calibration.heightCm * 10 }, hits: log.hits }]
    : [];

/** Moves the board's hits into the session and starts numbering again. */
const clearBoard = (state: AppState): AppState => ({
  ...state,
  strings: [...state.strings, ...liveString(state)],
  log: emptyLog,
});

export function reducer(state: AppState, action: Action): AppState {
  const withLog = (log: HitLog) => ({ ...state, log });
  switch (action.type) {
    case 'setupSaved':
      return { ...state, setup: action.setup };
    case 'calibrated':
      return { ...clearBoard(state), calibration: action.calibration, aim: null };
    case 'hitDetected': {
      if (!state.calibration) return state;
      const point = applyHomography(frameToTarget(state.calibration), action.framePoint);
      return withLog(addHit(state.log, point));
    }
    case 'hitAdded':
      return withLog(addHit(state.log, action.point));
    case 'hitMoved':
      return withLog(moveHit(state.log, action.id, action.point));
    case 'hitDeleted':
      return withLog(deleteHit(state.log, action.id));
    case 'hitReordered':
      return withLog(reorderHit(state.log, action.id, action.step));
    case 'undone':
      return withLog(undo(state.log));
    case 'cleared':
      return clearBoard(state);
    case 'perGroupChanged':
      return { ...state, perGroup: Math.max(2, Math.min(20, action.perGroup)) };
    case 'aimSet':
      return { ...state, aim: action.point };
    case 'clickUnitSet':
      return { ...state, clickUnit: action.unit };
    case 'notesChanged':
      return { ...state, notes: action.notes };
  }
}

/** This run's shots as a session record, or null before the first shot. */
export function currentSession(state: AppState): SessionRecord | null {
  const { setup, notes } = state;
  const strings = [...state.strings, ...liveString(state)];
  if (!setup || strings.length === 0) return null;
  return {
    id: 'current',
    label: `Today · ${setup.distanceM} m`,
    distanceM: setup.distanceM,
    caliber: caliberName(setup.caliberId, setup.customMm),
    strings,
    notes,
    example: false,
  };
}
