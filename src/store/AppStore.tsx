import {
  createContext,
  use,
  useEffect,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
} from 'react';

import { createCamera } from '@/camera/create';
import type { SimulatedCamera } from '@/camera/simulated';
import { handoffSnapshot } from '@/domain/handoff';
import { cameraNative } from '@/native/cameraNative';

import { initialState, reducer, type Action, type AppState } from './reducer';

type Store = { state: AppState; dispatch: Dispatch<Action>; camera: SimulatedCamera };

const PUBLISH_MS = 500;

const StoreContext = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [camera] = useState(createCamera);

  useEffect(
    () => camera.onHit((framePoint) => dispatch({ type: 'hitDetected', framePoint })),
    [camera],
  );

  // Keep the file Biallistics reads up to date. Waits a moment so a burst of changes is saved once.
  const { setup, calibration, log, perGroup, aims } = state;
  useEffect(() => {
    const native = cameraNative;
    if (!native) return;
    const timer = setTimeout(() => {
      const snapshot = handoffSnapshot({
        setup,
        calibration,
        hits: log.hits,
        perGroup,
        aims,
        now: new Date(),
      });
      native.publishState(JSON.stringify(snapshot)).catch(() => {});
    }, PUBLISH_MS);
    return () => clearTimeout(timer);
  }, [setup, calibration, log.hits, perGroup, aims]);

  return <StoreContext value={{ state, dispatch, camera }}>{children}</StoreContext>;
}

export function useAppStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useAppStore needs AppStoreProvider');
  return store;
}
