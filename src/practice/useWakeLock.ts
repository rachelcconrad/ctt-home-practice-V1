import { useEffect } from 'react';

// Keeps the phone screen from locking mid-session, which would interrupt the
// recording and the cues. Silently does nothing where unsupported.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    async function request() {
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) await next.release();
        else lock = next;
      } catch {
        // e.g. low-power mode; the session still works.
      }
    }
    // The browser drops the lock whenever the page is hidden.
    function onVisible() {
      if (document.visibilityState === 'visible') void request();
    }

    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}
