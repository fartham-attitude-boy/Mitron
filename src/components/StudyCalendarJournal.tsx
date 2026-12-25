import { useEffect, useMemo, useState } from 'react';
import { useMitron } from '../context/MitronContext';
import {
  formatMonthYear,
  formatShortDate,
  getLocalDateKey,
  parseDateKey,
  useLiveToday,
} from '../utils/dateUtils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DAILY_PROMPTS = [
  'What I studied & achieved today',
  'How I felt & what is on my mind',
  'One small win & tomorrow’s top goal',
];

const MOOD_EMOJIS: { value: number; label: string }[] = [
  { value: 1, label: 'Stressed' },
  { value: 2, label: 'Tired' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];

interface StudyCalendarJournalProps {
  compact?: boolean;
}

export function StudyCalendarJournal({ compact = false }: StudyCalendarJournalProps) {
  const {
    profile,
    dailyLogs,
    toggleDailyUse,
    saveDailyJournal,
    deleteDailyJournal,
  } = useMitron();

  const { now, todayKey, formattedToday } = useLiveToday();

  const [viewYear, setViewYear] = useState(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(() => todayKey);

  // Keep calendar synced if the real date rolls over while open
  const [lastKnownToday, setLastKnownToday] = useState(todayKey);
  useEffect(() => {
    if (todayKey !== lastKnownToday) {
      setLastKnownToday(todayKey);
      const dt = parseDateKey(todayKey);
      if (dt) {
        setViewYear(dt.getFullYear());
        setViewMonth(dt.getMonth());
        setSelectedDateKey(todayKey);
      }
    }
  }, [todayKey, lastKnownToday]);

  const selectedLog = dailyLogs[selectedDateKey];
  const [journalDraft, setJournalDraft] = useState(selectedLog?.journal ?? '');
  const [promptDraft, setPromptDraft] = useState(selectedLog?.prompt || DAILY_PROMPTS[0]);
  const [moodDraft, setMoodDraft] = useState(selectedLog?.mood ?? profile.moodValue);
  const [savedNotice, setSavedNotice] = useState('');

  // Sync draft editor whenever user clicks a different date or Firestore log updates
  useEffect(() => {
    setJournalDraft(selectedLog?.journal ?? '');
    setPromptDraft(selectedLog?.prompt || DAILY_PROMPTS[0]);
    setMoodDraft(selectedLog?.mood ?? profile.moodValue);
    setSavedNotice('');
  }, [selectedDateKey, selectedLog?.journal, selectedLog?.prompt, selectedLog?.mood, profile.moodValue]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ dateKey: string; dayNum: number } | null> = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(viewYear, viewMonth, day);
      cells.push({ dateKey: getLocalDateKey(dt), dayNum: day });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthStats = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    let usedDays = 0;
    let journalDays = 0;
    Object.values(dailyLogs).forEach((log) => {
      if (log.date.startsWith(prefix)) {
        if (log.used) usedDays++;
        if (log.journal.trim().length > 0) journalDays++;
      }
    });
    return { usedDays, journalDays };
  }, [dailyLogs, viewYear, viewMonth]);

  const recentJournals = useMemo(() => {
    return Object.values(dailyLogs)
      .filter((log) => log.journal.trim().length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, compact ? 4 : 8);
  }, [dailyLogs, compact]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  const jumpToToday = () => {
    const dt = parseDateKey(todayKey) ?? new Date();
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
    setSelectedDateKey(todayKey);
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalDraft.trim()) return;
    saveDailyJournal(selectedDateKey, {
      journal: journalDraft.trim(),
      prompt: promptDraft,
      mood: moodDraft,
      markUsed: true,
    });
    setSavedNotice('Saved to your calendar & Firebase');
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const isSelectedFuture = selectedDateKey > todayKey;
  const isSelectedToday = selectedDateKey === todayKey;
  const isSelectedExamDay = Boolean(profile.examDate && profile.examDate === selectedDateKey);

  return (
    <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-col min-w-0">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Study Calendar &amp; Journal
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {formattedToday} · {monthStats.usedDays} active · {monthStats.journalDays} {monthStats.journalDays === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="w-8 h-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface min-w-[112px] text-center">
              {formatMonthYear(viewYear, viewMonth)}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="w-8 h-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
          </div>
          <button
            type="button"
            onClick={jumpToToday}
            className="min-h-[32px] px-3 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
          >
            Today
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: Live Monthly Calendar Grid */}
        <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-1"
              >
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-[42px] sm:aspect-square" />;
              }
              const log = dailyLogs[cell.dateKey];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;
              const isFuture = cell.dateKey > todayKey;
              const isExam = Boolean(profile.examDate && profile.examDate === cell.dateKey);
              const hasUsed = Boolean(log?.used);
              const hasJournal = Boolean(log?.journal && log.journal.trim().length > 0);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`min-h-[42px] sm:aspect-square rounded-lg p-1 flex flex-col items-center justify-between border transition-colors cursor-pointer relative ${
                    isSelected
                      ? 'mitron-cta-gradient text-white border-transparent'
                      : isExam
                      ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500/60 text-light-on-surface dark:text-dark-on-surface'
                      : hasUsed
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400/60 text-light-on-surface dark:text-dark-on-surface'
                      : isToday
                      ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/60 border-light-primary/60 dark:border-dark-primary/60 text-light-primary dark:text-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-transparent text-light-on-surface dark:text-dark-on-surface hover:border-light-outline-variant dark:hover:border-dark-outline-variant'
                  } ${isFuture && !isSelected && !isExam ? 'opacity-50' : ''}`}
                >
                  <span className="font-mono text-[11px] sm:text-label-md tabular-nums leading-none pt-0.5">
                    {cell.dayNum}
                  </span>
                  <div className="flex items-center justify-center gap-0.5 h-3">
                    {hasUsed && (
                      <>
                        <span
                          className={`sm:hidden w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-mint'
                          }`}
                          title="Daily use logged"
                        />
                        <span
                          className={`hidden sm:inline-block material-symbols-outlined text-[13px] ${
                            isSelected ? 'text-white' : 'text-on-mint-container dark:text-mint'
                          }`}
                          style={{ fontVariationSettings: "'FILL' 1" }}
                          title="Daily use logged"
                        >
                          check_circle
                        </span>
                      </>
                    )}
                    {hasJournal && (
                      <>
                        <span
                          className={`sm:hidden w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-lime' : 'bg-hot-pink'
                          }`}
                          title="Journal saved"
                        />
                        <span
                          className={`hidden sm:inline-block material-symbols-outlined text-[13px] ${
                            isSelected ? 'text-lime' : 'text-light-secondary dark:text-hot-pink'
                          }`}
                          style={{ fontVariationSettings: "'FILL' 1" }}
                          title="Journal saved"
                        >
                          menu_book
                        </span>
                      </>
                    )}
                    {isExam && (
                      <>
                        <span
                          className={`sm:hidden w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-sky-blue'
                          }`}
                          title={profile.examName || 'Exam Day'}
                        />
                        <span
                          className={`hidden sm:inline-block material-symbols-outlined text-[13px] ${
                            isSelected ? 'text-white' : 'text-sky-blue'
                          }`}
                          style={{ fontVariationSettings: "'FILL' 1" }}
                          title={profile.examName || 'Exam Day'}
                        >
                          flag
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 pt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-on-mint-container dark:text-mint">
                check_circle
              </span>
              Studied
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-light-secondary dark:text-hot-pink">
                menu_book
              </span>
              Journal
            </span>
            {profile.examDate && (
              <span className="inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px] text-sky-blue">flag</span>
                Exam Day
              </span>
            )}
          </div>
        </div>

        {/* Right: Selected Day Toggle & Daily Journal Editor */}
        <div className="lg:col-span-6 p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/40 dark:border-dark-outline-variant/50 flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                {formatShortDate(selectedDateKey)}
                {isSelectedToday ? ' · Today' : ''}
              </span>
              {isSelectedExamDay && (
                <span className="font-label text-label-sm text-sky-blue">
                  Exam Day: {profile.examName || 'Upcoming Exam'}
                </span>
              )}
            </div>

            {/* Daily Use Toggle Button */}
            <button
              type="button"
              disabled={isSelectedFuture}
              onClick={() => toggleDailyUse(selectedDateKey)}
              className={`min-h-[38px] px-3.5 rounded-full font-label text-label-sm inline-flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-45 ${
                selectedLog?.used
                  ? 'bg-mint-container text-on-mint-container shadow-xs'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={selectedLog?.used ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {selectedLog?.used ? 'check_circle' : 'radio_button_unchecked'}
              </span>
              <span>{selectedLog?.used ? 'Daily Use: ON' : 'Mark Studied'}</span>
            </button>
          </div>

          {isSelectedFuture ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              This date is upcoming. Select today or any past day to toggle daily use and write a journal entry.
            </p>
          ) : (
            <form onSubmit={handleSaveJournal} className="flex flex-col gap-gutter-sm">
              {/* Prompt Choices */}
              <div className="flex flex-wrap gap-1.5">
                {DAILY_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPromptDraft(p)}
                    className={`px-2.5 py-1 rounded-lg font-label text-label-sm cursor-pointer transition-colors ${
                      promptDraft === p
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* Mood Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
                  Mood:
                </span>
                {MOOD_EMOJIS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setMoodDraft(m.value)}
                    className={`px-2.5 py-1 rounded-lg font-label text-label-sm cursor-pointer transition-colors ${
                      moodDraft === m.value
                        ? 'bg-hot-pink text-white'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={4}
                value={journalDraft}
                onChange={(e) => setJournalDraft(e.target.value)}
                placeholder={`Write your private journal for ${formatShortDate(selectedDateKey)}...`}
                className="p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple resize-y"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!journalDraft.trim()}
                    className="mitron-cta-gradient min-h-[38px] px-4 rounded-lg text-white font-label text-label-md disabled:opacity-45 cursor-pointer"
                  >
                    {selectedLog?.journal ? 'Update Journal' : 'Save Journal (+15 XP)'}
                  </button>
                  {selectedLog?.journal && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteDailyJournal(selectedDateKey);
                        setJournalDraft('');
                      }}
                      className="min-h-[36px] px-3 rounded-full text-light-error dark:text-dark-error font-label text-label-sm cursor-pointer"
                    >
                      Clear Entry
                    </button>
                  )}
                </div>
                {savedNotice && (
                  <span className="font-label text-label-sm text-on-mint-container dark:text-mint">
                    {savedNotice} ✓
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Saved Daily Journals Strip */}
      {recentJournals.length > 0 && (
        <div className="flex flex-col gap-gutter-xs pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50">
          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Saved Daily Journals ({recentJournals.length})
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {recentJournals.map((entry) => (
              <button
                key={entry.date}
                type="button"
                onClick={() => {
                  const dt = parseDateKey(entry.date);
                  if (dt) {
                    setViewYear(dt.getFullYear());
                    setViewMonth(dt.getMonth());
                  }
                  setSelectedDateKey(entry.date);
                }}
                className={`p-gutter-sm rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-colors ${
                  entry.date === selectedDateKey
                    ? 'bg-electric-purple/10 border-electric-purple'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant/40 hover:border-electric-purple/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                    {formatShortDate(entry.date)}
                  </span>
                  <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
                    {MOOD_EMOJIS.find((m) => m.value === entry.mood)?.label || 'Okay'}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                  {entry.journal}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
