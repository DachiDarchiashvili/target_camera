import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import type { SavedCamera } from '@/camera/connector';
import { createCamera } from '@/camera/create';
import type { CameraSource } from '@/camera/types';
import { handoffSnapshot } from '@/domain/handoff';
import { setLanguage } from '@/i18n';
import { cameraNative } from '@/native/cameraNative';
import { forgetCamera, load, saveCamera, saveRun, saveSettings, type Loaded } from '@/persistence/storage';
import { later } from '@/timers';

import { emptyLog } from '@/domain/hits';
import { aimPlan } from '@/domain/sight';
import { sizePlan } from '@/domain/split';
import { initialState, reducer, type Action, type AppState } from './reducer';

type Store = {
  state: AppState;
  dispatch: Dispatch<Action>;
  camera: CameraSource;
  /** What is stored could not be read this time, so nothing is saved over it. */
  storageFailed: boolean;
};

const PUBLISH_MS = 500;
const SAVE_MS = 500;

const StoreContext = createContext<Store | null>(null);

/** Reads what was kept last time, then shows the app. */
export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    load().then((result) => {
      // Before anything is shown, so that the first effects already speak it.
      setLanguage(result.settings.language ?? 'en');
      setLoaded(result);
    });
  }, []);
  return loaded ? <Provider loaded={loaded}>{children}</Provider> : null;
}

function Provider({ loaded, children }: { loaded: Loaded; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, loaded, ({ settings, run }): AppState => {
    const { hits, nextId, ...rest } = run;
    return {
      ...initialState,
      ...settings,
      ...rest,
      log: hits && nextId ? { hits, past: [], nextId } : emptyLog,
    };
  });
  const [camera] = useState(() => {
    let known: SavedCamera | null = loaded.camera;
    return createCamera({
      get: () => known,
      remember: (c) => {
        known = c;
        saveCamera(c).catch(() => {});
      },
      forget: () => {
        known = null;
        forgetCamera().catch(() => {});
      },
    });
  });

  useEffect(
    () => camera.onHit((framePoint) => dispatch({ type: 'hitDetected', framePoint })),
    [camera],
  );
  useEffect(() => () => camera.dispose(), [camera]);

  const { language } = state;
  useLayoutEffect(() => setLanguage(language ?? 'en'), [language]);

  // Keep the file Biallistics reads up to date. Waits a moment so a burst of changes is saved once.
  const { setup, calibration, log, perGroup, aims, sizeMarks } = state;
  useEffect(() => {
    const native = cameraNative;
    if (!native) return;
    const cancel = later(() => {
      const snapshot = handoffSnapshot({
        setup,
        calibration,
        hits: log.hits,
        perGroup,
        aims: aimPlan(aims, log.hits),
        sizes: sizePlan(sizeMarks, log.hits),
        now: new Date(),
      });
      native.publishState(JSON.stringify(snapshot)).catch(() => {});
    }, PUBLISH_MS);
    return cancel;
  }, [setup, calibration, log.hits, perGroup, aims, sizeMarks]);

  const { unreadable } = loaded;
  const storageFailed = unreadable.settings || unreadable.run;

  // Keep what the next run needs. Waits a moment so a burst of changes is saved once.
  const { click, lastGroupOnly, hitEffect, streamAudio } = state;
  useEffect(() => {
    if (unreadable.settings) return;
    const cancel = later(() => {
      const settings = {
        setup, calibration, perGroup, click, lastGroupOnly, hitEffect, streamAudio, language,
      };
      saveSettings(settings).catch(() => {});
    }, SAVE_MS);
    return cancel;
  }, [unreadable, setup, calibration, perGroup, click, lastGroupOnly, hitEffect, streamAudio, language]);

  const { strings, notes, history } = state;
  useEffect(() => {
    if (unreadable.run) return;
    const cancel = later(() => {
      saveRun({ hits: log.hits, nextId: log.nextId, strings, aims, sizeMarks, notes, history }).catch(() => {});
    }, SAVE_MS);
    return cancel;
  }, [unreadable, log.hits, log.nextId, strings, aims, sizeMarks, notes, history]);

  return <StoreContext value={{ state, dispatch, camera, storageFailed }}>{children}</StoreContext>;
}

export function useAppStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useAppStore needs AppStoreProvider');
  return store;
}
