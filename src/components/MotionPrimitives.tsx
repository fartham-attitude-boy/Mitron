import React from 'react';

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 36,
  mass: 0.6,
};

export const EASE_SETTLE: [number, number, number, number] = [0.2, 0, 0, 1];

/**
 * AmbientMotionBackdrop
 * Intentionally empty to eliminate continuous GPU/CPU blur-orb repaints.
 * The flat desk surface is styled directly via CSS background colors.
 */
export function AmbientMotionBackdrop() {
  return null;
}

/**
 * ScreenTransition
 * Fast CSS compositor-only entrance (no blocking AnimatePresence exit delay).
 */
export function ScreenTransition({
  screenKey,
  children,
}: {
  screenKey: string;
  children: React.ReactNode;
}) {
  return (
    <div key={screenKey} className="mitron-screen-enter relative z-10">
      {children}
    </div>
  );
}

/**
 * MotionOrbitalHero
 * Grounded static emblem frame — removes spinning dashed SVG rings and bobbing loops.
 */
export function MotionOrbitalHero({
  children,
  size,
  sizeClass = 'w-20 h-20',
  className = '',
}: {
  children: React.ReactNode;
  size?: number;
  sizeClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`relative ${size ? '' : sizeClass} flex items-center justify-center shrink-0 ${className}`}
      style={size ? { width: size, height: size } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * MotionStaggerList & MotionStaggerItem
 * Zero-latency structural wrappers so content appears immediately without staggered delays.
 */
export function MotionStaggerList({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export function MotionStaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

/**
 * AnimatedProgressRing
 * Lightweight SVG ring gauge using a single crisp stroke color and CSS transition.
 */
export function AnimatedProgressRing({
  percent,
  size = 56,
  strokeWidth = 5,
  label,
  trackClassName,
  children,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  trackClassName?: string;
  children?: React.ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={
            trackClassName ??
            'text-light-surface-container-highest dark:text-dark-surface-container-highest'
          }
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-white transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      {children !== undefined ? (
        <span className="absolute inset-0 flex items-center justify-center">{children}</span>
      ) : label !== undefined ? (
        <span className="absolute font-mono text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
          {label}
        </span>
      ) : null}
    </div>
  );
}
