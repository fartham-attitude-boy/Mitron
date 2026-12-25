import { useRef, useState } from 'react';
import { useMitron } from '../context/MitronContext';
import { postJson } from '../utils/api';
import { CompressedImagePayload, compressImageFile } from '../utils/imageUtils';

interface AiProjectIdea {
  title: string;
  summary: string;
  milestones: string[];
}

export function HomeworkScreen() {
  const {
    profile,
    homeworkList,
    milestones,
    navigate,
    toggleMilestone,
    addMilestone,
    deleteMilestone,
    addHomework,
    deleteHomework,
    saveProjectInfo,
  } = useMitron();

  const [activeIdx, setActiveIdx] = useState(0);
  const [hintStep, setHintStep] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newSubject, setNewSubject] = useState('Maths');
  const [hwPhoto, setHwPhoto] = useState<CompressedImagePayload | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [generatingHints, setGeneratingHints] = useState(false);
  const [hintError, setHintError] = useState('');

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Project planner real editable state
  const [editingProject, setEditingProject] = useState(false);
  const [projTitleInput, setProjTitleInput] = useState(profile.projectTitle);
  const [projDateInput, setProjDateInput] = useState(profile.projectDueDate);
  const [newMilestoneText, setNewMilestoneText] = useState('');

  // AI Project Idea Generator
  const [ideaTopic, setIdeaTopic] = useState('');
  const [ideas, setIdeas] = useState<AiProjectIdea[]>([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [ideasError, setIdeasError] = useState('');

  const hi = profile.language === 'hi';
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';

  const currentHw = homeworkList[activeIdx] ?? homeworkList[0] ?? null;
  const hints = currentHw?.hints ?? [];

  const doneMilestones = milestones.filter((m) => m.done).length;
  const projPct = milestones.length > 0 ? Math.round((doneMilestones / milestones.length) * 100) : 0;

  const nextHint = () => {
    if (hints.length === 0) return;
    setHintStep((prev) => (prev % hints.length) + 1);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same photo again triggers onChange
    e.target.value = '';
    if (!file) return;

    setProcessingPhoto(true);
    setHintError('');
    try {
      const compressed = await compressImageFile(file);
      setHwPhoto(compressed);
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Could not load that photo. Please try again.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const clearHwPhoto = () => {
    setHwPhoto(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleAddHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() && !hwPhoto) return;
    setGeneratingHints(true);
    setHintError('');
    try {
      const data = await postJson<{
        question?: string;
        subjectTag?: string;
        hints?: string[];
      }>('/api/homework/hint', {
        question: newQuestion.trim(),
        subject: newSubject,
        grade: gradeNum,
        imageBase64: hwPhoto?.base64,
        imageMimeType: hwPhoto?.mimeType,
      });

      const resolvedQuestion =
        (typeof data.question === 'string' && data.question.trim()) ||
        newQuestion.trim() ||
        'Homework question from photo';

      addHomework({
        id: `hw-${Date.now()}`,
        dueLabel: 'Active',
        subjectTag: data.subjectTag || `${newSubject} • Class ${gradeNum}`,
        question: resolvedQuestion,
        hints:
          Array.isArray(data.hints) && data.hints.length > 0
            ? data.hints
            : ['Break the question into knowns and unknowns first.'],
      });
      setActiveIdx(0);
      setHintStep(1);
      setNewQuestion('');
      clearHwPhoto();
      setShowAddForm(false);
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Failed to generate guided hints');
    } finally {
      setGeneratingHints(false);
    }
  };

  const handleDeleteCurrentHw = () => {
    if (!currentHw) return;
    deleteHomework(currentHw.id);
    setActiveIdx(0);
    setHintStep(1);
  };

  const openProjectEdit = () => {
    setProjTitleInput(profile.projectTitle);
    setProjDateInput(profile.projectDueDate);
    setEditingProject(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    saveProjectInfo(projTitleInput.trim(), projDateInput.trim());
    setEditingProject(false);
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneText.trim()) return;
    addMilestone(newMilestoneText.trim());
    setNewMilestoneText('');
  };

  const fetchProjectIdeas = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoadingIdeas(true);
    setIdeasError('');
    try {
      const data = await postJson<{ ideas?: AiProjectIdea[] }>('/api/projects/ideas', {
        grade: gradeNum,
        subjects: profile.subjects,
        interest: ideaTopic.trim(),
      });
      if (Array.isArray(data.ideas)) {
        setIdeas(data.ideas);
      }
    } catch (err) {
      setIdeasError(err instanceof Error ? err.message : 'Failed to generate ideas');
    } finally {
      setLoadingIdeas(false);
    }
  };

  const adoptProjectIdea = (idea: AiProjectIdea) => {
    saveProjectInfo(idea.title, profile.projectDueDate);
    if (Array.isArray(idea.milestones)) {
      idea.milestones.slice(0, 4).forEach((step) => {
        if (step.trim()) addMilestone(step.trim());
      });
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
          <h1 className="font-headline text-headline-md sm:text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface truncate">
            {hi ? 'होमवर्क और प्रोजेक्ट्स' : 'Homework & Projects'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[40px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center gap-1 active:scale-95 transition-transform duration-tap-squish cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showAddForm ? 'close' : 'add'}
          </span>
          <span className="font-label text-label-md">{showAddForm ? 'Close' : 'Add HW'}</span>
        </button>
      </header>

      {/* Add New Homework Form with Camera Photo Capture & AI Guided Hints */}
      {(showAddForm || homeworkList.length === 0) && (
        <form
          onSubmit={handleAddHomework}
          className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-electric-purple/50 p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Add Homework Question (3 Guided Hints)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Snap a clear photo of your notebook/textbook or type the question below.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {['Maths', 'Science', 'Social Science', 'English', 'AI / IT'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setNewSubject(s)}
                className={`px-3 py-1 rounded-full font-label text-label-sm cursor-pointer ${
                  newSubject === s
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Hidden Camera & Gallery File Inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handlePhotoSelected(e)}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePhotoSelected(e)}
          />

          {/* Photo Capture / Upload Bar */}
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={processingPhoto || generatingHints}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[42px] px-4 py-2 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                photo_camera
              </span>
              <span className="font-label text-label-md whitespace-nowrap">
                {processingPhoto ? 'Processing...' : hwPhoto ? 'Retake Photo' : 'Take Photo'}
              </span>
            </button>
            <button
              type="button"
              disabled={processingPhoto || generatingHints}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[42px] px-4 py-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                upload_file
              </span>
              <span className="font-label text-label-md whitespace-nowrap">Upload Image</span>
            </button>
          </div>

          {/* Photo Preview */}
          {hwPhoto && (
            <div className="relative rounded-xl overflow-hidden border border-electric-purple/40 bg-light-surface-container-low dark:bg-dark-surface-container-high p-2 flex items-center gap-gutter-md">
              <img
                src={hwPhoto.preview}
                alt="Captured homework question preview"
                className="w-20 h-20 rounded-lg object-cover shrink-0 border border-light-outline-variant/40"
              />
              <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Homework photo attached
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Mitron will read the question from your photo and build 3 step-by-step hints.
                </span>
              </div>
              <button
                type="button"
                onClick={clearHwPhoto}
                aria-label="Remove homework photo"
                className="w-8 h-8 rounded-full bg-light-error-container/80 dark:bg-dark-error-container/80 text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          )}

          <input
            type="text"
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder={
              hwPhoto
                ? 'Optional note (e.g. "Solve Q3 only" or leave blank)...'
                : 'Or type / paste your homework question here...'
            }
            className="w-full min-h-[44px] px-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
          />
          {hintError && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error">{hintError}</p>
          )}
          <button
            type="submit"
            disabled={generatingHints || processingPhoto || (!newQuestion.trim() && !hwPhoto)}
            className="min-h-[44px] px-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md self-start disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {hwPhoto ? 'document_scanner' : 'lightbulb'}
            </span>
            <span>
              {generatingHints
                ? hwPhoto
                  ? 'Reading Photo & Building Hints...'
                  : 'Building Step Hints...'
                : hwPhoto
                ? 'Scan Photo & Get Hints'
                : 'Generate Guided Hints'}
            </span>
          </button>
        </form>
      )}

      {homeworkList.length > 1 && (
        <div className="flex items-center gap-gutter-sm overflow-x-auto pb-1">
          {homeworkList.map((hw, i) => (
            <button
              key={hw.id}
              type="button"
              onClick={() => {
                setActiveIdx(i);
                setHintStep(1);
              }}
              className={`min-h-[36px] px-3 py-1 rounded-full font-label text-label-sm shrink-0 cursor-pointer ${
                activeIdx === i
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {hw.subjectTag}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col md:grid md:grid-cols-2 gap-gutter-lg">
        {/* Interactive Guided Help Card */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col justify-between gap-gutter-md">
          {currentHw ? (
            <>
              <div className="flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="px-3 py-1 rounded-full bg-warning-container text-on-warning-container">
                    <span className="font-label text-label-md">{currentHw.dueLabel}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                      {currentHw.subjectTag}
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteCurrentHw}
                      aria-label="Delete homework question"
                      className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </div>
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  {currentHw.question}
                </h2>

                {/* Step-by-step Hint Box */}
                <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/40 flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-xs text-light-primary dark:text-dark-primary">
                    <div className="flex items-center gap-gutter-xs">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        lightbulb
                      </span>
                      <span className="font-label text-label-md">
                        {hintStep === 1 ? 'Step 1 Hint (Not the answer!)' : `Step ${hintStep} of ${hints.length}`}
                      </span>
                    </div>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {hints[hintStep - 1] ?? hints[0]}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={nextHint}
                  className="btn-3d flex-1 min-h-[44px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary cursor-pointer"
                >
                  <span className="font-label text-label-lg whitespace-nowrap">Reveal Next Hint</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate('buddy', {
                      mode: 'doubt',
                      prompt: `Help me understand this step by step: ${currentHw.question}`,
                    })
                  }
                  className="min-h-[44px] px-4 py-2 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary inline-flex items-center justify-center cursor-pointer"
                >
                  <span className="font-label text-label-lg whitespace-nowrap">Ask Buddy</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center text-center gap-gutter-sm py-8">
              <span className="w-12 h-12 rounded-xl bg-warning-container text-on-warning-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">edit_note</span>
              </span>
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                No Homework Added Yet
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                Snap a photo or type any NCERT or worksheet problem above to unlock 3 progressive guided hints without spoiling the learning.
              </p>
            </div>
          )}
        </section>

        {/* Real Project Planner & Live Milestones */}
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
          {editingProject ? (
            <form onSubmit={handleSaveProject} className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Project Title &amp; Due Date
              </span>
              <input
                type="text"
                value={projTitleInput}
                onChange={(e) => setProjTitleInput(e.target.value)}
                placeholder="e.g. Science Fair: Rainwater Harvesting Model"
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="date"
                value={projDateInput}
                onChange={(e) => setProjDateInput(e.target.value)}
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="min-h-[36px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm cursor-pointer"
                >
                  Save Project
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProject(false)}
                  className="min-h-[36px] px-3 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col min-w-0">
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {profile.projectTitle || 'My School Project'}
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {profile.projectDueDate ? `Due ${profile.projectDueDate} • ` : ''}
                  {projPct}% complete ({doneMilestones}/{milestones.length})
                </span>
              </div>
              <button
                type="button"
                onClick={openProjectEdit}
                className="px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-label text-label-sm shrink-0 cursor-pointer"
              >
                {profile.projectTitle ? 'Edit' : 'Set Title'}
              </button>
            </div>
          )}

          <div className="w-full h-2.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
            <div
              style={{ width: `${projPct}%` }}
              className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
            />
          </div>

          {/* Add Milestone Form */}
          <form onSubmit={handleAddMilestone} className="flex items-center gap-2">
            <input
              type="text"
              value={newMilestoneText}
              onChange={(e) => setNewMilestoneText(e.target.value)}
              placeholder="Add project milestone..."
              className="flex-1 min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
            />
            <button
              type="submit"
              disabled={!newMilestoneText.trim()}
              className="min-h-[40px] px-3.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50 cursor-pointer"
            >
              Add
            </button>
          </form>

          {/* Checklist Milestones */}
          {milestones.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No milestones yet. Add steps above or adopt an AI project idea below.
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className="min-h-[44px] p-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between gap-gutter-sm"
                >
                  <label className="flex items-center gap-gutter-sm cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={m.done}
                      onChange={() => toggleMilestone(m.id)}
                      className="w-5 h-5 rounded text-electric-purple focus:ring-electric-purple cursor-pointer shrink-0"
                    />
                    <span
                      className={`font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate ${
                        m.done ? 'line-through opacity-75' : ''
                      }`}
                    >
                      {m.text}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => deleteMilestone(m.id)}
                    aria-label="Delete milestone"
                    className="w-7 h-7 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live AI CBSE Project Idea Generator */}
      <section className="card-3d rounded-xl bg-gradient-to-r from-dark-tertiary-container/25 dark:from-dark-tertiary-container/40 to-mint/20 border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              AI CBSE Project Idea Generator
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Generate fresh Class {gradeNum} project ideas with ready-to-use milestones
            </p>
          </div>
          <form onSubmit={fetchProjectIdeas} className="flex items-center gap-2">
            <input
              type="text"
              value={ideaTopic}
              onChange={(e) => setIdeaTopic(e.target.value)}
              placeholder="Optional topic (e.g. Solar, AI)..."
              className="min-h-[42px] px-3 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
            />
            <button
              type="submit"
              disabled={loadingIdeas}
              className="min-h-[42px] px-4 py-2 rounded-full bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary shrink-0 font-label text-label-md disabled:opacity-60 cursor-pointer"
            >
              {loadingIdeas ? 'Generating...' : 'Generate Ideas'}
            </button>
          </form>
        </div>

        {ideasError && (
          <p className="font-body text-body-sm text-light-error dark:text-dark-error">{ideasError}</p>
        )}

        {ideas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
            {ideas.map((idea, idx) => (
              <div
                key={`${idea.title}-${idx}`}
                className="p-gutter-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {idea.title}
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {idea.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => adoptProjectIdea(idea)}
                  className="min-h-[36px] px-3 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm self-start cursor-pointer"
                >
                  Use This Project
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
