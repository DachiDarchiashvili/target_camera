import { createContext, use, useEffect, useReducer, useState, type Dispatch, type ReactNode } from 'react';

import { createSimulatedCamera, type SimulatedCamera } from '@/camera/simulated';

import { initialState, reducer, type Action, type AppState } from './reducer';

type Store = { state: AppState; dispatch: Dispatch<Action>; camera: SimulatedCamera };

const StoreContext = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [camera] = useState(() => createSimulatedCamera());

  useEffect(() => camera.onHit((framePoint) => dispatch({ type: 'hitDetected', framePoint })), [camera]);

  return <StoreContext value={{ state, dispatch, camera }}>{children}</StoreContext>;
}

export function useAppStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useAppStore needs AppStoreProvider');
  return store;
}
