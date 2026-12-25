import { useEffect, useState } from 'react';
import { DailyLog } from '../types';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

export function formatFullDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  if (!dt) return dateKey;
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey) ?? new Date();
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export interface ExamCountdownInfo {
  daysLeft: number;
  label: string;
  subLabel: string;
  urgency: 'today' | 'soon' | 'normal' | 'past';
}

export function computeExamCountdown(
  examDateKey: string,
  todayKey: string = getLocalDateKey()
): ExamCountdownInfo | null {
  const target = parseDateKey(examDateKey);
  const today = parseDateKey(todayKey);
  if (!target || !today) return null;

  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const formatted = formatShortDate(examDateKey);

  if (diffDays === 0) {
    return {
      daysLeft: 0,
      label: 'Exam Today!',
      subLabel: `All the best • ${formatted}`,
      urgency: 'today',
    };
  }
  if (diffDays === 1) {
    return {
      daysLeft: 1,
      label: '1 day left',
      subLabel: `Tomorrow • ${formatted}`,
      urgency: 'soon',
    };
  }
  if (diffDays > 1) {
    return {
      daysLeft: diffDays,
      label: `${diffDays} days left`,
      subLabel: `Scheduled for ${formatted}`,
      urgency: diffDays <= 7 ? 'soon' : 'normal',
    };
  }
  return {
    daysLeft: diffDays,
    label: 'Completed',
    subLabel: `Was on ${formatted}`,
    urgency: 'past',
  };
}

export function computeStreakFromLogs(
  logsMap: Record<string, DailyLog>,
  todayKey: string = getLocalDateKey()
): number {
  let cursor = todayKey;
  if (!logsMap[cursor]?.used) {
    const yesterday = addDaysToDateKey(todayKey, -1);
    if (!logsMap[yesterday]?.used) return 0;
    cursor = yesterday;
  }
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    if (logsMap[cursor]?.used) {
      streak++;
      cursor = addDaysToDateKey(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Keeps the current date reactive across midnight rollovers and tab switches.
 */
export function useLiveToday() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const sync = () => {
      setNow((prev) => {
        const current = new Date();
        if (getLocalDateKey(prev) !== getLocalDateKey(current)) {
          return current;
        }
        return prev;
      });
    };

    const intervalId = window.setInterval(sync, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const todayKey = getLocalDateKey(now);
  return {
    now,
    todayKey,
    formattedToday: formatFullDate(now),
  };
}
