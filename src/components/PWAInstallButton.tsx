import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuide(true);
  };

  const modal = showGuide ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={() => setShowGuide(false)}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">install_mobile</span>
            </span>
            <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {isIOS ? 'Install on iPhone / iPad' : 'Install Mitron App'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Close install guide"
            className="w-8 h-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {isIOS ? (
          <ol className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-2 list-decimal pl-5">
            <li>
              Tap the <strong className="text-light-on-surface dark:text-dark-on-surface">Share</strong> icon in Safari’s toolbar.
            </li>
            <li>
              Scroll down and tap <strong className="text-light-on-surface dark:text-dark-on-surface">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="text-light-on-surface dark:text-dark-on-surface">Add</strong> to launch Mitron like a native app.
            </li>
          </ol>
        ) : (
          <ol className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-2 list-decimal pl-5">
            <li>
              Open Mitron directly in <strong className="text-light-on-surface dark:text-dark-on-surface">Chrome, Edge, or Safari</strong>.
            </li>
            <li>
              Click the <strong className="text-light-on-surface dark:text-dark-on-surface">Install App</strong> icon in the address bar or browser menu.
            </li>
            <li>
              Mitron will appear on your home screen or desktop with offline caching enabled.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="min-h-[42px] w-full rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    return (
      <>
        <section className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="w-10 h-10 rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                download_for_offline
              </span>
            </span>
            <div className="flex flex-col min-w-0">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Install Mitron
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Add to your phone or desktop for quick launch and offline access.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleClick()}
            className="min-h-[40px] px-4 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>{installing ? 'Installing...' : isIOS ? 'Install on iOS' : 'Install App'}</span>
          </button>
        </section>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleClick()}
        aria-label="Install Mitron App"
        title="Install Mitron App"
        className="w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:border-light-primary/60 dark:hover:border-dark-primary/60 active:scale-95 transition-transform duration-100 cursor-pointer disabled:opacity-60"
      >
        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
          download
        </span>
      </button>
      {modal}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 font-label text-label-sm text-slate-950 font-medium"
    >
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        wifi_off
      </span>
      Offline mode
    </div>
  );
}
