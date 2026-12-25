/**
 * Phase 0 Security TDD Specification for Mitron Firestore Rules.
 * Verifies all 12 "Dirty Dozen" payloads against the Eight Pillars invariants.
 * Designed for execution with @firebase/rules-unit-testing against the Firestore emulator.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-user profile read (PII leak)',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'get',
    path: '/users/user_a',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket users collection list scrape',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Owner spoofing on task create',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/tasks/task_1',
    payload: { ownerId: 'user_b', title: 'Spoofed', xp: 30, done: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field injection (isAdmin)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a',
    payload: { ownerId: 'user_a', name: 'Aarav', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email write attempt',
    actorUid: 'user_a',
    emailVerified: false,
    operation: 'create',
    path: '/users/user_a/tasks/task_2',
    payload: { ownerId: 'user_a', title: 'Unverified', xp: 20, done: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned subcollection write without parent user doc',
    actorUid: 'orphan_user',
    emailVerified: true,
    operation: 'create',
    path: '/users/orphan_user/tasks/task_1',
    payload: { ownerId: 'orphan_user', title: 'Orphan task', xp: 10, done: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path variable ID poisoning',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/tasks/bad$$id!@#',
    payload: { ownerId: 'user_a', title: 'Bad ID', xp: 10, done: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt tampering on update',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/tasks/task_1',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client forged timestamp on create',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/milestones/m_1',
    payload: { ownerId: 'user_a', text: 'Forge time', done: false, createdAt: 12345 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value poisoning oversized title string on update',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/tasks/task_1',
    payload: { title: 'A'.repeat(300) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Array exhaustion on subjects list',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a',
    payload: { subjects: Array.from({ length: 25 }, (_, i) => `Subject_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Reading private leaderboard entry by another user',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'get',
    path: '/leaderboard/user_a_private',
    expected: 'PERMISSION_DENIED',
  },
];
