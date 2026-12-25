import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useMitron } from '../context/MitronContext';
import {
  createGmailDraft,
  extractSenderEmail,
  getGmailMessageDetail,
  GmailAuthError,
  GmailMessageDetail,
  GmailMessageSummary,
  listGmailMessages,
  markGmailRead,
  sendGmailMessage,
  trashGmailMessage,
} from '../services/gmailService';

type MailTab = 'inbox' | 'compose';

interface ConfirmAction {
  type: 'send' | 'draft' | 'trash' | 'markRead';
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  preview?: { to?: string; subject: string; bodySnippet?: string };
  messageId?: string;
}

const FILTER_CHIPS: { label: string; query: string }[] = [
  { label: 'Inbox', query: 'in:inbox' },
  { label: 'Unread', query: 'is:unread' },
  { label: 'Starred', query: 'is:starred' },
  { label: 'Sent', query: 'in:sent' },
  { label: 'CBSE / Exams', query: 'CBSE OR exam OR homework OR syllabus' },
  { label: 'School', query: 'school OR teacher OR assignment OR project' },
];

function isValidEmailAddress(email: string): boolean {
  const parts = email
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
}

export function StudyMailScreen() {
  const {
    profile,
    tasks,
    user,
    gmailConnected,
    authLoading,
    authError,
    connectGmailAccount,
    navigate,
    addTask,
    mailSeed,
    clearMailSeed,
  } = useMitron();

  const [tab, setTab] = useState<MailTab>('inbox');
  const [activeFilter, setActiveFilter] = useState<string>('in:inbox');
  const [searchText, setSearchText] = useState('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<GmailMessageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [replyMeta, setReplyMeta] = useState<{ threadId: string; inReplyTo?: string } | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmAction | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
    needsReconnect?: boolean;
  } | null>(null);

  const fetchSeqRef = useRef(0);
  const preserveStatusRef = useRef(false);

  const hi = profile.language === 'hi';
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';

  // Apply mail compose seed if navigated from Smart Notes or Profile
  useEffect(() => {
    if (mailSeed) {
      setTab('compose');
      setReplyMeta(null);
      if (mailSeed.to !== undefined) setToEmail(mailSeed.to);
      if (mailSeed.subject !== undefined) setSubject(mailSeed.subject);
      if (mailSeed.body !== undefined) setBody(mailSeed.body);
      clearMailSeed();
    }
  }, [mailSeed, clearMailSeed]);

  const fetchMessages = useCallback(
    async (queryStr: string, opts?: { keepStatus?: boolean }) => {
      if (!gmailConnected) return;
      const reqId = ++fetchSeqRef.current;
      setListLoading(true);
      if (!opts?.keepStatus) {
        setStatusMessage(null);
      }
      try {
        const items = await listGmailMessages(queryStr, 15);
        if (fetchSeqRef.current !== reqId) return;
        setMessages(items);
      } catch (err) {
        if (fetchSeqRef.current !== reqId) return;
        if (err instanceof GmailAuthError) {
          setStatusMessage({ kind: 'error', text: err.message, needsReconnect: true });
        } else {
          setStatusMessage({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Unable to load Gmail messages.',
          });
        }
      } finally {
        if (fetchSeqRef.current === reqId) {
          setListLoading(false);
        }
      }
    },
    [gmailConnected]
  );

  useEffect(() => {
    if (gmailConnected && tab === 'inbox') {
      const keepStatus = preserveStatusRef.current;
      preserveStatusRef.current = false;
      void fetchMessages(activeFilter, { keepStatus });
    }
  }, [gmailConnected, tab, activeFilter, fetchMessages]);

  const openMessage = async (id: string) => {
    setDetailLoading(true);
    setStatusMessage(null);
    try {
      const detail = await getGmailMessageDetail(id);
      setSelectedDetail(detail);
    } catch (err) {
      if (err instanceof GmailAuthError) {
        setStatusMessage({ kind: 'error', text: err.message, needsReconnect: true });
      } else {
        setStatusMessage({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Could not open this email.',
        });
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedDetail(null);
    const q = searchText.trim() || activeFilter;
    void fetchMessages(q);
  };

  const startReply = (msg: GmailMessageDetail) => {
    const senderAddr = extractSenderEmail(msg.from);
    const replySubject = /^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`;
    setToEmail(senderAddr);
    setSubject(replySubject);
    setBody('');
    setReplyMeta({ threadId: msg.threadId, inReplyTo: msg.messageIdHeader });
    setSelectedDetail(null);
    setTab('compose');
  };

  const fillWeeklyDigest = () => {
    const doneTasks = tasks.filter((t) => t.done);
    const pendingTasks = tasks.filter((t) => !t.done);
    const digestBody = [
      `Hi,`,
      ``,
      `Here is ${profile.name}'s Weekly Mitron Study Digest (Class ${gradeNum} CBSE):`,
      `• Total XP Earned: ${profile.xp.toLocaleString()} XP`,
      `• Current Study Streak: ${profile.streakDays} days`,
      `• Subjects: ${profile.subjects.join(', ')}`,
      `• Completed Study Tasks (${doneTasks.length}/${tasks.length}): ${
        doneTasks.length > 0 ? doneTasks.map((t) => t.title).join('; ') : 'Getting started!'
      }`,
      pendingTasks.length > 0
        ? `• Up Next: ${pendingTasks.map((t) => t.title).join('; ')}`
        : `• All planned tasks completed!`,
      ``,
      `(Privacy note: This digest shares study progress only—never private AI chats.)`,
    ].join('\n');

    if (!toEmail.trim() && user?.email) {
      setToEmail(user.email);
    }
    setReplyMeta(null);
    setSubject(`Mitron Weekly Study Digest • ${profile.name} (Class ${gradeNum})`);
    setBody(digestBody);
    setTab('compose');
  };

  const requestSendConfirm = () => {
    const cleanTo = toEmail.trim();
    if (!cleanTo || !subject.trim() || !body.trim()) {
      setStatusMessage({ kind: 'error', text: 'Please fill in To, Subject, and Message before sending.' });
      return;
    }
    if (!isValidEmailAddress(cleanTo)) {
      setStatusMessage({ kind: 'error', text: 'Please enter a valid recipient email address.' });
      return;
    }
    setPendingConfirm({
      type: 'send',
      title: 'Confirm Send Email',
      description: 'This will send a real email from your connected Gmail account.',
      confirmLabel: 'Send Email',
      preview: {
        to: cleanTo,
        subject: subject.trim(),
        bodySnippet: body.trim().slice(0, 220),
      },
    });
  };

  const requestDraftConfirm = () => {
    if (!subject.trim() && !body.trim()) {
      setStatusMessage({ kind: 'error', text: 'Write a subject or message before saving a draft.' });
      return;
    }
    setPendingConfirm({
      type: 'draft',
      title: 'Confirm Save Draft',
      description: 'This will save a draft email in your Gmail Drafts folder.',
      confirmLabel: 'Save Draft',
      preview: {
        to: toEmail.trim() || '(No recipient yet)',
        subject: subject.trim() || '(No Subject)',
        bodySnippet: body.trim().slice(0, 220),
      },
    });
  };

  const requestMarkReadConfirm = (msg: GmailMessageDetail) => {
    setPendingConfirm({
      type: 'markRead',
      title: 'Mark Email as Read',
      description: 'Remove the Unread label from this message in Gmail?',
      confirmLabel: 'Mark as Read',
      messageId: msg.id,
      preview: { subject: msg.subject },
    });
  };

  const requestTrashConfirm = (msg: GmailMessageDetail) => {
    setPendingConfirm({
      type: 'trash',
      title: 'Move Email to Trash',
      description: 'Move this email to your Gmail Trash? You can still recover it from Gmail Trash for 30 days.',
      confirmLabel: 'Move to Trash',
      destructive: true,
      messageId: msg.id,
      preview: { subject: msg.subject },
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setActionBusy(true);
    setStatusMessage(null);

    try {
      if (action.type === 'send') {
        const sentTo = toEmail.trim();
        await sendGmailMessage({
          to: sentTo,
          subject: subject.trim(),
          body: body.trim(),
          threadId: replyMeta?.threadId,
          inReplyTo: replyMeta?.inReplyTo,
        });
        preserveStatusRef.current = true;
        setStatusMessage({ kind: 'success', text: `Email sent to ${sentTo}!` });
        setToEmail('');
        setSubject('');
        setBody('');
        setReplyMeta(null);
        setTab('inbox');
      } else if (action.type === 'draft') {
        await createGmailDraft({
          to: toEmail.trim(),
          subject: subject.trim(),
          body: body.trim(),
        });
        setStatusMessage({ kind: 'success', text: 'Draft saved to your Gmail Drafts!' });
      } else if (action.type === 'markRead' && action.messageId) {
        await markGmailRead(action.messageId);
        setMessages((prev) =>
          prev.map((m) => (m.id === action.messageId ? { ...m, unread: false } : m))
        );
        setSelectedDetail((prev) => (prev && prev.id === action.messageId ? { ...prev, unread: false } : prev));
        setStatusMessage({ kind: 'success', text: 'Marked as read in Gmail.' });
      } else if (action.type === 'trash' && action.messageId) {
        await trashGmailMessage(action.messageId);
        setMessages((prev) => prev.filter((m) => m.id !== action.messageId));
        setSelectedDetail(null);
        setStatusMessage({ kind: 'success', text: 'Moved email to Gmail Trash.' });
      }
      setPendingConfirm(null);
    } catch (err) {
      setPendingConfirm(null);
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gmail action failed.',
        needsReconnect: err instanceof GmailAuthError,
      });
    } finally {
      setActionBusy(false);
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
              {hi ? 'स्टडी मेल (Gmail)' : 'Study Mail'}
            </h1>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[180px] sm:max-w-none">
              {user?.email || 'Connected via Google'}
            </span>
          </div>
        </div>
        {gmailConnected && (
          <button
            type="button"
            onClick={() => {
              setSelectedDetail(null);
              setReplyMeta(null);
              setTab((t) => (t === 'inbox' ? 'compose' : 'inbox'));
            }}
            className="min-h-[40px] px-4 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {tab === 'inbox' ? 'edit' : 'inbox'}
            </span>
            <span className="font-label text-label-md whitespace-nowrap">
              {tab === 'inbox' ? 'Compose' : 'Inbox'}
            </span>
          </button>
        )}
      </header>

      {/* Status Banner */}
      {statusMessage && (
        <div
          role="status"
          className={`px-gutter-md py-gutter-sm rounded-lg flex flex-wrap items-center justify-between gap-2 font-body text-body-sm ${
            statusMessage.kind === 'success'
              ? 'bg-mint-container text-on-mint-container'
              : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
          }`}
        >
          <span className="flex-1 min-w-[180px]">{statusMessage.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {statusMessage.needsReconnect && gmailConnected && (
              <button
                type="button"
                onClick={() => void connectGmailAccount()}
                className="min-h-[32px] px-3 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm cursor-pointer"
              >
                Reconnect
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer opacity-80 hover:opacity-100"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>
      )}

      {/* Reconnect Gmail Gate when in-memory token isn't active */}
      {!gmailConnected ? (
        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <span className="w-14 h-14 rounded-2xl bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              mail
            </span>
          </span>
          <div className="flex flex-col gap-gutter-xs max-w-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Connect Your Gmail Session
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              For your privacy, Gmail access stays in memory only. Tap below to unlock your inbox, save teacher emails as study tasks, and send weekly study digests.
            </p>
          </div>
          <GoogleSignInButton
            onClick={() => void connectGmailAccount()}
            loading={authLoading}
            label="Connect Gmail with Google"
          />
          {authError && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error max-w-md">
              {authError}
            </p>
          )}
        </section>
      ) : (
        <>
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Study Mail tabs"
            className="grid grid-cols-2 gap-1 p-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"
          >
            {(
              [
                ['inbox', 'Inbox'],
                ['compose', 'Compose & Digest'],
              ] as [MailTab, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => {
                  setTab(t);
                  if (t === 'compose') setSelectedDetail(null);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-full cursor-pointer transition-colors ${
                  tab === t
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="font-label text-label-md whitespace-nowrap">{label}</span>
              </button>
            ))}
          </div>

          {tab === 'inbox' && (
            <div className="flex flex-col gap-gutter-md">
              {/* Search & Refresh */}
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-gutter-sm">
                <div className="relative flex-1">
                  <span
                    className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-4 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search Gmail (e.g. CBSE, homework, notes)..."
                    className="w-full min-h-[44px] pl-11 pr-4 py-2 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-electric-purple"
                  />
                </div>
                <button
                  type="submit"
                  disabled={listLoading}
                  className="min-h-[44px] px-4 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-md cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Search
                </button>
                <button
                  type="button"
                  disabled={listLoading}
                  onClick={() => void fetchMessages(searchText.trim() || activeFilter)}
                  aria-label="Refresh inbox"
                  className="w-11 h-11 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    refresh
                  </span>
                </button>
              </form>

              {/* Filter Chips */}
              <div className="flex items-center gap-gutter-sm overflow-x-auto pb-1">
                {FILTER_CHIPS.map((chip) => {
                  const selected = activeFilter === chip.query && !searchText.trim();
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setSearchText('');
                        setSelectedDetail(null);
                        setActiveFilter(chip.query);
                      }}
                      className={`min-h-[36px] px-4 py-1.5 rounded-full shrink-0 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      <span className="font-label text-label-md whitespace-nowrap">{chip.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Message Reader View */}
              {selectedDetail ? (
                <article className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDetail(null)}
                      className="min-h-[36px] px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        arrow_back
                      </span>
                      <span className="font-label text-label-md">Back to list</span>
                    </button>
                    <div className="flex items-center gap-gutter-xs">
                      {selectedDetail.unread && (
                        <button
                          type="button"
                          onClick={() => requestMarkReadConfirm(selectedDetail)}
                          className="min-h-[36px] px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer"
                        >
                          Mark Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestTrashConfirm(selectedDetail)}
                        aria-label="Move to Trash"
                        className="w-9 h-9 rounded-full bg-light-error-container/70 dark:bg-dark-error-container/70 text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/60 pb-gutter-sm">
                    <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                      {selectedDetail.subject}
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-words">
                      From: {selectedDetail.from}
                    </span>
                    {selectedDetail.date && (
                      <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {selectedDetail.date}
                      </span>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high">
                    <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words">
                      {selectedDetail.bodyText || selectedDetail.snippet || '(No readable text body)'}
                    </p>
                  </div>

                  {/* Study Workflow Actions */}
                  <div className="flex flex-wrap gap-gutter-sm pt-1">
                    {extractSenderEmail(selectedDetail.from) && (
                      <button
                        type="button"
                        onClick={() => startReply(selectedDetail)}
                        className="min-h-[40px] px-4 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          reply
                        </span>
                        <span className="font-label text-label-md">Reply</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        addTask(`Email: ${selectedDetail.subject}`, 25);
                        setStatusMessage({
                          kind: 'success',
                          text: 'Saved to Today’s Study Plan (+25 XP when completed)!',
                        });
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        add_task
                      </span>
                      <span className="font-label text-label-md">Add to Study Plan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('buddy', {
                          mode: 'doubt',
                          prompt: `Summarize the key study action items from this email titled "${selectedDetail.subject}": ${selectedDetail.bodyText.slice(0, 600)}`,
                        })
                      }
                      className="min-h-[40px] px-4 py-2 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        auto_awesome
                      </span>
                      <span className="font-label text-label-md">Ask Buddy</span>
                    </button>
                  </div>
                </article>
              ) : (
                /* Message List */
                <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-md flex flex-col gap-gutter-sm">
                  {listLoading || detailLoading ? (
                    <div className="py-10 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {detailLoading ? 'Opening message...' : 'Loading your Gmail inbox...'}
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-10 text-center flex flex-col items-center gap-2">
                      <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        inbox
                      </span>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        No emails matched this filter.
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => void openMessage(msg.id)}
                        className="w-full p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high hover:ring-1 hover:ring-electric-purple/50 text-left flex flex-col gap-1 transition-all cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {msg.unread && (
                              <span className="w-2.5 h-2.5 rounded-full bg-electric-purple shrink-0" aria-label="Unread" />
                            )}
                            <span
                              className={`truncate ${
                                msg.unread
                                  ? 'font-label text-label-lg text-light-on-surface dark:text-dark-on-surface'
                                  : 'font-body text-body-md text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              {msg.subject}
                            </span>
                          </div>
                          <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                            chevron_right
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-light-primary dark:text-dark-primary truncate">
                          {msg.from}
                        </span>
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
                          {msg.snippet}
                        </p>
                      </button>
                    ))
                  )}
                </section>
              )}
            </div>
          )}

          {tab === 'compose' && (
            <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                  {replyMeta ? 'Reply to Email' : 'New Email'}
                </h2>
                <button
                  type="button"
                  onClick={fillWeeklyDigest}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-mint-container text-on-mint-container inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    summarize
                  </span>
                  <span className="font-label text-label-sm whitespace-nowrap">Fill Weekly Study Digest</span>
                </button>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      To
                    </span>
                    {user?.email && (
                      <button
                        type="button"
                        onClick={() => setToEmail(user.email!)}
                        className="font-label text-label-sm text-light-primary dark:text-dark-primary cursor-pointer hover:underline"
                      >
                        Send to myself
                      </button>
                    )}
                  </div>
                  <input
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="parent@example.com or teacher@school.edu"
                    className="min-h-[44px] px-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Subject
                  </span>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Study update or NCERT chapter notes"
                    className="min-h-[44px] px-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Message
                  </span>
                  <textarea
                    rows={7}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write your message here..."
                    className="p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple resize-y"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                <button
                  type="button"
                  onClick={requestSendConfirm}
                  className="btn-3d min-h-[44px] px-5 py-2 rounded-full bg-light-primary dark:bg-dark-primary-container text-light-on-primary inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    send
                  </span>
                  <span className="font-label text-label-lg">Review &amp; Send</span>
                </button>
                <button
                  type="button"
                  onClick={requestDraftConfirm}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    drafts
                  </span>
                  <span className="font-label text-label-md">Save Draft</span>
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* Explicit Confirmation Modal for all mutating/destructive Gmail actions */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-page-margin"
        >
          <div className="card-3d w-full max-w-md rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-xl flex flex-col gap-gutter-md shadow-md">
            <h2
              id="gmail-confirm-title"
              className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
            >
              {pendingConfirm.title}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {pendingConfirm.description}
            </p>
            {pendingConfirm.preview && (
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-1 text-body-sm">
                {pendingConfirm.preview.to && (
                  <span className="text-light-on-surface dark:text-dark-on-surface break-all">
                    <strong>To:</strong> {pendingConfirm.preview.to}
                  </span>
                )}
                <span className="text-light-on-surface dark:text-dark-on-surface break-words">
                  <strong>Subject:</strong> {pendingConfirm.preview.subject}
                </span>
                {pendingConfirm.preview.bodySnippet && (
                  <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line pt-1">
                    {pendingConfirm.preview.bodySnippet}
                    {body.trim().length > 220 ? '…' : ''}
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center justify-end gap-gutter-sm pt-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setPendingConfirm(null)}
                className="min-h-[42px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void executeConfirmedAction()}
                className={`min-h-[42px] px-5 rounded-full font-label text-label-md cursor-pointer disabled:opacity-50 ${
                  pendingConfirm.destructive
                    ? 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error'
                    : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                }`}
              >
                {actionBusy ? 'Working...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
