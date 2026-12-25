import { useState } from 'react';
import { useMitron } from '../context/MitronContext';

const DISMISS_KEY = 'mitron_notif_prompt_dismissed';

export function NotificationBanner() {
  const {
    screen,
    navigate,
    notificationPermission,
    requestNotifications,
    pendingNoteJob,
    toasts,
    dismissToast,
  } = useMitron();

  const [dismissedPrompt, setDismissedPrompt] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleDismissPrompt = () => {
    setDismissedPrompt(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleEnableNotifications = async () => {
    await requestNotifications();
  };

  const showPermissionBanner =
    screen !== 'onboarding' &&
    notificationPermission === 'default' &&
    !dismissedPrompt;

  const showBackgroundJobPill = Boolean(pendingNoteJob && screen !== 'notes');

  if (toasts.length === 0 && !showBackgroundJobPill && !showPermissionBanner) {
    return null;
  }

  return (
    <div className="fixed top-3 left-0 right-0 z-50 px-3 pointer-events-none flex flex-col items-center gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto w-full max-w-md rounded-xl px-4 py-3 border shadow-sm flex items-center justify-between gap-3 mitron-screen-enter ${
            toast.kind === 'error'
              ? 'bg-light-error-container dark:bg-dark-error-container border-light-error/40 text-light-on-error-container dark:text-dark-on-error-container'
              : toast.kind === 'notes'
              ? 'bg-light-primary dark:bg-dark-primary-container border-light-primary dark:border-dark-primary/40 text-white'
              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[20px] shrink-0">
              {toast.kind === 'notes'
                ? 'auto_stories'
                : toast.kind === 'message'
                ? 'chat'
                : toast.kind === 'error'
                ? 'error'
                : 'notifications_active'}
            </span>
            <div className="min-w-0">
              <span className="font-label text-label-md font-semibold block truncate">
                {toast.title}
              </span>
              <span className="font-body text-body-sm opacity-90 block truncate">
                {toast.body}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {toast.onAction && toast.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  dismissToast(toast.id);
                }}
                className="px-3 py-1 rounded-lg bg-black/10 dark:bg-white/15 font-label text-label-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>
      ))}

      {showBackgroundJobPill && pendingNoteJob && (
        <button
          type="button"
          onClick={() => navigate('notes')}
          className="pointer-events-auto max-w-md px-3.5 py-2 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shadow-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary animate-spin">
            progress_activity
          </span>
          <span className="font-label text-label-sm truncate">
            Generating notes: {pendingNoteJob.title}
          </span>
          <span className="font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary shrink-0">
            View
          </span>
        </button>
      )}

      {showPermissionBanner && (
        <div className="pointer-events-auto w-full max-w-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">notifications_active</span>
            </span>
            <div className="min-w-0">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface block truncate">
                Enable notifications?
              </span>
              <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                Friend messages &amp; finished notes alerts
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className="min-h-[34px] px-3 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={handleDismissPrompt}
              aria-label="Not now"
              className="w-8 h-8 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
