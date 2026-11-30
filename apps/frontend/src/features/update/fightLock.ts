import { useEffect, useSyncExternalStore } from "react";

let activeFights = 0;
const listeners = new Set<() => void>();

const update = (delta: number) => {
  activeFights += delta;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** À appeler par l'écran de combat : retient le panneau de mise à jour. */
export function useFightLock() {
  useEffect(() => {
    update(1);
    return () => update(-1);
  }, []);
}

export function useIsInFight() {
  return useSyncExternalStore(subscribe, () => activeFights > 0);
}
