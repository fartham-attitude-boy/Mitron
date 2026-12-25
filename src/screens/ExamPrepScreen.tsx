import { useEffect, useMemo, useState } from 'react';
import { FormattedText } from '../components/FormattedText';
import { useMitron } from '../context/MitronContext';
import { postJson } from '../utils/api';
import { computeExamCountdown, useLiveToday } from '../utils/dateUtils';

interface MockQuestion {
  question: string;
  topicTag: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface TimetableDay {
  day: string;
  focus: string;
  duration: string;
}

interface AnswerEvaluation {
  marksAwarded: number;
  maxMarks: number;
  verdict: string;
  strengths: string[];
  missingKeywords: string[];
  improvementTips: string[];
  modelAnswer: string;
}

export function ExamPrepScreen() {
  const { profile, notes, navigate, recordQuizResult, addTask, saveExamTarget, awardXp } = useMitron();
  const { todayKey, formattedToday } = useLiveToday();
  const hi = profile.language === 'hi';
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';
  const countdown = computeExamCountdown(profile.examDate, todayKey);

  const subjectChoices = useMemo(
    () => (profile.subjects.length > 0 ? profile.subjects : ['Science', 'Maths', 'Social Science', 'English']),
    [profile.subjects]
  );

  const [subject, setSubject] = useState(subjectChoices[0] || 'Science');
  const [topicInput, setTopicInput] = useState('');
  const [questionCount, setQuestionCount] = useState<5 | 10>(5);

  const [secs, setSecs] = useState(600);
  const [running, setRunning] = useState(false);
  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [activeSetLabel, setActiveSetLabel] = useState('');
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [sessionScore, setSessionScore] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [loadingAiQs, setLoadingAiQs] = useState(false);
  const [mockError, setMockError] = useState('');

  const [activeTool, setActiveTool] = useState<'none' | 'timetable' | 'lastmin' | 'evaluator'>('none');
  const [ttDays, setTtDays] = useState(6);
  const [ttPlan, setTtPlan] = useState<TimetableDay[]>([]);
  const [loadingTt, setLoadingTt] = useState(false);
  const [ttError, setTtError] = useState('');
  const [addedDays, setAddedDays] = useState<string[]>([]);

  // CBSE Subjective Answer Evaluator state
  const [evalMarks, setEvalMarks] = useState<2 | 3 | 5>(3);
  const [evalQuestion, setEvalQuestion] = useState('');
  const [evalAnswer, setEvalAnswer] = useState('');
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [evalResult, setEvalResult] = useState<AnswerEvaluation | null>(null);

  const [editingExam, setEditingExam] = useState(false);
  const [examNameInput, setExamNameInput] = useState(profile.examName);
  const [examDateInput, setExamDateInput] = useState(profile.examDate);

  const [recapIdx, setRecapIdx] = useState(0);

  // Sync timetable days suggestion to live exam countdown
  useEffect(() => {
    if (countdown && countdown.daysLeft > 0) {
      setTtDays(Math.min(14, Math.max(2, countdown.daysLeft)));
    }
  }, [profile.examDate, countdown?.daysLeft]);

  // Build real formula deck strictly from the user's own saved Smart Notes
  const userFormulas = useMemo(() => {
    const deck: { label: string; formula: string; sourceTitle: string }[] = [];
    for (const n of notes) {
      if (Array.isArray(n.formulas) && n.formulas.length > 0) {
        for (const f of n.formulas) {
          if (f.name && f.equation) {
            deck.push({ label: f.name, formula: f.equation, sourceTitle: n.title });
          }
        }
      } else if (n.keyReactionFormula) {
        deck.push({
          label: n.keyReactionLabel || n.title,
          formula: n.keyReactionFormula,
          sourceTitle: n.title,
        });
      }
    }
    return deck;
  }, [notes]);

  const sortedTopicStats = useMemo(() => {
    return [...profile.topicStats].sort((a, b) => {
      const accA = a.total > 0 ? a.correct / a.total : 1;
      const accB = b.total > 0 ? b.correct / b.total : 1;
      return accA - accB;
    });
  }, [profile.topicStats]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecs((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(secs / 60)).padStart(2, '0');
  const remSecs = String(secs % 60).padStart(2, '0');

  const currentQ = questions[qIdx] ?? null;

  const handleAnswer = (idx: number) => {
    if (selectedOpt !== null || !currentQ) return;
    setSelectedOpt(idx);
    const isCorrect = idx === currentQ.correctIndex;
    if (isCorrect) {
      setSessionScore((s) => s + 1);
    }
    recordQuizResult(currentQ.topicTag || topicInput || subject, isCorrect);
  };

  const nextQuestion = () => {
    if (qIdx + 1 >= questions.length) {
      setSessionDone(true);
      setRunning(false);
      return;
    }
    setSelectedOpt(null);
    setQIdx((prev) => prev + 1);
  };

  const fetchFreshQuestions = async (overrideSubject?: string, overrideTopic?: string) => {
    const targetSubj = overrideSubject || subject;
    const targetTopic = (overrideTopic ?? topicInput).trim() || `${targetSubj} NCERT Key Concepts`;
    setLoadingAiQs(true);
    setMockError('');
    setSessionDone(false);
    try {
      const data = await postJson<{ questions?: MockQuestion[] }>('/api/exam/questions', {
        subject: targetSubj,
        grade: gradeNum,
        topic: targetTopic,
        count: questionCount,
      });
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(data.questions);
        setActiveSetLabel(`${targetSubj} • ${targetTopic}`);
        setQIdx(0);
        setSelectedOpt(null);
        setSessionScore(0);
        setSecs(data.questions.length * 120);
        setRunning(true);
      }
    } catch (err) {
      setMockError(err instanceof Error ? err.message : 'Failed to generate AI mock test');
    } finally {
      setLoadingAiQs(false);
    }
  };

  const generateTimetable = async () => {
    setLoadingTt(true);
    setTtError('');
    setAddedDays([]);
    try {
      const data = await postJson<{ plan?: TimetableDay[] }>('/api/exam/timetable', {
        examName: profile.examName || `CBSE Class ${gradeNum} Exam`,
        subjects: subjectChoices,
        days: ttDays,
        grade: gradeNum,
        todayDate: formattedToday,
        examDate: profile.examDate || undefined,
      });
      if (Array.isArray(data.plan)) {
        setTtPlan(data.plan);
      }
    } catch (err) {
      setTtError(err instanceof Error ? err.message : 'Failed to generate timetable');
    } finally {
      setLoadingTt(false);
    }
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    saveExamTarget(examNameInput.trim(), examDateInput.trim());
    setEditingExam(false);
  };

  const saveDayToTasks = (item: TimetableDay) => {
    addTask(`${item.day}: ${item.focus}`, 30);
    setAddedDays((prev) => [...prev, item.day]);
  };

  const evaluateSubjectiveAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalQuestion.trim() || !evalAnswer.trim() || evalLoading) return;
    setEvalLoading(true);
    setEvalError('');
    try {
      const data = await postJson<AnswerEvaluation>('/api/exam/evaluate', {
        subject,
        grade: gradeNum,
        maxMarks: evalMarks,
        question: evalQuestion.trim(),
        studentAnswer: evalAnswer.trim(),
      });
      setEvalResult(data);
      awardXp(20);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Could not evaluate answer right now.');
    } finally {
      setEvalLoading(false);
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
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface truncate">
            {hi ? 'परीक्षा तैयारी' : 'Exam Prep'}
          </h1>
        </div>
        <span className="px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary shrink-0">
          <span className="font-label text-label-md whitespace-nowrap">Class {gradeNum} CBSE (2026–27)</span>
        </span>
      </header>

      {/* Live Current Date & Exam Countdown Banner */}
      <section className="card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-sky-blue/40 p-gutter-lg flex flex-col gap-gutter-sm">
        {editingExam ? (
          <form onSubmit={handleSaveExam} className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Set Exam Countdown Target
              </span>
              <button
                type="button"
                onClick={() => setEditingExam(false)}
                aria-label="Cancel exam edit"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <input
                type="text"
                value={examNameInput}
                onChange={(e) => setExamNameInput(e.target.value)}
                placeholder="e.g. CBSE Science Pre-Board"
                className="min-h-[42px] px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="date"
                value={examDateInput}
                onChange={(e) => setExamDateInput(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md cursor-pointer"
              >
                Save Exam Target
              </button>
              {(profile.examName || profile.examDate) && (
                <button
                  type="button"
                  onClick={() => {
                    saveExamTarget('', '');
                    setEditingExam(false);
                  }}
                  className="min-h-[38px] px-3 rounded-full text-light-error dark:text-dark-error font-label text-label-sm cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md min-w-0">
              <span className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-blue to-electric-purple text-white flex items-center justify-center shrink-0 shadow-sm">
                <span className="material-symbols-outlined text-[24px]">event_upcoming</span>
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                  Today: {formattedToday}
                </span>
                <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {profile.examName || 'No Exam Date Set Yet'}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {countdown
                    ? countdown.subLabel
                    : 'Set your exam date so Mitron aligns your countdown & revision schedule to today.'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {countdown && (
                <span
                  className={`px-3.5 py-1.5 rounded-full font-mono text-label-md tabular-nums ${
                    countdown.urgency === 'today' || countdown.urgency === 'soon'
                      ? 'bg-light-primary dark:bg-dark-primary-container text-white'
                      : 'bg-sky-blue/20 text-light-tertiary dark:text-dark-tertiary'
                  }`}
                >
                  {countdown.label}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setExamNameInput(profile.examName);
                  setExamDateInput(profile.examDate);
                  setEditingExam(true);
                }}
                className="min-h-[38px] px-3.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer"
              >
                {profile.examDate ? 'Edit Date' : 'Set Exam Date'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Live AI CBSE Mock Test Studio */}
      <section className="mitron-hero-gradient rounded-2xl p-gutter-lg text-white flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full bg-light-on-primary/20">
            <span className="font-label text-label-md">AI CBSE Mock Studio</span>
          </span>
          {questions.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-mono-md tabular-nums">
                {mins}:{remSecs}
              </span>
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="px-2.5 py-1 rounded-full bg-light-on-primary/20 font-label text-label-sm cursor-pointer"
              >
                {running ? 'Pause' : 'Resume'}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-md">
            {activeSetLabel || 'Generate a Live Chapter Mock Test'}
          </h2>
          <p className="font-body text-body-sm text-light-on-primary/90">
            Every answer updates your real accuracy &amp; weak-topic analytics in Firebase (+15 XP per correct answer).
          </p>
        </div>

        {/* Mock Config Controls */}
        <div className="flex flex-wrap gap-1.5">
          {subjectChoices.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubject(s)}
              className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                subject === s
                  ? 'bg-light-surface-container-lowest text-light-primary'
                  : 'bg-light-on-primary/20 text-light-on-primary'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-gutter-sm">
          <input
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="Chapter or topic (e.g. Light Reflection, Quadratic Equations)..."
            className="flex-1 min-h-[44px] px-4 rounded-full bg-light-on-primary/15 placeholder:text-light-on-primary/70 text-light-on-primary border border-light-on-primary/30 text-body-md focus:outline-none focus:ring-2 focus:ring-light-on-primary"
          />
          <div className="flex flex-wrap items-center gap-2">
            {([5, 10] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setQuestionCount(cnt)}
                className={`min-h-[42px] px-3.5 rounded-full font-mono text-label-md cursor-pointer ${
                  questionCount === cnt
                    ? 'bg-light-surface-container-lowest text-light-primary'
                    : 'bg-light-on-primary/20 text-light-on-primary'
                }`}
              >
                {cnt} Qs
              </button>
            ))}
            <button
              type="button"
              disabled={loadingAiQs}
              onClick={() => void fetchFreshQuestions()}
              className="flex-1 sm:flex-none min-h-[42px] px-5 rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-lg active:scale-95 transition-transform duration-tap-squish cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {loadingAiQs ? 'Generating...' : 'Start AI Mock'}
            </button>
          </div>
        </div>

        {mockError && (
          <p className="font-body text-body-sm text-warning-container">{mockError}</p>
        )}

        {/* Active MCQ Panel */}
        {sessionDone && questions.length > 0 ? (
          <div className="p-gutter-md rounded-lg bg-dark-surface-container-lowest/90 text-dark-on-surface flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-headline text-headline-sm text-mint">
                Mock Complete! Score: {sessionScore} / {questions.length} (
                {Math.round((sessionScore / questions.length) * 100)}%)
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Your topic mastery has been updated below.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchFreshQuestions()}
              className="px-4 py-2 rounded-full bg-dark-primary text-dark-on-primary font-label text-label-md shrink-0 cursor-pointer"
            >
              New Set
            </button>
          </div>
        ) : (
          currentQ && (
            <div className="p-gutter-md rounded-lg bg-dark-surface-container-lowest/90 text-dark-on-surface flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between text-label-sm text-dark-on-surface-variant">
                <span className="font-mono">
                  Question {qIdx + 1} of {questions.length}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-dark-surface-container-high text-dark-primary font-label">
                  {currentQ.topicTag}
                </span>
              </div>
              <span className="font-label text-label-lg text-dark-on-surface">{currentQ.question}</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                {currentQ.options.map((opt, idx) => {
                  const isSelected = selectedOpt === idx;
                  const isCorrect = idx === currentQ.correctIndex;
                  let btnStyle = 'bg-dark-surface-container-high text-dark-on-surface';
                  if (selectedOpt !== null) {
                    if (isCorrect) {
                      btnStyle = 'bg-mint-container text-on-mint-container font-semibold';
                    } else if (isSelected) {
                      btnStyle = 'bg-dark-error-container text-dark-on-error-container';
                    }
                  }
                  return (
                    <button
                      key={`${idx}-${opt}`}
                      type="button"
                      onClick={() => handleAnswer(idx)}
                      className={`min-h-[42px] px-3 py-2 rounded-lg text-left text-label-md cursor-pointer transition-colors ${btnStyle}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {selectedOpt !== null && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    {currentQ.explanation}
                  </span>
                  <button
                    type="button"
                    onClick={nextQuestion}
                    className="px-4 py-1.5 rounded-full bg-dark-primary text-dark-on-primary font-label text-label-sm shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    {qIdx + 1 >= questions.length ? 'Finish →' : 'Next →'}
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </section>

      <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-lg">
        {/* Real Weak-Topic Analytics from Firestore */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Real Topic Mastery
            </h2>
            <span className="font-mono text-label-md text-light-primary dark:text-dark-primary tabular-nums">
              {profile.quizTotal > 0
                ? `${Math.round((profile.quizCorrect / profile.quizTotal) * 100)}% overall`
                : 'No attempts yet'}
            </span>
          </div>

          {sortedTopicStats.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Complete an AI mock test above to automatically track your real weak and strong topics here.
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {sortedTopicStats.slice(0, 6).map((stat) => {
                const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
                const barColor =
                  pct < 60 ? 'bg-hot-pink' : pct < 80 ? 'bg-electric-purple' : 'bg-mint';
                return (
                  <button
                    key={stat.topic}
                    type="button"
                    onClick={() => void fetchFreshQuestions(subject, stat.topic)}
                    className="flex flex-col gap-1 text-left cursor-pointer group"
                    title="Click to practice this topic"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate group-hover:text-light-primary dark:group-hover:text-dark-primary">
                        {stat.topic}
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                        {pct}% ({stat.correct}/{stat.total})
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                      <div style={{ width: `${pct}%` }} className={`h-full rounded-full ${barColor}`} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Timetable Maker, Formula Deck & CBSE Subjective Answer Checker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3 gap-gutter-sm items-stretch">
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'evaluator' ? 'none' : 'evaluator'))}
            className={`card-3d h-full bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border p-gutter-md flex flex-col justify-between gap-gutter-sm text-left cursor-pointer ${
              activeTool === 'evaluator'
                ? 'border-hot-pink ring-2 ring-hot-pink/40'
                : 'border-hot-pink/35'
            }`}
          >
            <span className="w-10 h-10 rounded-lg bg-light-primary dark:bg-dark-primary-container text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                grading
              </span>
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Answer Checker
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                2 / 3 / 5-mark board grading
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'timetable' ? 'none' : 'timetable'))}
            className={`card-3d h-full bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border p-gutter-md flex flex-col justify-between gap-gutter-sm text-left cursor-pointer ${
              activeTool === 'timetable'
                ? 'border-electric-purple ring-2 ring-electric-purple/40'
                : 'border-light-outline-variant/60 dark:border-dark-outline-variant/80'
            }`}
          >
            <span className="w-10 h-10 rounded-lg bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                calendar_month
              </span>
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                AI Timetable
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Custom day-by-day plan
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'lastmin' ? 'none' : 'lastmin'))}
            className={`card-3d h-full bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border p-gutter-md flex flex-col justify-between gap-gutter-sm text-left cursor-pointer ${
              activeTool === 'lastmin'
                ? 'border-mint ring-2 ring-mint/40'
                : 'border-light-outline-variant/60 dark:border-dark-outline-variant/80'
            }`}
          >
            <span className="w-10 h-10 rounded-lg bg-mint-container text-on-mint-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                bolt
              </span>
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Formula Deck
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {userFormulas.length} saved from Notes
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Expanded AI CBSE Subjective Answer Evaluator (2/3/5 Marks) */}
      {activeTool === 'evaluator' && (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-hot-pink/40 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                CBSE Board Answer Checker ({subject} • Class {gradeNum})
              </h3>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Write a 2, 3, or 5-mark board answer to get CBSE marking-scheme grading, missing NCERT keywords &amp; a full-marks model answer (+20 XP).
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {([2, 3, 5] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEvalMarks(m)}
                  className={`min-h-[34px] px-3 rounded-full font-mono text-label-sm cursor-pointer ${
                    evalMarks === m
                      ? 'bg-light-primary dark:bg-dark-primary-container text-white shadow-sm'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {m}M
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={evaluateSubjectiveAnswer} className="flex flex-col gap-gutter-sm">
            <input
              type="text"
              value={evalQuestion}
              onChange={(e) => setEvalQuestion(e.target.value)}
              placeholder={`Paste a ${evalMarks}-mark CBSE ${subject} question...`}
              className="min-h-[44px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-hot-pink"
            />
            <textarea
              rows={4}
              value={evalAnswer}
              onChange={(e) => setEvalAnswer(e.target.value)}
              placeholder="Write your board exam answer in your own words here..."
              className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-hot-pink resize-y"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {evalAnswer.trim().split(/\s+/).filter(Boolean).length} words written
              </span>
              <button
                type="submit"
                disabled={evalLoading || !evalQuestion.trim() || !evalAnswer.trim()}
                className="btn-3d min-h-[42px] px-5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md disabled:opacity-50 cursor-pointer"
              >
                {evalLoading ? 'Grading with CBSE Rubric...' : 'Check My Answer (+20 XP)'}
              </button>
            </div>
          </form>

          {evalError && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error">{evalError}</p>
          )}

          {evalResult && (
            <div className="p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/60 flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-mono text-label-lg tabular-nums">
                    {evalResult.marksAwarded} / {evalResult.maxMarks} Marks
                  </span>
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {Math.round((evalResult.marksAwarded / Math.max(1, evalResult.maxMarks)) * 100)}% Score
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEvalResult(null);
                    setEvalAnswer('');
                  }}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Try Another Answer
                </button>
              </div>

              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                {evalResult.verdict}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                {evalResult.strengths.length > 0 && (
                  <div className="p-gutter-sm rounded-lg bg-mint-container/30 dark:bg-mint/10 border border-mint/40 flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-mint-container dark:text-mint">
                      What You Nailed
                    </span>
                    <ul className="list-disc pl-4 flex flex-col gap-0.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      {evalResult.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {evalResult.missingKeywords.length > 0 && (
                  <div className="p-gutter-sm rounded-lg bg-hot-pink/10 border border-hot-pink/35 flex flex-col gap-1">
                    <span className="font-label text-label-sm text-hot-pink">
                      Missing NCERT Keywords / Steps
                    </span>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {evalResult.missingKeywords.map((kw, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-hot-pink/30 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {evalResult.improvementTips.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                    How to Hit Full {evalResult.maxMarks}/{evalResult.maxMarks} Marks
                  </span>
                  <ul className="list-disc pl-4 flex flex-col gap-0.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {evalResult.improvementTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {evalResult.modelAnswer && (
                <div className="p-gutter-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-electric-purple/30 flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                    Full-Marks CBSE Board Model Answer
                  </span>
                  <FormattedText
                    text={evalResult.modelAnswer}
                    className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Expanded AI Timetable Drawer */}
      {activeTool === 'timetable' && (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              AI Revision Timetable ({profile.examName || `Class ${gradeNum} CBSE`})
            </h3>
            <div className="flex items-center gap-2">
              {[3, 6, 10].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTtDays(d)}
                  className={`px-3 py-1 rounded-full font-mono text-label-sm cursor-pointer ${
                    ttDays === d
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {d}d
                </button>
              ))}
              <button
                type="button"
                disabled={loadingTt}
                onClick={() => void generateTimetable()}
                className="min-h-[36px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50 cursor-pointer"
              >
                {loadingTt ? 'Building...' : 'Generate Plan'}
              </button>
            </div>
          </div>

          {ttError && <p className="font-body text-body-sm text-light-error dark:text-dark-error">{ttError}</p>}

          {ttPlan.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
              {ttPlan.map((item) => {
                const alreadyAdded = addedDays.includes(item.day);
                return (
                  <div
                    key={item.day}
                    className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                          {item.day}
                        </span>
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {item.duration}
                        </span>
                      </div>
                      <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {item.focus}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => saveDayToTasks(item)}
                      className="px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm self-start disabled:opacity-60 cursor-pointer"
                    >
                      {alreadyAdded ? 'Added to Study Plan ✓' : '+ Add to Study Plan'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Pick the number of revision days and tap Generate Plan for a custom schedule tailored to your subjects ({subjectChoices.join(', ')}).
            </p>
          )}
        </section>
      )}

      {/* Real User-Saved Formula Deck */}
      {activeTool === 'lastmin' && (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
          {userFormulas.length > 0 ? (
            <>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  From: {userFormulas[recapIdx % userFormulas.length].sourceTitle} ({(recapIdx % userFormulas.length) + 1}/{userFormulas.length})
                </span>
                <span className="font-label text-label-lg text-on-mint-container dark:text-mint">
                  {userFormulas[recapIdx % userFormulas.length].label}
                </span>
                <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                  {userFormulas[recapIdx % userFormulas.length].formula}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRecapIdx((i) => (i + 1) % userFormulas.length)}
                className="min-h-[40px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md shrink-0 cursor-pointer"
              >
                Next Formula
              </button>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-gutter-sm">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  No Formulas Saved Yet
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Generate a 2–3 page chapter note in Smart Notes and its key formulas will automatically appear here.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('notes')}
                className="min-h-[40px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md shrink-0 cursor-pointer"
              >
                Open Smart Notes
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
