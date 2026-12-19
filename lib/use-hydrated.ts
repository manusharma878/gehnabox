import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False on the server and during hydration, true afterwards. Gate UI that depends on
 * browser-only state (auth session, cart) with this so the first client render always
 * matches the server HTML, even when that state finishes loading before hydration does.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
