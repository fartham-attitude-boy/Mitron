import { useState } from 'react';
import { useMitron } from '../context/MitronContext';
import { CYBER_TRAINING_DRILLS } from '../data/seedData';
import { GroundingSource, ScamScenario } from '../types';
import { postJson } from '../utils/api';

const PASSPHRASE_WORDS = [
  'Mango',
  'Orbit',
  'Lotus',
  'Monsoon',
  'Comet',
  'Peacock',
  'Prism',
  'River',
  'Banyan',
  'Nebula',
  'Spark',
  'Tiger',
  'Velvet',
  'Canyon',
  'Summit',
  'Quartz',
];

const PRIVACY_AUDIT_ITEMS = [
  { id: 'acct', label: 'Social accounts set to Private (not Public)' },
  { id: '2fa', label: '2-Step Verification (2FA) turned ON for Google & Instagram' },
  { id: 'badge', label: 'No school ID badge, bus number, or home street visible in photos' },
  { id: 'loc', label: 'Live location tagging turned OFF on stories & posts' },
  { id: 'dms', label: 'Message requests from strangers restricted' },
];

function evaluatePassword(pw: string) {
  let charset = 0;
  const hasLower = /[a-z]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^a-zA-Z0-9]/.test(pw);
  const hasLength = pw.length >= 12;

  if (hasLower) charset += 26;
  if (hasUpper) charset += 26;
  if (hasDigit) charset += 10;
  if (hasSymbol) charset += 32;

  const entropy = pw.length > 0 && charset > 0 ? Math.round(pw.length * Math.log2(charset)) : 0;
  const commonWeak = /(password|123456|qwerty|admin|india123|student)/i.test(pw);

  let score = 0;
  if (pw.length >= 8) score++;
  if (hasLength) score++;
  if (hasLower && hasUpper) score++;
  if (hasDigit) score++;
  if (hasSymbol) score++;
  if (commonWeak) score = Math.min(score, 1);

  const label =
    pw.length === 0
      ? 'Type a test password'
      : score <= 1
      ? 'Very Weak (cracked in seconds)'
      : score === 2
      ? 'Weak (cracked in minutes)'
      : score === 3
      ? 'Fair (needs length or symbols)'
      : score === 4
      ? 'Strong (years to crack)'
      : 'Fortress-Grade (centuries to crack)';

  return { score, entropy, label, hasLower, hasUpper, hasDigit, hasSymbol, hasLength, commonWeak };
}

export function CyberSafeScreen() {
  const {
    profile,
    navigate,
    cyberXpEarned,
    solvedScamIds,
    socialPrivacyCompleted,
    passwordMissionCompleted,
    markScamSolved,
    completeSocialPrivacy,
    completePasswordMission,
  } = useMitron();

  const hi = profile.language === 'hi';

  // Live AI Scam & Link Checker (Google Search Grounded)
  const [inspectInput, setInspectInput] = useState('');
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspectResult, setInspectResult] = useState<{
    riskLevel: 'Safe' | 'Suspicious' | 'High Risk';
    verdict: string;
    redFlags: string[];
    safetySteps: string[];
    sources: GroundingSource[];
  } | null>(null);

  // Interactive Scam Drill Simulator + AI Drill Generator
  const [drills, setDrills] = useState<ScamScenario[]>(CYBER_TRAINING_DRILLS);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [loadingDrill, setLoadingDrill] = useState(false);
  const [drillError, setDrillError] = useState('');

  // Local Password Strength Lab
  const [testPassword, setTestPassword] = useState('');
  const [passwordUnlockedMsg, setPasswordUnlockedMsg] = useState('');

  // Social Privacy Audit + Quiz
  const [checkedAudit, setCheckedAudit] = useState<string[]>([]);
  const [quizMessage, setQuizMessage] = useState('');

  // Active expanded lab panel
  const [activeLab, setActiveLab] = useState<'password' | 'privacy' | 'xray' | 'emergency'>('password');

  const scenario = drills[scenarioIdx] ?? drills[0];
  const heroLevel = 1 + Math.floor(cyberXpEarned / 100);
  const pwEval = evaluatePassword(testPassword);

  const handleAnalyzeMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectInput.trim()) return;
    setInspectLoading(true);
    setInspectError('');
    try {
      const data = await postJson<{
        riskLevel: 'Safe' | 'Suspicious' | 'High Risk';
        verdict: string;
        redFlags: string[];
        safetySteps: string[];
        sources: GroundingSource[];
      }>('/api/cyber/analyze', { content: inspectInput.trim() });
      setInspectResult(data);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to reach Scam Checker.');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleScamAnswer = (guessedScam: boolean) => {
    const isCorrect = guessedScam === scenario.isScam;
    if (isCorrect) {
      markScamSolved(scenario.id, scenario.xp);
    }
    setFeedback({
      correct: isCorrect,
      text: isCorrect ? scenario.correctFeedback : scenario.wrongFeedback,
    });
  };

  const nextScenario = () => {
    setFeedback(null);
    setScenarioIdx((i) => (i + 1) % drills.length);
  };

  const generateAiDrill = async () => {
    setLoadingDrill(true);
    setDrillError('');
    try {
      const data = await postJson<ScamScenario>('/api/cyber/scenario', {
        category: 'Indian CBSE Student UPI, OTP, Exam, & Social Media Safety',
      });
      setDrills((prev) => [data, ...prev]);
      setScenarioIdx(0);
      setFeedback(null);
    } catch (err) {
      setDrillError(err instanceof Error ? err.message : 'Failed to generate AI drill');
    } finally {
      setLoadingDrill(false);
    }
  };

  const generatePassphrase = () => {
    const pick = () => PASSPHRASE_WORDS[Math.floor(Math.random() * PASSPHRASE_WORDS.length)];
    const num = Math.floor(10 + Math.random() * 89);
    const syms = ['!', '#', '@', '$', '%'];
    const sym = syms[Math.floor(Math.random() * syms.length)];
    const built = `${pick()}-${pick()}-${num}-${pick()}${sym}`;
    setTestPassword(built);
    if (!passwordMissionCompleted) {
      completePasswordMission();
      setPasswordUnlockedMsg('Strong Passwords mission completed! (+40 XP)');
    }
  };

  const handlePasswordChange = (val: string) => {
    setTestPassword(val);
    const check = evaluatePassword(val);
    if (check.score >= 4 && !passwordMissionCompleted) {
      completePasswordMission();
      setPasswordUnlockedMsg('Strong Passwords mission completed! (+40 XP)');
    }
  };

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Contextual Header */}
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-headline-md sm:text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface truncate">
              {hi ? 'साइबर सेफ़ अकादमी' : 'Cyber Safe Academy'}
            </h1>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {cyberXpEarned} Cyber XP • {solvedScamIds.length} drills solved
            </span>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-mint-container text-on-mint-container inline-flex items-center gap-1 shrink-0">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            shield
          </span>
          <span className="font-label text-label-md whitespace-nowrap">Hero Lv {heroLevel}</span>
        </span>
      </header>

      {/* Feature 1: Live AI Scam & Link Checker with Google Search Grounding */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-electric-purple/50 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              radar
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Live AI Scam &amp; Link Checker
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm whitespace-nowrap">
            Search-Grounded
          </span>
        </div>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Got a suspicious SMS, WhatsApp forward, UPI request, or sketchy URL? Paste it below to check for phishing &amp; known scam campaigns.
        </p>

        <form onSubmit={handleAnalyzeMessage} className="flex flex-col gap-gutter-sm">
          <textarea
            rows={3}
            value={inspectInput}
            onChange={(e) => setInspectInput(e.target.value)}
            placeholder="Paste message text or URL here (never paste your own passwords or OTPs)..."
            className="p-3.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple resize-y"
          />
          <button
            type="submit"
            disabled={inspectLoading || !inspectInput.trim()}
            className="btn-3d min-h-[42px] px-5 rounded-full bg-light-primary dark:bg-dark-primary-container text-light-on-primary font-label text-label-md self-start disabled:opacity-50 cursor-pointer"
          >
            {inspectLoading ? 'Scanning with Google Search...' : 'Analyze for Scams'}
          </button>
        </form>

        {inspectError && (
          <p className="font-body text-body-sm text-light-error dark:text-dark-error">{inspectError}</p>
        )}

        {inspectResult && (
          <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-3 py-1 rounded-full font-label text-label-md ${
                  inspectResult.riskLevel === 'High Risk'
                    ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                    : inspectResult.riskLevel === 'Safe'
                    ? 'bg-mint-container text-on-mint-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {inspectResult.riskLevel}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {inspectResult.verdict}
            </p>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                Signals Detected:
              </span>
              {inspectResult.redFlags.map((flag, i) => (
                <span key={i} className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  • {flag}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-mint-container dark:text-mint">
                Recommended Next Steps:
              </span>
              {inspectResult.safetySteps.map((step, i) => (
                <span key={i} className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {i + 1}. {step}
                </span>
              ))}
            </div>
            {inspectResult.sources && inspectResult.sources.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {inspectResult.sources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 text-light-tertiary dark:text-dark-tertiary font-label text-label-sm hover:underline max-w-[240px] truncate"
                  >
                    {src.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Feature 2: Spot the Scam Interactive Simulator + AI Drill Generator */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-hot-pink/20 text-light-secondary dark:text-dark-secondary font-label text-label-md">
              Spot the Scam {scenario.category ? `• ${scenario.category}` : ''}
            </span>
            <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
              +{scenario.xp} XP
            </span>
          </div>
          <button
            type="button"
            disabled={loadingDrill}
            onClick={() => void generateAiDrill()}
            className="min-h-[34px] px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer disabled:opacity-50"
          >
            {loadingDrill ? 'Creating Drill...' : 'New AI Drill'}
          </button>
        </div>

        {drillError && (
          <p className="font-body text-body-sm text-light-error dark:text-dark-error">{drillError}</p>
        )}

        <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {scenario.sender}
          </span>
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            {scenario.message}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={() => handleScamAnswer(true)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container active:scale-95 transition-transform duration-tap-squish cursor-pointer"
          >
            <span className="font-label text-label-lg whitespace-nowrap">Phishing Scam</span>
          </button>
          <button
            type="button"
            onClick={() => handleScamAnswer(false)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface active:scale-95 transition-transform duration-tap-squish cursor-pointer"
          >
            <span className="font-label text-label-lg whitespace-nowrap">Looks Legit</span>
          </button>
        </div>

        {feedback && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <p
              className={`font-body text-body-sm ${
                feedback.correct
                  ? 'text-on-mint-container dark:text-mint'
                  : 'text-light-error dark:text-dark-error'
              }`}
            >
              {feedback.text}
            </p>
            <button
              type="button"
              onClick={nextScenario}
              className="px-3.5 py-1.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm shrink-0 cursor-pointer"
            >
              Next →
            </button>
          </div>
        )}
      </section>

      {/* Feature 3: 4 Interactive Cyber Labs Selector */}
      <section className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
          Interactive Cyber Labs &amp; Missions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
          {(
            [
              {
                id: 'password',
                label: 'Password Lab',
                status: passwordMissionCompleted ? 'Done (+40 XP)' : 'Earn +40 XP',
                icon: 'password',
                done: passwordMissionCompleted,
              },
              {
                id: 'privacy',
                label: 'Social Privacy',
                status: socialPrivacyCompleted ? 'Done (+40 XP)' : 'Audit + Quiz',
                icon: 'visibility_off',
                done: socialPrivacyCompleted,
              },
              {
                id: 'xray',
                label: 'URL & UPI X-Ray',
                status: 'Anatomy Guide',
                icon: 'link_off',
                done: false,
              },
              {
                id: 'emergency',
                label: '1930 Playbook',
                status: 'Emergency SOS',
                icon: 'emergency',
                done: false,
              },
            ] as const
          ).map((lab) => (
            <button
              key={lab.id}
              type="button"
              onClick={() => setActiveLab(lab.id)}
              className={`card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border p-gutter-md flex flex-col gap-gutter-xs text-left cursor-pointer ${
                activeLab === lab.id
                  ? 'border-electric-purple ring-2 ring-electric-purple/40'
                  : 'border-light-outline-variant/60 dark:border-dark-outline-variant/80'
              }`}
            >
              <span className="w-9 h-9 rounded-lg bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {lab.icon}
                </span>
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                {lab.label}
              </span>
              <span
                className={`font-body text-body-sm ${
                  lab.done
                    ? 'text-on-mint-container dark:text-mint'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {lab.status}
              </span>
            </button>
          ))}
        </div>

        {/* Lab Panel: Password Strength Lab */}
        {activeLab === 'password' && (
          <div className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  Real-Time Password Strength Lab
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tested 100% locally in your browser—never sent anywhere. Reach Strong (4/5) to unlock +40 XP!
                </p>
              </div>
              <button
                type="button"
                onClick={generatePassphrase}
                className="min-h-[38px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm cursor-pointer"
              >
                Generate Strong Passphrase
              </button>
            </div>

            <input
              type="text"
              value={testPassword}
              onChange={(e) => handlePasswordChange(e.target.value)}
              placeholder="Try building a passphrase (e.g. Mango-Orbit-74-Lotus!)..."
              className="w-full min-h-[44px] px-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 font-mono text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-label-sm">
                <span className="font-label text-light-on-surface dark:text-dark-on-surface">
                  {pwEval.label}
                </span>
                <span className="font-mono text-light-primary dark:text-dark-primary tabular-nums">
                  {pwEval.entropy} bits entropy
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 h-2">
                {[1, 2, 3, 4, 5].map((bar) => (
                  <div
                    key={bar}
                    className={`rounded-full transition-colors ${
                      pwEval.score >= bar
                        ? pwEval.score >= 4
                          ? 'bg-mint'
                          : pwEval.score >= 3
                          ? 'bg-warning'
                          : 'bg-hot-pink'
                        : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-label-sm">
              {[
                { ok: pwEval.hasLength, text: '12+ chars' },
                { ok: pwEval.hasUpper && pwEval.hasLower, text: 'Upper & lower' },
                { ok: pwEval.hasDigit, text: 'Numbers' },
                { ok: pwEval.hasSymbol, text: 'Symbols' },
              ].map((req) => (
                <span
                  key={req.text}
                  className={`px-2.5 py-1 rounded-full ${
                    req.ok
                      ? 'bg-mint-container text-on-mint-container'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {req.ok ? '✓ ' : '○ '}
                  {req.text}
                </span>
              ))}
            </div>

            {passwordUnlockedMsg && (
              <p className="font-label text-label-md text-on-mint-container dark:text-mint">
                {passwordUnlockedMsg}
              </p>
            )}
          </div>
        )}

        {/* Lab Panel: Social Privacy Audit & Quiz */}
        {activeLab === 'privacy' && (
          <div className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-sky-blue/50 p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Digital Footprint &amp; Social Privacy Audit
              </h3>
              <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                {checkedAudit.length}/{PRIVACY_AUDIT_ITEMS.length} checked
              </span>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              {PRIVACY_AUDIT_ITEMS.map((item) => {
                const isDone = checkedAudit.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="p-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center gap-gutter-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={() =>
                        setCheckedAudit((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        )
                      }
                      className="w-4 h-4 rounded text-electric-purple"
                    />
                    <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {item.label}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Quick Check: Before posting a school-trip photo, what must you hide or blur?
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => {
                    completeSocialPrivacy();
                    setQuizMessage(
                      'Correct! Hiding school ID badges & live location tags keeps you safe (+40 XP).'
                    );
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high text-left font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                >
                  School ID badge &amp; live location pin
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQuizMessage('Try again—filters do not hide your school badge or location metadata.')
                  }
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high text-left font-body text-body-sm text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                >
                  Only the background sky color
                </button>
              </div>
              {quizMessage && (
                <p className="font-body text-body-sm text-on-mint-container dark:text-mint">{quizMessage}</p>
              )}
            </div>
          </div>
        )}

        {/* Lab Panel: URL & UPI Anatomy X-Ray */}
        {activeLab === 'xray' && (
          <div className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Phishing URL &amp; UPI Trap X-Ray
            </h3>
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-error dark:text-dark-error">
                FAKE LOOKALIKE DOMAIN BREAKDOWN:
              </span>
              <div className="font-mono text-body-sm break-all">
                <span className="opacity-70">https://</span>
                <span className="px-1 rounded bg-warning-container text-on-warning-container">cbse-gov.in</span>
                <span className="px-1 rounded bg-light-error-container text-light-on-error-container font-bold">
                  .claim-prize.xyz
                </span>
                <span className="opacity-70">/login</span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Always read right-to-left before the first single <code>/</code>! The real owner here is{' '}
                <strong>claim-prize.xyz</strong>, NOT <strong>cbse.gov.in</strong>.
              </p>
            </div>
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-1">
              <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                Golden Rule of UPI Safety
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                You NEVER enter your UPI PIN or scan a QR code to <strong>receive</strong> money. Entering a PIN always{' '}
                <strong>sends</strong> money out of your account.
              </p>
            </div>
          </div>
        )}

        {/* Lab Panel: Emergency India Cyber Playbook */}
        {activeLab === 'emergency' && (
          <div className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-error/40 p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              First 10 Minutes If Scammed or Hacked (India)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-md rounded-lg bg-light-error-container/40 dark:bg-dark-error-container/40 flex flex-col gap-1">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Call 1930 Immediately
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  India’s 24/7 National Cyber Crime Helpline can freeze fraudulent UPI/bank transfers if reported fast.
                </span>
              </div>
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-1">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Report on cybercrime.gov.in
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Save screenshots of chats, transaction IDs, and sender numbers, and tell a parent or trusted teacher right away.
                </span>
              </div>
            </div>
            <ol className="list-decimal list-inside font-body text-body-sm text-light-on-surface dark:text-dark-on-surface flex flex-col gap-1">
              <li>Do NOT delete chat screenshots or payment receipts—they are vital evidence.</li>
              <li>Tell a parent or guardian immediately (scammers rely on fear and secrecy!).</li>
              <li>Change compromised passwords &amp; revoke unknown sessions in Google Account Security.</li>
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
