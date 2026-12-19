import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

export function useWakeLock() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const requestingRef = useRef(false);

  const acquire = useCallback(async () => {
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      setSupported(false);
      setActive(false);
      return;
    }
    setSupported(true);

    if (document.visibilityState !== 'visible') return;
    if (sentinelRef.current && !sentinelRef.current.released) return;
    if (requestingRef.current) return;

    requestingRef.current = true;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setActive(true);
      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setActive(false);
        }
      });
    } catch {
      setActive(false);
    } finally {
      requestingRef.current = false;
    }
  }, []);

  useEffect(() => {
    acquire();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };
    const handlePointerDown = () => {
      if (!sentinelRef.current || sentinelRef.current.released) {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointerdown', handlePointerDown);
      if (sentinelRef.current && !sentinelRef.current.released) {
        sentinelRef.current.release().catch(() => undefined);
      }
    };
  }, [acquire]);

  return { supported, active, acquire };
}
