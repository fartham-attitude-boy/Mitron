import { useMitron } from '../context/MitronContext';
import { ScreenId } from '../types';

export function BottomNav() {
  const { screen, navigate, profile, pendingSocialCount, totalUnreadMessages, pendingNoteJob } = useMitron();
  const hi = profile.language === 'hi';

  const isCurrent = (target: ScreenId) => screen === target;
  const socialBadgeCount = pendingSocialCount + totalUnreadMessages;

  const renderTab = (
    target: ScreenId,
    icon: string,
    label: string,
    badgeCount = 0,
    hasActiveJob = false
  ) => {
    const active = isCurrent(target);
    return (
      <button
        key={target}
        type="button"
        onClick={() => navigate(target)}
        aria-current={active ? 'page' : undefined}
        className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform duration-150 ease-out cursor-pointer ${
          active
            ? 'text-light-primary dark:text-dark-primary bg-indigo-50 dark:bg-indigo-950/65 font-semibold'
            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high/60'
        }`}
      >
        <span className="relative flex items-center justify-center">
          <span
            className="material-symbols-outlined text-[21px] transition-transform duration-150 ease-out"
            style={active ? { fontVariationSettings: "'FILL' 1", transform: 'scale(1.06)' } : undefined}
            aria-hidden="true"
          >
            {icon}
          </span>
          {badgeCount > 0 && (
            <span className="absolute -top-1 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white font-mono text-[10px] font-semibold flex items-center justify-center">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
          {badgeCount === 0 && hasActiveJob && (
            <span className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-amber-500" />
          )}
        </span>
        <span className={`font-label text-[11px] leading-tight whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-lg mx-auto px-2 pt-1.5 grid grid-cols-5 items-center gap-1">
        {renderTab('home', 'home', hi ? 'होम' : 'Home')}
        {renderTab('notes', 'menu_book', hi ? 'नोट्स' : 'Notes', 0, Boolean(pendingNoteJob))}

        <button
          type="button"
          onClick={() => navigate('buddy')}
          aria-current={isCurrent('buddy') ? 'page' : undefined}
          className="flex flex-col items-center justify-center -mt-3 cursor-pointer group active:scale-95 transition-transform duration-150 ease-out"
        >
          <span
            className={`w-11 h-11 rounded-2xl mitron-buddy-gradient text-white flex items-center justify-center transition-transform duration-150 ease-out group-hover:-translate-y-0.5 ${
              isCurrent('buddy') ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-dark-surface-container' : ''
            }`}
          >
            <span
              className="material-symbols-outlined text-[21px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              forum
            </span>
          </span>
          <span className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary mt-0.5 whitespace-nowrap">
            {hi ? 'बडी' : 'Buddy'}
          </span>
        </button>

        {renderTab('squads', 'groups', hi ? 'स्क्वाड' : 'Squads', socialBadgeCount)}
        {renderTab('profile', 'person', hi ? 'प्रोफ़ाइल' : 'Profile')}
      </div>
    </nav>
  );
}
