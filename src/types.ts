export type ScreenId =
  | 'onboarding'
  | 'home'
  | 'notes'
  | 'homework'
  | 'exams'
  | 'buddy'
  | 'chill'
  | 'cyber'
  | 'progress'
  | 'profile'
  | 'mail'
  | 'squads';

export type BuddyMode = 'doubt' | 'counsellor' | 'bestie';

export type GradeLevel = '6th' | '7th' | '8th' | '9th' | '10th' | '11th' | '12th';

export type StreamType = 'Science' | 'Commerce' | 'Humanities';

export type VibeType = 'hype' | 'chill';

export type LanguageCode = 'en' | 'hi';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface StudyTask {
  id: string;
  title: string;
  xp: number;
  done: boolean;
}

export interface NotePage {
  title: string;
  eli12: string;
  academic: string;
}

export interface FlashcardItem {
  question: string;
  answer: string;
}

export interface NoteChapter {
  id: string;
  grade: string;
  subject: string;
  chapterLabel: string;
  title: string;
  eli12Summary: string;
  academicSummary: string;
  pages?: NotePage[];
  keyReactionLabel: string;
  keyReactionFormula: string;
  formulas: { name: string; equation: string; notes?: string }[];
  mindMapTitle: string;
  mindMapBranches: string[];
  flashcardQuestion: string;
  flashcardAnswer: string;
  flashcards?: FlashcardItem[];
  sources?: GroundingSource[];
  highlighted: boolean;
  bookmarked: boolean;
}

export interface ProjectMilestone {
  id: string;
  text: string;
  done: boolean;
}

export interface HomeworkItem {
  id: string;
  dueLabel: string;
  subjectTag: string;
  question: string;
  hints: string[];
}

export interface ChatMessage {
  id: string;
  mode?: BuddyMode;
  role: 'user' | 'model';
  text: string;
  citation?: string;
  sources?: GroundingSource[];
  imagePreview?: string;
}

export interface JournalEntry {
  id: string;
  prompt: string;
  content: string;
  mood: number;
  createdAtMs: number;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  used: boolean;
  journal: string;
  prompt: string;
  mood: number;
  updatedAtMs: number;
}

export interface ScamScenario {
  id: string;
  sender: string;
  message: string;
  isScam: boolean;
  xp: number;
  category?: string;
  correctFeedback: string;
  wrongFeedback: string;
}

export interface TopicStat {
  topic: string;
  correct: number;
  total: number;
}

export interface UserProfile {
  name: string;
  username: string;
  school: string;
  grade: GradeLevel;
  stream: StreamType;
  subjects: string[];
  vibe: VibeType;
  xp: number;
  streakDays: number;
  moodValue: number;
  moodHistory: number[];
  darkMode: boolean;
  language: LanguageCode;
  studyReminders: boolean;
  parentalDigest: boolean;
  onboarded: boolean;
  focusMinutes: number;
  quizCorrect: number;
  quizTotal: number;
  examName: string;
  examDate: string;
  projectTitle: string;
  projectDueDate: string;
  topicStats: TopicStat[];
}

export interface LeaderboardEntry {
  id: string;
  displayName: string;
  grade: GradeLevel;
  xp: number;
  streakDays: number;
  isUser?: boolean;
}

export interface MailComposeSeed {
  to?: string;
  subject?: string;
  body?: string;
}

export interface PublicStudentCard {
  uid: string;
  username: string;
  displayName: string;
  school: string;
  grade: GradeLevel;
  xp: number;
  streakDays: number;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromName: string;
  fromGrade: GradeLevel;
  fromSchool: string;
  toUid: string;
  toUsername: string;
  toName: string;
  toGrade: GradeLevel;
  toSchool: string;
  status: FriendRequestStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SquadMemberInfo {
  uid: string;
  username: string;
  name: string;
  grade: GradeLevel;
  school: string;
}

export interface StudySquad {
  id: string;
  name: string;
  tagline: string;
  ownerId: string;
  ownerUsername: string;
  grade: GradeLevel;
  memberIds: string[];
  memberProfiles: SquadMemberInfo[];
  inviteUids: string[];
  inviteProfiles: SquadMemberInfo[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SquadPost {
  id: string;
  squadId: string;
  authorUid: string;
  authorUsername: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

export interface DirectChatParticipant {
  uid: string;
  username: string;
  name: string;
}

export interface DirectChat {
  id: string;
  participants: string[];
  participantInfo: DirectChatParticipant[];
  lastMessageText: string;
  lastMessageSenderUid: string;
  lastMessageSenderName: string;
  lastMessageAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DirectMessage {
  id: string;
  chatId: string;
  senderUid: string;
  senderUsername: string;
  senderName: string;
  text: string;
  createdAtMs: number;
}

export interface PendingNoteJob {
  jobId: string;
  title: string;
  subject: string;
  grade: string;
  chapterNumber?: number;
  startedAt: number;
}

export interface AppToast {
  id: string;
  title: string;
  body: string;
  kind: 'message' | 'notes' | 'info' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

