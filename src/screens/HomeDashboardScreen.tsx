import { useState } from 'react';
import { AaravAvatarSvg, MoodFaceSvg } from '../components/MascotSvgs';
import { AnimatedProgressRing } from '../components/MotionPrimitives';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { StudyCalendarJournal } from '../components/StudyCalendarJournal';
import { useMitron } from '../context/MitronContext';
import { ScreenId } from '../types';
import { computeExamCountdown, useLiveToday } from '../utils/dateUtils';

const MOOD_LABELS: Record<number, { en: string; hi: string }> = {
  1: { en: 'Stressed', hi: 'तनाव में' },
  2: { en: 'Tired', hi: 'थका हुआ' },
  3: { en: 'Okay', hi: 'ठीक-ठाक' },
  4: { en: 'Feeling Good', hi: 'अच्छा लग रहा है' },
  5: { en: 'Unstoppable', hi: 'ज़बरदस्त!' },
};

export function HomeDashboardScreen() {
  const {
    user,
    gmailConnected,
    profile,
    tasks,
    notes,
    dailyLogs,
    friends,
    mySquads,
    pendingSocialCount,
    navigate,
    toggleTheme,
    updateMood,
    toggleTask,
    addTask,
    deleteTask,
    saveExamTarget,
    toggleDailyUse,
  } = useMitron();

  const { todayKey, formattedToday } = useLiveToday();

  const [newTaskText, setNewTaskText] = useState('');
  const [showAddTask, setShowAddTask] = useState(false);

  const [editingExam, setEditingExam] = useState(false);
  const [examNameInput, setExamNameInput] = useState(profile.examName);
  const [examDateInput, setExamDateInput] = useState(profile.examDate);

  const hi = profile.language === 'hi';
  const firstName = profile.name.trim().split(' ')[0] || 'Student';
  const gradeLabel = profile.grade.replace(/\D/g, '') || '10';
  const level = Math.floor(profile.xp / 200) + 1;
  const nextLevelTarget = Math.max(200, (Math.floor(profile.xp / 200) + 1) * 200);
  const prevLevelBase = (level - 1) * 200;
  const xpPct = Math.min(100, Math.round(((profile.xp - prevLevelBase) / (nextLevelTarget - prevLevelBase)) * 100));
  const doneCount = tasks.filter((t) => t.done).length;

  const countdown = computeExamCountdown(profile.examDate, todayKey);
  const studiedToday = Boolean(dailyLogs[todayKey]?.used);

  const quickActions: {
    id: ScreenId;
    label: string;
    icon: string;
    iconClass: string;
  }[] = [
    {
      id: 'notes',
      label: hi ? 'नोट्स' : 'Notes',
      icon: 'menu_book',
      iconClass: 'bg-indigo-600 text-white',
    },
    {
      id: 'buddy',
      label: hi ? 'डाउट्स' : 'Buddy',
      icon: 'forum',
      iconClass: 'bg-blue-600 text-white',
    },
    {
      id: 'homework',
      label: hi ? 'होमवर्क' : 'Homework',
      icon: 'edit_note',
      iconClass: 'bg-orange-500 text-white',
    },
    {
      id: 'exams',
      label: hi ? 'परीक्षा' : 'Exams',
      icon: 'quiz',
      iconClass: 'bg-teal-600 text-white',
    },
    {
      id: 'chill',
      label: hi ? 'चिल ज़ोन' : 'Chill Zone',
      icon: 'spa',
      iconClass: 'bg-emerald-600 text-white',
    },
    {
      id: 'cyber',
      label: hi ? 'साइबर सेफ़' : 'Cyber Safe',
      icon: 'shield_lock',
      iconClass: 'bg-rose-600 text-white',
    },
  ];

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    addTask(newTaskText.trim(), 25);
    setNewTaskText('');
    setShowAddTask(false);
  };

  const openExamEditor = () => {
    setExamNameInput(profile.examName);
    setExamDateInput(profile.examDate);
    setEditingExam(true);
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    saveExamTarget(examNameInput.trim(), examDateInput.trim());
    setEditingExam(false);
  };

  return (
    <div className="min-h-screen w-full max-w-4xl mx-auto px-4 sm:px-6 pt-[max(18px,env(safe-area-inset-top))] sm:pt-6 pb-28 flex flex-col gap-5">
      {/* Clean Top Bar */}
      <header className="mitron-rise-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-label="Open Profile"
            className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-600 to-teal-500 p-0.5 shrink-0 cursor-pointer active:scale-95 transition-transform duration-150 ease-out"
          >
            <div className="w-full h-full rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container flex items-center justify-center overflow-hidden">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <AaravAvatarSvg className="w-9 h-9" gradId="homeAvGrad" />
              )}
            </div>
          </button>
          <div className="flex flex-col min-w-0 flex-1">
            <h1 className="font-headline text-headline-md sm:text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
              {hi ? `नमस्ते ${firstName}` : `Hello, ${firstName}`}
            </h1>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug truncate">
              {profile.username ? `@${profile.username} · ` : ''}Class {gradeLabel} CBSE
              <span className="hidden sm:inline"> · {formattedToday}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span className="sm:hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            {formattedToday}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleDailyUse(todayKey)}
              title={studiedToday ? 'Studied today — tap to toggle' : 'Check in today to start your streak'}
              className={`min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 border cursor-pointer active:scale-95 transition-transform duration-150 ${
                studiedToday
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900/70'
              }`}
            >
              <span
                className="material-symbols-outlined text-[16px]"
                style={{ fontVariationSettings: profile.streakDays > 0 || studiedToday ? "'FILL' 1" : "'FILL' 0" }}
                aria-hidden="true"
              >
                {studiedToday ? 'verified' : 'local_fire_department'}
              </span>
              <span className="font-mono text-label-sm font-semibold tabular-nums">{profile.streakDays}d</span>
            </button>
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => navigate('mail')}
              aria-label="Open Study Mail"
              className="w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-indigo-600 dark:text-indigo-400 flex items-center justify-center hover:border-indigo-400 active:scale-95 transition-transform duration-150 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                mail
              </span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-amber-600 dark:text-amber-400 flex items-center justify-center hover:border-amber-400 active:scale-95 transition-transform duration-150 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                {profile.darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Vibrant Cobalt-to-Teal Focus Hero Card */}
      <section className="mitron-rise-2 mitron-hero-gradient w-full rounded-2xl p-5 text-white flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('progress')}
            className="flex items-center gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform duration-150"
          >
            <AnimatedProgressRing
              percent={xpPct}
              size={52}
              strokeWidth={4.5}
              trackClassName="text-white/25"
            >
              <span className="font-mono text-[11px] font-bold text-white">L{level}</span>
            </AnimatedProgressRing>
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm text-white">
                Level {level} · {notes.length} {notes.length === 1 ? 'Note' : 'Notes'}
              </span>
              <span className="font-body text-body-sm text-white/85">
                {profile.focusMinutes}m focus{profile.school ? ` · ${profile.school}` : ''}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleDailyUse(todayKey)}
              className={`min-h-[34px] px-3.5 rounded-lg font-label text-label-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform duration-150 ${
                studiedToday
                  ? 'bg-amber-300 text-slate-950'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {studiedToday ? 'check_circle' : 'today'}
              </span>
              {studiedToday ? 'Checked in' : 'Check in'}
            </button>
            <span className="font-mono text-mono-md tabular-nums text-white whitespace-nowrap">
              {profile.xp.toLocaleString()} / {nextLevelTarget.toLocaleString()} XP
            </span>
          </div>
        </div>
        <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
          <div
            style={{ width: `${xpPct}%` }}
            className="h-full rounded-full bg-amber-300 transition-[width] duration-300 ease-out"
          />
        </div>
      </section>

      {/* Vibrant Color-Coded Quick Tools Grid */}
      <section className="mitron-rise-3 flex flex-col gap-2.5">
        <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
          {hi ? 'त्वरित टूल्स' : 'Study Tools'}
        </h2>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5">
          {quickActions.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => navigate(tile.id)}
              className="tile-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${tile.iconClass}`}>
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {tile.icon}
                </span>
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                {tile.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Mood + Upcoming Exam Countdown */}
      <div className="mitron-rise-3 grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-3d card-3d-hover bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'आज का मूड' : 'Mood Check-in'}
            </h2>
            <span className="font-label text-label-sm font-semibold text-indigo-600 dark:text-indigo-400">
              {hi ? MOOD_LABELS[profile.moodValue]?.hi : MOOD_LABELS[profile.moodValue]?.en}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <MoodFaceSvg moodValue={profile.moodValue} />
            <input
              type="range"
              min={1}
              max={5}
              value={profile.moodValue}
              onChange={(e) => updateMood(Number(e.target.value))}
              aria-label="Daily mood slider"
              className="w-full accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
            />
          </div>
        </section>

        <section className="card-3d card-3d-hover bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col justify-center gap-3">
          {editingExam ? (
            <form onSubmit={handleSaveExam} className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {hi ? 'अगली परीक्षा सेट करें' : 'Set Next Exam'}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingExam(false)}
                  className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  aria-label="Cancel exam edit"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={examNameInput}
                  onChange={(e) => setExamNameInput(e.target.value)}
                  placeholder="e.g. Science Unit Test"
                  className="min-h-[38px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-body-sm text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="date"
                  value={examDateInput}
                  onChange={(e) => setExamDateInput(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-body-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="mitron-cta-gradient min-h-[34px] px-3.5 rounded-lg text-white font-label text-label-sm cursor-pointer"
                >
                  Save
                </button>
                {(profile.examName || profile.examDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      saveExamTarget('', '');
                      setEditingExam(false);
                    }}
                    className="min-h-[34px] px-3 rounded-lg text-rose-600 dark:text-rose-400 font-label text-label-sm cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>
          ) : profile.examName ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('exams')}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer flex-1"
              >
                <span className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    timer
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {profile.examName}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {countdown ? countdown.subLabel : 'Open Exam Prep'}
                  </span>
                </div>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                {countdown && (
                  <span
                    className={`font-mono text-label-sm font-semibold tabular-nums whitespace-nowrap px-2.5 py-1 rounded-md ${
                      countdown.urgency === 'today' || countdown.urgency === 'soon'
                        ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300'
                        : 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                    }`}
                  >
                    {countdown.label}
                  </span>
                )}
                <button
                  type="button"
                  onClick={openExamEditor}
                  aria-label="Edit upcoming exam"
                  className="w-8 h-8 rounded-lg hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    event
                  </span>
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {hi ? 'अगली परीक्षा जोड़ें' : 'Next Exam'}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {hi ? 'लाइव काउंटडाउन सेट करें' : 'Track days until your next test'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={openExamEditor}
                className="min-h-[36px] px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-label text-label-sm font-semibold shrink-0 cursor-pointer active:scale-95 transition-transform duration-150"
              >
                Set date
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Today's Study Plan */}
      <section className="mitron-rise-4 card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'आज का स्टडी प्लान' : "Today's Plan"}
            </h2>
            <span className="font-mono text-label-sm font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {doneCount}/{tasks.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAddTask((v) => !v)}
            aria-label="Add study task"
            className="min-h-[32px] px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-700 dark:text-indigo-300 font-label text-label-sm inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform duration-150"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {showAddTask ? 'close' : 'add'}
            </span>
            <span>{showAddTask ? 'Close' : 'Add'}</span>
          </button>
        </div>

        {(showAddTask || tasks.length === 0) && (
          <form onSubmit={handleAddTask} className="flex items-center gap-2">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder={hi ? 'नया लक्ष्य लिखें...' : 'e.g. Revise Light Ch 9 numericals'}
              className="flex-1 min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
            <button
              type="submit"
              disabled={!newTaskText.trim()}
              className="mitron-cta-gradient min-h-[40px] px-4 rounded-lg text-white font-label text-label-md disabled:opacity-45 cursor-pointer"
            >
              {hi ? 'जोड़ें' : 'Add'}
            </button>
          </form>
        )}

        {tasks.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hi
              ? 'अभी कोई स्टडी लक्ष्य नहीं है — ऊपर अपना पहला लक्ष्य जोड़ें और +25 XP जीतें।'
              : 'Add a study goal above and tick it off to earn +25 XP.'}
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer active:scale-[0.99] transition-transform duration-100"
                >
                  <span
                    className={`material-symbols-outlined text-[20px] shrink-0 transition-colors duration-150 ${
                      task.done
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                    style={task.done ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {task.done ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span
                    className={`font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate ${
                      task.done ? 'line-through opacity-55' : ''
                    }`}
                  >
                    {task.title}
                  </span>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-label-sm font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                    +{task.xp} XP
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="w-7 h-7 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Secondary Navigation Rows: Squads & Study Mail */}
      <div className="mitron-rise-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => navigate('squads')}
          className="card-3d card-3d-hover text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-500 text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                groups
              </span>
            </span>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                  {hi ? 'दोस्त और स्क्वाड' : 'Friends & Squads'}
                </span>
                {pendingSocialCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {pendingSocialCount} new
                  </span>
                )}
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {friends.length} {friends.length === 1 ? 'friend' : 'friends'} · {mySquads.length}{' '}
                {mySquads.length === 1 ? 'squad' : 'squads'}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
            chevron_right
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('mail')}
          className="card-3d card-3d-hover text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                mail
              </span>
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                {hi ? 'स्टडी मेल (Gmail)' : 'Study Mail'}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {gmailConnected ? 'School emails & weekly digest' : 'Connect Gmail inbox'}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
            chevron_right
          </span>
        </button>
      </div>

      {/* Study Calendar & Daily Journal */}
      <StudyCalendarJournal compact />
    </div>
  );
}
