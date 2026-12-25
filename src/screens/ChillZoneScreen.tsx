import { useEffect, useMemo, useRef, useState } from 'react';
import { BuddyMeditateIcon } from '../components/MascotSvgs';
import { StudyCalendarJournal } from '../components/StudyCalendarJournal';
import { useMitron } from '../context/MitronContext';
import { postJson } from '../utils/api';
import { formatShortDate } from '../utils/dateUtils';

interface BreathPattern {
  id: string;
  name: string;
  subtitle: string;
  steps: { cue: string; secs: number; expand: boolean }[];
}

const BREATH_PATTERNS: BreathPattern[] = [
  {
    id: 'box',
    name: 'Box (4-4-4-4)',
    subtitle: 'Steady exam focus',
    steps: [
      { cue: 'Inhale', secs: 4, expand: true },
      { cue: 'Hold', secs: 4, expand: true },
      { cue: 'Exhale', secs: 4, expand: false },
      { cue: 'Hold', secs: 4, expand: false },
    ],
  },
  {
    id: '478',
    name: '4-7-8 Calm',
    subtitle: 'Deep anxiety relief',
    steps: [
      { cue: 'Inhale', secs: 4, expand: true },
      { cue: 'Hold', secs: 7, expand: true },
      { cue: 'Exhale', secs: 8, expand: false },
    ],
  },
  {
    id: 'quick',
    name: 'Quick Reset',
    subtitle: 'Fast pre-test exhale',
    steps: [
      { cue: 'Inhale', secs: 4, expand: true },
      { cue: 'Hold', secs: 2, expand: true },
      { cue: 'Long Exhale', secs: 6, expand: false },
    ],
  },
];

const GROUNDING_STEPS = [
  { num: 5, sense: 'See', prompt: 'Spot 5 calm objects around your desk right now' },
  { num: 4, sense: 'Feel', prompt: 'Notice 4 physical sensations (chair, feet on floor, air)' },
  { num: 3, sense: 'Hear', prompt: 'Listen for 3 distinct background sounds' },
  { num: 2, sense: 'Smell', prompt: 'Take a slow breath and notice 2 scents nearby' },
  { num: 1, sense: 'Appreciate', prompt: 'Name 1 thing you are proud of getting through today' },
];

type SoundId = 'rain' | 'brown' | 'wind' | 'alpha';

interface SoundOption {
  id: SoundId;
  label: string;
  desc: string;
  icon: string;
}

const SOUND_OPTIONS: SoundOption[] = [
  { id: 'rain', label: 'Monsoon Rain', desc: 'Soft filtered pink noise', icon: 'rainy' },
  { id: 'brown', label: 'Deep Brown Noise', desc: 'Blocks distractions', icon: 'waves' },
  { id: 'wind', label: 'Forest Breeze', desc: 'Gentle airy calm', icon: 'air' },
  { id: 'alpha', label: 'Alpha Focus Hum', desc: '10Hz soft binaural tone', icon: 'graphic_eq' },
];

export function ChillZoneScreen() {
  const {
    profile,
    dailyLogs,
    journalEntries,
    deleteJournalEntry,
    logFocusMinutes,
    awardXp,
    navigate,
  } = useMitron();
  const hi = profile.language === 'hi';

  // Breathing Studio
  const [patternIdx, setPatternIdx] = useState(0);
  const [sosActive, setSosActive] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [stepCountdown, setStepCountdown] = useState(BREATH_PATTERNS[0].steps[0].secs);
  const [cyclesDone, setCyclesDone] = useState(0);

  // Ambient Sound Synthesizer
  const [activeSound, setActiveSound] = useState<SoundId | null>(null);
  const [volume, setVolume] = useState(0.35);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<AudioNode[]>([]);
  const gainRef = useRef<GainNode | null>(null);

  // Pomodoro & Meditation Timer
  const [timerPresetMins, setTimerPresetMins] = useState(25);
  const [timerSecs, setTimerSecs] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerCompleteMsg, setTimerCompleteMsg] = useState('');

  // 5-4-3-2-1 Grounding
  const [groundingChecked, setGroundingChecked] = useState<number[]>([]);
  const [groundingRewarded, setGroundingRewarded] = useState(false);

  // AI Instant Calm Reset
  const [stressorText, setStressorText] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetCard, setResetCard] = useState<{
    title: string;
    affirmation: string;
    microAction: string;
    breathTip: string;
  } | null>(null);

  const pattern = BREATH_PATTERNS[patternIdx];
  const currentStep = pattern.steps[stepIdx] ?? pattern.steps[0];

  // Breathing countdown ticker
  useEffect(() => {
    if (!sosActive) return;
    const id = window.setInterval(() => {
      setStepCountdown((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (stepIdx + 1) % pattern.steps.length;
        setStepIdx(nextIdx);
        if (nextIdx === 0) {
          setCyclesDone((c) => {
            const nextC = c + 1;
            if (nextC === 3) {
              logFocusMinutes(1, 15);
            }
            return nextC;
          });
        }
        return pattern.steps[nextIdx].secs;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sosActive, stepIdx, pattern, logFocusMinutes]);

  // Pomodoro / Meditation timer ticker
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSecs((prev) => {
        if (prev > 1) return prev - 1;
        setTimerRunning(false);
        const xpGain = timerPresetMins >= 15 ? 25 : 15;
        logFocusMinutes(timerPresetMins, xpGain);
        setTimerCompleteMsg(`Session complete! Logged ${timerPresetMins} focus min (+${xpGain} XP).`);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerPresetMins, logFocusMinutes]);

  const stopSound = () => {
    activeNodesRef.current.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    });
    activeNodesRef.current = [];
    gainRef.current = null;
    setActiveSound(null);
  };

  useEffect(() => {
    if (gainRef.current) {
      gainRef.current.gain.value = volume;
    }
  }, [volume]);

  useEffect(() => {
    return () => {
      stopSound();
      try {
        void audioCtxRef.current?.close();
      } catch {
        // Ignore
      }
    };
  }, []);

  const toggleSound = (soundId: SoundId) => {
    if (activeSound === soundId) {
      stopSound();
      return;
    }
    stopSound();

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const masterGain = ctx.createGain();
      masterGain.gain.value = volume;
      masterGain.connect(ctx.destination);
      gainRef.current = masterGain;

      if (soundId === 'alpha') {
        const oscLeft = ctx.createOscillator();
        const oscRight = ctx.createOscillator();
        oscLeft.type = 'sine';
        oscRight.type = 'sine';
        oscLeft.frequency.value = 200;
        oscRight.frequency.value = 210; // 10 Hz alpha wave difference
        const softGain = ctx.createGain();
        softGain.gain.value = 0.14;
        oscLeft.connect(softGain);
        oscRight.connect(softGain);
        softGain.connect(masterGain);
        oscLeft.start();
        oscRight.start();
        activeNodesRef.current = [oscLeft, oscRight, softGain, masterGain];
      } else {
        const bufferSize = ctx.sampleRate * 3;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = buffer.getChannelData(0);
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          lastOut = 0;

        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          if (soundId === 'brown') {
            output[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = output[i];
            output[i] *= 0.8;
          } else {
            b0 = 0.99765 * b0 + white * 0.099046;
            b1 = 0.963 * b1 + white * 0.2965164;
            b2 = 0.57 * b2 + white * 1.0526913;
            output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
          }
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        if (soundId === 'rain') {
          filter.type = 'lowpass';
          filter.frequency.value = 950;
        } else if (soundId === 'brown') {
          filter.type = 'lowpass';
          filter.frequency.value = 420;
        } else {
          filter.type = 'bandpass';
          filter.frequency.value = 580;
          filter.Q.value = 1.2;
        }

        noise.connect(filter);
        filter.connect(masterGain);
        noise.start();
        activeNodesRef.current = [noise, filter, masterGain];
      }

      setActiveSound(soundId);
    } catch {
      setActiveSound(soundId);
    }
  };

  const selectPattern = (idx: number) => {
    setPatternIdx(idx);
    setStepIdx(0);
    setStepCountdown(BREATH_PATTERNS[idx].steps[0].secs);
    setCyclesDone(0);
  };

  const selectTimerPreset = (mins: number) => {
    setTimerRunning(false);
    setTimerPresetMins(mins);
    setTimerSecs(mins * 60);
    setTimerCompleteMsg('');
  };

  const toggleGroundingStep = (num: number) => {
    setGroundingChecked((prev) => {
      const next = prev.includes(num) ? prev.filter((x) => x !== num) : [...prev, num];
      if (next.length === 5 && !groundingRewarded) {
        setGroundingRewarded(true);
        awardXp(10);
      }
      return next;
    });
  };

  const fetchCalmReset = async () => {
    setResetLoading(true);
    setResetError('');
    try {
      const data = await postJson<{
        title: string;
        affirmation: string;
        microAction: string;
        breathTip: string;
      }>('/api/chill/reset', {
        moodValue: profile.moodValue,
        stressor: stressorText,
        studentName: profile.name.split(' ')[0] || 'Student',
      });
      setResetCard(data);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to fetch calm reset.');
    } finally {
      setResetLoading(false);
    }
  };

  // Build REAL mood timeline strictly from actual user-logged calendar days (zero fake seeded bars!)
  const realMoodLogs = useMemo(() => {
    return Object.values(dailyLogs)
      .filter((log) => log.used || log.journal.trim().length > 0)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7);
  }, [dailyLogs]);

  const moodTrendLabel =
    realMoodLogs.length === 0
      ? 'No check-ins yet'
      : realMoodLogs.length === 1
      ? '1 day logged'
      : realMoodLogs[realMoodLogs.length - 1].mood > realMoodLogs[0].mood
      ? 'Improving'
      : realMoodLogs[realMoodLogs.length - 1].mood < realMoodLogs[0].mood
      ? 'Take it gentle today'
      : 'Steady';

  const barColors = [
    'bg-sky-blue/70',
    'bg-sky-blue',
    'bg-mint/80',
    'bg-mint',
    'bg-electric-purple',
    'bg-hot-pink',
    'bg-lime',
  ];

  const tMins = String(Math.floor(timerSecs / 60)).padStart(2, '0');
  const tSecs = String(timerSecs % 60).padStart(2, '0');

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-col min-w-0">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            {hi ? 'चिल ज़ोन' : 'Chill Zone'}
          </h1>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {profile.focusMinutes > 0
              ? `${profile.focusMinutes} mindful & focus mins logged`
              : hi
              ? 'सांस लें, रीसेट करें और रिचार्ज हों'
              : 'Breathe, reset, focus & recharge'}
          </span>
        </div>
        <div className="flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('buddy', { mode: 'counsellor' })}
            className="min-h-[38px] px-3 py-1.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
          >
            Counsellor
          </button>
          <div className="w-10 h-10 rounded-full bg-dark-surface-container border-2 border-sky-blue flex items-center justify-center shrink-0">
            <BuddyMeditateIcon className="w-8 h-8" />
          </div>
        </div>
      </header>

      {/* 3D Exam Anxiety SOS Button */}
      <button
        type="button"
        onClick={() => setSosActive((a) => !a)}
        className="btn-3d-pink w-full rounded-xl bg-gradient-to-r from-light-secondary to-light-primary p-gutter-lg text-light-on-primary flex items-center justify-between gap-gutter-md cursor-pointer"
      >
        <div className="flex items-center gap-gutter-md text-left">
          <span className="w-12 h-12 rounded-full bg-light-on-primary/20 flex items-center justify-center shrink-0">
            <span
              className="material-symbols-outlined text-[26px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              favorite
            </span>
          </span>
          <div className="flex flex-col">
            <span className="font-headline text-headline-sm">Exam Anxiety SOS</span>
            <span className="font-body text-body-sm text-light-on-primary">
              {sosActive
                ? `${pattern.name} active • Cycle ${cyclesDone + 1} (3 cycles = +15 XP)`
                : `Tap to start ${pattern.name} guided breathing`}
            </span>
          </div>
        </div>
        <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
          {sosActive ? 'pause_circle' : 'play_circle'}
        </span>
      </button>

      {/* Row 1: Guided Breathing Studio + Pomodoro Focus Timer */}
      <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-lg">
        {/* Multi-Pattern Breathing Ring */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col items-center gap-gutter-md text-center">
          <div className="flex flex-wrap justify-center gap-1.5">
            {BREATH_PATTERNS.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPattern(idx)}
                className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                  patternIdx === idx
                    ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div
            className={`w-32 h-32 rounded-full bg-gradient-to-br from-sky-blue/25 to-mint/25 border-4 border-sky-blue flex flex-col items-center justify-center transition-transform duration-700 ${
              sosActive && currentStep.expand ? 'scale-110' : 'scale-95'
            }`}
          >
            <span className="font-headline text-headline-sm text-light-tertiary dark:text-dark-tertiary">
              {currentStep.cue}
            </span>
            <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {stepCountdown}s
            </span>
          </div>

          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {pattern.subtitle} • {cyclesDone} {cyclesDone === 1 ? 'cycle' : 'cycles'} completed
          </span>
        </section>

        {/* Real Pomodoro Study & Break Timer */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Focus &amp; Reset Timer
            </h2>
            <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
              +15–25 XP
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '3m Reset', mins: 3 },
              { label: '5m Break', mins: 5 },
              { label: '15m Sprint', mins: 15 },
              { label: '25m Pomodoro', mins: 25 },
            ].map((preset) => (
              <button
                key={preset.mins}
                type="button"
                onClick={() => selectTimerPreset(preset.mins)}
                className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                  timerPresetMins === preset.mins
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="text-center py-2">
            <span className="font-mono text-4xl font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {tMins}:{tSecs}
            </span>
          </div>

          {timerCompleteMsg && (
            <p className="font-body text-body-sm text-on-mint-container dark:text-mint text-center">
              {timerCompleteMsg}
            </p>
          )}

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                setTimerCompleteMsg('');
                if (timerSecs === 0) setTimerSecs(timerPresetMins * 60);
                setTimerRunning((r) => !r);
              }}
              className="btn-3d flex-1 min-h-[42px] rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer"
            >
              {timerRunning ? 'Pause' : 'Start Session'}
            </button>
            <button
              type="button"
              onClick={() => selectTimerPreset(timerPresetMins)}
              className="min-h-[42px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high font-label text-label-md cursor-pointer"
            >
              Reset
            </button>
          </div>
        </section>
      </div>

      {/* Real Ambient Focus Soundscape Mixer */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Ambient Study Soundscapes
          </h2>
          <label className="flex items-center gap-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              volume_up
            </span>
            <input
              type="range"
              min={0.05}
              max={0.8}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Soundscape volume"
              className="w-24 accent-electric-purple cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
          {SOUND_OPTIONS.map((snd) => {
            const playing = activeSound === snd.id;
            return (
              <button
                key={snd.id}
                type="button"
                onClick={() => toggleSound(snd.id)}
                className={`p-gutter-md rounded-xl border text-left flex flex-col gap-2 cursor-pointer transition-all ${
                  playing
                    ? 'bg-sky-blue/15 border-sky-blue ring-2 ring-sky-blue/40'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant/50 dark:border-dark-outline-variant/60'
                }`}
              >
                <span className="w-9 h-9 rounded-lg bg-sky-blue/20 text-light-tertiary dark:text-dark-tertiary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {playing ? 'graphic_eq' : snd.icon}
                  </span>
                </span>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {snd.label}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {playing ? 'Playing now' : snd.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Row 2: 5-4-3-2-1 Sensory Grounding + AI Instant Calm Reset */}
      <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-lg">
        {/* 5-4-3-2-1 Grounding */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              5-4-3-2-1 Grounding
            </h2>
            <span className="font-mono text-label-sm text-on-mint-container dark:text-mint tabular-nums">
              {groundingChecked.length}/5 done
            </span>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            {GROUNDING_STEPS.map((st) => {
              const checked = groundingChecked.includes(st.num);
              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => toggleGroundingStep(st.num)}
                  className={`p-gutter-sm rounded-lg flex items-center gap-gutter-sm text-left cursor-pointer transition-colors ${
                    checked
                      ? 'bg-mint-container/35 dark:bg-mint/15'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high'
                  }`}
                >
                  <span className="w-7 h-7 rounded-full bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary font-mono text-label-md flex items-center justify-center shrink-0">
                    {st.num}
                  </span>
                  <span
                    className={`font-body text-body-sm text-light-on-surface dark:text-dark-on-surface ${
                      checked ? 'line-through opacity-75' : ''
                    }`}
                  >
                    <strong>{st.sense}:</strong> {st.prompt}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* AI Instant Calm Micro-Reset (gemini-3.5-flash-lite) */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              AI 2-Minute Calm Reset
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Share what is weighing on your mind (optional) for a tailored quick reset.
            </p>
            <div className="flex gap-gutter-xs">
              <input
                type="text"
                value={stressorText}
                onChange={(e) => setStressorText(e.target.value)}
                placeholder="e.g. Too many chapters left before Friday..."
                className="flex-1 min-h-[42px] px-3.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
              />
              <button
                type="button"
                disabled={resetLoading}
                onClick={() => void fetchCalmReset()}
                className="min-h-[42px] px-4 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md cursor-pointer shrink-0 disabled:opacity-50"
              >
                {resetLoading ? '...' : 'Reset'}
              </button>
            </div>
            {resetError && (
              <p className="font-body text-body-sm text-light-error dark:text-dark-error">{resetError}</p>
            )}
          </div>

          {resetCard ? (
            <div className="p-gutter-md rounded-lg bg-gradient-to-br from-dark-primary-container/20 to-mint/15 border border-light-outline-variant/50 flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-primary dark:text-dark-primary">
                {resetCard.title}
              </span>
              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {resetCard.affirmation}
              </p>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <strong>Next tiny step:</strong> {resetCard.microAction}
              </span>
              <span className="font-label text-label-sm text-on-mint-container dark:text-mint">
                {resetCard.breathTip}
              </span>
            </div>
          ) : (
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tap <strong>Reset</strong> anytime to get an instant personalized grounding card based on your current mood ({profile.moodValue}/5).
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Live Study Calendar & Daily Journal Studio */}
      <StudyCalendarJournal />

      {/* Row 4: Real Mood Check-in Timeline (ONLY rendered from real user check-ins — never fake) */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Your Real Mood History
          </h2>
          <span className="font-label text-label-sm text-on-mint-container dark:text-mint">
            {moodTrendLabel}
          </span>
        </div>
        {realMoodLogs.length === 0 ? (
          <div className="p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No mood entries logged yet. Check in on a day or save a daily journal in the calendar above to build your real mood history.
          </div>
        ) : (
          <div className="flex items-end gap-gutter-sm h-32 pt-2">
            {realMoodLogs.map((log, idx) => {
              const pct = Math.max(20, Math.min(100, log.mood * 20));
              const shortLabel = formatShortDate(log.date).replace(/\s+\d{4}$/, '');
              return (
                <div key={log.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end min-w-0">
                  <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {log.mood}/5
                  </span>
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full max-w-[36px] rounded-t-md transition-all duration-300 ${
                      barColors[idx % barColors.length]
                    }`}
                  />
                  <span className="font-mono text-[10px] sm:text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-full">
                    {shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {journalEntries.length > 0 && (
          <div className="flex flex-col gap-gutter-xs pt-3 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Earlier Quick Reflections ({journalEntries.length})
            </span>
            <div className="flex flex-col gap-gutter-xs max-h-40 overflow-y-auto">
              {journalEntries.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className="p-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-start justify-between gap-2"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                      {entry.prompt}
                    </span>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words">
                      {entry.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteJournalEntry(entry.id)}
                    aria-label="Delete journal entry"
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
