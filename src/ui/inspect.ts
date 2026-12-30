/** Which cards are being looked at up close. Its own little store, because any screen can open it. */
let open: readonly string[] = [];
const listeners = new Set<() => void>();

export const inspect = {
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: (): readonly string[] => open,
  show: (ids: readonly string[]): void => {
    open = ids;
    listeners.forEach((l) => l());
  },
};
