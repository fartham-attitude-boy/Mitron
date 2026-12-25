import { useEffect, useRef, useState } from 'react';
import { BuddyMascotLarge } from '../components/MascotSvgs';
import {
  isValidUsernameHandle,
  normalizeUsername,
  useMitron,
} from '../context/MitronContext';
import { GradeLevel, StreamType, VibeType } from '../types';

const GRADES: GradeLevel[] = ['6th', '7th', '8th', '9th', '10th', '11th', '12th'];
const STREAMS: StreamType[] = ['Science', 'Commerce', 'Humanities'];
const SUBJECT_OPTIONS = [
  { name: 'Maths', icon: 'calculate' },
  { name: 'Science', icon: 'science' },
  { name: 'Social Science', icon: 'public' },
  { name: 'English', icon: 'translate' },
  { name: 'AI / IT', icon: 'code' },
];

const GRADE_BOOK_PREVIEW: Record<GradeLevel, string> = {
  '6th': 'Curiosity • Ganita Prakash • Exploring Society • Poorvi',
  '7th': 'Curiosity • Ganita Prakash • Exploring Society • Poorvi',
  '8th': 'Curiosity • Ganita Prakash • Exploring Society • Poorvi',
  '9th': 'Exploration • Ganita Manjari • Understanding Society: India & Beyond • Kaveri',
  '10th': 'NCERT Science • Mathematics • India & Contemporary World II • First Flight',
  '11th': 'NCERT Physics • Chemistry • Mathematics • Biology • Economics',
  '12th': 'NCERT Board Edition — Physics • Chemistry • Maths • Bio • History',
};

type HandleStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function OnboardingScreen() {
  const { user, profile, completeOnboarding, checkUsernameAvailable, navigate } = useMitron();
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [school, setSchool] = useState(profile.school);
  const [grade, setGrade] = useState<GradeLevel>(profile.grade);
  const [stream, setStream] = useState<StreamType>(profile.stream);
  const [subjects, setSubjects] = useState<string[]>(
    profile.subjects.length > 0 ? profile.subjects : ['Maths', 'Science']
  );
  const [vibe, setVibe] = useState<VibeType>(profile.vibe);

  const [handleStatus, setHandleStatus] = useState<HandleStatus>(
    profile.username ? 'available' : 'idle'
  );
  const [handleMessage, setHandleMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Guard against Firestore snapshot updates overwriting options while the user is selecting them
  const userTouchedRef = useRef(false);
  const lastUidRef = useRef<string | null>(null);

  useEffect(() => {
    const uid = user?.uid ?? null;
    if (uid !== lastUidRef.current) {
      lastUidRef.current = uid;
      userTouchedRef.current = false;
    }
    if (userTouchedRef.current) return;

    setName(profile.name);
    setUsername(profile.username);
    setSchool(profile.school);
    setGrade(profile.grade);
    setStream(profile.stream);
    setSubjects(profile.subjects.length > 0 ? [...profile.subjects] : ['Maths', 'Science']);
    setVibe(profile.vibe);
  }, [
    user?.uid,
    profile.name,
    profile.username,
    profile.school,
    profile.grade,
    profile.stream,
    profile.subjects,
    profile.vibe,
  ]);

  // Live debounced availability check for unique @username
  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setHandleStatus('idle');
      setHandleMessage('Friends find you & invite you to Study Squads using this handle.');
      return;
    }
    if (!isValidUsernameHandle(normalized)) {
      setHandleStatus('invalid');
      setHandleMessage('Use 3–20 lowercase letters, numbers, or underscores.');
      return;
    }
    if (profile.username && normalized === profile.username) {
      setHandleStatus('available');
      setHandleMessage(`@${normalized} is your current handle.`);
      return;
    }

    let cancelled = false;
    setHandleStatus('checking');
    setHandleMessage('Checking availability...');

    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(normalized);
      if (cancelled) return;
      if (res.available) {
        setHandleStatus('available');
        setHandleMessage(`@${res.normalized} is available!`);
      } else {
        setHandleStatus('taken');
        setHandleMessage(res.reason || `@${res.normalized} is already taken.`);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, profile.username, checkUsernameAvailable]);

  const showStream = grade === '11th' || grade === '12th';
  const canReturn = Boolean(profile.onboarded && profile.username && profile.school);

  const identityDone =
    handleStatus === 'available' &&
    isValidUsernameHandle(normalizeUsername(username)) &&
    school.trim().length >= 2;
  const completedSteps = (identityDone ? 1 : 0) + (grade ? 1 : 0) + (subjects.length > 0 ? 1 : 0);
  const progressPercent = Math.round((completedSteps / 3) * 100);

  const markTouched = () => {
    userTouchedRef.current = true;
    if (formError) setFormError('');
  };

  const handleSelectGrade = (g: GradeLevel) => {
    markTouched();
    setGrade(g);
  };

  const handleSelectStream = (s: StreamType) => {
    markTouched();
    setStream(s);
  };

  const toggleSubject = (subjName: string) => {
    markTouched();
    setSubjects((prev) =>
      prev.includes(subjName)
        ? prev.length > 1
          ? prev.filter((s) => s !== subjName)
          : prev
        : [...prev, subjName]
    );
  };

  const handleSelectVibe = (nextVibe: VibeType) => {
    markTouched();
    setVibe(nextVibe);
  };

  const finishSetup = async () => {
    setFormError('');
    const normalized = normalizeUsername(username);
    if (!isValidUsernameHandle(normalized)) {
      setFormError('Pick a unique @username (3–20 lowercase letters, numbers, or _).');
      return;
    }
    if (handleStatus === 'taken') {
      setFormError(`@${normalized} is already taken. Try another username!`);
      return;
    }
    if (school.trim().length < 2) {
      setFormError('Please enter your school name so classmates can recognize you.');
      return;
    }

    setSubmitting(true);
    const result = await completeOnboarding({
      grade,
      stream,
      subjects: subjects.length > 0 ? subjects : ['Maths', 'Science'],
      vibe,
      name: name.trim() || profile.name,
      username: normalized,
      school: school.trim(),
    });
    setSubmitting(false);
    if (!result.ok) {
      setFormError(result.error || 'Could not save your profile. Please try again.');
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full sm:max-w-xl md:max-w-2xl mx-auto px-4 sm:px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      {/* Header */}
      <header className="flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Mitron
          </span>
          <span className="px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-outline-variant/40 dark:border-dark-outline-variant/60">
            <span className="font-label text-label-md whitespace-nowrap">
              {completedSteps} of 3 Ready
            </span>
          </span>
        </div>
        {canReturn && (
          <button
            type="button"
            onClick={() => navigate('home')}
            className="min-h-[44px] px-3 inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-lg">Back</span>
          </button>
        )}
      </header>

      {/* Progress Bar */}
      <div className="w-full h-1.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
        <div
          style={{ width: `${Math.max(12, progressPercent)}%` }}
          className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-[width] duration-200 ease-out"
        />
      </div>

      <div className="flex flex-col gap-gutter-xl">
        {/* Welcome Header */}
        <section className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
            <BuddyMascotLarge className="w-10 h-10" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
              Set up your student profile
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Choose a unique <span className="font-mono text-light-primary dark:text-dark-primary">@username</span>, school, and CBSE class to load your 2026–27 NCERT books and connect with classmates.
            </p>
          </div>
        </section>

        {/* Required Identity: Unique Username, School, Name */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Student Profile
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-electric-purple/15 text-light-primary dark:text-dark-primary font-label text-label-sm">
              Required
            </span>
          </div>

          {/* Unique Username Field */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="mitron-username"
              className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
            >
              Unique Username <span className="text-hot-pink">*</span>
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 font-mono text-body-md font-bold text-light-primary dark:text-dark-primary select-none">
                @
              </span>
              <input
                id="mitron-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  markTouched();
                  setUsername(normalizeUsername(e.target.value));
                }}
                placeholder="e.g. aarav_cbse9"
                maxLength={20}
                className={`w-full min-h-[46px] pl-8 pr-28 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border text-body-md font-mono text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple ${
                  handleStatus === 'taken' || handleStatus === 'invalid'
                    ? 'border-light-error dark:border-dark-error'
                    : handleStatus === 'available'
                    ? 'border-mint'
                    : 'border-light-outline-variant/60 dark:border-dark-outline-variant/80'
                }`}
              />
              <span className="absolute right-3 inline-flex items-center gap-1 font-label text-label-sm pointer-events-none">
                {handleStatus === 'checking' && (
                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Checking...
                  </span>
                )}
                {handleStatus === 'available' && (
                  <span className="text-emerald-600 dark:text-mint inline-flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-[16px]">check_circle</span>
                    Available
                  </span>
                )}
                {(handleStatus === 'taken' || handleStatus === 'invalid') && (
                  <span className="text-light-error dark:text-dark-error inline-flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    {handleStatus === 'taken' ? 'Taken' : 'Invalid'}
                  </span>
                )}
              </span>
            </div>
            <span
              className={`font-body text-body-sm ${
                handleStatus === 'taken' || handleStatus === 'invalid'
                  ? 'text-light-error dark:text-dark-error'
                  : handleStatus === 'available'
                  ? 'text-emerald-600 dark:text-mint'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {handleMessage}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="mitron-school"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                School Name <span className="text-hot-pink">*</span>
              </label>
              <input
                id="mitron-school"
                type="text"
                value={school}
                onChange={(e) => {
                  markTouched();
                  setSchool(e.target.value);
                }}
                placeholder="e.g. DPS R.K. Puram / KV No. 1"
                maxLength={120}
                className="min-h-[46px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="mitron-name"
                className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
              >
                Display Name
              </label>
              <input
                id="mitron-name"
                type="text"
                value={name}
                onChange={(e) => {
                  markTouched();
                  setName(e.target.value);
                }}
                placeholder="Your Name"
                maxLength={100}
                className="min-h-[46px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-xl">
          {/* Board & Grade Picker */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                CBSE Grade <span className="text-hot-pink">*</span>
              </h2>
              <span className="px-3 py-1 rounded-full bg-mint-container text-on-mint-container inline-flex items-center gap-1 shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  verified
                </span>
                <span className="font-label text-label-sm">Class {grade.replace(/\D/g, '')}</span>
              </span>
            </div>
            <div className="grid grid-cols-4 gap-gutter-sm" role="group" aria-label="Select CBSE grade">
              {GRADES.map((g) => {
                const selected = grade === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectGrade(g)}
                    className={`touch-manipulation min-h-[44px] rounded-lg cursor-pointer active:scale-95 transition-colors flex items-center justify-center gap-1 ${
                      selected
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60'
                    }`}
                  >
                    {selected && (
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        check
                      </span>
                    )}
                    <span className="font-label text-label-md">{g}</span>
                  </button>
                );
              })}
            </div>

            <div className="px-3 py-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/40 dark:border-dark-outline-variant/60">
              <span className="font-label text-label-sm text-light-primary dark:text-dark-primary block">
                2026–27 NCERT Books for Class {grade.replace(/\D/g, '')}:
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {GRADE_BOOK_PREVIEW[grade]}
              </span>
            </div>

            {showStream && (
              <div className="pt-gutter-xs flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pick your stream (Class 11–12)
                </span>
                <div className="grid grid-cols-3 gap-gutter-sm" role="group" aria-label="Select stream">
                  {STREAMS.map((s) => {
                    const selected = stream === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleSelectStream(s)}
                        className={`touch-manipulation min-h-[42px] px-2 rounded-lg cursor-pointer active:scale-95 transition-colors inline-flex items-center justify-center gap-1 ${
                          selected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {selected && (
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            check
                          </span>
                        )}
                        <span className="font-label text-label-sm truncate">{s}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Subjects */}
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Your Subjects
              </h2>
              <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                {subjects.length} selected
              </span>
            </div>
            <div className="flex flex-wrap gap-gutter-sm" role="group" aria-label="Select subjects">
              {SUBJECT_OPTIONS.map((subj) => {
                const selected = subjects.includes(subj.name);
                return (
                  <button
                    key={subj.name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSubject(subj.name)}
                    className={`touch-manipulation min-h-[42px] px-3.5 py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-colors ${
                      selected
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {selected ? 'check_circle' : subj.icon}
                    </span>
                    <span className="font-label text-label-md whitespace-nowrap">{subj.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tap subjects to add or remove them (keep at least 1 selected).
            </p>
          </section>
        </div>

        {/* Pick Your Vibe */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Pick Your Vibe
            </h2>
            <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
              {vibe === 'hype' ? 'Hype & Fast' : 'Chill & Steady'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-gutter-sm" role="group" aria-label="Select study vibe">
            <button
              type="button"
              aria-pressed={vibe === 'hype'}
              onClick={() => handleSelectVibe('hype')}
              className={`touch-manipulation min-h-[82px] p-gutter-md rounded-xl text-left flex flex-col gap-gutter-xs cursor-pointer active:scale-[0.98] transition-all ${
                vibe === 'hype'
                  ? 'bg-electric-purple/15 dark:bg-electric-purple/25 border-2 border-electric-purple ring-2 ring-electric-purple/30 shadow-sm'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined text-[18px] text-lime"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    bolt
                  </span>
                  <span
                    className={`font-label text-label-lg ${
                      vibe === 'hype'
                        ? 'text-light-primary dark:text-dark-primary font-bold'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    Hype &amp; Fast
                  </span>
                </div>
                {vibe === 'hype' && (
                  <span className="material-symbols-outlined text-[18px] text-electric-purple dark:text-dark-primary">
                    check_circle
                  </span>
                )}
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                XP streaks &amp; squad sprints
              </span>
            </button>

            <button
              type="button"
              aria-pressed={vibe === 'chill'}
              onClick={() => handleSelectVibe('chill')}
              className={`touch-manipulation min-h-[82px] p-gutter-md rounded-xl text-left flex flex-col gap-gutter-xs cursor-pointer active:scale-[0.98] transition-all ${
                vibe === 'chill'
                  ? 'bg-mint/20 dark:bg-mint/20 border-2 border-mint ring-2 ring-mint/30 shadow-sm'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined text-[18px] text-mint"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    eco
                  </span>
                  <span
                    className={`font-label text-label-lg ${
                      vibe === 'chill'
                        ? 'text-emerald-700 dark:text-mint font-bold'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    Chill &amp; Steady
                  </span>
                </div>
                {vibe === 'chill' && (
                  <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-mint">
                    check_circle
                  </span>
                )}
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Zero-pressure pacing
              </span>
            </button>
          </div>
        </section>

        {formError && (
          <div className="px-4 py-3 rounded-xl bg-light-error-container/80 dark:bg-dark-error-container/50 border border-light-error/40 dark:border-dark-error/40 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{formError}</span>
          </div>
        )}

        {/* Live Selection Summary + Primary CTA */}
        <div className="flex flex-col gap-3 pt-gutter-xs pb-gutter-lg">
          <div className="flex flex-wrap items-center justify-center gap-2 text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
              Class {grade.replace(/\D/g, '')}{showStream ? ` (${stream})` : ''}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
              {subjects.join(', ')}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
              {vibe === 'hype' ? 'Hype & Fast' : 'Chill & Steady'}
            </span>
          </div>

          <button
            type="button"
            disabled={submitting || handleStatus === 'checking'}
            onClick={() => void finishSetup()}
            className="mitron-cta-gradient touch-manipulation w-full min-h-[48px] px-6 py-3 rounded-xl text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 font-semibold"
          >
            <span className="font-label text-label-lg">
              {submitting ? 'Claiming @username & Saving...' : 'Launch My Study Space'}
            </span>
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
