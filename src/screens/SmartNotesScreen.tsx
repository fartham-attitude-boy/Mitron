import { useEffect, useMemo, useRef, useState } from 'react';
import { FormattedText } from '../components/FormattedText';
import { useMitron } from '../context/MitronContext';
import { getCurriculumForGrade } from '../data/cbseCurriculum';
import { FlashcardItem, NoteChapter, NotePage } from '../types';
import { MindMapTheme, renderChapterMindMapPng } from '../utils/mindmapRenderer';
import { exportChapterNotesPdf } from '../utils/pdfExport';

export function SmartNotesScreen() {
  const {
    user,
    profile,
    notes,
    navigate,
    toggleNoteHighlight,
    toggleNoteBookmark,
    deleteNote,
    pendingNoteJob,
    noteGenerationError,
    clearNoteGenerationError,
    lastCompletedNoteId,
    clearLastCompletedNoteId,
    startBackgroundNoteGeneration,
    notificationPermission,
    requestNotifications,
  } = useMitron();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [activeNoteId, setActiveNoteId] = useState<string>('');
  const [eli12, setEli12] = useState(true);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [activePage, setActivePage] = useState<number>(0); // 0, 1, 2, or -1 for All Pages

  // Flashcards interactive state (10+ cards)
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cardOrder, setCardOrder] = useState<number[]>([]);
  const [masteredCards, setMasteredCards] = useState<Record<string, number[]>>({});
  const [showAllCards, setShowAllCards] = useState(false);

  // Visual Mind Map PNG state (instant, free client-side 16:9 renderer)
  const [mindMapTheme, setMindMapTheme] = useState<MindMapTheme>('whiteboard');
  const [zoomMindMap, setZoomMindMap] = useState(false);

  // Formula copy state
  const [copiedFormulaIdx, setCopiedFormulaIdx] = useState<number | null>(null);

  // Generator & NCERT Curriculum Explorer state
  const [showGenerator, setShowGenerator] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(true);
  const [genSubject, setGenSubject] = useState(profile.subjects[0] || 'Science');
  const [scanTopic, setScanTopic] = useState('');
  const [useSearch, setUseSearch] = useState(true);
  const [startingJob, setStartingJob] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeNoteRef = useRef<HTMLElement | null>(null);

  const scanLoading = startingJob || Boolean(pendingNoteJob);
  const generatingChapterTitle = pendingNoteJob?.title || '';
  const scanError = noteGenerationError;

  const hi = profile.language === 'hi';
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';

  const curriculumSubjects = useMemo(
    () => getCurriculumForGrade(profile.grade, profile.stream, profile.subjects),
    [profile.grade, profile.stream, profile.subjects]
  );
  const [currSubjectIdx, setCurrSubjectIdx] = useState(0);
  const activeCurrSubject = curriculumSubjects[currSubjectIdx] ?? curriculumSubjects[0];

  // Per-user, per-grade CBSE Syllabus Revision Tracker persisted in localStorage
  const revisionStorageKey = `mitron_revised_chapters_${user?.uid || 'guest'}_${profile.grade}`;
  const [revisedChapters, setRevisedChapters] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCurrSubjectIdx(0);
    try {
      const raw = localStorage.getItem(revisionStorageKey);
      setRevisedChapters(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setRevisedChapters({});
    }
  }, [profile.grade, revisionStorageKey]);

  const toggleChapterRevised = (chapterKey: string) => {
    setRevisedChapters((prev) => {
      const next = { ...prev };
      if (next[chapterKey]) {
        delete next[chapterKey];
      } else {
        next[chapterKey] = true;
      }
      try {
        localStorage.setItem(revisionStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const revisedInActiveSubject = activeCurrSubject
    ? activeCurrSubject.chapters.filter(
        (ch) => revisedChapters[`${activeCurrSubject.subject}::${ch.number}::${ch.title}`]
      ).length
    : 0;
  const totalInActiveSubject = activeCurrSubject?.chapters.length ?? 0;
  const revisionPct =
    totalInActiveSubject > 0 ? Math.round((revisedInActiveSubject / totalInActiveSubject) * 100) : 0;

  const subjectsInNotes = Array.from(new Set(notes.map((n) => n.subject)));
  const subjectChoices = Array.from(
    new Set([
      ...curriculumSubjects.map((c) => c.subject),
      ...profile.subjects,
      'Science',
      'Maths',
      'Social Science',
      'English',
    ])
  );

  const filteredNotes = notes.filter((n) => {
    const matchesSubject = selectedSubject === 'All' || n.subject === selectedSubject;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesSubject;
    return (
      matchesSubject &&
      (n.title.toLowerCase().includes(q) ||
        n.chapterLabel.toLowerCase().includes(q) ||
        n.eli12Summary.toLowerCase().includes(q) ||
        n.academicSummary.toLowerCase().includes(q) ||
        n.keyReactionFormula.toLowerCase().includes(q))
    );
  });

  const activeNote: NoteChapter | undefined =
    filteredNotes.find((n) => n.id === activeNoteId) ?? filteredNotes[0] ?? notes[0];

  const getPages = (note: NoteChapter): NotePage[] => {
    if (note.pages && note.pages.length > 0) return note.pages;
    return [{ title: note.title, eli12: note.eli12Summary, academic: note.academicSummary }];
  };

  const getFlashcards = (note: NoteChapter): FlashcardItem[] => {
    if (note.flashcards && note.flashcards.length > 0) return note.flashcards;
    return [{ question: note.flashcardQuestion, answer: note.flashcardAnswer }];
  };

  const activePages = activeNote ? getPages(activeNote) : [];
  const activeFlashcards = activeNote ? getFlashcards(activeNote) : [];

  // Render crisp 16:9 Mind Map PNG instantaneously from the chapter's branches & formulas
  const activeMindMapImg = useMemo(() => {
    if (!activeNote) return '';
    return renderChapterMindMapPng(activeNote, mindMapTheme);
  }, [activeNote, mindMapTheme]);

  // Reset card order whenever activeNote changes
  useEffect(() => {
    if (!activeNote) {
      setCardOrder([]);
      return;
    }
    const len = getFlashcards(activeNote).length;
    setCardOrder(Array.from({ length: len }, (_, i) => i));
    setCardIdx(0);
    setFlipped(false);
  }, [activeNote?.id]);

  const handleSelectNote = (id: string) => {
    setActiveNoteId(id);
    setActivePage(0);
    setCardIdx(0);
    setFlipped(false);
  };

  const findSavedNoteForChapter = (chapterTitle: string, subjectName: string) => {
    const normTitle = chapterTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normSubj = subjectName.toLowerCase();
    return notes.find((n) => {
      const nTitle = n.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const nLabel = n.chapterLabel.toLowerCase().replace(/[^a-z0-9]/g, '');
      const sameSubject =
        n.subject.toLowerCase() === normSubj ||
        n.subject.toLowerCase().includes(normSubj) ||
        normSubj.includes(n.subject.toLowerCase());
      return sameSubject && (nTitle.includes(normTitle) || normTitle.includes(nTitle) || nLabel.includes(normTitle));
    });
  };

  // Auto-open newly finished background note whenever it completes or user taps "Read Now"
  useEffect(() => {
    if (!lastCompletedNoteId) return;
    if (notes.some((n) => n.id === lastCompletedNoteId)) {
      setSelectedSubject('All');
      setSearchQuery('');
      setActiveNoteId(lastCompletedNoteId);
      setActiveTab(0);
      setActivePage(0);
      setCardIdx(0);
      setFlipped(false);
      clearLastCompletedNoteId();
      window.setTimeout(() => {
        activeNoteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [lastCompletedNoteId, notes, clearLastCompletedNoteId]);

  const generateSmartNote = async (
    topicText: string,
    imageBase64?: string,
    imageMimeType?: string,
    overrideSubject?: string,
    chapterNumber?: number
  ) => {
    const targetSubject = overrideSubject || genSubject;
    clearNoteGenerationError();
    setStartingJob(true);
    const started = await startBackgroundNoteGeneration({
      topic: topicText,
      subject: targetSubject,
      chapterNumber,
      useSearch,
      imageBase64,
      imageMimeType,
    });
    setStartingJob(false);
    if (started) {
      setScanTopic('');
      setShowGenerator(false);
    }
  };

  const handleChapterClick = (chapterNumber: number, chapterTitle: string, subjectName: string) => {
    if (scanLoading) return;
    const existing = findSavedNoteForChapter(chapterTitle, subjectName);
    if (existing) {
      setSelectedSubject('All');
      setSearchQuery('');
      handleSelectNote(existing.id);
      setActiveTab(0);
      window.setTimeout(() => {
        activeNoteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    setGenSubject(subjectName);
    void generateSmartNote(chapterTitle, undefined, undefined, subjectName, chapterNumber);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [meta, base64] = result.split(',');
      const mimeMatch = meta.match(/data:(.*?);base64/);
      if (base64) {
        void generateSmartNote(scanTopic, base64, mimeMatch?.[1] || file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPdf = () => {
    if (!activeNote) return;
    exportChapterNotesPdf({
      note: activeNote,
      eli12,
      studentName: profile.name,
      mindMapImageUrl: activeMindMapImg || renderChapterMindMapPng(activeNote, 'whiteboard'),
    });
  };

  const handleDownloadMindMapPng = () => {
    if (!activeNote || !activeMindMapImg) return;
    const link = document.createElement('a');
    link.href = activeMindMapImg;
    const safeName = activeNote.title.replace(/[^a-zA-Z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
    link.download = `${safeName || 'Chapter'}-MindMap.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteNote = (noteId: string) => {
    deleteNote(noteId);
  };

  const handleCopyFormula = (idx: number, eq: string) => {
    navigator.clipboard?.writeText(eq).catch(() => {});
    setCopiedFormulaIdx(idx);
    window.setTimeout(() => setCopiedFormulaIdx(null), 1500);
  };

  const shuffleFlashcards = () => {
    if (activeFlashcards.length <= 1) return;
    const next = [...cardOrder];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setCardOrder(next);
    setCardIdx(0);
    setFlipped(false);
  };

  const markCardMastered = (mastered: boolean) => {
    if (!activeNote) return;
    const realIndex = cardOrder[cardIdx] ?? cardIdx;
    setMasteredCards((prev) => {
      const cur = prev[activeNote.id] ?? [];
      const updated = mastered
        ? Array.from(new Set([...cur, realIndex]))
        : cur.filter((idx) => idx !== realIndex);
      return { ...prev, [activeNote.id]: updated };
    });
    setFlipped(false);
    setCardIdx((i) => (i + 1) % activeFlashcards.length);
  };

  const displayedCardRealIdx = cardOrder[cardIdx] ?? cardIdx;
  const currentCard = activeFlashcards[displayedCardRealIdx] ?? activeFlashcards[0];
  const activeMastered = activeNote ? masteredCards[activeNote.id] ?? [] : [];

  const totalWordCount = activeNote
    ? (eli12 ? activeNote.eli12Summary : activeNote.academicSummary).split(/\s+/).filter(Boolean).length
    : 0;
  const estReadMins = Math.max(1, Math.round(totalWordCount / 190));

  const tabLabels = [
    hi ? '2-3 पेज नोट्स' : '2–3 Pg Notes',
    `${hi ? 'फ़ॉर्मूले' : 'Formulas'} (${activeNote?.formulas.length ?? 0})`,
    hi ? 'माइंड मैप' : 'Mind Map',
    `${hi ? 'फ़्लैशकार्ड्स' : 'Flashcards'} (${activeFlashcards.length})`,
  ];

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
        <div className="flex flex-col min-w-0">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            {hi ? 'स्मार्ट नोट्स' : 'Smart Chapter Notes'}
          </h1>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            2026–27 NCERT Class {gradeNum} • 2–3 Pg PDFs, Formulas, Mind Maps &amp; 12+ Flashcards
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCurriculum((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-electric-purple/40 text-light-primary dark:text-dark-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              library_books
            </span>
            <span className="font-label text-label-sm whitespace-nowrap">
              {showCurriculum ? 'Hide Syllabus' : 'NCERT Chapters'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowGenerator((v) => !v)}
            className="btn-3d min-h-[40px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary-container text-white inline-flex items-center gap-1.5 active:scale-95 transition-transform duration-tap-squish cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showGenerator ? 'close' : 'auto_stories'}
            </span>
            <span className="font-label text-label-sm whitespace-nowrap">
              {showGenerator ? 'Close' : 'Custom / Scan'}
            </span>
          </button>
        </div>
      </header>

      {/* Latest 2026–27 CBSE NCERT Chapter Explorer & Revision Tracker */}
      {showCurriculum && activeCurrSubject && (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-electric-purple/35 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  Latest 2026–27 CBSE NCERT — Class {gradeNum}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-mint-container/70 dark:bg-mint/20 text-on-mint-container dark:text-mint font-mono text-label-sm whitespace-nowrap">
                  {activeCurrSubject.editionTag}
                </span>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {activeCurrSubject.bookName} · Tap any chapter for 3-page notes &amp; Mind Map, or tick Revised to track syllabus progress
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="text-label-sm font-label text-light-primary dark:text-dark-primary hover:underline cursor-pointer shrink-0"
            >
              Change Grade
            </button>
          </div>

          {/* Subject Selector Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap">
            {curriculumSubjects.map((subj, idx) => (
              <button
                key={subj.subject}
                type="button"
                onClick={() => setCurrSubjectIdx(idx)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl font-label text-label-sm cursor-pointer transition-all shrink-0 ${
                  currSubjectIdx === idx
                    ? 'bg-light-primary dark:bg-dark-primary-container text-white shadow-sm'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {subj.subject} ({subj.chapters.length})
              </button>
            ))}
          </div>

          {/* Real Subject Syllabus Revision Progress Bar */}
          <div className="p-gutter-sm sm:p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/40 dark:border-dark-outline-variant/50 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {activeCurrSubject.subject} Revision Tracker
              </span>
              <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary tabular-nums">
                {revisedInActiveSubject} / {totalInActiveSubject} chapters revised ({revisionPct}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
              <div
                style={{ width: `${revisionPct}%` }}
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
              />
            </div>
          </div>

          {scanLoading && (
            <div className="p-gutter-md rounded-xl bg-light-primary-container/50 dark:bg-dark-primary-container/40 border border-electric-purple/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="material-symbols-outlined text-[24px] text-electric-purple dark:text-dark-primary animate-spin shrink-0 mt-0.5">
                  progress_activity
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Writing personalised 3-page notes &amp; Mind Map for &ldquo;{generatingChapterTitle || 'your chapter'}&rdquo;...
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Runs in the background — you can leave or close this page and we&apos;ll notify you as soon as it&apos;s ready!
                  </span>
                </div>
              </div>
              {notificationPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void requestNotifications()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-sm inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <span className="material-symbols-outlined text-[16px]">notifications_active</span>
                  Notify Me When Done
                </button>
              )}
              {notificationPermission === 'granted' && (
                <span className="px-3 py-1 rounded-full bg-mint-container/70 text-on-mint-container dark:bg-mint/20 dark:text-mint font-label text-label-sm inline-flex items-center gap-1 shrink-0 self-start sm:self-center">
                  <span className="material-symbols-outlined text-[15px]">notifications_active</span>
                  Alert Armed
                </span>
              )}
            </div>
          )}

          {scanError && !showGenerator && (
            <div className="px-gutter-md py-gutter-sm rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm">
              {scanError}
            </div>
          )}

          {/* Chapter Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm max-h-[380px] overflow-y-auto pr-1">
            {activeCurrSubject.chapters.map((ch) => {
              const saved = findSavedNoteForChapter(ch.title, activeCurrSubject.subject);
              const isSelected = Boolean(saved && activeNote?.id === saved.id);
              const isGeneratingThis = scanLoading && generatingChapterTitle === ch.title;
              const revKey = `${activeCurrSubject.subject}::${ch.number}::${ch.title}`;
              const isRevised = Boolean(revisedChapters[revKey]);

              return (
                <div
                  key={`${activeCurrSubject.subject}-${ch.number}-${ch.title}`}
                  className={`rounded-xl border flex items-stretch gap-1 transition-all ${
                    isSelected
                      ? 'bg-light-primary-container/50 dark:bg-dark-primary-container/40 border-electric-purple ring-1 ring-electric-purple/40'
                      : isRevised
                      ? 'bg-mint-container/30 dark:bg-mint/15 border-mint/60'
                      : saved
                      ? 'bg-sky-blue/10 dark:bg-sky-blue/10 border-sky-blue/40 hover:border-electric-purple/60'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant/50 dark:border-dark-outline-variant/60 hover:border-electric-purple/60'
                  }`}
                >
                  <button
                    type="button"
                    disabled={scanLoading}
                    onClick={() => handleChapterClick(ch.number, ch.title, activeCurrSubject.subject)}
                    className="flex-1 min-w-0 p-3 text-left flex items-start gap-2.5 cursor-pointer disabled:opacity-65"
                  >
                    <span className="w-8 h-8 rounded-lg bg-electric-purple/15 dark:bg-electric-purple/25 text-light-primary dark:text-dark-primary font-mono text-label-sm flex items-center justify-center shrink-0">
                      {String(ch.number).padStart(2, '0')}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface leading-snug break-words">
                        {ch.title}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {ch.unit ? `${ch.unit} · ` : ''}
                        {isGeneratingThis
                          ? 'Generating...'
                          : saved
                          ? 'Notes & Mind Map ready'
                          : 'Tap for study pack'}
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-col items-center justify-center pr-2.5 py-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleChapterRevised(revKey)}
                      aria-label={isRevised ? `Unmark ${ch.title} as revised` : `Mark ${ch.title} as revised`}
                      title={isRevised ? 'Chapter revised ✓' : 'Mark chapter revised'}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                        isRevised
                          ? 'bg-mint text-on-mint-container shadow-xs'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-mint hover:text-on-mint-container dark:hover:text-mint'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isRevised ? 'task_alt' : 'radio_button_unchecked'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Custom Topic / Textbook Photo Scanner Studio */}
      {showGenerator && (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-electric-purple/50 p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Generate Complete Chapter Pack (+30 XP)
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Creates 2–3 page printable PDF notes, ALL important formulas, a crisp 16:9 visual Mind Map PNG, and 12 active-recall flashcards.
            </span>
          </div>

          {/* Subject Pills */}
          <div className="flex flex-wrap gap-1.5">
            {subjectChoices.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setGenSubject(subj)}
                className={`min-h-[34px] px-3.5 py-1 rounded-full font-label text-label-sm cursor-pointer transition-colors ${
                  genSubject === subj
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-gutter-sm">
            <input
              type="text"
              value={scanTopic}
              onChange={(e) => setScanTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && scanTopic.trim() && !scanLoading) {
                  void generateSmartNote(scanTopic);
                }
              }}
              placeholder="Enter chapter name (e.g. Electricity, Light Reflection, Life Processes)..."
              className="flex-1 min-h-[44px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
            />
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                disabled={scanLoading || !scanTopic.trim()}
                onClick={() => void generateSmartNote(scanTopic)}
                className="btn-3d min-h-[44px] px-5 rounded-full bg-light-primary dark:bg-dark-primary-container text-light-on-primary font-label text-label-md disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {scanLoading ? 'Building Chapter...' : 'Generate Pack'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={scanLoading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  photo_camera
                </span>
                <span>Scan Page</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className="inline-flex items-center gap-1.5 text-label-sm font-label text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  useSearch ? 'text-on-mint-container dark:text-mint' : ''
                }`}
                aria-hidden="true"
              >
                travel_explore
              </span>
              <span>Google Search NCERT Verification: {useSearch ? 'ON' : 'OFF'}</span>
            </button>
            {scanLoading && (
              <span className="font-body text-body-sm text-light-primary dark:text-dark-primary ">
                Writing 2–3 pages, extracting all formulas &amp; 12 flashcards...
              </span>
            )}
          </div>

          {scanError && (
            <div className="px-gutter-md py-gutter-sm rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm">
              {scanError}
            </div>
          )}
        </section>
      )}

      {/* Search & Subject Filter (only when notes exist) */}
      {notes.length > 0 && (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-col sm:flex-row gap-gutter-sm">
            <div className="flex-1 min-h-[44px] px-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search your saved chapter notes..."
                className="flex-1 bg-transparent border-0 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none"
              />
            </div>
            {subjectsInNotes.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {['All', ...subjectsInNotes].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSubject(s)}
                    className={`min-h-[38px] px-3.5 rounded-full font-label text-label-sm shrink-0 cursor-pointer ${
                      selectedSubject === s
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Saved Chapters Selector Strip */}
          <div className="flex items-center gap-gutter-sm overflow-x-auto pb-1">
            {filteredNotes.map((n) => {
              const selected = activeNote?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleSelectNote(n.id)}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full font-label text-label-sm shrink-0 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-light-primary dark:bg-dark-primary-container text-light-on-primary shadow-sm'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {n.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Chapter Study Pack */}
      {activeNote && (
        <section
          ref={activeNoteRef}
          className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md"
        >
          {/* Chapter Header + PDF Download & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-sm">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm">
                  {activeNote.grade} • {activeNote.subject}
                </span>
                <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {totalWordCount} words • ~{estReadMins} min read
                </span>
              </div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {activeNote.title}
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {activeNote.chapterLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="btn-3d min-h-[40px] px-4 py-1.5 rounded-full bg-gradient-to-r from-light-primary to-light-tertiary text-light-on-primary inline-flex items-center gap-1.5 font-label text-label-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => toggleNoteHighlight(activeNote.id)}
                aria-label="Highlight chapter"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                  activeNote.highlighted
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">ink_highlighter</span>
              </button>
              <button
                type="button"
                onClick={() => toggleNoteBookmark(activeNote.id)}
                aria-label="Bookmark chapter"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                  activeNote.bookmarked
                    ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  style={activeNote.bookmarked ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  bookmark
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate('mail', {
                    mailSeed: {
                      subject: `CBSE Revision Notes: ${activeNote.title} (${activeNote.grade} ${activeNote.subject})`,
                      body: `${activeNote.title}\n${activeNote.chapterLabel}\n\n${
                        eli12 ? activeNote.eli12Summary : activeNote.academicSummary
                      }\n\nKey Formulas:\n${activeNote.formulas
                        .map((f) => `• ${f.name}: ${f.equation}`)
                        .join('\n')}`,
                    },
                  })
                }
                aria-label="Email notes via Gmail"
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-secondary dark:text-dark-secondary flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">mail</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteNote(activeNote.id)}
                aria-label="Delete note"
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </div>
          </div>

          {/* 4 Main Tabs: 2-3 Pg Notes | All Formulas | Visual Mind Map | 10+ Flashcards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high">
            {tabLabels.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`min-h-[38px] px-2 py-1.5 rounded-lg font-label text-label-sm cursor-pointer transition-colors ${
                  activeTab === idx
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* TAB 0: 2–3 Page Chapterwise Summary Notes */}
          {activeTab === 0 && (
            <div className="flex flex-col gap-gutter-md">
              {/* Reading Mode + Page Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high">
                  <button
                    type="button"
                    onClick={() => setEli12(true)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                      eli12
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Explain like I&apos;m 12
                  </button>
                  <button
                    type="button"
                    onClick={() => setEli12(false)}
                    className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                      !eli12
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Board Academic
                  </button>
                </div>

                {activePages.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {activePages.map((_, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => setActivePage(pIdx)}
                        className={`px-3 py-1 rounded-full font-mono text-label-sm cursor-pointer ${
                          activePage === pIdx
                            ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-semibold'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        Page {pIdx + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setActivePage(-1)}
                      className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                        activePage === -1
                          ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-semibold'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      All {activePages.length} Pages
                    </button>
                  </div>
                )}
              </div>

              {/* Rendered Page Content */}
              <div
                className={`flex flex-col gap-gutter-md p-gutter-lg rounded-xl border ${
                  activeNote.highlighted
                    ? 'bg-warning-container/20 border-warning-container'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant/40 dark:border-dark-outline-variant/50'
                }`}
              >
                {(activePage === -1 ? activePages : [activePages[activePage] ?? activePages[0]]).map(
                  (pg, idx) => (
                    <article
                      key={`${pg.title}-${idx}`}
                      className="flex flex-col gap-gutter-sm pb-gutter-md last:pb-0 border-b last:border-b-0 border-light-outline-variant/40 dark:border-dark-outline-variant/50"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-headline text-headline-sm text-light-primary dark:text-dark-primary">
                          {pg.title}
                        </h3>
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {activePage === -1 ? `Page ${idx + 1}/${activePages.length}` : `Page ${activePage + 1}/${activePages.length}`}
                        </span>
                      </div>
                      <FormattedText
                        text={eli12 ? pg.eli12 : pg.academic}
                        className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                      />
                    </article>
                  )
                )}
              </div>

              {/* Instant Mind Map Preview Strip inside Notes tab */}
              {activeMindMapImg && (
                <div className="flex flex-col gap-2 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                      Chapter Mind Map Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab(2)}
                      className="text-label-sm font-label text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                    >
                      Open Full Mind Map Studio →
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZoomMindMap(true)}
                    className="rounded-xl overflow-hidden border border-electric-purple/35 cursor-zoom-in text-left"
                  >
                    <img
                      src={activeMindMapImg}
                      alt={`Visual mind map preview for ${activeNote.title}`}
                      className="w-full h-auto object-contain"
                    />
                  </button>
                </div>
              )}

              {/* Prev / Next Page Footer */}
              {activePage !== -1 && activePages.length > 1 && (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={activePage <= 0}
                    onClick={() => setActivePage((p) => Math.max(0, p - 1))}
                    className="min-h-[38px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm disabled:opacity-40 cursor-pointer"
                  >
                    ← Previous Page
                  </button>
                  <button
                    type="button"
                    disabled={activePage >= activePages.length - 1}
                    onClick={() => setActivePage((p) => Math.min(activePages.length - 1, p + 1))}
                    className="min-h-[38px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-40 cursor-pointer"
                  >
                    Next Page →
                  </button>
                </div>
              )}

              {/* Google Search Grounding Sources */}
              {activeNote.sources && activeNote.sources.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px]">public</span>
                    Verified Reference Sources
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeNote.sources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 text-light-tertiary dark:text-dark-tertiary font-label text-label-sm hover:underline max-w-[260px] truncate"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: ALL Important Formulas Sheet */}
          {activeTab === 1 && (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    Complete Chapter Formula &amp; Laws Sheet
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {activeNote.formulas.length} essential formulas, laws, equations &amp; sign rules for {activeNote.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="min-h-[36px] px-3.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm shrink-0 cursor-pointer"
                >
                  Save in PDF
                </button>
              </div>

              {activeNote.formulas.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No formulas listed for this chapter.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {activeNote.formulas.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/60 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                          {idx + 1}. {f.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyFormula(idx, `${f.name}: ${f.equation}`)}
                          className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary shrink-0 cursor-pointer"
                          aria-label={`Copy ${f.name}`}
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {copiedFormulaIdx === idx ? 'check' : 'content_copy'}
                          </span>
                        </button>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface break-words">
                        {f.equation}
                      </div>
                      {f.notes && (
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {f.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Proper Visual Mind Map Image + Structured Branches */}
          {activeTab === 2 && (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    Visual Chapter Mind Map
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Instant HD 16:9 chapter infographic diagram (automatically embedded in your PDF export)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex p-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/60">
                    <button
                      type="button"
                      onClick={() => setMindMapTheme('whiteboard')}
                      className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer transition-colors ${
                        mindMapTheme === 'whiteboard'
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      Whiteboard
                    </button>
                    <button
                      type="button"
                      onClick={() => setMindMapTheme('neon')}
                      className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer transition-colors ${
                        mindMapTheme === 'neon'
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      Dark Neon
                    </button>
                  </div>
                  {activeMindMapImg && (
                    <button
                      type="button"
                      onClick={handleDownloadMindMapPng}
                      className="min-h-[36px] px-3.5 rounded-full bg-mint-container text-on-mint-container font-label text-label-sm inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">download</span>
                      <span>Download PNG</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Visual Mind Map Image Canvas */}
              {activeMindMapImg && (
                <div
                  className={`relative group rounded-xl overflow-hidden border border-light-outline-variant/60 dark:border-dark-outline-variant/80 ${
                    mindMapTheme === 'neon' ? 'bg-[#0F0D1A]' : 'bg-[#FAF8FF]'
                  }`}
                >
                  <img
                    src={activeMindMapImg}
                    alt={`Mind map diagram for ${activeNote.title}`}
                    onClick={() => setZoomMindMap(true)}
                    className="w-full h-auto object-contain cursor-zoom-in"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomMindMap(true)}
                    className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/75 text-white font-label text-label-sm inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">zoom_in</span>
                    <span>Full Screen</span>
                  </button>
                </div>
              )}

              {/* Structured Branch Outline */}
              {activeNote.mindMapBranches.length > 0 && (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Key Branches Covered:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                    {activeNote.mindMapBranches.map((branch, idx) => (
                      <div
                        key={`${branch}-${idx}`}
                        className="p-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border-l-4 border-electric-purple font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"
                      >
                        {branch}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 10+ Active-Recall Flashcards Deck */}
          {activeTab === 3 && (
            <div className="flex flex-col gap-gutter-md">
              {/* Mastery Header & Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    Active-Recall Deck ({activeFlashcards.length} Cards)
                  </span>
                  <span className="font-mono text-label-sm text-on-mint-container dark:text-mint tabular-nums">
                    {activeMastered.length} / {activeFlashcards.length} mastered
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={shuffleFlashcards}
                    className="min-h-[36px] px-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">shuffle</span>
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAllCards((v) => !v)}
                    className="min-h-[36px] px-3 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer"
                  >
                    {showAllCards ? 'Card Mode' : `View All (${activeFlashcards.length})`}
                  </button>
                </div>
              </div>

              {/* Mastery Progress Bar */}
              <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                <div
                  style={{
                    width: `${
                      activeFlashcards.length > 0
                        ? Math.round((activeMastered.length / activeFlashcards.length) * 100)
                        : 0
                    }%`,
                  }}
                  className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                />
              </div>

              {showAllCards ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {activeFlashcards.map((fc, idx) => (
                    <div
                      key={`${fc.question}-${idx}`}
                      className="p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 flex flex-col gap-1.5"
                    >
                      <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                        Card {idx + 1}
                      </span>
                      <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        Q: {fc.question}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant pt-1 border-t border-light-outline-variant/30">
                        A: {fc.answer}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                currentCard && (
                  <>
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className={`min-h-[210px] w-full p-gutter-xl rounded-2xl border-2 text-center flex flex-col items-center justify-center gap-gutter-sm cursor-pointer transition-all ${
                        flipped
                          ? 'bg-mint-container/25 dark:bg-dark-surface-container-high border-mint'
                          : 'bg-gradient-to-br from-light-surface-variant/60 dark:from-dark-surface-container-high to-light-surface-container-low dark:to-dark-surface-container border-electric-purple/60'
                      }`}
                    >
                      <span className="px-3 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container font-mono text-label-sm text-light-primary dark:text-dark-primary">
                        Card {cardIdx + 1} of {activeFlashcards.length} • {flipped ? 'ANSWER' : 'QUESTION'}
                      </span>
                      <p className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface max-w-xl">
                        {flipped ? currentCard.answer : currentCard.question}
                      </p>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {flipped ? 'Tap card to flip back' : 'Tap card to reveal answer'}
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFlipped(false);
                          setCardIdx((i) => (i - 1 + activeFlashcards.length) % activeFlashcards.length);
                        }}
                        className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm cursor-pointer"
                      >
                        ← Prev
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => markCardMastered(false)}
                          className="min-h-[40px] px-4 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm cursor-pointer"
                        >
                          Review Again
                        </button>
                        <button
                          type="button"
                          onClick={() => markCardMastered(true)}
                          className="min-h-[40px] px-4 rounded-full bg-mint-container text-on-mint-container font-label text-label-sm cursor-pointer"
                        >
                          Got It ✓
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setFlipped(false);
                          setCardIdx((i) => (i + 1) % activeFlashcards.length);
                        }}
                        className="min-h-[40px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm cursor-pointer"
                      >
                        Next →
                      </button>
                    </div>
                  </>
                )
              )}
            </div>
          )}
        </section>
      )}

      {/* Fullscreen Zoom Modal for Visual Mind Map */}
      {zoomMindMap && activeMindMapImg && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomMindMap(false)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative max-w-5xl w-full rounded-2xl overflow-hidden shadow-md ${
              mindMapTheme === 'neon' ? 'bg-[#0F0D1A]' : 'bg-white'
            }`}
          >
            <img
              src={activeMindMapImg}
              alt={`Full screen mind map for ${activeNote?.title}`}
              className="w-full h-auto max-h-[85vh] object-contain"
            />
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadMindMapPng}
                className="px-3.5 py-1.5 rounded-full bg-electric-purple text-white font-label text-label-sm cursor-pointer"
              >
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => setZoomMindMap(false)}
                className="w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close fullscreen mind map"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
