import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_PROFILE } from '../data/seedData';
import {
  connectGmail,
  db,
  googleSignIn,
  handleFirestoreError,
  initAuth,
  logout,
  OperationType,
  subscribeAccessToken,
} from '../firebase';
import {
  AppToast,
  BuddyMode,
  ChatMessage,
  DailyLog,
  DirectChat,
  DirectChatParticipant,
  DirectMessage,
  FlashcardItem,
  FriendRequest,
  GradeLevel,
  GroundingSource,
  HomeworkItem,
  JournalEntry,
  LanguageCode,
  LeaderboardEntry,
  MailComposeSeed,
  NoteChapter,
  NotePage,
  PendingNoteJob,
  ProjectMilestone,
  PublicStudentCard,
  ScreenId,
  SquadMemberInfo,
  SquadPost,
  StreamType,
  StudySquad,
  StudyTask,
  TopicStat,
  UserProfile,
  VibeType,
} from '../types';
import { postJson } from '../utils/api';
import { computeStreakFromLogs, getLocalDateKey } from '../utils/dateUtils';
import {
  AppNotificationPermission,
  getNotificationPermission,
  requestNotificationPermission,
  sendSystemNotification,
} from '../utils/notifications';

export interface AcceptedFriend {
  requestId: string;
  uid: string;
  username: string;
  name: string;
  grade: GradeLevel;
  school: string;
  xp: number;
  streakDays: number;
}

export function getDirectChatId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

interface GeneratedNoteApiPayload {
  title: string;
  chapterLabel: string;
  eli12Summary: string;
  academicSummary: string;
  pages?: NotePage[];
  keyReactionLabel: string;
  keyReactionFormula: string;
  formulas: { name: string; equation: string; notes?: string }[];
  mindMapBranches: string[];
  flashcards?: FlashcardItem[];
  flashcardQuestion: string;
  flashcardAnswer: string;
  sources?: GroundingSource[];
}

interface NoteJobStatusResponse {
  jobId: string;
  status: 'running' | 'done' | 'error';
  title: string;
  subject: string;
  grade: string;
  chapterNumber?: number;
  result?: GeneratedNoteApiPayload;
  error?: string;
  startedAt: number;
}

export function normalizeUsername(raw: string): string {
  return (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export function isValidUsernameHandle(handle: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(handle);
}

interface BuddySeedRequest {
  mode?: BuddyMode;
  prompt?: string;
}

interface NavigateSeed extends BuddySeedRequest {
  mailSeed?: MailComposeSeed;
}

interface MitronContextValue {
  authReady: boolean;
  user: User | null;
  gmailConnected: boolean;
  authLoading: boolean;
  authError: string;
  syncingData: boolean;
  signInWithGoogle: () => Promise<boolean>;
  connectGmailAccount: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  screen: ScreenId;
  navigate: (to: ScreenId, seed?: NavigateSeed) => void;
  buddySeed: BuddySeedRequest | null;
  clearBuddySeed: () => void;
  mailSeed: MailComposeSeed | null;
  clearMailSeed: () => void;
  profile: UserProfile;
  tasks: StudyTask[];
  notes: NoteChapter[];
  homeworkList: HomeworkItem[];
  milestones: ProjectMilestone[];
  chatMessages: ChatMessage[];
  journalEntries: JournalEntry[];
  dailyLogs: Record<string, DailyLog>;
  leaderboard: LeaderboardEntry[];
  incomingFriendRequests: FriendRequest[];
  sentFriendRequests: FriendRequest[];
  friends: AcceptedFriend[];
  mySquads: StudySquad[];
  squadInvites: StudySquad[];
  pendingSocialCount: number;
  directChats: DirectChat[];
  activeDirectChatId: string | null;
  setActiveDirectChatId: (chatId: string | null) => void;
  unreadChatCounts: Record<string, number>;
  totalUnreadMessages: number;
  openDirectChatWithFriend: (friend: {
    uid: string;
    username: string;
    name: string;
  }) => Promise<string | null>;
  subscribeDirectMessages: (chatId: string, onMessages: (messages: DirectMessage[]) => void) => () => void;
  sendDirectMessage: (
    chatId: string,
    friend: { uid: string; username: string; name: string },
    text: string
  ) => Promise<{ ok: boolean; error?: string }>;
  notificationPermission: AppNotificationPermission;
  requestNotifications: () => Promise<AppNotificationPermission>;
  toasts: AppToast[];
  dismissToast: (toastId: string) => void;
  pushToast: (toast: Omit<AppToast, 'id'>) => void;
  pendingNoteJob: PendingNoteJob | null;
  noteGenerationError: string;
  clearNoteGenerationError: () => void;
  lastCompletedNoteId: string | null;
  clearLastCompletedNoteId: () => void;
  startBackgroundNoteGeneration: (params: {
    topic: string;
    subject: string;
    chapterNumber?: number;
    useSearch?: boolean;
    imageBase64?: string;
    imageMimeType?: string;
  }) => Promise<boolean>;
  cyberXpEarned: number;
  solvedScamIds: string[];
  socialPrivacyCompleted: boolean;
  passwordMissionCompleted: boolean;
  toggleTheme: () => void;
  setLanguage: (lang: LanguageCode) => void;
  toggleStudyReminders: () => void;
  toggleParentalDigest: () => void;
  updateMood: (value: number) => void;
  toggleTask: (taskId: string) => void;
  addTask: (title: string, xp?: number) => void;
  deleteTask: (taskId: string) => void;
  checkUsernameAvailable: (
    rawHandle: string
  ) => Promise<{ available: boolean; normalized: string; reason?: string }>;
  completeOnboarding: (payload: {
    grade: GradeLevel;
    stream: StreamType;
    subjects: string[];
    vibe: VibeType;
    name?: string;
    username: string;
    school: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateProfileDetails: (payload: {
    name: string;
    school: string;
    username?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  lookupStudentByUsername: (rawHandle: string) => Promise<PublicStudentCard | null>;
  sendFriendRequest: (target: PublicStudentCard) => Promise<{ ok: boolean; message: string }>;
  respondToFriendRequest: (requestId: string, accept: boolean) => Promise<void>;
  removeFriendOrRequest: (requestId: string) => Promise<void>;
  createSquad: (payload: {
    name: string;
    tagline: string;
    invitedFriends: SquadMemberInfo[];
  }) => Promise<{ ok: boolean; message: string; squadId?: string }>;
  inviteFriendToSquad: (squadId: string, friend: SquadMemberInfo) => Promise<{ ok: boolean; message: string }>;
  respondToSquadInvite: (squadId: string, accept: boolean) => Promise<void>;
  leaveSquad: (squadId: string) => Promise<void>;
  deleteSquad: (squadId: string) => Promise<void>;
  subscribeSquadPosts: (squadId: string, onPosts: (posts: SquadPost[]) => void) => () => void;
  postSquadUpdate: (squadId: string, text: string) => Promise<void>;
  saveExamTarget: (examName: string, examDate: string) => void;
  saveProjectInfo: (projectTitle: string, projectDueDate: string) => void;
  toggleNoteHighlight: (noteId: string) => void;
  toggleNoteBookmark: (noteId: string) => void;
  addGeneratedNote: (note: NoteChapter) => void;
  deleteNote: (noteId: string) => void;
  toggleMilestone: (milestoneId: string) => void;
  addMilestone: (text: string) => void;
  deleteMilestone: (milestoneId: string) => void;
  addHomework: (item: HomeworkItem) => void;
  deleteHomework: (homeworkId: string) => void;
  addChatMessage: (msg: {
    mode: BuddyMode;
    role: 'user' | 'model';
    text: string;
    citation?: string;
    sources?: GroundingSource[];
  }) => void;
  clearChatMode: (mode: BuddyMode) => Promise<void>;
  addJournalEntry: (entry: { prompt: string; content: string; mood: number }) => void;
  deleteJournalEntry: (entryId: string) => void;
  toggleDailyUse: (dateKey: string) => void;
  saveDailyJournal: (
    dateKey: string,
    payload: { journal: string; prompt: string; mood: number; markUsed?: boolean }
  ) => void;
  deleteDailyJournal: (dateKey: string) => void;
  logFocusMinutes: (minutes: number, xpBonus?: number) => void;
  recordQuizResult: (topicTag: string, isCorrect: boolean) => void;
  awardXp: (points: number) => void;
  markScamSolved: (scamId: string, points: number) => void;
  completeSocialPrivacy: () => void;
  completePasswordMission: () => void;
  refreshLeaderboard: () => Promise<void>;
}

const MitronContext = createContext<MitronContextValue | null>(null);

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 100);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return Date.now();
}

export function MitronProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncingData, setSyncingData] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [screen, setScreen] = useState<ScreenId>('home');
  const [buddySeed, setBuddySeed] = useState<BuddySeedRequest | null>(null);
  const [mailSeed, setMailSeed] = useState<MailComposeSeed | null>(null);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [notes, setNotes] = useState<NoteChapter[]>([]);
  const [homeworkList, setHomeworkList] = useState<HomeworkItem[]>([]);
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyLog>>({});
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [rawIncomingReqs, setRawIncomingReqs] = useState<FriendRequest[]>([]);
  const [rawSentReqs, setRawSentReqs] = useState<FriendRequest[]>([]);
  const [friendStatsMap, setFriendStatsMap] = useState<Record<string, { xp: number; streakDays: number }>>({});
  const [mySquads, setMySquads] = useState<StudySquad[]>([]);
  const [squadInvites, setSquadInvites] = useState<StudySquad[]>([]);
  const [directChats, setDirectChats] = useState<DirectChat[]>([]);
  const [activeDirectChatId, setActiveDirectChatIdState] = useState<string | null>(null);
  const [unreadChatCounts, setUnreadChatCounts] = useState<Record<string, number>>({});
  const [notificationPermission, setNotificationPermission] = useState<AppNotificationPermission>(() =>
    getNotificationPermission()
  );
  const [toasts, setToasts] = useState<AppToast[]>([]);
  const [pendingNoteJob, setPendingNoteJob] = useState<PendingNoteJob | null>(null);
  const [noteGenerationError, setNoteGenerationError] = useState('');
  const [lastCompletedNoteId, setLastCompletedNoteId] = useState<string | null>(null);
  const [cyberXpEarned, setCyberXpEarned] = useState(0);
  const [solvedScamIds, setSolvedScamIds] = useState<string[]>([]);
  const [socialPrivacyCompleted, setSocialPrivacyCompleted] = useState(false);
  const [passwordMissionCompleted, setPasswordMissionCompleted] = useState(false);

  const initialRouteAppliedRef = useRef(false);
  const moodTimerRef = useRef<number | null>(null);
  const screenRef = useRef<ScreenId>(screen);
  const activeDirectChatIdRef = useRef<string | null>(null);
  const directChatsRef = useRef<DirectChat[]>([]);
  const directChatsInitRef = useRef(false);
  const lastSeenChatMsRef = useRef<Record<string, number>>({});
  const profileRef = useRef(profile);
  const tasksRef = useRef(tasks);
  const notesRef = useRef(notes);
  const milestonesRef = useRef(milestones);
  const chatRef = useRef(chatMessages);
  const dailyLogsRef = useRef(dailyLogs);
  const dailyLogsLoadedRef = useRef(false);
  const storedUserStreakRef = useRef<number | null>(null);
  const cyberRef = useRef({
    cyberXpEarned,
    solvedScamIds,
    socialPrivacyCompleted,
    passwordMissionCompleted,
  });

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    activeDirectChatIdRef.current = activeDirectChatId;
  }, [activeDirectChatId]);
  useEffect(() => {
    directChatsRef.current = directChats;
  }, [directChats]);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  useEffect(() => {
    milestonesRef.current = milestones;
  }, [milestones]);
  useEffect(() => {
    chatRef.current = chatMessages;
  }, [chatMessages]);
  useEffect(() => {
    dailyLogsRef.current = dailyLogs;
  }, [dailyLogs]);
  useEffect(() => {
    cyberRef.current = {
      cyberXpEarned,
      solvedScamIds,
      socialPrivacyCompleted,
      passwordMissionCompleted,
    };
  }, [cyberXpEarned, solvedScamIds, socialPrivacyCompleted, passwordMissionCompleted]);

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const pushToast = useCallback((toast: Omit<AppToast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  }, []);

  const requestNotifications = useCallback(async (): Promise<AppNotificationPermission> => {
    const result = await requestNotificationPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      pushToast({
        kind: 'info',
        title: 'Notifications Enabled!',
        body: 'We will alert you for friend texts and finished NCERT notes.',
      });
    } else if (result === 'denied') {
      pushToast({
        kind: 'info',
        title: 'Notifications Blocked',
        body: 'You can allow notifications anytime in your browser site settings.',
      });
    }
    return result;
  }, [pushToast]);

  const setActiveDirectChatId = useCallback((chatId: string | null) => {
    setActiveDirectChatIdState(chatId);
    if (chatId) {
      setUnreadChatCounts((prev) => {
        if (!prev[chatId]) return prev;
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
    }
  }, []);

  if (fatalError) {
    throw fatalError;
  }

  const reportFirestoreError = useCallback(
    (error: unknown, operationType: OperationType, path: string | null) => {
      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
    []
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.darkMode]);

  // Subscribe to Firebase Auth & in-memory Gmail access token
  useEffect(() => {
    const unsubToken = subscribeAccessToken((token) => {
      setGmailConnected(Boolean(token));
    });
    const unsubAuth = initAuth((authUser, token) => {
      setUser(authUser);
      setGmailConnected(Boolean(token));
      setAuthReady(true);
      if (!authUser) {
        initialRouteAppliedRef.current = false;
        storedUserStreakRef.current = null;
        dailyLogsLoadedRef.current = false;
        setBuddySeed(null);
        setMailSeed(null);
        setProfile(DEFAULT_PROFILE);
        setTasks([]);
        setNotes([]);
        setHomeworkList([]);
        setMilestones([]);
        setChatMessages([]);
        setJournalEntries([]);
        setDailyLogs({});
        setLeaderboard([]);
        setRawIncomingReqs([]);
        setRawSentReqs([]);
        setFriendStatsMap({});
        setMySquads([]);
        setSquadInvites([]);
        setDirectChats([]);
        setActiveDirectChatIdState(null);
        setUnreadChatCounts({});
        directChatsInitRef.current = false;
        lastSeenChatMsRef.current = {};
        setPendingNoteJob(null);
        setNoteGenerationError('');
        setLastCompletedNoteId(null);
        setCyberXpEarned(0);
        setSolvedScamIds([]);
        setSocialPrivacyCompleted(false);
        setPasswordMissionCompleted(false);
        setSyncingData(false);
      }
    });

    return () => {
      unsubToken();
      unsubAuth();
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
    };
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    if (!user) return;
    try {
      const lbQuery = query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(20));
      const snap = await getDocs(lbQuery);
      const rows: LeaderboardEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            displayName: String(data.displayName || 'Student'),
            grade: (data.grade as GradeLevel) || '10th',
            xp: typeof data.xp === 'number' ? data.xp : 0,
            streakDays: typeof data.streakDays === 'number' ? data.streakDays : 0,
            isUser: d.id === user.uid,
          };
        })
        .sort((a, b) => b.xp - a.xp);
      setLeaderboard(rows);
    } catch (error) {
      reportFirestoreError(error, OperationType.LIST, 'leaderboard');
    }
  }, [user, reportFirestoreError]);

  const syncUsernameDoc = useCallback(
    async (
      uid: string,
      handle: string,
      fields: { displayName: string; school: string; grade: GradeLevel; xp: number; streakDays: number }
    ) => {
      if (!isValidUsernameHandle(handle)) return;
      const uRef = doc(db, 'usernames', handle);
      try {
        await updateDoc(uRef, {
          displayName: clampStr(fields.displayName, 100, 'Student'),
          school: clampStr(fields.school, 120, ''),
          grade: fields.grade,
          xp: Math.max(0, Math.min(1000000, Math.round(fields.xp))),
          streakDays: Math.max(0, Math.min(3650, Math.round(fields.streakDays))),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('No document to update') || msg.includes('not-found')) {
          try {
            await setDoc(uRef, {
              ownerId: uid,
              username: handle,
              displayName: clampStr(fields.displayName, 100, 'Student'),
              school: clampStr(fields.school, 120, ''),
              grade: fields.grade,
              xp: Math.max(0, Math.min(1000000, Math.round(fields.xp))),
              streakDays: Math.max(0, Math.min(3650, Math.round(fields.streakDays))),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Best-effort sync
          }
        }
      }
    },
    []
  );

  const syncLeaderboardDoc = useCallback(
    async (
      uid: string,
      fields: { displayName: string; grade: GradeLevel; xp: number; streakDays: number }
    ) => {
      const path = `leaderboard/${uid}`;
      const lbRef = doc(db, 'leaderboard', uid);
      try {
        await updateDoc(lbRef, {
          displayName: clampStr(fields.displayName, 60, 'Student'),
          grade: fields.grade,
          xp: Math.max(0, Math.min(1000000, Math.round(fields.xp))),
          streakDays: Math.max(0, Math.min(3650, Math.round(fields.streakDays))),
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
        void refreshLeaderboard();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('No document to update') || msg.includes('not-found')) {
          try {
            await setDoc(lbRef, {
              ownerId: uid,
              displayName: clampStr(fields.displayName, 60, 'Student'),
              grade: fields.grade,
              xp: Math.max(0, Math.min(1000000, Math.round(fields.xp))),
              streakDays: Math.max(0, Math.min(3650, Math.round(fields.streakDays))),
              isPublic: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            void refreshLeaderboard();
          } catch (createErr) {
            reportFirestoreError(createErr, OperationType.CREATE, path);
          }
        } else {
          reportFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      if (profileRef.current.username) {
        void syncUsernameDoc(uid, profileRef.current.username, {
          displayName: fields.displayName,
          school: profileRef.current.school,
          grade: fields.grade,
          xp: fields.xp,
          streakDays: fields.streakDays,
        });
      }
    },
    [refreshLeaderboard, reportFirestoreError, syncUsernameDoc]
  );

  // Bootstrap real user profile on first sign-in (ZERO fake seeded data!) and attach bounded listeners
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const unsubs: Array<() => void> = [];
    const uid = user.uid;

    async function bootstrapAndListen() {
      setSyncingData(true);
      const userRef = doc(db, 'users', uid);

      let opType = OperationType.GET;
      let opPath = `users/${uid}`;

      try {
        const snap = await getDoc(userRef);
        if (cancelled) return;

        const initialName = clampStr(user!.displayName || 'Student', 100, 'Student');

        if (!snap.exists()) {
          opType = OperationType.CREATE;
          opPath = `users/${uid}`;
          await setDoc(userRef, {
            ownerId: uid,
            name: initialName,
            username: '',
            school: '',
            grade: DEFAULT_PROFILE.grade,
            stream: DEFAULT_PROFILE.stream,
            subjects: DEFAULT_PROFILE.subjects,
            vibe: DEFAULT_PROFILE.vibe,
            xp: 0,
            streakDays: 0,
            moodValue: 3,
            moodHistory: [],
            darkMode: true,
            language: 'en',
            studyReminders: true,
            parentalDigest: true,
            onboarded: false,
            cyberXpEarned: 0,
            solvedScamIds: [],
            socialPrivacyCompleted: false,
            passwordMissionCompleted: false,
            focusMinutes: 0,
            quizCorrect: 0,
            quizTotal: 0,
            examName: '',
            examDate: '',
            projectTitle: '',
            projectDueDate: '',
            topicStats: [],
            seeded: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          opType = OperationType.CREATE;
          opPath = `leaderboard/${uid}`;
          await setDoc(doc(db, 'leaderboard', uid), {
            ownerId: uid,
            displayName: clampStr(initialName, 60, 'Student'),
            grade: DEFAULT_PROFILE.grade,
            xp: 0,
            streakDays: 0,
            isPublic: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (cancelled) return;

        unsubs.push(
          onSnapshot(
            userRef,
            (docSnap) => {
              if (!docSnap.exists()) return;
              const d = docSnap.data();
              const nextProfile: UserProfile = {
                name: String(d.name || initialName),
                username: String(d.username ?? ''),
                school: String(d.school ?? ''),
                grade: (d.grade as GradeLevel) || DEFAULT_PROFILE.grade,
                stream: (d.stream as StreamType) || DEFAULT_PROFILE.stream,
                subjects:
                  Array.isArray(d.subjects) && d.subjects.length > 0 ? d.subjects : DEFAULT_PROFILE.subjects,
                vibe: (d.vibe as VibeType) || DEFAULT_PROFILE.vibe,
                xp: typeof d.xp === 'number' ? d.xp : 0,
                streakDays: dailyLogsLoadedRef.current
                  ? computeStreakFromLogs(dailyLogsRef.current, getLocalDateKey())
                  : 0,
                moodValue: typeof d.moodValue === 'number' ? d.moodValue : 3,
                moodHistory:
                  Array.isArray(d.moodHistory) ? d.moodHistory : [],
                darkMode: typeof d.darkMode === 'boolean' ? d.darkMode : true,
                language: (d.language as LanguageCode) || 'en',
                studyReminders: typeof d.studyReminders === 'boolean' ? d.studyReminders : true,
                parentalDigest: typeof d.parentalDigest === 'boolean' ? d.parentalDigest : true,
                onboarded: Boolean(d.onboarded),
                focusMinutes: typeof d.focusMinutes === 'number' ? d.focusMinutes : 0,
                quizCorrect: typeof d.quizCorrect === 'number' ? d.quizCorrect : 0,
                quizTotal: typeof d.quizTotal === 'number' ? d.quizTotal : 0,
                examName: String(d.examName ?? ''),
                examDate: String(d.examDate ?? ''),
                projectTitle: String(d.projectTitle ?? ''),
                projectDueDate: String(d.projectDueDate ?? ''),
                topicStats: Array.isArray(d.topicStats) ? (d.topicStats as TopicStat[]) : [],
              };
              storedUserStreakRef.current = typeof d.streakDays === 'number' ? d.streakDays : 0;
              setProfile(nextProfile);
              setCyberXpEarned(typeof d.cyberXpEarned === 'number' ? d.cyberXpEarned : 0);
              setSolvedScamIds(Array.isArray(d.solvedScamIds) ? d.solvedScamIds : []);
              setSocialPrivacyCompleted(Boolean(d.socialPrivacyCompleted));
              setPasswordMissionCompleted(Boolean(d.passwordMissionCompleted));

              if (!initialRouteAppliedRef.current) {
                initialRouteAppliedRef.current = true;
                const ready = Boolean(nextProfile.onboarded && nextProfile.username && nextProfile.school);
                setScreen(ready ? 'home' : 'onboarding');
              }
            },
            (err) => reportFirestoreError(err, OperationType.GET, `users/${uid}`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(50)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => ({
                  id: docItem.id,
                  title: String(docItem.data().title || ''),
                  xp: typeof docItem.data().xp === 'number' ? docItem.data().xp : 25,
                  done: Boolean(docItem.data().done),
                  _created: toMillis(docItem.data().createdAt),
                }))
                .sort((a, b) => a._created - b._created)
                .map(({ _created: _c, ...rest }) => rest);
              setTasks(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'notes'), where('ownerId', '==', uid), limit(50)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => {
                  const d = docItem.data();
                  return {
                    id: docItem.id,
                    grade: String(d.grade || 'Class 10'),
                    subject: String(d.subject || 'Science'),
                    chapterLabel: String(d.chapterLabel || ''),
                    title: String(d.title || ''),
                    eli12Summary: String(d.eli12Summary || ''),
                    academicSummary: String(d.academicSummary || ''),
                    pages: Array.isArray(d.pages) ? d.pages : undefined,
                    keyReactionLabel: String(d.keyReactionLabel || ''),
                    keyReactionFormula: String(d.keyReactionFormula || ''),
                    formulas: Array.isArray(d.formulas) ? d.formulas : [],
                    mindMapTitle: String(d.mindMapTitle || ''),
                    mindMapBranches: Array.isArray(d.mindMapBranches) ? d.mindMapBranches : [],
                    flashcardQuestion: String(d.flashcardQuestion || ''),
                    flashcardAnswer: String(d.flashcardAnswer || ''),
                    flashcards: Array.isArray(d.flashcards) ? d.flashcards : undefined,
                    sources: Array.isArray(d.sources) ? d.sources : undefined,
                    highlighted: Boolean(d.highlighted),
                    bookmarked: Boolean(d.bookmarked),
                    _created: toMillis(d.createdAt),
                  };
                })
                .sort((a, b) => b._created - a._created)
                .map(({ _created: _c, ...rest }) => rest);
              setNotes(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/notes`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'homework'), where('ownerId', '==', uid), limit(50)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => {
                  const d = docItem.data();
                  return {
                    id: docItem.id,
                    dueLabel: String(d.dueLabel || 'Active'),
                    subjectTag: String(d.subjectTag || 'Homework'),
                    question: String(d.question || ''),
                    hints:
                      Array.isArray(d.hints) && d.hints.length > 0
                        ? d.hints
                        : ['Break down the problem step by step.'],
                    _created: toMillis(d.createdAt),
                  };
                })
                .sort((a, b) => b._created - a._created)
                .map(({ _created: _c, ...rest }) => rest);
              setHomeworkList(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/homework`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'milestones'), where('ownerId', '==', uid), limit(50)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => ({
                  id: docItem.id,
                  text: String(docItem.data().text || ''),
                  done: Boolean(docItem.data().done),
                  _created: toMillis(docItem.data().createdAt),
                }))
                .sort((a, b) => a._created - b._created)
                .map(({ _created: _c, ...rest }) => rest);
              setMilestones(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/milestones`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid), limit(80)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => {
                  const d = docItem.data();
                  return {
                    id: docItem.id,
                    mode: (d.mode as BuddyMode) || 'doubt',
                    role: (d.role === 'user' ? 'user' : 'model') as 'user' | 'model',
                    text: String(d.text || ''),
                    citation: d.citation ? String(d.citation) : undefined,
                    sources: Array.isArray(d.sources) ? (d.sources as GroundingSource[]) : undefined,
                    _created: toMillis(d.createdAt),
                  };
                })
                .sort((a, b) => a._created - b._created)
                .map(({ _created: _c, ...rest }) => rest);
              setChatMessages(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/chatMessages`)
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'journal'), where('ownerId', '==', uid), limit(30)),
            (qSnap) => {
              const items: JournalEntry[] = qSnap.docs
                .map((docItem) => {
                  const d = docItem.data();
                  return {
                    id: docItem.id,
                    prompt: String(d.prompt || 'Reflection'),
                    content: String(d.content || ''),
                    mood: typeof d.mood === 'number' ? d.mood : 3,
                    createdAtMs: toMillis(d.createdAt),
                  };
                })
                .sort((a, b) => b.createdAtMs - a.createdAtMs);
              setJournalEntries(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/journal`)
          )
        );

        dailyLogsLoadedRef.current = false;
        unsubs.push(
          onSnapshot(
            query(collection(db, 'users', uid, 'dailyLogs'), where('ownerId', '==', uid), limit(180)),
            (qSnap) => {
              const map: Record<string, DailyLog> = {};
              qSnap.docs.forEach((docItem) => {
                const d = docItem.data();
                const dateKey = String(d.date || docItem.id);
                map[dateKey] = {
                  date: dateKey,
                  used: Boolean(d.used),
                  journal: String(d.journal ?? ''),
                  prompt: String(d.prompt ?? ''),
                  mood: typeof d.mood === 'number' ? d.mood : 3,
                  updatedAtMs: toMillis(d.updatedAt),
                };
              });
              dailyLogsLoadedRef.current = true;
              dailyLogsRef.current = map;
              setDailyLogs(map);

              const realStreak = computeStreakFromLogs(map, getLocalDateKey());
              setProfile((prev) => (prev.streakDays === realStreak ? prev : { ...prev, streakDays: realStreak }));
              if (storedUserStreakRef.current !== null && storedUserStreakRef.current !== realStreak) {
                storedUserStreakRef.current = realStreak;
                updateDoc(doc(db, 'users', uid), {
                  streakDays: realStreak,
                  updatedAt: serverTimestamp(),
                })
                  .then(() =>
                    syncLeaderboardDoc(uid, {
                      displayName: profileRef.current.name,
                      grade: profileRef.current.grade,
                      xp: profileRef.current.xp,
                      streakDays: realStreak,
                    })
                  )
                  .catch(() => {
                    // Best-effort streak sync on load
                  });
              }
            },
            (err) => reportFirestoreError(err, OperationType.LIST, `users/${uid}/dailyLogs`)
          )
        );

        const mapFriendReqDoc = (docItem: { id: string; data: () => Record<string, unknown> }): FriendRequest => {
          const d = docItem.data();
          return {
            id: docItem.id,
            fromUid: String(d.fromUid || ''),
            fromUsername: String(d.fromUsername || ''),
            fromName: String(d.fromName || 'Student'),
            fromGrade: (d.fromGrade as GradeLevel) || '10th',
            fromSchool: String(d.fromSchool ?? ''),
            toUid: String(d.toUid || ''),
            toUsername: String(d.toUsername || ''),
            toName: String(d.toName || 'Student'),
            toGrade: (d.toGrade as GradeLevel) || '10th',
            toSchool: String(d.toSchool ?? ''),
            status: (d.status as FriendRequest['status']) || 'pending',
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          };
        };

        unsubs.push(
          onSnapshot(
            query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(40)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => mapFriendReqDoc(docItem))
                .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
              setRawIncomingReqs(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, 'friendRequests')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(40)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => mapFriendReqDoc(docItem))
                .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
              setRawSentReqs(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, 'friendRequests')
          )
        );

        const mapSquadDoc = (docItem: { id: string; data: () => Record<string, unknown> }): StudySquad => {
          const d = docItem.data();
          return {
            id: docItem.id,
            name: String(d.name || 'Study Squad'),
            tagline: String(d.tagline ?? ''),
            ownerId: String(d.ownerId || ''),
            ownerUsername: String(d.ownerUsername || ''),
            grade: (d.grade as GradeLevel) || '10th',
            memberIds: Array.isArray(d.memberIds) ? (d.memberIds as string[]) : [],
            memberProfiles: Array.isArray(d.memberProfiles) ? (d.memberProfiles as SquadMemberInfo[]) : [],
            inviteUids: Array.isArray(d.inviteUids) ? (d.inviteUids as string[]) : [],
            inviteProfiles: Array.isArray(d.inviteProfiles) ? (d.inviteProfiles as SquadMemberInfo[]) : [],
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
          };
        };

        unsubs.push(
          onSnapshot(
            query(collection(db, 'squads'), where('memberIds', 'array-contains', uid), limit(25)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => mapSquadDoc(docItem))
                .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
              setMySquads(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, 'squads')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'squads'), where('inviteUids', 'array-contains', uid), limit(25)),
            (qSnap) => {
              const items = qSnap.docs
                .map((docItem) => mapSquadDoc(docItem))
                .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
              setSquadInvites(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, 'squads')
          )
        );

        directChatsInitRef.current = false;
        lastSeenChatMsRef.current = {};
        unsubs.push(
          onSnapshot(
            query(collection(db, 'directChats'), where('participants', 'array-contains', uid), limit(30)),
            (qSnap) => {
              const items: DirectChat[] = qSnap.docs
                .map((docItem) => {
                  const d = docItem.data();
                  return {
                    id: docItem.id,
                    participants: Array.isArray(d.participants) ? (d.participants as string[]) : [],
                    participantInfo: Array.isArray(d.participantInfo)
                      ? (d.participantInfo as DirectChatParticipant[])
                      : [],
                    lastMessageText: String(d.lastMessageText ?? ''),
                    lastMessageSenderUid: String(d.lastMessageSenderUid ?? ''),
                    lastMessageSenderName: String(d.lastMessageSenderName ?? ''),
                    lastMessageAtMs: toMillis(d.lastMessageAt),
                    createdAtMs: toMillis(d.createdAt),
                    updatedAtMs: toMillis(d.updatedAt),
                  };
                })
                .sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);

              if (!directChatsInitRef.current) {
                directChatsInitRef.current = true;
                const initialSeen: Record<string, number> = {};
                for (const c of items) {
                  initialSeen[c.id] = c.lastMessageAtMs;
                }
                lastSeenChatMsRef.current = initialSeen;
              } else {
                for (const c of items) {
                  const prevMs = lastSeenChatMsRef.current[c.id] ?? 0;
                  if (c.lastMessageAtMs > prevMs) {
                    lastSeenChatMsRef.current[c.id] = c.lastMessageAtMs;
                    if (
                      c.lastMessageSenderUid &&
                      c.lastMessageSenderUid !== uid &&
                      c.lastMessageText.trim().length > 0
                    ) {
                      const viewingNow =
                        screenRef.current === 'squads' &&
                        activeDirectChatIdRef.current === c.id &&
                        document.visibilityState === 'visible';

                      if (!viewingNow) {
                        setUnreadChatCounts((prev) => ({
                          ...prev,
                          [c.id]: (prev[c.id] ?? 0) + 1,
                        }));

                        const senderLabel = c.lastMessageSenderName || 'Study Friend';
                        void sendSystemNotification({
                          title: `New message from ${senderLabel}`,
                          body: c.lastMessageText,
                          tag: `mitron-dm-${c.id}`,
                        });

                        pushToast({
                          kind: 'message',
                          title: senderLabel,
                          body: c.lastMessageText,
                          actionLabel: 'Reply',
                          onAction: () => {
                            setActiveDirectChatId(c.id);
                            setScreen('squads');
                          },
                        });
                      }
                    }
                  }
                }
              }

              setDirectChats(items);
            },
            (err) => reportFirestoreError(err, OperationType.LIST, 'directChats')
          )
        );

        void refreshLeaderboard();
      } catch (error) {
        if (!cancelled) {
          reportFirestoreError(error, opType, opPath);
        }
      } finally {
        if (!cancelled) {
          setSyncingData(false);
        }
      }
    }

    void bootstrapAndListen();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [
    authReady,
    user,
    refreshLeaderboard,
    reportFirestoreError,
    syncLeaderboardDoc,
    pushToast,
    setActiveDirectChatId,
  ]);

  const incomingFriendRequests = rawIncomingReqs.filter((r) => r.status === 'pending');
  const sentFriendRequests = rawSentReqs.filter((r) => r.status === 'pending');

  const friends: AcceptedFriend[] = (() => {
    const map = new Map<string, AcceptedFriend>();
    for (const r of rawIncomingReqs) {
      if (r.status !== 'accepted') continue;
      const stats = friendStatsMap[r.fromUsername];
      map.set(r.fromUid, {
        requestId: r.id,
        uid: r.fromUid,
        username: r.fromUsername,
        name: r.fromName,
        grade: r.fromGrade,
        school: r.fromSchool,
        xp: stats?.xp ?? 0,
        streakDays: stats?.streakDays ?? 0,
      });
    }
    for (const r of rawSentReqs) {
      if (r.status !== 'accepted') continue;
      if (map.has(r.toUid)) continue;
      const stats = friendStatsMap[r.toUsername];
      map.set(r.toUid, {
        requestId: r.id,
        uid: r.toUid,
        username: r.toUsername,
        name: r.toName,
        grade: r.toGrade,
        school: r.toSchool,
        xp: stats?.xp ?? 0,
        streakDays: stats?.streakDays ?? 0,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.xp - a.xp);
  })();

  const acceptedFriendHandlesKey = friends.map((f) => f.username).sort().join(',');

  useEffect(() => {
    if (!user || !acceptedFriendHandlesKey) return;
    let cancelled = false;
    const handles = acceptedFriendHandlesKey.split(',').filter(isValidUsernameHandle);
    async function hydrateFriendStats() {
      const nextMap: Record<string, { xp: number; streakDays: number }> = {};
      await Promise.all(
        handles.map(async (handle) => {
          try {
            const snap = await getDoc(doc(db, 'usernames', handle));
            if (snap.exists()) {
              const d = snap.data();
              nextMap[handle] = {
                xp: typeof d.xp === 'number' ? d.xp : 0,
                streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
              };
            }
          } catch {
            // Skip unreachable handle
          }
        })
      );
      if (!cancelled && Object.keys(nextMap).length > 0) {
        setFriendStatsMap((prev) => ({ ...prev, ...nextMap }));
      }
    }
    void hydrateFriendStats();
    return () => {
      cancelled = true;
    };
  }, [user, acceptedFriendHandlesKey]);

  const pendingSocialCount = incomingFriendRequests.length + squadInvites.length;

  const formatAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
    if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
      return 'Sign-in popup was closed. Tap again whenever you are ready.';
    }
    if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
      return '';
    }
    if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    }
    if (code === 'auth/user-mismatch') {
      return 'Please pick the same Google account you are currently signed in with.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized in Firebase Authentication settings yet.';
    }
    if (/access_denied|org_internal|testing/i.test(msg)) {
      return 'Google blocked this email because the OAuth app is still in Testing mode in Google Cloud Console. Add this email as a Test User or publish the OAuth consent screen to Production.';
    }
    return msg;
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    if (authLoading) return false;
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await googleSignIn();
      if (!result) {
        setAuthError('Sign-in popup was closed. Tap again whenever you are ready.');
        return false;
      }
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const connectGmailAccount = async (): Promise<boolean> => {
    if (authLoading) return false;
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await connectGmail();
      if (!result) {
        setAuthError('Gmail popup was closed before completing.');
        return false;
      }
      if (!result.accessToken) {
        setAuthError('Google did not return Gmail access. Please tap Connect Gmail again and allow all Gmail permissions.');
        return false;
      }
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    if (moodTimerRef.current !== null) {
      window.clearTimeout(moodTimerRef.current);
      moodTimerRef.current = null;
    }
    await logout();
  };

  const navigate = (to: ScreenId, seed?: NavigateSeed) => {
    if (seed?.prompt || seed?.mode) {
      setBuddySeed({ mode: seed.mode, prompt: seed.prompt });
    }
    if (seed?.mailSeed) {
      setMailSeed(seed.mailSeed);
    }
    setScreen(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const clearBuddySeed = () => setBuddySeed(null);
  const clearMailSeed = () => setMailSeed(null);

  const toggleTheme = () => {
    const nextDark = !profileRef.current.darkMode;
    setProfile((prev) => ({ ...prev, darkMode: nextDark }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      darkMode: nextDark,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const setLanguage = (language: LanguageCode) => {
    setProfile((prev) => ({ ...prev, language }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      language,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const toggleStudyReminders = () => {
    const nextVal = !profileRef.current.studyReminders;
    setProfile((prev) => ({ ...prev, studyReminders: nextVal }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      studyReminders: nextVal,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const toggleParentalDigest = () => {
    const nextVal = !profileRef.current.parentalDigest;
    setProfile((prev) => ({ ...prev, parentalDigest: nextVal }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      parentalDigest: nextVal,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const updateMood = (moodValue: number) => {
    const clamped = Math.max(1, Math.min(5, Math.round(moodValue)));
    const prevHist = profileRef.current.moodHistory;
    const nextHistory =
      prevHist.length < 7 ? [...prevHist, clamped] : [...prevHist.slice(1), clamped];
    setProfile((prev) => ({ ...prev, moodValue: clamped, moodHistory: nextHistory }));

    if (!user) return;
    const uid = user.uid;
    if (moodTimerRef.current !== null) {
      window.clearTimeout(moodTimerRef.current);
    }
    moodTimerRef.current = window.setTimeout(() => {
      updateDoc(doc(db, 'users', uid), {
        moodValue: clamped,
        moodHistory: nextHistory.slice(0, 14),
        updatedAt: serverTimestamp(),
      }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
    }, 1000);
  };

  const toggleTask = (taskId: string) => {
    const target = tasksRef.current.find((t) => t.id === taskId);
    if (!target) return;
    const nextDone = !target.done;
    const xpDelta = target.done ? -target.xp : target.xp;
    const nextXp = Math.max(0, Math.min(1000000, profileRef.current.xp + xpDelta));

    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, done: nextDone } : t)));
    setProfile((prev) => ({ ...prev, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'tasks', taskId), {
      done: nextDone,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      xp: nextXp,
      updatedAt: serverTimestamp(),
    });
    batch
      .commit()
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}/tasks/${taskId}`));
  };

  const addTask = (title: string, xp = 25) => {
    const cleanTitle = clampStr(title, 160, 'Study Goal');
    const cleanXp = Math.max(0, Math.min(500, Math.round(xp)));
    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setTasks((prev) => [...prev, { id, title: cleanTitle, xp: cleanXp, done: false }]);

    if (!user) return;
    const uid = user.uid;
    setDoc(doc(db, 'users', uid, 'tasks', id), {
      ownerId: uid,
      title: cleanTitle,
      xp: cleanXp,
      done: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.CREATE, `users/${uid}/tasks/${id}`));
  };

  const deleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (!user) return;
    deleteDoc(doc(db, 'users', user.uid, 'tasks', taskId)).catch((err) =>
      reportFirestoreError(err, OperationType.DELETE, `users/${user.uid}/tasks/${taskId}`)
    );
  };

  const checkUsernameAvailable = async (
    rawHandle: string
  ): Promise<{ available: boolean; normalized: string; reason?: string }> => {
    const normalized = normalizeUsername(rawHandle);
    if (normalized.length < 3) {
      return {
        available: false,
        normalized,
        reason: 'Use 3–20 lowercase letters, numbers, or underscores.',
      };
    }
    if (!isValidUsernameHandle(normalized)) {
      return {
        available: false,
        normalized,
        reason: 'Only lowercase a-z, 0-9, and _ are allowed.',
      };
    }
    if (profileRef.current.username === normalized) {
      return { available: true, normalized };
    }
    if (!user) {
      return { available: true, normalized };
    }
    try {
      const snap = await getDoc(doc(db, 'usernames', normalized));
      if (!snap.exists()) {
        return { available: true, normalized };
      }
      if (snap.data().ownerId === user.uid) {
        return { available: true, normalized };
      }
      return {
        available: false,
        normalized,
        reason: `@${normalized} is already taken. Try adding numbers or your initials.`,
      };
    } catch {
      return {
        available: false,
        normalized,
        reason: 'Could not verify username right now. Please try again.',
      };
    }
  };

  const reserveUsernameHandle = async (
    uid: string,
    newHandle: string,
    details: { displayName: string; school: string; grade: GradeLevel; xp: number; streakDays: number }
  ): Promise<{ ok: boolean; error?: string }> => {
    const oldHandle = profileRef.current.username;
    const handleRef = doc(db, 'usernames', newHandle);
    try {
      const snap = await getDoc(handleRef);
      if (snap.exists() && snap.data().ownerId !== uid) {
        return { ok: false, error: `@${newHandle} was just claimed by another student. Pick another handle!` };
      }
      if (snap.exists() && snap.data().ownerId === uid) {
        await updateDoc(handleRef, {
          displayName: clampStr(details.displayName, 100, 'Student'),
          school: clampStr(details.school, 120, ''),
          grade: details.grade,
          xp: Math.max(0, Math.min(1000000, Math.round(details.xp))),
          streakDays: Math.max(0, Math.min(3650, Math.round(details.streakDays))),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(handleRef, {
          ownerId: uid,
          username: newHandle,
          displayName: clampStr(details.displayName, 100, 'Student'),
          school: clampStr(details.school, 120, ''),
          grade: details.grade,
          xp: Math.max(0, Math.min(1000000, Math.round(details.xp))),
          streakDays: Math.max(0, Math.min(3650, Math.round(details.streakDays))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (oldHandle && oldHandle !== newHandle && isValidUsernameHandle(oldHandle)) {
        deleteDoc(doc(db, 'usernames', oldHandle)).catch(() => {
          // Best-effort release of old handle
        });
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reserve username.';
      return { ok: false, error: msg.includes('permission') ? `@${newHandle} is already taken.` : msg };
    }
  };

  const completeOnboarding = async (payload: {
    grade: GradeLevel;
    stream: StreamType;
    subjects: string[];
    vibe: VibeType;
    name?: string;
    username: string;
    school: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const cleanHandle = normalizeUsername(payload.username);
    if (!isValidUsernameHandle(cleanHandle)) {
      return { ok: false, error: 'Pick a unique username (3–20 lowercase letters, numbers, or _).' };
    }
    const nextSchool = clampStr(payload.school, 120, '');
    if (nextSchool.length < 2) {
      return { ok: false, error: 'Please enter your school name.' };
    }
    const nextName = payload.name?.trim()
      ? clampStr(payload.name, 100, profileRef.current.name)
      : profileRef.current.name;
    const nextSubjects =
      payload.subjects.length > 0
        ? payload.subjects.slice(0, 10).map((s) => clampStr(s, 120, 'General'))
        : profileRef.current.subjects;

    if (user) {
      const uid = user.uid;
      const reserved = await reserveUsernameHandle(uid, cleanHandle, {
        displayName: nextName,
        school: nextSchool,
        grade: payload.grade,
        xp: profileRef.current.xp,
        streakDays: profileRef.current.streakDays,
      });
      if (!reserved.ok) return reserved;

      try {
        await updateDoc(doc(db, 'users', uid), {
          name: nextName,
          username: cleanHandle,
          school: nextSchool,
          grade: payload.grade,
          stream: payload.stream,
          subjects: nextSubjects,
          vibe: payload.vibe,
          onboarded: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        return { ok: false, error: 'Could not save your setup. Please retry.' };
      }

      void syncLeaderboardDoc(uid, {
        displayName: nextName,
        grade: payload.grade,
        xp: profileRef.current.xp,
        streakDays: profileRef.current.streakDays,
      });
    }

    setProfile((prev) => ({
      ...prev,
      grade: payload.grade,
      stream: payload.stream,
      subjects: nextSubjects,
      vibe: payload.vibe,
      name: nextName,
      username: cleanHandle,
      school: nextSchool,
      onboarded: true,
    }));
    navigate('home');
    return { ok: true };
  };

  const updateProfileDetails = async (payload: {
    name: string;
    school: string;
    username?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const nextName = clampStr(payload.name, 100, profileRef.current.name);
    const nextSchool = clampStr(payload.school, 120, '');
    const requestedHandle =
      payload.username !== undefined ? normalizeUsername(payload.username) : profileRef.current.username;

    if (requestedHandle && !isValidUsernameHandle(requestedHandle)) {
      return { ok: false, error: 'Username must be 3–20 lowercase letters, numbers, or _.' };
    }

    if (user) {
      const uid = user.uid;
      if (requestedHandle) {
        const reserved = await reserveUsernameHandle(uid, requestedHandle, {
          displayName: nextName,
          school: nextSchool,
          grade: profileRef.current.grade,
          xp: profileRef.current.xp,
          streakDays: profileRef.current.streakDays,
        });
        if (!reserved.ok) return reserved;
      }

      try {
        await updateDoc(doc(db, 'users', uid), {
          name: nextName,
          username: requestedHandle,
          school: nextSchool,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        return { ok: false, error: 'Failed to update profile.' };
      }

      void syncLeaderboardDoc(uid, {
        displayName: nextName,
        grade: profileRef.current.grade,
        xp: profileRef.current.xp,
        streakDays: profileRef.current.streakDays,
      });
    }

    setProfile((prev) => ({
      ...prev,
      name: nextName,
      school: nextSchool,
      username: requestedHandle,
    }));
    return { ok: true };
  };

  const lookupStudentByUsername = async (rawHandle: string): Promise<PublicStudentCard | null> => {
    const handle = normalizeUsername(rawHandle);
    if (!isValidUsernameHandle(handle) || !user) return null;
    try {
      const snap = await getDoc(doc(db, 'usernames', handle));
      if (!snap.exists()) return null;
      const d = snap.data();
      return {
        uid: String(d.ownerId || ''),
        username: String(d.username || handle),
        displayName: String(d.displayName || 'Student'),
        school: String(d.school ?? ''),
        grade: (d.grade as GradeLevel) || '10th',
        xp: typeof d.xp === 'number' ? d.xp : 0,
        streakDays: typeof d.streakDays === 'number' ? d.streakDays : 0,
      };
    } catch {
      return null;
    }
  };

  const sendFriendRequest = async (
    target: PublicStudentCard
  ): Promise<{ ok: boolean; message: string }> => {
    if (!user) return { ok: false, message: 'Sign in first to add friends.' };
    const myHandle = profileRef.current.username;
    if (!isValidUsernameHandle(myHandle)) {
      return { ok: false, message: 'Set your unique @username in Profile first.' };
    }
    if (target.uid === user.uid) {
      return { ok: false, message: 'That is your own username!' };
    }
    const alreadyFriend = friends.some((f) => f.uid === target.uid);
    if (alreadyFriend) {
      return { ok: false, message: `You and @${target.username} are already friends!` };
    }
    const existingSent = rawSentReqs.find((r) => r.toUid === target.uid && r.status === 'pending');
    if (existingSent) {
      return { ok: false, message: `Friend request to @${target.username} is already pending.` };
    }
    const existingIncoming = rawIncomingReqs.find(
      (r) => r.fromUid === target.uid && r.status === 'pending'
    );
    if (existingIncoming) {
      return {
        ok: false,
        message: `@${target.username} already sent you a request — accept it in Requests!`,
      };
    }

    const reqId = `${user.uid}_${target.uid}`;
    const prevDeclined = rawSentReqs.find((r) => r.toUid === target.uid && r.status === 'declined');
    try {
      if (prevDeclined) {
        await deleteDoc(doc(db, 'friendRequests', prevDeclined.id));
      }
      await setDoc(doc(db, 'friendRequests', reqId), {
        fromUid: user.uid,
        fromUsername: myHandle,
        fromName: clampStr(profileRef.current.name, 100, 'Student'),
        fromGrade: profileRef.current.grade,
        fromSchool: clampStr(profileRef.current.school, 120, ''),
        toUid: target.uid,
        toUsername: target.username,
        toName: clampStr(target.displayName, 100, 'Student'),
        toGrade: target.grade,
        toSchool: clampStr(target.school, 120, ''),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ok: true, message: `Friend request sent to @${target.username}!` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send friend request.';
      return { ok: false, message: msg };
    }
  };

  const respondToFriendRequest = async (requestId: string, accept: boolean) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'friendRequests', requestId), {
        status: accept ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });
      if (accept) {
        awardXp(15);
      }
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, `friendRequests/${requestId}`);
    }
  };

  const removeFriendOrRequest = async (requestId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'friendRequests', requestId));
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, `friendRequests/${requestId}`);
    }
  };

  const createSquad = async (payload: {
    name: string;
    tagline: string;
    invitedFriends: SquadMemberInfo[];
  }): Promise<{ ok: boolean; message: string; squadId?: string }> => {
    if (!user) return { ok: false, message: 'Sign in first to create a Study Squad.' };
    const myHandle = profileRef.current.username;
    if (!isValidUsernameHandle(myHandle)) {
      return { ok: false, message: 'Claim your unique @username before creating a squad.' };
    }
    const cleanName = clampStr(payload.name, 60, '');
    if (cleanName.length < 2) {
      return { ok: false, message: 'Give your squad a name (at least 2 characters).' };
    }
    const cleanTagline = clampStr(payload.tagline, 140, 'Daily NCERT grind together');
    const squadId = `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const selfMember: SquadMemberInfo = {
      uid: user.uid,
      username: myHandle,
      name: clampStr(profileRef.current.name, 100, 'Student'),
      grade: profileRef.current.grade,
      school: clampStr(profileRef.current.school, 120, ''),
    };

    const uniqueInvites = new Map<string, SquadMemberInfo>();
    for (const f of payload.invitedFriends) {
      if (f.uid && f.uid !== user.uid && uniqueInvites.size < 11) {
        uniqueInvites.set(f.uid, {
          uid: f.uid,
          username: f.username,
          name: clampStr(f.name, 100, 'Student'),
          grade: f.grade,
          school: clampStr(f.school, 120, ''),
        });
      }
    }
    const inviteProfiles = Array.from(uniqueInvites.values());
    const inviteUids = inviteProfiles.map((p) => p.uid);

    try {
      await setDoc(doc(db, 'squads', squadId), {
        name: cleanName,
        tagline: cleanTagline,
        ownerId: user.uid,
        ownerUsername: myHandle,
        grade: profileRef.current.grade,
        memberIds: [user.uid],
        memberProfiles: [selfMember],
        inviteUids,
        inviteProfiles,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      awardXp(25);
      return {
        ok: true,
        squadId,
        message:
          inviteUids.length > 0
            ? `Squad "${cleanName}" created & ${inviteUids.length} invite${inviteUids.length > 1 ? 's' : ''} sent!`
            : `Squad "${cleanName}" created! Invite friends anytime.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create squad.';
      return { ok: false, message: msg };
    }
  };

  const inviteFriendToSquad = async (
    squadId: string,
    friend: SquadMemberInfo
  ): Promise<{ ok: boolean; message: string }> => {
    if (!user) return { ok: false, message: 'Sign in first.' };
    const squad = mySquads.find((s) => s.id === squadId);
    if (!squad) return { ok: false, message: 'Squad not found.' };
    if (squad.ownerId !== user.uid) {
      return { ok: false, message: 'Only the squad leader can invite new members.' };
    }
    if (squad.memberIds.includes(friend.uid)) {
      return { ok: false, message: `@${friend.username} is already in this squad.` };
    }
    if (squad.inviteUids.includes(friend.uid)) {
      return { ok: false, message: `Invite already sent to @${friend.username}.` };
    }
    if (squad.memberIds.length + squad.inviteUids.length >= 12) {
      return { ok: false, message: 'Squad is at its 12-member capacity.' };
    }

    const nextInviteUids = [...squad.inviteUids, friend.uid];
    const nextInviteProfiles = [
      ...squad.inviteProfiles,
      {
        uid: friend.uid,
        username: friend.username,
        name: clampStr(friend.name, 100, 'Student'),
        grade: friend.grade,
        school: clampStr(friend.school, 120, ''),
      },
    ];

    try {
      await updateDoc(doc(db, 'squads', squadId), {
        inviteUids: nextInviteUids,
        inviteProfiles: nextInviteProfiles,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, message: `Invited @${friend.username} to ${squad.name}!` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send squad invite.';
      return { ok: false, message: msg };
    }
  };

  const respondToSquadInvite = async (squadId: string, accept: boolean) => {
    if (!user) return;
    const squad = squadInvites.find((s) => s.id === squadId);
    if (!squad) return;

    const nextInviteUids = squad.inviteUids.filter((id) => id !== user.uid);
    const nextInviteProfiles = squad.inviteProfiles.filter((p) => p.uid !== user.uid);
    let nextMemberIds = squad.memberIds;
    let nextMemberProfiles = squad.memberProfiles;

    if (accept && !squad.memberIds.includes(user.uid) && squad.memberIds.length < 12) {
      nextMemberIds = [...squad.memberIds, user.uid];
      nextMemberProfiles = [
        ...squad.memberProfiles,
        {
          uid: user.uid,
          username: profileRef.current.username || 'student',
          name: clampStr(profileRef.current.name, 100, 'Student'),
          grade: profileRef.current.grade,
          school: clampStr(profileRef.current.school, 120, ''),
        },
      ];
    }

    try {
      await updateDoc(doc(db, 'squads', squadId), {
        memberIds: nextMemberIds,
        memberProfiles: nextMemberProfiles,
        inviteUids: nextInviteUids,
        inviteProfiles: nextInviteProfiles,
        updatedAt: serverTimestamp(),
      });
      if (accept) {
        awardXp(20);
      }
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, `squads/${squadId}`);
    }
  };

  const leaveSquad = async (squadId: string) => {
    if (!user) return;
    const squad = mySquads.find((s) => s.id === squadId);
    if (!squad || squad.ownerId === user.uid) return;
    const nextMemberIds = squad.memberIds.filter((id) => id !== user.uid);
    const nextMemberProfiles = squad.memberProfiles.filter((p) => p.uid !== user.uid);
    try {
      await updateDoc(doc(db, 'squads', squadId), {
        memberIds: nextMemberIds,
        memberProfiles: nextMemberProfiles,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, `squads/${squadId}`);
    }
  };

  const deleteSquad = async (squadId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'squads', squadId));
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, `squads/${squadId}`);
    }
  };

  const subscribeSquadPosts = useCallback(
    (squadId: string, onPosts: (posts: SquadPost[]) => void) => {
      if (!user || !squadId) {
        onPosts([]);
        return () => {};
      }
      const q = query(
        collection(db, 'squads', squadId, 'posts'),
        where('squadId', '==', squadId),
        limit(40)
      );
      return onSnapshot(
        q,
        (qSnap) => {
          const items: SquadPost[] = qSnap.docs
            .map((docItem) => {
              const d = docItem.data();
              return {
                id: docItem.id,
                squadId: String(d.squadId || squadId),
                authorUid: String(d.authorUid || ''),
                authorUsername: String(d.authorUsername || ''),
                authorName: String(d.authorName || 'Student'),
                text: String(d.text || ''),
                createdAtMs: toMillis(d.createdAt),
              };
            })
            .sort((a, b) => a.createdAtMs - b.createdAtMs);
          onPosts(items);
        },
        (err) => reportFirestoreError(err, OperationType.LIST, `squads/${squadId}/posts`)
      );
    },
    [user, reportFirestoreError]
  );

  const postSquadUpdate = async (squadId: string, text: string) => {
    if (!user) return;
    const myHandle = profileRef.current.username;
    const cleanText = clampStr(text, 500, '');
    if (!cleanText || !isValidUsernameHandle(myHandle)) return;
    const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'squads', squadId, 'posts', postId), {
        squadId,
        authorUid: user.uid,
        authorUsername: myHandle,
        authorName: clampStr(profileRef.current.name, 100, 'Student'),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, `squads/${squadId}/posts/${postId}`);
    }
  };

  const openDirectChatWithFriend = useCallback(
    async (friend: { uid: string; username: string; name: string }): Promise<string | null> => {
      if (!user || !friend.uid || friend.uid === user.uid) return null;
      const chatId = getDirectChatId(user.uid, friend.uid);
      const existing = directChatsRef.current.find((c) => c.id === chatId);

      if (!existing) {
        const chatRef = doc(db, 'directChats', chatId);
        try {
          const snap = await getDoc(chatRef);
          if (!snap.exists()) {
            const participants = [user.uid, friend.uid].sort();
            const myInfo: DirectChatParticipant = {
              uid: user.uid,
              username: profileRef.current.username || 'student',
              name: clampStr(profileRef.current.name, 100, 'Student'),
            };
            const friendInfo: DirectChatParticipant = {
              uid: friend.uid,
              username: friend.username || 'friend',
              name: clampStr(friend.name, 100, 'Friend'),
            };
            await setDoc(chatRef, {
              participants,
              participantInfo: participants[0] === user.uid ? [myInfo, friendInfo] : [friendInfo, myInfo],
              lastMessageText: '',
              lastMessageSenderUid: '',
              lastMessageSenderName: '',
              lastMessageAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Could not open direct chat:', err);
          pushToast({
            kind: 'error',
            title: 'Could not open chat',
            body: 'Make sure your email is verified and try opening the chat again.',
          });
          return null;
        }
      }

      setActiveDirectChatId(chatId);
      return chatId;
    },
    [user, pushToast, setActiveDirectChatId]
  );

  const subscribeDirectMessages = useCallback(
    (chatId: string, onMessages: (messages: DirectMessage[]) => void) => {
      if (!user || !chatId) {
        onMessages([]);
        return () => {};
      }
      const q = query(
        collection(db, 'directChats', chatId, 'messages'),
        where('chatId', '==', chatId),
        limit(80)
      );
      return onSnapshot(
        q,
        (qSnap) => {
          const items: DirectMessage[] = qSnap.docs
            .map((docItem) => {
              const d = docItem.data();
              return {
                id: docItem.id,
                chatId: String(d.chatId || chatId),
                senderUid: String(d.senderUid || ''),
                senderUsername: String(d.senderUsername || ''),
                senderName: String(d.senderName || 'Student'),
                text: String(d.text || ''),
                createdAtMs: toMillis(d.createdAt),
              };
            })
            .sort((a, b) => a.createdAtMs - b.createdAtMs);
          onMessages(items);
        },
        (err) => {
          console.warn('Direct messages listener error:', err);
        }
      );
    },
    [user]
  );

  const sendDirectMessage = useCallback(
    async (
      chatId: string,
      friend: { uid: string; username: string; name: string },
      text: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Please sign in first.' };
      const myHandle = profileRef.current.username;
      if (!isValidUsernameHandle(myHandle)) {
        return { ok: false, error: 'Claim your @username in Profile first to send messages.' };
      }
      const cleanText = clampStr(text, 1000, '');
      if (!cleanText) return { ok: false, error: 'Type a message first.' };

      const myName = clampStr(profileRef.current.name, 100, 'Student');
      const chatRef = doc(db, 'directChats', chatId);
      const msgId = `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const msgRef = doc(db, 'directChats', chatId, 'messages', msgId);

      try {
        const hasChatDoc = directChatsRef.current.some((c) => c.id === chatId);
        if (!hasChatDoc) {
          const snap = await getDoc(chatRef);
          if (!snap.exists()) {
            const participants = [user.uid, friend.uid].sort();
            const myInfo: DirectChatParticipant = {
              uid: user.uid,
              username: myHandle,
              name: myName,
            };
            const friendInfo: DirectChatParticipant = {
              uid: friend.uid,
              username: friend.username || 'friend',
              name: clampStr(friend.name, 100, 'Friend'),
            };
            await setDoc(chatRef, {
              participants,
              participantInfo: participants[0] === user.uid ? [myInfo, friendInfo] : [friendInfo, myInfo],
              lastMessageText: cleanText.slice(0, 500),
              lastMessageSenderUid: user.uid,
              lastMessageSenderName: myName,
              lastMessageAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await setDoc(msgRef, {
              chatId,
              senderUid: user.uid,
              senderUsername: myHandle,
              senderName: myName,
              text: cleanText,
              createdAt: serverTimestamp(),
            });
            return { ok: true };
          }
        }

        const batch = writeBatch(db);
        batch.set(msgRef, {
          chatId,
          senderUid: user.uid,
          senderUsername: myHandle,
          senderName: myName,
          text: cleanText,
          createdAt: serverTimestamp(),
        });
        batch.update(chatRef, {
          lastMessageText: cleanText.slice(0, 500),
          lastMessageSenderUid: user.uid,
          lastMessageSenderName: myName,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return { ok: true };
      } catch (err) {
        console.error('Could not send direct message:', err);
        return { ok: false, error: 'Could not send message. Please check your connection and try again.' };
      }
    },
    [user]
  );

  const totalUnreadMessages = Object.values(unreadChatCounts).reduce((sum, n) => sum + n, 0);

  const saveExamTarget = (examName: string, examDate: string) => {
    const cleanName = clampStr(examName, 120, '');
    const cleanDate = clampStr(examDate, 40, '');
    setProfile((prev) => ({ ...prev, examName: cleanName, examDate: cleanDate }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      examName: cleanName,
      examDate: cleanDate,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const saveProjectInfo = (projectTitle: string, projectDueDate: string) => {
    const cleanTitle = clampStr(projectTitle, 160, '');
    const cleanDate = clampStr(projectDueDate, 40, '');
    setProfile((prev) => ({ ...prev, projectTitle: cleanTitle, projectDueDate: cleanDate }));
    if (!user) return;
    updateDoc(doc(db, 'users', user.uid), {
      projectTitle: cleanTitle,
      projectDueDate: cleanDate,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
  };

  const toggleNoteHighlight = (noteId: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return;
    const nextHighlighted = !target.highlighted;
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, highlighted: nextHighlighted } : n)));

    if (!user) return;
    updateDoc(doc(db, 'users', user.uid, 'notes', noteId), {
      highlighted: nextHighlighted,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notes/${noteId}`));
  };

  const toggleNoteBookmark = (noteId: string) => {
    const target = notesRef.current.find((n) => n.id === noteId);
    if (!target) return;
    const nextBookmarked = !target.bookmarked;
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, bookmarked: nextBookmarked } : n)));

    if (!user) return;
    updateDoc(doc(db, 'users', user.uid, 'notes', noteId), {
      bookmarked: nextBookmarked,
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notes/${noteId}`));
  };

  const addGeneratedNote = (note: NoteChapter) => {
    const cleanId = sanitizeId(note.id, 'note');
    const cleanNote: NoteChapter = {
      ...note,
      id: cleanId,
      grade: clampStr(note.grade, 30, 'Class 10'),
      subject: clampStr(note.subject, 60, 'Science'),
      chapterLabel: clampStr(note.chapterLabel, 120, 'Chapter Notes'),
      title: clampStr(note.title, 160, 'Smart Note'),
      eli12Summary: clampStr(note.eli12Summary, 65000, 'Concept summary'),
      academicSummary: clampStr(note.academicSummary, 65000, 'Academic summary'),
      keyReactionLabel: clampStr(note.keyReactionLabel, 160, ''),
      keyReactionFormula: clampStr(note.keyReactionFormula, 500, ''),
      formulas: (note.formulas || []).slice(0, 30),
      mindMapTitle: clampStr(note.mindMapTitle, 160, 'Concept Map'),
      mindMapBranches: (note.mindMapBranches || []).slice(0, 12).map((b) => clampStr(b, 300, 'Key Idea')),
      flashcardQuestion: clampStr(note.flashcardQuestion, 500, 'Key takeaway?'),
      flashcardAnswer: clampStr(note.flashcardAnswer, 1600, 'Review the chapter summary.'),
      flashcards: note.flashcards?.slice(0, 25),
      pages: note.pages?.slice(0, 5),
      sources: note.sources?.slice(0, 8),
    };
    const nextXp = Math.min(1000000, profileRef.current.xp + 30);

    setNotes((prev) => [cleanNote, ...prev]);
    setProfile((prev) => ({ ...prev, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      ownerId: uid,
      grade: cleanNote.grade,
      subject: cleanNote.subject,
      chapterLabel: cleanNote.chapterLabel,
      title: cleanNote.title,
      eli12Summary: cleanNote.eli12Summary,
      academicSummary: cleanNote.academicSummary,
      keyReactionLabel: cleanNote.keyReactionLabel,
      keyReactionFormula: cleanNote.keyReactionFormula,
      formulas: cleanNote.formulas,
      mindMapTitle: cleanNote.mindMapTitle,
      mindMapBranches: cleanNote.mindMapBranches,
      flashcardQuestion: cleanNote.flashcardQuestion,
      flashcardAnswer: cleanNote.flashcardAnswer,
      highlighted: cleanNote.highlighted,
      bookmarked: cleanNote.bookmarked,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanNote.pages) payload.pages = cleanNote.pages;
    if (cleanNote.flashcards) payload.flashcards = cleanNote.flashcards;
    if (cleanNote.sources) payload.sources = cleanNote.sources;

    batch.set(doc(db, 'users', uid, 'notes', cleanId), payload);
    batch.update(doc(db, 'users', uid), {
      xp: nextXp,
      updatedAt: serverTimestamp(),
    });
    batch
      .commit()
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.CREATE, `users/${uid}/notes/${cleanId}`));
  };

  const deleteNote = (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    if (!user) return;
    deleteDoc(doc(db, 'users', user.uid, 'notes', noteId)).catch((err) =>
      reportFirestoreError(err, OperationType.DELETE, `users/${user.uid}/notes/${noteId}`)
    );
  };

  // Restore any in-flight background note generation job after page reload/reopen
  useEffect(() => {
    if (!user) return;
    const storageKey = `mitron_pending_note_job_${user.uid}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PendingNoteJob;
      if (parsed && typeof parsed.jobId === 'string' && Date.now() - (parsed.startedAt || 0) < 2 * 60 * 60 * 1000) {
        setPendingNoteJob(parsed);
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch {
      // Ignore malformed storage
    }
  }, [user]);

  const clearPendingJobStorage = useCallback((uid: string | undefined) => {
    if (!uid) return;
    try {
      localStorage.removeItem(`mitron_pending_note_job_${uid}`);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Poll server-side background note generation job even when user leaves SmartNotesScreen or returns after closing page
  useEffect(() => {
    if (!user || !pendingNoteJob) return;
    let cancelled = false;
    let completed = false;
    const uid = user.uid;
    const activeJob = pendingNoteJob;

    const pollOnce = async () => {
      if (cancelled || completed) return;
      try {
        const res = await fetch(`/api/notes/jobs/${encodeURIComponent(activeJob.jobId)}`);
        if (cancelled || completed) return;

        if (res.status === 404) {
          completed = true;
          setPendingNoteJob(null);
          clearPendingJobStorage(uid);
          return;
        }
        if (!res.ok) return;

        const data = (await res.json()) as NoteJobStatusResponse;
        if (cancelled || completed) return;

        if (data.status === 'done' && data.result) {
          completed = true;
          const payload = data.result;
          const newNote: NoteChapter = {
            id: `note-${Date.now()}`,
            grade: `Class ${data.grade || activeJob.grade}`,
            subject: data.subject || activeJob.subject,
            chapterLabel:
              payload.chapterLabel ||
              `${activeJob.chapterNumber ? `Ch ${activeJob.chapterNumber}: ` : ''}${activeJob.title} • Class ${data.grade || activeJob.grade} ${data.subject || activeJob.subject}`,
            title: payload.title || activeJob.title || 'Chapter Summary Notes',
            eli12Summary: payload.eli12Summary,
            academicSummary: payload.academicSummary,
            pages: Array.isArray(payload.pages) ? payload.pages : undefined,
            keyReactionLabel: payload.keyReactionLabel || 'Key Concept',
            keyReactionFormula: payload.keyReactionFormula || '',
            formulas: Array.isArray(payload.formulas) ? payload.formulas : [],
            mindMapTitle: payload.title || 'Concept Map',
            mindMapBranches: Array.isArray(payload.mindMapBranches) ? payload.mindMapBranches : [],
            flashcardQuestion: payload.flashcardQuestion || 'Key takeaway?',
            flashcardAnswer: payload.flashcardAnswer || payload.eli12Summary.slice(0, 300),
            flashcards: Array.isArray(payload.flashcards) ? payload.flashcards : undefined,
            sources: Array.isArray(payload.sources) ? payload.sources : undefined,
            highlighted: false,
            bookmarked: true,
          };

          addGeneratedNote(newNote);
          setLastCompletedNoteId(newNote.id);
          setPendingNoteJob(null);
          setNoteGenerationError('');
          clearPendingJobStorage(uid);

          void sendSystemNotification({
            title: 'Your NCERT Notes are Ready!',
            body: `3-page notes, formulas & mind map for "${newNote.title}" are saved and ready to read.`,
            tag: `mitron-note-${newNote.id}`,
          });

          pushToast({
            kind: 'notes',
            title: 'NCERT Notes Ready!',
            body: `"${newNote.title}" (+30 XP) is saved with formulas & mind map.`,
            actionLabel: 'Read Now',
            onAction: () => {
              setLastCompletedNoteId(newNote.id);
              setScreen('notes');
            },
          });
        } else if (data.status === 'error') {
          completed = true;
          const errMsg = data.error || 'Could not finish generating notes. Please try again.';
          setPendingNoteJob(null);
          setNoteGenerationError(errMsg);
          clearPendingJobStorage(uid);
          pushToast({
            kind: 'error',
            title: 'Note Generation Failed',
            body: errMsg,
          });
        }
      } catch {
        // Transient network hiccup — keep polling
      }
    };

    void pollOnce();
    const timer = window.setInterval(() => {
      void pollOnce();
    }, 2500);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollOnce();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, pendingNoteJob, clearPendingJobStorage, pushToast]);

  const startBackgroundNoteGeneration = async (params: {
    topic: string;
    subject: string;
    chapterNumber?: number;
    useSearch?: boolean;
    imageBase64?: string;
    imageMimeType?: string;
  }): Promise<boolean> => {
    if (!user) return false;
    setNoteGenerationError('');
    const gradeNum = profileRef.current.grade.replace(/\D/g, '') || '10';
    try {
      const started = await postJson<NoteJobStatusResponse>('/api/notes/jobs', {
        topic: params.topic,
        subject: params.subject,
        grade: gradeNum,
        studentName: profileRef.current.name.split(' ')[0] || 'Student',
        vibe: profileRef.current.vibe,
        chapterNumber: params.chapterNumber,
        useSearch: params.useSearch ?? true,
        imageBase64: params.imageBase64,
        imageMimeType: params.imageMimeType,
      });

      const job: PendingNoteJob = {
        jobId: started.jobId,
        title: started.title || params.topic || 'Textbook Page',
        subject: started.subject || params.subject,
        grade: started.grade || gradeNum,
        chapterNumber: params.chapterNumber,
        startedAt: started.startedAt || Date.now(),
      };
      setPendingNoteJob(job);
      try {
        localStorage.setItem(`mitron_pending_note_job_${user.uid}`, JSON.stringify(job));
      } catch {
        // Ignore storage errors
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start note generation.';
      setNoteGenerationError(msg);
      return false;
    }
  };

  const clearNoteGenerationError = () => setNoteGenerationError('');
  const clearLastCompletedNoteId = () => setLastCompletedNoteId(null);

  const toggleMilestone = (milestoneId: string) => {
    const target = milestonesRef.current.find((m) => m.id === milestoneId);
    if (!target) return;
    const nextDone = !target.done;
    setMilestones((prev) => prev.map((m) => (m.id === milestoneId ? { ...m, done: nextDone } : m)));

    if (!user) return;
    updateDoc(doc(db, 'users', user.uid, 'milestones', milestoneId), {
      done: nextDone,
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/milestones/${milestoneId}`)
    );
  };

  const addMilestone = (text: string) => {
    const cleanText = clampStr(text, 200, 'Project step');
    const id = `ms-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setMilestones((prev) => [...prev, { id, text: cleanText, done: false }]);
    if (!user) return;
    setDoc(doc(db, 'users', user.uid, 'milestones', id), {
      ownerId: user.uid,
      text: cleanText,
      done: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) =>
      reportFirestoreError(err, OperationType.CREATE, `users/${user.uid}/milestones/${id}`)
    );
  };

  const deleteMilestone = (milestoneId: string) => {
    setMilestones((prev) => prev.filter((m) => m.id !== milestoneId));
    if (!user) return;
    deleteDoc(doc(db, 'users', user.uid, 'milestones', milestoneId)).catch((err) =>
      reportFirestoreError(err, OperationType.DELETE, `users/${user.uid}/milestones/${milestoneId}`)
    );
  };

  const addHomework = (item: HomeworkItem) => {
    const cleanId = sanitizeId(item.id, 'hw');
    const cleanHints = (item.hints || [])
      .map((h) => clampStr(h, 600, ''))
      .filter(Boolean)
      .slice(0, 6);
    if (cleanHints.length === 0) {
      cleanHints.push('Break down the question step by step.');
    }
    const cleanItem: HomeworkItem = {
      id: cleanId,
      dueLabel: clampStr(item.dueLabel, 60, 'Active'),
      subjectTag: clampStr(item.subjectTag, 80, 'Homework'),
      question: clampStr(item.question, 500, 'Homework problem'),
      hints: cleanHints,
    };

    setHomeworkList((prev) => [cleanItem, ...prev]);

    if (!user) return;
    const uid = user.uid;
    setDoc(doc(db, 'users', uid, 'homework', cleanId), {
      ownerId: uid,
      dueLabel: cleanItem.dueLabel,
      subjectTag: cleanItem.subjectTag,
      question: cleanItem.question,
      hints: cleanItem.hints,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.CREATE, `users/${uid}/homework/${cleanId}`));
  };

  const deleteHomework = (homeworkId: string) => {
    setHomeworkList((prev) => prev.filter((h) => h.id !== homeworkId));
    if (!user) return;
    deleteDoc(doc(db, 'users', user.uid, 'homework', homeworkId)).catch((err) =>
      reportFirestoreError(err, OperationType.DELETE, `users/${user.uid}/homework/${homeworkId}`)
    );
  };

  const addChatMessage = (msg: {
    mode: BuddyMode;
    role: 'user' | 'model';
    text: string;
    citation?: string;
    sources?: GroundingSource[];
  }) => {
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanText = clampStr(msg.text, 6000, '...');
    const cleanCitation = clampStr(msg.citation ?? '', 200, '');
    const cleanSources = msg.sources?.slice(0, 8);

    if (!user) return;
    const uid = user.uid;
    const payload: Record<string, unknown> = {
      ownerId: uid,
      mode: msg.mode,
      role: msg.role,
      text: cleanText,
      citation: cleanCitation,
      createdAt: serverTimestamp(),
    };
    if (cleanSources && cleanSources.length > 0) {
      payload.sources = cleanSources;
    }

    setDoc(doc(db, 'users', uid, 'chatMessages', id), payload).catch((err) =>
      reportFirestoreError(err, OperationType.CREATE, `users/${uid}/chatMessages/${id}`)
    );
  };

  const clearChatMode = async (mode: BuddyMode) => {
    if (!user) return;
    const uid = user.uid;
    const toDelete = chatRef.current.filter((m) => (m.mode ?? 'doubt') === mode);
    if (toDelete.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const m of toDelete) {
        batch.delete(doc(db, 'users', uid, 'chatMessages', m.id));
      }
      await batch.commit();
    } catch (err) {
      reportFirestoreError(err, OperationType.DELETE, `users/${uid}/chatMessages`);
    }
  };

  const addJournalEntry = (entry: { prompt: string; content: string; mood: number }) => {
    const cleanPrompt = clampStr(entry.prompt, 160, 'Daily Check-in');
    const cleanContent = clampStr(entry.content, 2000, '');
    if (!cleanContent) return;
    const cleanMood = Math.max(1, Math.min(5, Math.round(entry.mood)));
    const id = `jr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    if (!user) return;
    const uid = user.uid;
    setDoc(doc(db, 'users', uid, 'journal', id), {
      ownerId: uid,
      prompt: cleanPrompt,
      content: cleanContent,
      mood: cleanMood,
      createdAt: serverTimestamp(),
    }).catch((err) => reportFirestoreError(err, OperationType.CREATE, `users/${uid}/journal/${id}`));
  };

  const deleteJournalEntry = (entryId: string) => {
    setJournalEntries((prev) => prev.filter((e) => e.id !== entryId));
    if (!user) return;
    deleteDoc(doc(db, 'users', user.uid, 'journal', entryId)).catch((err) =>
      reportFirestoreError(err, OperationType.DELETE, `users/${user.uid}/journal/${entryId}`)
    );
  };

  const persistDailyLog = (
    dateKey: string,
    nextEntry: DailyLog,
    isExisting: boolean,
    xpDelta = 0
  ) => {
    const updatedMap = { ...dailyLogsRef.current, [dateKey]: nextEntry };
    const nextStreak = computeStreakFromLogs(updatedMap, getLocalDateKey());
    const nextXp = Math.max(0, Math.min(1000000, profileRef.current.xp + xpDelta));

    dailyLogsRef.current = updatedMap;
    setDailyLogs(updatedMap);
    setProfile((prev) => ({ ...prev, streakDays: nextStreak, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    const logRef = doc(db, 'users', uid, 'dailyLogs', dateKey);

    const writeLog = isExisting
      ? updateDoc(logRef, {
          used: nextEntry.used,
          journal: nextEntry.journal,
          prompt: nextEntry.prompt,
          mood: nextEntry.mood,
          updatedAt: serverTimestamp(),
        })
      : setDoc(logRef, {
          ownerId: uid,
          date: dateKey,
          used: nextEntry.used,
          journal: nextEntry.journal,
          prompt: nextEntry.prompt,
          mood: nextEntry.mood,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

    writeLog
      .then(() =>
        updateDoc(doc(db, 'users', uid), {
          streakDays: nextStreak,
          xp: nextXp,
          updatedAt: serverTimestamp(),
        })
      )
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: nextStreak,
        });
      })
      .catch((err) =>
        reportFirestoreError(
          err,
          isExisting ? OperationType.UPDATE : OperationType.CREATE,
          `users/${uid}/dailyLogs/${dateKey}`
        )
      );
  };

  const toggleDailyUse = (dateKey: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    const existing = dailyLogsRef.current[dateKey];
    const nextUsed = !existing?.used;
    const nextEntry: DailyLog = {
      date: dateKey,
      used: nextUsed,
      journal: existing?.journal ?? '',
      prompt: existing?.prompt ?? '',
      mood: existing?.mood ?? profileRef.current.moodValue,
      updatedAtMs: Date.now(),
    };
    const xpBonus = nextUsed && !existing ? 10 : 0;
    persistDailyLog(dateKey, nextEntry, Boolean(existing), xpBonus);
  };

  const saveDailyJournal = (
    dateKey: string,
    payload: { journal: string; prompt: string; mood: number; markUsed?: boolean }
  ) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    const existing = dailyLogsRef.current[dateKey];
    const cleanJournal = clampStr(payload.journal, 4000, '');
    const cleanPrompt = clampStr(payload.prompt, 160, 'Daily Reflection');
    const cleanMood = Math.max(1, Math.min(5, Math.round(payload.mood)));
    const nextEntry: DailyLog = {
      date: dateKey,
      used: payload.markUsed !== undefined ? payload.markUsed : existing?.used ?? true,
      journal: cleanJournal,
      prompt: cleanPrompt,
      mood: cleanMood,
      updatedAtMs: Date.now(),
    };
    const isFirstJournalOnDay = !existing?.journal && cleanJournal.length > 0;
    persistDailyLog(dateKey, nextEntry, Boolean(existing), isFirstJournalOnDay ? 15 : 0);
  };

  const deleteDailyJournal = (dateKey: string) => {
    const existing = dailyLogsRef.current[dateKey];
    if (!existing) return;
    const nextEntry: DailyLog = {
      ...existing,
      journal: '',
      prompt: '',
      updatedAtMs: Date.now(),
    };
    persistDailyLog(dateKey, nextEntry, true, 0);
  };

  const logFocusMinutes = (minutes: number, xpBonus = 20) => {
    const added = Math.max(1, Math.min(240, Math.round(minutes)));
    const nextFocus = Math.min(100000, profileRef.current.focusMinutes + added);
    const nextXp = Math.min(1000000, profileRef.current.xp + Math.max(0, Math.round(xpBonus)));
    setProfile((prev) => ({ ...prev, focusMinutes: nextFocus, xp: nextXp }));
    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      focusMinutes: nextFocus,
      xp: nextXp,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  const recordQuizResult = (topicTag: string, isCorrect: boolean) => {
    const cleanTopic = clampStr(topicTag, 60, 'General');
    const nextCorrect = Math.min(100000, profileRef.current.quizCorrect + (isCorrect ? 1 : 0));
    const nextTotal = Math.min(100000, profileRef.current.quizTotal + 1);
    const nextXp = Math.min(1000000, profileRef.current.xp + (isCorrect ? 15 : 5));

    const existingStats = [...profileRef.current.topicStats];
    const idx = existingStats.findIndex((s) => s.topic.toLowerCase() === cleanTopic.toLowerCase());
    if (idx >= 0) {
      existingStats[idx] = {
        topic: existingStats[idx].topic,
        correct: existingStats[idx].correct + (isCorrect ? 1 : 0),
        total: existingStats[idx].total + 1,
      };
    } else {
      existingStats.unshift({
        topic: cleanTopic,
        correct: isCorrect ? 1 : 0,
        total: 1,
      });
    }
    const nextStats = existingStats.slice(0, 15);

    setProfile((prev) => ({
      ...prev,
      xp: nextXp,
      quizCorrect: nextCorrect,
      quizTotal: nextTotal,
      topicStats: nextStats,
    }));

    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      quizCorrect: nextCorrect,
      quizTotal: nextTotal,
      topicStats: nextStats,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  const awardXp = (points: number) => {
    const nextXp = Math.max(0, Math.min(1000000, profileRef.current.xp + Math.round(points)));
    setProfile((prev) => ({ ...prev, xp: nextXp }));
    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  const markScamSolved = (scamId: string, points: number) => {
    const current = cyberRef.current;
    if (current.solvedScamIds.includes(scamId)) return;
    const nextSolved = [...current.solvedScamIds, clampStr(scamId, 120, 'scam')].slice(0, 50);
    const nextCyberXp = Math.min(100000, current.cyberXpEarned + points);
    const nextXp = Math.min(1000000, profileRef.current.xp + points);

    setSolvedScamIds(nextSolved);
    setCyberXpEarned(nextCyberXp);
    setProfile((prev) => ({ ...prev, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      cyberXpEarned: nextCyberXp,
      solvedScamIds: nextSolved,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  const completeSocialPrivacy = () => {
    const current = cyberRef.current;
    if (current.socialPrivacyCompleted) return;
    const nextCyberXp = Math.min(100000, current.cyberXpEarned + 40);
    const nextXp = Math.min(1000000, profileRef.current.xp + 40);

    setSocialPrivacyCompleted(true);
    setCyberXpEarned(nextCyberXp);
    setProfile((prev) => ({ ...prev, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      cyberXpEarned: nextCyberXp,
      socialPrivacyCompleted: true,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  const completePasswordMission = () => {
    const current = cyberRef.current;
    if (current.passwordMissionCompleted) return;
    const nextCyberXp = Math.min(100000, current.cyberXpEarned + 40);
    const nextXp = Math.min(1000000, profileRef.current.xp + 40);

    setPasswordMissionCompleted(true);
    setCyberXpEarned(nextCyberXp);
    setProfile((prev) => ({ ...prev, xp: nextXp }));

    if (!user) return;
    const uid = user.uid;
    updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      cyberXpEarned: nextCyberXp,
      passwordMissionCompleted: true,
      updatedAt: serverTimestamp(),
    })
      .then(() => {
        void syncLeaderboardDoc(uid, {
          displayName: profileRef.current.name,
          grade: profileRef.current.grade,
          xp: nextXp,
          streakDays: profileRef.current.streakDays,
        });
      })
      .catch((err) => reportFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
  };

  return (
    <MitronContext.Provider
      value={{
        authReady,
        user,
        gmailConnected,
        authLoading,
        authError,
        syncingData,
        signInWithGoogle,
        connectGmailAccount,
        signOutUser,
        screen,
        navigate,
        buddySeed,
        clearBuddySeed,
        mailSeed,
        clearMailSeed,
        profile,
        tasks,
        notes,
        homeworkList,
        milestones,
        chatMessages,
        journalEntries,
        dailyLogs,
        leaderboard,
        incomingFriendRequests,
        sentFriendRequests,
        friends,
        mySquads,
        squadInvites,
        pendingSocialCount,
        directChats,
        activeDirectChatId,
        setActiveDirectChatId,
        unreadChatCounts,
        totalUnreadMessages,
        openDirectChatWithFriend,
        subscribeDirectMessages,
        sendDirectMessage,
        notificationPermission,
        requestNotifications,
        toasts,
        dismissToast,
        pushToast,
        pendingNoteJob,
        noteGenerationError,
        clearNoteGenerationError,
        lastCompletedNoteId,
        clearLastCompletedNoteId,
        startBackgroundNoteGeneration,
        cyberXpEarned,
        solvedScamIds,
        socialPrivacyCompleted,
        passwordMissionCompleted,
        toggleTheme,
        setLanguage,
        toggleStudyReminders,
        toggleParentalDigest,
        updateMood,
        toggleTask,
        addTask,
        deleteTask,
        checkUsernameAvailable,
        completeOnboarding,
        updateProfileDetails,
        lookupStudentByUsername,
        sendFriendRequest,
        respondToFriendRequest,
        removeFriendOrRequest,
        createSquad,
        inviteFriendToSquad,
        respondToSquadInvite,
        leaveSquad,
        deleteSquad,
        subscribeSquadPosts,
        postSquadUpdate,
        saveExamTarget,
        saveProjectInfo,
        toggleNoteHighlight,
        toggleNoteBookmark,
        addGeneratedNote,
        deleteNote,
        toggleMilestone,
        addMilestone,
        deleteMilestone,
        addHomework,
        deleteHomework,
        addChatMessage,
        clearChatMode,
        addJournalEntry,
        deleteJournalEntry,
        toggleDailyUse,
        saveDailyJournal,
        deleteDailyJournal,
        logFocusMinutes,
        recordQuizResult,
        awardXp,
        markScamSolved,
        completeSocialPrivacy,
        completePasswordMission,
        refreshLeaderboard,
      }}
    >
      {children}
    </MitronContext.Provider>
  );
}

export function useMitron() {
  const ctx = useContext(MitronContext);
  if (!ctx) {
    throw new Error('useMitron must be used within MitronProvider');
  }
  return ctx;
}
