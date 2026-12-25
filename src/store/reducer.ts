import { caliberName, type CaliberId } from '@/domain/calibers';
import { frameToTarget, targetCentre, type Calibration } from '@/domain/calibration';
import { applyHomography, type Point } from '@/domain/geometry';
import { addHit, deleteHit, emptyLog, moveHit, reorderHit, undo, type HitLog } from '@/domain/hits';
import { sessionLabel, type SessionRecord, type ShotString } from '@/domain/session';
import { carryAim, DEFAULT_CLICK, setAim, type AimMark, type ClickValue } from '@/domain/sight';
import { changeGroupSize, splitFor, type SizeMark } from '@/domain/split';
import { english } from '@/i18n';
import type { LanguageCode } from '@/i18n/languages';

export type Setup = { distanceM: number; caliberId: CaliberId; customMm: number | null };

/** How a detected hit is announced. */
export type HitEffect = 'off' | 'visual' | 'audio';

export type AppState = {
  setup: Setup | null;
  calibration: Calibration | null;
  log: HitLog;
  /** Strings already cleared from the board. */
  strings: ShotString[];
  perGroup: number;
  /** Which shots on the target were grouped at which size, once it has changed. */
  sizeMarks: SizeMark[];
  /** Where the shooter aims, from which shot on, in target millimetres. Empty means the target centre. */
  aims: AimMark[];
  click: ClickValue;
  /** Highlight only the newest group on the video; older holes stay on the paper unmarked. */
  lastGroupOnly: boolean;
  hitEffect: HitEffect;
  streamAudio: boolean;
  /** The app's language; null until one is chosen on first run. */
  language: LanguageCode | null;
  /** The newest hit that detection put on the board, while it is still there. Not saved. */
  detectedId: number | null;
  /** Goes up whenever the paper may have changed, so detection takes a new reference picture. */
  paper: number;
  notes: string;
  /** Sessions finished and saved, newest first. */
  history: SessionRecord[];
};

export const initialState: AppState = {
  setup: null,
  calibration: null,
  log: emptyLog,
  strings: [],
  perGroup: 5,
  sizeMarks: [],
  aims: [],
  click: DEFAULT_CLICK,
  lastGroupOnly: false,
  hitEffect: 'visual',
  streamAudio: false,
  language: null,
  detectedId: null,
  paper: 0,
  notes: '',
  history: [],
};

export type Action =
  | { type: 'setupSaved'; setup: Setup }
  | { type: 'calibrated'; calibration: Calibration }
  | { type: 'hitDetected'; framePoint: Point }
  /** `detected` marks a hit found by detection rather than placed by hand. */
  | { type: 'hitAdded'; point: Point; detected?: boolean }
  | { type: 'hitMoved'; id: number; point: Point }
  | { type: 'hitDeleted'; id: number }
  | { type: 'hitReordered'; id: number; step: -1 | 1 }
  | { type: 'undone' }
  | { type: 'cleared' }
  | { type: 'perGroupChanged'; perGroup: number }
  | { type: 'aimSet'; point: Point }
  | { type: 'clickSet'; click: ClickValue }
  | { type: 'lastGroupOnlySet'; value: boolean }
  | { type: 'hitEffectSet'; value: HitEffect }
  | { type: 'streamAudioSet'; value: boolean }
  | { type: 'languageSet'; language: LanguageCode }
  | { type: 'notesChanged'; notes: string }
  /** Saves this run as a finished session and starts a new one. `now` is an ISO time. */
  | { type: 'sessionFinished'; id: string; now: string; imageUri: string | null }
  | { type: 'sessionDeleted'; id: string }
  /** Saves this run as a finished session, then forgets the setup and calibration. */
  | { type: 'setupReset'; id: string; now: string; imageUri: string | null };

const liveString = ({ calibration, log, aims, sizeMarks }: AppState): ShotString[] => {
  if (!calibration || !log.hits.length) return [];
  const split = splitFor(log.hits, aims, sizeMarks);
  const breaks = split.breaks!.filter((b) => b > 0 && b < log.hits.length);
  const sizes = split.sizes!.filter((e) => e.fromShot < log.hits.length);
  return [
    {
      target: { width: calibration.widthCm * 10, height: calibration.heightCm * 10 },
      hits: log.hits,
      ...(breaks.length && { breaks }),
      ...(sizes.length && { sizes }),
    },
  ];
};

const shotStrings = (state: AppState): ShotString[] => [...state.strings, ...liveString(state)];

/** Moves the board's hits into the session and starts numbering again, on what may be new paper. */
const clearBoard = (state: AppState): AppState => ({
  ...state,
  strings: shotStrings(state),
  log: emptyLog,
  detectedId: null,
  aims: carryAim(state.aims),
  sizeMarks: [],
  paper: state.paper + 1,
});

export function reducer(state: AppState, action: Action): AppState {
  const withLog = (log: HitLog): AppState => ({
    ...state,
    log,
    detectedId: log.hits.some((h) => h.id === state.detectedId) ? state.detectedId : null,
  });
  const withDetected = (point: Point): AppState => ({
    ...withLog(addHit(state.log, point)),
    detectedId: state.log.nextId,
  });
  switch (action.type) {
    case 'setupSaved':
      return { ...state, setup: action.setup };
    case 'calibrated':
      return { ...clearBoard(state), calibration: action.calibration, aims: [] };
    case 'hitDetected': {
      if (!state.calibration) return state;
      const point = applyHomography(frameToTarget(state.calibration), action.framePoint);
      return withDetected(point);
    }
    case 'hitAdded':
      return action.detected ? withDetected(action.point) : withLog(addHit(state.log, action.point));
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
    case 'perGroupChanged': {
      const perGroup = Math.max(2, Math.min(20, action.perGroup));
      if (perGroup === state.perGroup) return state;
      const { aims, log, sizeMarks: marks } = state;
      return {
        ...state,
        perGroup,
        sizeMarks: changeGroupSize({ marks, aims, hits: log.hits, nextId: log.nextId, from: state.perGroup, to: perGroup }),
        // Targets already cleared keep the size they were shot with.
        strings: state.strings.map((s) => (s.sizes ? s : { ...s, sizes: [{ fromShot: 0, perGroup: state.perGroup }] })),
      };
    }
    case 'aimSet': {
      if (!state.calibration) return state;
      const centre = targetCentre(state.calibration);
      return { ...state, aims: setAim(state.aims, state.log.hits, state.log.nextId, action.point, centre) };
    }
    case 'clickSet':
      return { ...state, click: action.click };
    case 'lastGroupOnlySet':
      return { ...state, lastGroupOnly: action.value };
    case 'hitEffectSet':
      return { ...state, hitEffect: action.value };
    case 'streamAudioSet':
      return { ...state, streamAudio: action.value };
    case 'languageSet':
      return { ...state, language: action.language };
    case 'notesChanged':
      return { ...state, notes: action.notes };
    case 'sessionFinished': {
      const run = currentSession(state);
      if (!run) return state;
      const saved = {
        ...run,
        id: action.id,
        label: sessionLabel(new Date(action.now), run.distanceM, english),
        imageUri: action.imageUri,
      };
      return {
        ...clearBoard(state),
        history: [saved, ...state.history],
        strings: [],
        notes: '',
      };
    }
    case 'sessionDeleted':
      return { ...state, history: state.history.filter((s) => s.id !== action.id) };
    case 'setupReset':
      // The session is built first: it needs the setup and the calibration.
      return {
        ...reducer(state, { ...action, type: 'sessionFinished' }),
        setup: null,
        calibration: null,
        log: emptyLog,
        detectedId: null,
        strings: [],
        aims: [],
        sizeMarks: [],
        notes: '',
      };
  }
}

/** This run's shots as a session record, or null before the first shot. */
export function currentSession(state: AppState): SessionRecord | null {
  const { setup, notes } = state;
  const strings = shotStrings(state);
  if (!setup || strings.length === 0) return null;
  return {
    id: 'current',
    label: `Today · ${setup.distanceM} m`,
    distanceM: setup.distanceM,
    caliber: caliberName(setup.caliberId, setup.customMm, english),
    perGroup: state.perGroup,
    strings,
    notes,
    imageUri: null,
  };
}

/** Whether the shots so far would be measured differently after changing to `next`, so the user has to decide. */
export function setupChangeAffectsShots(state: AppState, next: Setup): boolean {
  const { setup } = state;
  if (!setup || shotStrings(state).length === 0) return false;
  return (
    setup.distanceM !== next.distanceM || setup.caliberId !== next.caliberId || setup.customMm !== next.customMm
  );
}
