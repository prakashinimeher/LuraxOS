type OSEventMap = {
  'shortcut:save': { windowId: string | null };
  'shortcut:new-folder': { windowId: string | null };
  'vfs:changed': { reason?: string };
  'notes:changed': { noteId?: string };
};

type Listener<T> = (payload: T) => void;

class OSEventBus {
  private listeners = new Map<keyof OSEventMap, Set<Listener<never>>>();

  on<K extends keyof OSEventMap>(event: K, listener: Listener<OSEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => {
      set?.delete(listener as Listener<never>);
    };
  }

  emit<K extends keyof OSEventMap>(event: K, payload: OSEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      (listener as Listener<OSEventMap[K]>)(payload);
    }
  }
}

export const osEventBus = new OSEventBus();
