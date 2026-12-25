import { useEffect, useRef, useState } from 'react';
import { FormattedText } from '../components/FormattedText';
import { BuddyMascotSmall } from '../components/MascotSvgs';
import { useMitron } from '../context/MitronContext';
import { BuddyMode, ChatMessage, GroundingSource } from '../types';
import { postJson } from '../utils/api';
import { useLiveToday } from '../utils/dateUtils';

const MODE_META: Record<
  BuddyMode,
  {
    label: string;
    subtitle: string;
    welcome: string;
    icon: string;
    accentClass: string;
    starters: string[];
  }
> = {
  doubt: {
    label: 'Doubt Solver',
    subtitle: 'Step-by-step NCERT tutor with live Google Search',
    welcome:
      'Ask any Maths, Science, SST, or English question—or snap a photo of a textbook problem. I break down every step and verify facts with Google Search.',
    icon: 'psychology_alt',
    accentClass: 'text-light-primary dark:text-dark-primary',
    starters: [
      'Explain Ohm’s Law with a solved CBSE numerical',
      'Difference between aerobic & anaerobic respiration',
      'How do I factorise 2x² - 7x + 3 step by step?',
    ],
  },
  counsellor: {
    label: 'Counsellor',
    subtitle: 'Calm exam-stress & wellbeing coach',
    welcome:
      'Feeling overwhelmed before a test, burnt out, or stuck in exam pressure? Share what is on your mind—we will break it into calm, manageable steps together.',
    icon: 'favorite',
    accentClass: 'text-light-secondary dark:text-dark-secondary',
    starters: [
      'I feel stressed about my upcoming exams',
      'Help me make a calm 20-minute study restart plan',
      'How do I stop blanking out during tests?',
    ],
  },
  bestie: {
    label: 'Bestie',
    subtitle: 'Accountability partner & rapid-fire quiz buddy',
    welcome:
      'Need a hype push to put your phone away, run a 15-minute focus sprint, or get quizzed fast before class? Tell me what chapter we are tackling!',
    icon: 'bolt',
    accentClass: 'text-light-tertiary dark:text-dark-tertiary',
    starters: [
      'Start a 15-minute study sprint with me',
      'Quiz me with 3 rapid-fire Science questions',
      'Help me beat procrastination right now',
    ],
  },
};

export function BuddyChatScreen() {
  const {
    profile,
    chatMessages,
    addChatMessage,
    clearChatMode,
    navigate,
    buddySeed,
    clearBuddySeed,
    awardXp,
  } = useMitron();

  const [mode, setMode] = useState<BuddyMode>('doubt');
  const [searchEnabled, setSearchEnabled] = useState<Record<BuddyMode, boolean>>({
    doubt: true,
    counsellor: false,
    bestie: false,
  });
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [optimisticMsg, setOptimisticMsg] = useState<ChatMessage | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [listening, setListening] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [pendingImage, setPendingImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';
  const { formattedToday } = useLiveToday();

  const persistedForMode = chatMessages.filter((m) => (m.mode ?? 'doubt') === mode);
  const messages: ChatMessage[] = [
    ...persistedForMode.map((m) => ({
      ...m,
      imagePreview: localPreviews[m.text] ?? m.imagePreview,
    })),
    ...(optimisticMsg &&
    optimisticMsg.mode === mode &&
    !persistedForMode.some((p) => p.role === 'user' && p.text === optimisticMsg.text)
      ? [optimisticMsg]
      : []),
  ];

  const meta = MODE_META[mode];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, mode]);

  const sendMessage = async (
    textToSend: string,
    targetMode: BuddyMode = mode,
    imagePayload = pendingImage
  ) => {
    const trimmed = textToSend.trim();
    if ((!trimmed && !imagePayload) || loading) return;

    const userText = trimmed || 'Can you explain this question from the photo?';
    if (imagePayload?.preview) {
      setLocalPreviews((prev) => ({ ...prev, [userText]: imagePayload.preview }));
    }

    const currentHistory = chatMessages.filter((m) => (m.mode ?? 'doubt') === targetMode);
    setOptimisticMsg({
      id: `opt-${Date.now()}`,
      mode: targetMode,
      role: 'user',
      text: userText,
      imagePreview: imagePayload?.preview,
    });
    addChatMessage({
      mode: targetMode,
      role: 'user',
      text: userText,
    });

    setInput('');
    setPendingImage(null);
    setErrorMsg('');
    setLoading(true);

    try {
      const data = await postJson<{
        reply: string;
        citation?: string;
        sources?: GroundingSource[];
      }>('/api/buddy/chat', {
        mode: targetMode,
        message: userText,
        history: currentHistory.map((m) => ({ role: m.role, text: m.text })),
        grade: gradeNum,
        subjects: profile.subjects,
        studentName: profile.name.split(' ')[0] || 'Student',
        useSearch: searchEnabled[targetMode],
        imageBase64: imagePayload?.base64,
        imageMimeType: imagePayload?.mimeType,
        todayDate: formattedToday,
        examName: profile.examName || undefined,
        examDate: profile.examDate || undefined,
      });

      const sources: GroundingSource[] | undefined = Array.isArray(data.sources)
        ? data.sources
        : undefined;

      addChatMessage({
        mode: targetMode,
        role: 'model',
        text: data.reply,
        citation: data.citation || `CBSE Class ${gradeNum} • Buddy AI`,
        sources,
      });
      awardXp(10);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Buddy AI');
    } finally {
      setOptimisticMsg(null);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (buddySeed?.prompt) {
      const targetMode = buddySeed.mode ?? 'doubt';
      setMode(targetMode);
      const seededPrompt = buddySeed.prompt;
      clearBuddySeed();
      void sendMessage(seededPrompt, targetMode, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buddySeed]);

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [metaStr, base64] = result.split(',');
      const mimeMatch = metaStr.match(/data:(.*?);base64/);
      if (base64) {
        setPendingImage({
          base64,
          mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
          preview: result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice input is not supported in this browser—type your question below!');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = profile.language === 'hi' ? 'hi-IN' : 'en-IN';
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const showHelpline = () => {
    addChatMessage({
      mode,
      role: 'model',
      text: 'Childline India (1098) and Tele-MANAS (14416) are free, confidential 24/7 helplines if you ever want to talk to a trusted adult or professional counsellor.',
      citation: '24/7 Trusted Support • Confidential',
    });
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await clearChatMode(mode);
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-md">
      {/* Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-dark-surface-container border-2 border-electric-purple flex items-center justify-center shrink-0">
            <BuddyMascotSmall className="w-8 h-8 sm:w-9 sm:h-9" />
          </div>
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-headline-sm sm:text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
              Buddy AI • {meta.label}
            </h1>
            <span className="font-body text-body-sm text-on-mint-container dark:text-mint truncate">
              {meta.subtitle}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs shrink-0">
          {persistedForMode.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              aria-label="Clear chat thread"
              className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                delete_sweep
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('chill')}
            className="min-h-[36px] px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary inline-flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              support_agent
            </span>
            <span className="font-label text-label-sm whitespace-nowrap">Chill</span>
          </button>
        </div>
      </header>

      {/* 3 Chatbot Mode Tabs */}
      <div
        role="tablist"
        aria-label="Buddy chatbot modes"
        className="grid grid-cols-3 gap-1 p-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"
      >
        {(['doubt', 'counsellor', 'bestie'] as BuddyMode[]).map((m) => {
          const selected = mode === m;
          const count = chatMessages.filter((msg) => (msg.mode ?? 'doubt') === m).length;
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setMode(m);
                setErrorMsg('');
              }}
              className={`min-h-[40px] px-2 py-2 rounded-full cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                selected
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="font-label text-label-md whitespace-nowrap">{MODE_META[m].label}</span>
              {count > 0 && (
                <span className="text-[11px] font-mono opacity-70">({Math.ceil(count / 2)})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Live Google Search Grounding + Trusted Adult Bar */}
      <div className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-sm">
        <button
          type="button"
          onClick={() =>
            setSearchEnabled((prev) => ({
              ...prev,
              [mode]: !prev[mode],
            }))
          }
          className="inline-flex items-center gap-2 cursor-pointer"
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              searchEnabled[mode]
                ? 'text-on-mint-container dark:text-mint'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
            aria-hidden="true"
          >
            travel_explore
          </span>
          <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
            Google Search Grounding: {searchEnabled[mode] ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={showHelpline}
          className="shrink-0 text-light-primary dark:text-dark-primary underline cursor-pointer"
        >
          <span className="font-label text-label-sm whitespace-nowrap">24/7 Helpline Info</span>
        </button>
      </div>

      {/* Interactive Chat Thread */}
      <main className="flex-1 flex flex-col gap-gutter-md py-gutter-xs">
        {/* Clean Mode Welcome Card when no messages yet */}
        {messages.length === 0 && (
          <section className="card-3d rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className={`material-symbols-outlined text-[24px] ${meta.accentClass}`} aria-hidden="true">
                {meta.icon}
              </span>
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Start chatting with Buddy ({meta.label})
              </h2>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {meta.welcome}
            </p>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Try asking:
              </span>
              <div className="flex flex-wrap gap-gutter-xs">
                {meta.starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendMessage(prompt)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary text-left cursor-pointer hover:border-electric-purple disabled:opacity-50"
                  >
                    <span className="font-label text-label-sm">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {messages.map((msg) =>
          msg.role === 'user' ? (
            <div
              key={msg.id}
              className="card-3d self-end max-w-[84%] rounded-xl rounded-br-sm bg-light-primary dark:bg-dark-primary-container text-light-on-primary px-gutter-lg py-gutter-md flex flex-col gap-2"
            >
              {msg.imagePreview && (
                <img
                  src={msg.imagePreview}
                  alt="Uploaded question"
                  className="rounded-lg max-h-40 object-contain bg-black/20"
                />
              )}
              <p className="font-body text-body-md text-pretty whitespace-pre-wrap">{msg.text}</p>
            </div>
          ) : (
            <div
              key={msg.id}
              className="card-3d self-start max-w-[90%] rounded-2xl rounded-bl-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm"
            >
              <FormattedText
                text={msg.text}
                className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              />

              {/* Verified Google Search Grounding Sources */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      public
                    </span>
                    Verified Sources
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {msg.sources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/60 text-light-tertiary dark:text-dark-tertiary font-label text-label-sm hover:underline max-w-[240px] truncate"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {msg.citation && (
                <div className="flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="w-2 h-2 rounded-full bg-electric-purple shrink-0" />
                  <span className="font-label text-label-sm">{msg.citation}</span>
                </div>
              )}
            </div>
          )
        )}

        {loading && (
          <div className="card-3d self-start max-w-[75%] rounded-xl rounded-bl-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 px-gutter-lg py-gutter-md flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-electric-purple animate-ping" />
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {searchEnabled[mode]
                ? `Buddy (${meta.label}) is searching & thinking...`
                : `Buddy (${meta.label}) is typing...`}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="px-gutter-md py-gutter-sm rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm">
            {errorMsg}
          </div>
        )}

        {/* Contextual Follow-up Chips when thread has messages */}
        {messages.length > 0 && (
          <div className="flex flex-wrap gap-gutter-xs pt-1">
            {(mode === 'doubt'
              ? ['Give me 1 practice MCQ on this', 'Explain it even simpler']
              : mode === 'counsellor'
              ? ['Give me a 5-min reset', 'Help me prioritize 1 task']
              : ['Quiz me next!', 'Start a 10-min challenge']
            ).map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(chip)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary active:scale-95 transition-transform duration-tap-squish cursor-pointer disabled:opacity-50"
              >
                <span className="font-label text-label-sm whitespace-nowrap">{chip}</span>
              </button>
            ))}
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {pendingImage && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-electric-purple/40">
          <div className="flex items-center gap-2">
            <img src={pendingImage.preview} alt="Preview" className="w-10 h-10 rounded object-cover" />
            <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              Question photo attached
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPendingImage(null)}
            className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Chat Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 rounded-full p-1.5 flex items-center gap-gutter-xs shadow-lg"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoPick}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Snap photo of question"
          className="w-10 h-10 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            photo_camera
          </span>
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Message Buddy (${meta.label})...`}
          className="flex-1 bg-transparent border-0 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0 px-2"
        />
        <button
          type="button"
          onClick={handleVoiceInput}
          aria-label="Voice input"
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
            listening
              ? 'bg-hot-pink text-white'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            mic
          </span>
        </button>
        <button
          type="submit"
          disabled={loading}
          aria-label="Send message"
          className="w-10 h-10 rounded-full bg-light-primary dark:bg-dark-primary-container text-light-on-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            send
          </span>
        </button>
      </form>

      {/* Confirm Clear Thread Modal */}
      {confirmClear && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-page-margin"
        >
          <div className="card-3d w-full max-w-sm rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-xl flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Clear {meta.label} chat?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              This removes your saved messages in {meta.label} mode from Firebase. Other Buddy modes will not be affected.
            </p>
            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high font-label text-label-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleConfirmClear()}
                className="min-h-[40px] px-4 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md cursor-pointer"
              >
                {clearing ? 'Clearing...' : 'Clear Chat'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
