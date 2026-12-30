import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** `false` in the HTML the server sent, `true` once the browser has taken over: until then no control on the page acts. */
export function useBrowserReady(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
