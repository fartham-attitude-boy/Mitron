export type AppNotificationPermission = NotificationPermission | 'unsupported';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): AppNotificationPermission {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<AppNotificationPermission> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    if (window.Notification.permission === 'granted') return 'granted';
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export interface SystemNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  data?: Record<string, unknown>;
}

/**
 * Dispatches a native browser/PWA notification when permission is granted.
 * Prefers ServiceWorkerRegistration.showNotification (required on Android/mobile PWAs)
 * and gracefully falls back to the standard Notification constructor on desktop browsers.
 */
export async function sendSystemNotification(
  payload: SystemNotificationPayload
): Promise<boolean> {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag,
    data: payload.data,
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fall through to standard Notification API
  }

  try {
    const n = new window.Notification(payload.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
