import { useCallback, useEffect, useMemo, useState } from 'react';

const PREF_KEY = 'krikbuzz_wicket_notifications';

export function useWicketNotifications() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PREF_KEY) === 'true' && supported && Notification.permission === 'granted';
    } catch {
      return false;
    }
  });
  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : 'denied',
  );

  useEffect(() => {
    if (supported) setPermission(Notification.permission);
  }, [supported]);

  const toggle = useCallback(async () => {
    if (!supported) return false;
    if (enabled) {
      setEnabled(false);
      localStorage.setItem(PREF_KEY, 'false');
      return false;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    const granted = result === 'granted';
    setEnabled(granted);
    localStorage.setItem(PREF_KEY, String(granted));
    return granted;
  }, [enabled, supported]);

  const notifyWicket = useCallback(
    (title: string, body: string) => {
      if (!supported || !enabled || Notification.permission !== 'granted') return;
      try {
        new Notification(title, {
          body,
          icon: '/favicon.svg',
          tag: 'krikbuzz-wicket',
        });
      } catch {
        // Ignore notification errors on restricted environments
      }
    },
    [enabled, supported],
  );

  return useMemo(
    () => ({ supported, enabled, permission, toggle, notifyWicket }),
    [supported, enabled, permission, toggle, notifyWicket],
  );
}
