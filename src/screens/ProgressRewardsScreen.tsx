import { useMitron } from '../context/MitronContext';

function formatFocusDuration(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function ProgressRewardsScreen() {
  const {
    profile,
    tasks,
    notes,
    solvedScamIds,
    cyberXpEarned,
    leaderboard,
    navigate,
    refreshLeaderboard,
  } = useMitron();
  const hi = profile.language === 'hi';

  const doneTasks = tasks.filter((t) => t.done).length;
  const quizAcc =
    profile.quizTotal > 0 ? `${Math.round((profile.quizCorrect / profile.quizTotal) * 100)}%` : '—';

  const badges = [
    {
      id: 'streak',
      icon: 'local_fire_department',
      color: 'text-hot-pink',
      label: `${profile.streakDays}d Streak`,
      requirement: 'Active study streak',
      unlocked: profile.streakDays >= 1 && profile.xp > 0,
    },
    {
      id: 'notes',
      icon: 'menu_book',
      color: 'text-electric-purple',
      label: 'Note Maker',
      requirement: 'Create 1+ Smart Note',
      unlocked: notes.length >= 1,
    },
    {
      id: 'focus',
      icon: 'timer',
      color: 'text-sky-blue',
      label: 'Deep Focus',
      requirement: 'Log 3+ focus mins',
      unlocked: profile.focusMinutes >= 3,
    },
    {
      id: 'quiz',
      icon: 'emoji_events',
      color: 'text-lime',
      label: 'Quiz Whiz',
      requirement: '3+ correct MCQs',
      unlocked: profile.quizCorrect >= 3,
    },
    {
      id: 'cyber',
      icon: 'shield',
      color: 'text-mint',
      label: 'Cyber Hero',
      requirement: '50+ Cyber XP',
      unlocked: cyberXpEarned >= 50,
    },
    {
      id: 'tasks',
      icon: 'task_alt',
      color: 'text-light-primary dark:text-dark-primary',
      label: 'Task Crusher',
      requirement: 'Complete 3+ tasks',
      unlocked: doneTasks >= 3,
    },
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const rows =
    leaderboard.length > 0
      ? leaderboard.map((entry) => ({
          id: entry.id,
          name: entry.isUser ? `${entry.displayName.split(' ')[0]} (You)` : entry.displayName,
          xp: entry.xp,
          isUser: Boolean(entry.isUser),
        }))
      : [
          {
            id: 'self',
            name: `${(profile.name.split(' ')[0] || 'Student')} (You)`,
            xp: profile.xp,
            isUser: true,
          },
        ];

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Contextual Header */}
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            {hi ? 'प्रगति और पुरस्कार' : 'Progress & Rewards'}
          </h1>
        </div>
        <span className="px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary">
          <span className="font-mono text-mono-md tabular-nums whitespace-nowrap">
            {profile.xp.toLocaleString()} XP
          </span>
        </span>
      </header>

      <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-lg">
        {/* Real Study Overview Metrics */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Your Real Study Stats
            </h2>
            <span className="font-mono text-label-md text-light-primary dark:text-dark-primary tabular-nums">
              Lv {Math.floor(profile.xp / 200) + 1}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Focus Logged
              </span>
              <span className="font-mono text-headline-sm text-light-primary dark:text-dark-primary tabular-nums">
                {formatFocusDuration(profile.focusMinutes)}
              </span>
            </div>
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Mock Accuracy
              </span>
              <span className="font-mono text-headline-sm text-mint tabular-nums">
                {quizAcc}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {profile.quizCorrect}/{profile.quizTotal} correct
              </span>
            </div>
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Smart Notes
              </span>
              <span className="font-mono text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {notes.length}
              </span>
            </div>
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-0.5">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tasks &amp; Cyber
              </span>
              <span className="font-mono text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {doneTasks} • {solvedScamIds.length}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                tasks • drills solved
              </span>
            </div>
          </div>
        </section>

        {/* Real Achievement Badges */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Milestone Badges
            </h2>
            <span className="font-mono text-label-md text-light-primary dark:text-dark-primary tabular-nums">
              {unlockedCount} / {badges.length} unlocked
            </span>
          </div>
          <div className="grid grid-cols-3 gap-gutter-sm text-center">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className={`p-gutter-sm rounded-lg flex flex-col items-center gap-1 border transition-opacity ${
                  badge.unlocked
                    ? 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-electric-purple/40'
                    : 'bg-light-surface-container-low/50 dark:bg-dark-surface-container-high/40 border-transparent opacity-50'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[26px] ${
                    badge.unlocked ? badge.color : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                  style={badge.unlocked ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  {badge.unlocked ? badge.icon : 'lock'}
                </span>
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  {badge.label}
                </span>
                <span className="font-body text-[10px] leading-tight text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {badge.unlocked ? 'Unlocked' : badge.requirement}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Live Firestore Squad Leaderboard */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Squad Leaderboard
          </h2>
          <button
            type="button"
            onClick={() => void refreshLeaderboard()}
            className="px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer"
          >
            Refresh
          </button>
        </div>
        <div className="flex flex-col gap-gutter-xs">
          {rows.map((row, index) => (
            <div
              key={row.id}
              className={`p-gutter-sm rounded-lg flex items-center justify-between ${
                row.isUser
                  ? 'bg-light-surface-variant/60 dark:bg-dark-surface-variant/60'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-high'
              }`}
            >
              <span
                className={
                  row.isUser
                    ? 'font-label text-label-lg text-light-primary dark:text-dark-primary'
                    : 'font-body text-body-md text-light-on-surface dark:text-dark-on-surface'
                }
              >
                {index + 1}. {row.name}
              </span>
              <span
                className={`font-mono text-mono-md tabular-nums ${
                  row.isUser
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {row.xp.toLocaleString()} XP
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
