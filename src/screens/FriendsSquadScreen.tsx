import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MotionOrbitalHero,
  MotionStaggerItem,
  MotionStaggerList,
  SPRING_TACTILE,
} from '../components/MotionPrimitives';
import {
  AcceptedFriend,
  getDirectChatId,
  normalizeUsername,
  useMitron,
} from '../context/MitronContext';
import { DirectMessage, PublicStudentCard, SquadMemberInfo, SquadPost } from '../types';

type SocialTab = 'friends' | 'chats' | 'requests' | 'squads';

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function FriendsSquadScreen() {
  const {
    user,
    profile,
    friends,
    incomingFriendRequests,
    sentFriendRequests,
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
    navigate,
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
  } = useMitron();

  const [tab, setTab] = useState<SocialTab>(
    activeDirectChatId
      ? 'chats'
      : totalUnreadMessages > 0
      ? 'chats'
      : pendingSocialCount > 0
      ? 'requests'
      : mySquads.length > 0
      ? 'squads'
      : 'friends'
  );
  const [copied, setCopied] = useState(false);

  // Friend search state
  const [searchHandle, setSearchHandle] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<PublicStudentCard | null>(null);
  const [searchMessage, setSearchMessage] = useState<{ text: string; tone: 'ok' | 'err' | 'info' } | null>(
    null
  );
  const [sendingReq, setSendingReq] = useState(false);

  // Create squad state
  const [showCreateSquad, setShowCreateSquad] = useState(false);
  const [squadName, setSquadName] = useState('');
  const [squadTagline, setSquadTagline] = useState('');
  const [selectedInviteUids, setSelectedInviteUids] = useState<string[]>([]);
  const [creatingSquad, setCreatingSquad] = useState(false);
  const [squadFeedback, setSquadFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(
    null
  );

  // Active squad room & live posts
  const [activeSquadId, setActiveSquadId] = useState<string | null>(null);
  const [squadPosts, setSquadPosts] = useState<SquadPost[]>([]);
  const [postDraft, setPostDraft] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);

  // Direct Messaging (1-on-1 friend texting) state
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [dmDraft, setDmDraft] = useState('');
  const [sendingDm, setSendingDm] = useState(false);
  const [dmError, setDmError] = useState('');
  const [openingChatUid, setOpeningChatUid] = useState<string | null>(null);
  const dmScrollEndRef = useRef<HTMLDivElement | null>(null);

  const selectedSquad = mySquads.find((s) => s.id === activeSquadId) || mySquads[0] || null;
  const resolvedSquadId = selectedSquad?.id ?? null;

  // Clear active direct chat on unmount so future messages from that friend trigger notifications
  useEffect(() => {
    return () => {
      setActiveDirectChatId(null);
    };
  }, [setActiveDirectChatId]);

  // If user jumped here from a "Reply" toast notification, focus the Chats tab
  useEffect(() => {
    if (activeDirectChatId) {
      setTab('chats');
    }
  }, [activeDirectChatId]);

  useEffect(() => {
    if (!resolvedSquadId) {
      setSquadPosts([]);
      return;
    }
    const unsub = subscribeSquadPosts(resolvedSquadId, setSquadPosts);
    return () => unsub();
  }, [resolvedSquadId, subscribeSquadPosts]);

  // Subscribe to live 1-on-1 messages when an active chat exists in Firestore
  const hasActiveDirectChatDoc = directChats.some((c) => c.id === activeDirectChatId);
  useEffect(() => {
    if (!activeDirectChatId || !hasActiveDirectChatDoc) {
      setDirectMessages([]);
      return;
    }
    const unsub = subscribeDirectMessages(activeDirectChatId, setDirectMessages);
    return () => unsub();
  }, [activeDirectChatId, hasActiveDirectChatDoc, subscribeDirectMessages]);

  useEffect(() => {
    if (directMessages.length > 0) {
      dmScrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [directMessages.length]);

  const copyMyHandle = () => {
    if (!profile.username) return;
    navigator.clipboard?.writeText(`@${profile.username}`).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSearchStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeUsername(searchHandle);
    setSearchResult(null);
    if (clean.length < 3) {
      setSearchMessage({
        text: 'Enter at least 3 characters (letters, numbers, or _).',
        tone: 'err',
      });
      return;
    }
    setSearching(true);
    setSearchMessage(null);
    const found = await lookupStudentByUsername(clean);
    setSearching(false);
    if (!found) {
      setSearchMessage({
        text: `No student found with @${clean}. Double-check spelling or ask them to claim their @username!`,
        tone: 'info',
      });
      return;
    }
    setSearchResult(found);
  };

  const handleSendFriendRequest = async (target: PublicStudentCard) => {
    setSendingReq(true);
    const res = await sendFriendRequest(target);
    setSendingReq(false);
    setSearchMessage({ text: res.message, tone: res.ok ? 'ok' : 'err' });
    if (res.ok) {
      setSearchResult(null);
      setSearchHandle('');
    }
  };

  const toggleFriendSelectionForSquad = (uid: string) => {
    setSelectedInviteUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    setSquadFeedback(null);
    setCreatingSquad(true);
    const invitedFriends: SquadMemberInfo[] = friends
      .filter((f) => selectedInviteUids.includes(f.uid))
      .map((f) => ({
        uid: f.uid,
        username: f.username,
        name: f.name,
        grade: f.grade,
        school: f.school,
      }));
    const res = await createSquad({
      name: squadName,
      tagline: squadTagline,
      invitedFriends,
    });
    setCreatingSquad(false);
    setSquadFeedback({ text: res.message, tone: res.ok ? 'ok' : 'err' });
    if (res.ok) {
      setSquadName('');
      setSquadTagline('');
      setSelectedInviteUids([]);
      setShowCreateSquad(false);
      if (res.squadId) {
        setActiveSquadId(res.squadId);
      }
      setTab('squads');
    }
  };

  const handleInviteFriendToActiveSquad = async (friend: AcceptedFriend) => {
    if (!selectedSquad) return;
    const res = await inviteFriendToSquad(selectedSquad.id, {
      uid: friend.uid,
      username: friend.username,
      name: friend.name,
      grade: friend.grade,
      school: friend.school,
    });
    setSquadFeedback({ text: res.message, tone: res.ok ? 'ok' : 'err' });
  };

  const handlePostSquadUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSquad || !postDraft.trim()) return;
    setPostingUpdate(true);
    await postSquadUpdate(selectedSquad.id, postDraft.trim());
    setPostDraft('');
    setPostingUpdate(false);
  };

  const handleOpenFriendChat = async (friend: { uid: string; username: string; name: string }) => {
    setDmError('');
    setOpeningChatUid(friend.uid);
    const chatId = await openDirectChatWithFriend(friend);
    setOpeningChatUid(null);
    if (chatId) {
      setTab('chats');
    }
  };

  // Build unified list of chat threads (existing directChats + accepted friends without a thread yet)
  const chatThreadItems = (() => {
    if (!user) return [];
    const seenUids = new Set<string>();
    const list: Array<{
      chatId: string;
      friend: { uid: string; username: string; name: string; grade?: string; school?: string };
      lastMessageText: string;
      lastMessageAtMs: number;
      unread: number;
    }> = [];

    for (const c of directChats) {
      const otherUid = c.participants.find((id) => id !== user.uid) || '';
      if (!otherUid || seenUids.has(otherUid)) continue;
      seenUids.add(otherUid);
      const fromFriends = friends.find((f) => f.uid === otherUid);
      const fromInfo = c.participantInfo.find((p) => p.uid === otherUid);
      list.push({
        chatId: c.id,
        friend: {
          uid: otherUid,
          username: fromFriends?.username || fromInfo?.username || 'friend',
          name: fromFriends?.name || fromInfo?.name || 'Study Friend',
          grade: fromFriends?.grade,
          school: fromFriends?.school,
        },
        lastMessageText: c.lastMessageText,
        lastMessageAtMs: c.lastMessageAtMs,
        unread: unreadChatCounts[c.id] ?? 0,
      });
    }

    for (const f of friends) {
      if (seenUids.has(f.uid)) continue;
      seenUids.add(f.uid);
      const cid = getDirectChatId(user.uid, f.uid);
      list.push({
        chatId: cid,
        friend: {
          uid: f.uid,
          username: f.username,
          name: f.name,
          grade: f.grade,
          school: f.school,
        },
        lastMessageText: '',
        lastMessageAtMs: 0,
        unread: unreadChatCounts[cid] ?? 0,
      });
    }

    return list;
  })();

  const activeThread =
    chatThreadItems.find((item) => item.chatId === activeDirectChatId) || null;

  const handleSendDirectMessage = async (e: React.FormEvent, quickText?: string) => {
    e.preventDefault();
    if (!activeThread || !activeDirectChatId) return;
    const content = (quickText ?? dmDraft).trim();
    if (!content) return;
    setDmError('');
    setSendingDm(true);
    const res = await sendDirectMessage(activeDirectChatId, activeThread.friend, content);
    setSendingDm(false);
    if (!res.ok) {
      setDmError(res.error || 'Could not send message.');
    } else if (!quickText) {
      setDmDraft('');
    }
  };

  const gradeNum = profile.grade.replace(/\D/g, '') || '10';
  const totalRequestsTabCount = incomingFriendRequests.length + squadInvites.length;

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-headline-md sm:text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface truncate">
              Friends &amp; Study Squads
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Add classmates by @username &amp; grind NCERT together
            </p>
          </div>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          transition={SPRING_TACTILE}
          onClick={() => {
            setTab('squads');
            setShowCreateSquad(true);
          }}
          className="min-h-[40px] px-3.5 py-2 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md inline-flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">group_add</span>
          <span className="hidden sm:inline">New Squad</span>
        </motion.button>
      </header>

      {/* My Student Handle Hero Card */}
      <section className="mitron-hero-gradient relative overflow-hidden rounded-2xl p-gutter-lg text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <MotionOrbitalHero size={72} className="shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center">
                <span
                  className="material-symbols-outlined text-[26px] text-white"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  groups
                </span>
              </div>
            </MotionOrbitalHero>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-label text-label-sm text-white/80 uppercase tracking-wider">
                Your Shareable Student ID
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-headline-sm font-bold truncate">
                  {profile.username ? `@${profile.username}` : 'No @username yet'}
                </span>
                {profile.username ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    transition={SPRING_TACTILE}
                    onClick={copyMyHandle}
                    className="px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 font-label text-label-sm inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {copied ? 'check' : 'content_copy'}
                    </span>
                    {copied ? 'Copied!' : 'Copy'}
                  </motion.button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('onboarding')}
                    className="px-3 py-1 rounded-full bg-lime text-slate-950 font-label text-label-sm font-semibold cursor-pointer"
                  >
                    Claim @username
                  </button>
                )}
              </div>
              <span className="font-body text-body-sm text-white/90 truncate">
                Class {gradeNum} CBSE{profile.school ? ` • ${profile.school}` : ''}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:w-auto">
            <div className="px-3 py-2 rounded-xl bg-white/15 text-center">
              <span className="font-mono text-headline-sm font-bold block tabular-nums">
                {friends.length}
              </span>
              <span className="font-label text-[11px] text-white/85">Friends</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/15 text-center">
              <span className="font-mono text-headline-sm font-bold block tabular-nums">
                {mySquads.length}
              </span>
              <span className="font-label text-[11px] text-white/85">Squads</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/15 text-center">
              <span className="font-mono text-headline-sm font-bold block tabular-nums">
                {profile.xp}
              </span>
              <span className="font-label text-[11px] text-white/85">Your XP</span>
            </div>
          </div>
        </div>
      </section>

      {/* Find & Add Friend by @username */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-electric-purple">
              person_search
            </span>
            Add a Friend by @username
          </h2>
        </div>

        <form onSubmit={(e) => void handleSearchStudent(e)} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 flex items-center">
            <span className="absolute left-3.5 font-mono text-body-md font-bold text-light-primary dark:text-dark-primary">
              @
            </span>
            <input
              type="text"
              value={searchHandle}
              onChange={(e) => setSearchHandle(normalizeUsername(e.target.value))}
              placeholder="Type your friend's exact username (e.g. rohan_9b)"
              maxLength={20}
              className="w-full min-h-[46px] pl-8 pr-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 font-mono text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
            />
          </div>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            transition={SPRING_TACTILE}
            disabled={searching || searchHandle.length < 3}
            className="min-h-[46px] px-5 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">search</span>
            {searching ? 'Finding...' : 'Find Friend'}
          </motion.button>
        </form>

        <AnimatePresence mode="wait">
          {searchResult && (
            <motion.div
              key={searchResult.uid}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_TACTILE}
              className="p-gutter-md rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-electric-purple/30 dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-headline text-headline-sm flex items-center justify-center shrink-0">
                  {searchResult.displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-headline text-body-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                      {searchResult.displayName}
                    </span>
                    <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                      @{searchResult.username}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                    Class {searchResult.grade.replace(/\D/g, '')}
                    {searchResult.school ? ` • ${searchResult.school}` : ''} • {searchResult.xp} XP •{' '}
                    {searchResult.streakDays}d streak
                  </span>
                </div>
              </div>

              {searchResult.uid === user?.uid ? (
                <span className="px-3 py-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant self-start sm:self-center">
                  That&apos;s You
                </span>
              ) : friends.some((f) => f.uid === searchResult.uid) ? (
                <span className="px-3 py-1.5 rounded-full bg-mint-container text-on-mint-container font-label text-label-sm inline-flex items-center gap-1 self-start sm:self-center">
                  <span className="material-symbols-outlined text-[15px]">check_circle</span>
                  Already Friends
                </span>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_TACTILE}
                  disabled={sendingReq}
                  onClick={() => void handleSendFriendRequest(searchResult)}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">person_add</span>
                  {sendingReq ? 'Sending...' : 'Send Request'}
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {searchMessage && (
          <div
            className={`px-3.5 py-2.5 rounded-xl font-body text-body-sm flex items-center gap-2 ${
              searchMessage.tone === 'ok'
                ? 'bg-mint-container/50 text-on-mint-container dark:bg-mint/15 dark:text-mint'
                : searchMessage.tone === 'err'
                ? 'bg-light-error-container/70 text-light-on-error-container dark:bg-dark-error-container/40 dark:text-dark-on-error-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[18px] shrink-0">
              {searchMessage.tone === 'ok'
                ? 'check_circle'
                : searchMessage.tone === 'err'
                ? 'error'
                : 'info'}
            </span>
            <span>{searchMessage.text}</span>
          </div>
        )}
      </section>

      {/* Animated Segmented Tabs */}
      <div className="p-1.5 rounded-2xl bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/70 grid grid-cols-4 gap-1">
        {(
          [
            { id: 'friends' as SocialTab, label: 'Friends', count: friends.length, icon: 'diversity_3' },
            { id: 'chats' as SocialTab, label: 'Chats', count: totalUnreadMessages, icon: 'chat' },
            {
              id: 'requests' as SocialTab,
              label: 'Requests',
              count: totalRequestsTabCount,
              icon: 'notifications_active',
            },
            { id: 'squads' as SocialTab, label: 'Squads', count: mySquads.length, icon: 'groups' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id !== 'chats') {
                  setActiveDirectChatId(null);
                }
              }}
              className={`relative min-h-[44px] px-1.5 sm:px-3 py-2 rounded-xl flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'text-white'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mitron-squad-tab-pill"
                  transition={SPRING_TACTILE}
                  className="absolute inset-0 rounded-xl bg-light-primary dark:bg-dark-primary-container shadow-md"
                />
              )}
              <span className="relative z-10 material-symbols-outlined text-[18px] hidden sm:inline">
                {item.icon}
              </span>
              <span className="relative z-10 font-label text-label-sm sm:text-label-md">{item.label}</span>
              {item.count > 0 && (
                <span
                  className={`relative z-10 px-1.5 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                    active
                      ? 'bg-white/25 text-white'
                      : item.id === 'requests' || item.id === 'chats'
                      ? 'bg-hot-pink text-white'
                      : 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FRIENDS ROSTER */}
      {tab === 'friends' && (
        <MotionStaggerList className="flex flex-col gap-gutter-md">
          {friends.length === 0 ? (
            <div className="card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-8 text-center flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-electric-purple/15 text-electric-purple flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]">diversity_3</span>
              </div>
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                No study friends yet
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                Share your handle{' '}
                <span className="font-mono text-light-primary dark:text-dark-primary">
                  @{profile.username || 'username'}
                </span>{' '}
                with classmates or search their <span className="font-mono">@username</span> above to send a friend request!
              </p>
            </div>
          ) : (
            friends.map((friend, idx) => (
              <MotionStaggerItem key={friend.uid}>
                <div className="card-3d card-3d-hover rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-mono text-label-md font-bold text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-headline text-headline-sm flex items-center justify-center shrink-0">
                      {friend.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline text-body-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                          {friend.name}
                        </span>
                        <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                          @{friend.username}
                        </span>
                      </div>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                        Class {friend.grade.replace(/\D/g, '')}
                        {friend.school ? ` • ${friend.school}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-electric-purple/15 text-light-primary dark:text-dark-primary font-mono text-label-sm font-semibold tabular-nums">
                        {friend.xp} XP
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-mint-container/60 text-on-mint-container dark:bg-mint/15 dark:text-mint font-mono text-label-sm tabular-nums">
                        {friend.streakDays}d
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={openingChatUid === friend.uid}
                        onClick={() => void handleOpenFriendChat(friend)}
                        className="min-h-[36px] px-3.5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-sm inline-flex items-center gap-1 cursor-pointer shadow-sm disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[16px]">chat</span>
                        {openingChatUid === friend.uid ? 'Opening...' : 'Text'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInviteUids([friend.uid]);
                          setTab('squads');
                          setShowCreateSquad(true);
                        }}
                        title="Start a Study Squad with this friend"
                        className="min-h-[36px] px-3 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer"
                      >
                        Squad Up
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeFriendOrRequest(friend.requestId)}
                        aria-label={`Remove ${friend.name}`}
                        className="w-8 h-8 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">person_remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              </MotionStaggerItem>
            ))
          )}
        </MotionStaggerList>
      )}

      {/* TAB 2: DIRECT FRIEND TEXTING (REAL-TIME 1-ON-1 CHAT) */}
      {tab === 'chats' && (
        <div className="flex flex-col gap-gutter-md">
          {/* Notification Permission Prompt Card for Text Alerts */}
          {notificationPermission === 'default' && (
            <div className="rounded-2xl bg-light-primary-container/50 dark:bg-dark-primary-container/40 border border-electric-purple/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-light-primary dark:bg-dark-primary-container text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">notifications_active</span>
                </span>
                <div className="min-w-0">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface block">
                    Get notified when friends text you
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                    Enable notifications so you never miss a friend&apos;s message or study sprint invite.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void requestNotifications()}
                className="min-h-[40px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md cursor-pointer shrink-0 self-start sm:self-center"
              >
                Enable Notifications
              </button>
            </div>
          )}

          {chatThreadItems.length === 0 ? (
            <div className="rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-8 text-center flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-sky-blue/15 text-sky-blue flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]">chat</span>
              </div>
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                No friend chats yet
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                Add classmates by their <span className="font-mono">@username</span> above — once they accept, tap <strong>Text</strong> to start messaging in real time!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-gutter-md">
              {/* Left: Friends & Conversation List */}
              <section className="lg:col-span-2 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-3 flex flex-col gap-2">
                <div className="px-2 py-1 flex items-center justify-between">
                  <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Messages ({chatThreadItems.length})
                  </span>
                  {notificationPermission === 'granted' && (
                    <span className="px-2 py-0.5 rounded-full bg-mint-container/70 text-on-mint-container dark:bg-mint/20 dark:text-mint font-label text-[11px] inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px]">notifications_active</span>
                      Alerts On
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                  {chatThreadItems.map((item) => {
                    const selected = activeDirectChatId === item.chatId;
                    return (
                      <button
                        key={item.chatId}
                        type="button"
                        onClick={() => void handleOpenFriendChat(item.friend)}
                        className={`w-full p-2.5 rounded-xl text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/50 border border-electric-purple/50'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-high hover:border-electric-purple/40 border border-transparent'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-headline text-body-lg flex items-center justify-center shrink-0">
                          {item.friend.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface font-semibold truncate">
                              {item.friend.name}
                            </span>
                            {item.lastMessageAtMs > 0 && (
                              <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                                {formatRelativeTime(item.lastMessageAtMs)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {item.lastMessageText || `@${item.friend.username} • Tap to say hi`}
                            </span>
                            {item.unread > 0 && (
                              <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-hot-pink text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                                {item.unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Right: Active 1-on-1 Chat Room */}
              <section className="lg:col-span-3 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-md flex flex-col gap-3 min-h-[400px]">
                {!activeThread ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 p-6">
                    <span className="material-symbols-outlined text-[40px] text-electric-purple/70">
                      forum
                    </span>
                    <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                      Pick a friend to start texting
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                      Messages sync in real time and notify your friend even if they&apos;re studying on another screen.
                    </span>
                  </div>
                ) : (
                  <>
                    {/* Chat Header */}
                    <div className="pb-2.5 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/50 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-headline text-body-lg flex items-center justify-center shrink-0">
                          {activeThread.friend.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-headline text-body-lg font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                              {activeThread.friend.name}
                            </span>
                            <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                              @{activeThread.friend.username}
                            </span>
                          </div>
                          <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                            {activeThread.friend.grade
                              ? `Class ${activeThread.friend.grade.replace(/\D/g, '')}`
                              : 'Study Friend'}
                            {activeThread.friend.school ? ` • ${activeThread.friend.school}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-mint-container/60 dark:bg-mint/15 text-on-mint-container dark:text-mint font-label text-[11px] shrink-0">
                        Live Chat
                      </span>
                    </div>

                    {/* Message Feed */}
                    <div className="flex-1 flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1 py-1">
                      {directMessages.length === 0 ? (
                        <div className="my-auto flex flex-col items-center gap-3 text-center py-6">
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Say hi to {activeThread.friend.name} or tap a quick starter:
                          </span>
                          <div className="flex flex-wrap justify-center gap-1.5">
                            {[
                              'Hey! Which chapter are you studying today?',
                              'Want to do a 25-min study sprint together?',
                              'Can we quiz each other on NCERT?',
                            ].map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                disabled={sendingDm}
                                onClick={(e) => void handleSendDirectMessage(e, prompt)}
                                className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-label-sm text-light-primary dark:text-dark-primary hover:border-electric-purple cursor-pointer"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        directMessages.map((msg) => {
                          const isMine = msg.senderUid === user?.uid;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col max-w-[85%] ${
                                isMine ? 'self-end items-end' : 'self-start items-start'
                              }`}
                            >
                              <div
                                className={`px-3.5 py-2.5 rounded-2xl break-words ${
                                  isMine
                                    ? 'bg-light-primary dark:bg-dark-primary-container text-white rounded-br-sm shadow-sm'
                                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/50 dark:border-dark-outline-variant/60 text-light-on-surface dark:text-dark-on-surface rounded-bl-sm'
                                }`}
                              >
                                <p className="font-body text-body-md whitespace-pre-wrap">{msg.text}</p>
                              </div>
                              <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 px-1">
                                {formatRelativeTime(msg.createdAtMs)}
                              </span>
                            </div>
                          );
                        })
                      )}
                      <div ref={dmScrollEndRef} />
                    </div>

                    {dmError && (
                      <div className="px-3 py-2 rounded-lg bg-light-error-container/70 dark:bg-dark-error-container/50 text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm">
                        {dmError}
                      </div>
                    )}

                    {/* Message Composer */}
                    <form
                      onSubmit={(e) => void handleSendDirectMessage(e)}
                      className="flex items-center gap-2 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50"
                    >
                      <input
                        type="text"
                        value={dmDraft}
                        onChange={(e) => setDmDraft(e.target.value)}
                        placeholder={`Message @${activeThread.friend.username}...`}
                        maxLength={1000}
                        className="flex-1 min-h-[44px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                      />
                      <button
                        type="submit"
                        disabled={sendingDm || !dmDraft.trim()}
                        className="min-h-[44px] px-4 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform disabled:opacity-50 shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]">send</span>
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </form>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FRIEND REQUESTS & SQUAD INVITES */}
      {tab === 'requests' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Incoming Friend Requests */}
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Incoming Friend Requests ({incomingFriendRequests.length})
            </h2>
            {incomingFriendRequests.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/70 p-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No pending friend requests right now.
              </div>
            ) : (
              incomingFriendRequests.map((req) => (
                <div
                  key={req.id}
                  className="card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-electric-purple/40 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-headline text-body-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                        {req.fromName}
                      </span>
                      <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                        @{req.fromUsername}
                      </span>
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Class {req.fromGrade.replace(/\D/g, '')}
                      {req.fromSchool ? ` • ${req.fromSchool}` : ''} • wants to connect
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_TACTILE}
                      onClick={() => void respondToFriendRequest(req.id, true)}
                      className="min-h-[38px] px-4 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md cursor-pointer"
                    >
                      Accept (+15 XP)
                    </motion.button>
                    <button
                      type="button"
                      onClick={() => void respondToFriendRequest(req.id, false)}
                      className="min-h-[38px] px-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Pending Study Squad Invites */}
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Study Squad Invites ({squadInvites.length})
            </h2>
            {squadInvites.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/70 p-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No squad invitations waiting.
              </div>
            ) : (
              squadInvites.map((sq) => (
                <div
                  key={sq.id}
                  className="card-3d rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-sky-blue/40 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-headline text-body-lg font-bold text-light-on-surface dark:text-dark-on-surface block">
                      {sq.name}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      {sq.tagline} • Invited by @{sq.ownerUsername} • {sq.memberIds.length} members
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_TACTILE}
                      onClick={() => {
                        void respondToSquadInvite(sq.id, true);
                        setActiveSquadId(sq.id);
                        setTab('squads');
                      }}
                      className="min-h-[38px] px-4 rounded-full bg-mint text-slate-950 font-label text-label-md font-semibold cursor-pointer"
                    >
                      Join Squad (+20 XP)
                    </motion.button>
                    <button
                      type="button"
                      onClick={() => void respondToSquadInvite(sq.id, false)}
                      className="min-h-[38px] px-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Sent Friend Requests */}
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Sent Requests ({sentFriendRequests.length})
            </h2>
            {sentFriendRequests.length === 0 ? (
              <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/70 p-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                You haven&apos;t sent any outgoing requests yet.
              </div>
            ) : (
              sentFriendRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-md flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {req.toName}{' '}
                      <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                        @{req.toUsername}
                      </span>
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                      Waiting for them to accept
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeFriendOrRequest(req.id)}
                    className="min-h-[34px] px-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-error dark:text-dark-error font-label text-label-sm cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 3: STUDY SQUADS */}
      {tab === 'squads' && (
        <div className="flex flex-col gap-gutter-lg">
          {squadFeedback && (
            <div
              className={`px-4 py-3 rounded-xl font-body text-body-sm flex items-center justify-between gap-2 ${
                squadFeedback.tone === 'ok'
                  ? 'bg-mint-container/50 text-on-mint-container dark:bg-mint/15 dark:text-mint'
                  : 'bg-light-error-container/70 text-light-on-error-container dark:bg-dark-error-container/40 dark:text-dark-on-error-container'
              }`}
            >
              <span>{squadFeedback.text}</span>
              <button
                type="button"
                onClick={() => setSquadFeedback(null)}
                className="cursor-pointer opacity-75 hover:opacity-100"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          )}

          {/* Create Study Squad Composer */}
          <AnimatePresence>
            {showCreateSquad && (
              <motion.form
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={SPRING_TACTILE}
                onSubmit={(e) => void handleCreateSquad(e)}
                className="card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 border-electric-purple/50 p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                    Create a Study Squad (+25 XP)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowCreateSquad(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <input
                    type="text"
                    value={squadName}
                    onChange={(e) => setSquadName(e.target.value)}
                    placeholder="Squad Name (e.g. Ganita Manjari Legends)"
                    maxLength={60}
                    className="min-h-[44px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                  />
                  <input
                    type="text"
                    value={squadTagline}
                    onChange={(e) => setSquadTagline(e.target.value)}
                    placeholder="Goal / Motto (e.g. 2 chapters daily before finals)"
                    maxLength={140}
                    className="min-h-[44px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Invite Accepted Friends ({selectedInviteUids.length} selected)
                  </span>
                  {friends.length === 0 ? (
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No accepted friends yet — you can create the squad now and invite friends once they accept!
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {friends.map((f) => {
                        const checked = selectedInviteUids.includes(f.uid);
                        return (
                          <button
                            key={f.uid}
                            type="button"
                            onClick={() => toggleFriendSelectionForSquad(f.uid)}
                            className={`px-3 py-1.5 rounded-full font-label text-label-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              checked
                                ? 'bg-electric-purple text-white'
                                : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {checked ? 'check_circle' : 'add'}
                            </span>
                            @{f.username}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_TACTILE}
                    disabled={creatingSquad || squadName.trim().length < 2}
                    className="min-h-[42px] px-5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md cursor-pointer disabled:opacity-50"
                  >
                    {creatingSquad ? 'Creating Squad...' : 'Create Squad & Send Invites'}
                  </motion.button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {mySquads.length === 0 ? (
            <div className="card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-8 text-center flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-hot-pink/15 text-hot-pink flex items-center justify-center">
                <span className="material-symbols-outlined text-[34px]">groups</span>
              </div>
              <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Launch your first Study Squad
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                Create a squad for your class or subject, invite friends by username, and post daily chapter check-ins together.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateSquad(true)}
                className="min-h-[44px] px-5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-lg cursor-pointer"
              >
                + Create Study Squad
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {/* Squad Selector Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {mySquads.map((sq) => {
                  const active = selectedSquad?.id === sq.id;
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      onClick={() => setActiveSquadId(sq.id)}
                      className={`px-4 py-2 rounded-full font-label text-label-md whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                        active
                          ? 'bg-light-primary dark:bg-dark-primary-container text-white shadow-md'
                          : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      <span>{sq.name}</span>
                      <span className="font-mono text-[11px] opacity-80">
                        ({sq.memberIds.length})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Squad Room */}
              {selectedSquad && (
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-gutter-lg">
                  {/* Left: Members & Invites */}
                  <section className="lg:col-span-2 card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                          {selectedSquad.name}
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {selectedSquad.tagline}
                        </p>
                      </div>
                      {selectedSquad.ownerId === user?.uid ? (
                        <button
                          type="button"
                          onClick={() => void deleteSquad(selectedSquad.id)}
                          title="Delete Squad"
                          className="w-8 h-8 rounded-full text-light-error dark:text-dark-error hover:bg-light-error/10 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void leaveSquad(selectedSquad.id)}
                          className="px-2.5 py-1 rounded-full text-light-error dark:text-dark-error font-label text-label-sm cursor-pointer shrink-0"
                        >
                          Leave
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                        Members ({selectedSquad.memberProfiles.length})
                      </span>
                      {selectedSquad.memberProfiles.map((m) => (
                        <div
                          key={m.uid}
                          className="px-3 py-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface block truncate">
                              {m.name}{' '}
                              {m.uid === selectedSquad.ownerId && (
                                <span className="text-amber-500 text-xs">★ Leader</span>
                              )}
                            </span>
                            <span className="font-mono text-label-sm text-light-primary dark:text-dark-primary">
                              @{m.username}
                            </span>
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                            Cl {m.grade.replace(/\D/g, '')}
                          </span>
                        </div>
                      ))}
                    </div>

                    {selectedSquad.inviteProfiles.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                          Pending Invites ({selectedSquad.inviteProfiles.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedSquad.inviteProfiles.map((inv) => (
                            <span
                              key={inv.uid}
                              className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-label-sm"
                            >
                              @{inv.username}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Owner Quick-Invite from Friends */}
                    {selectedSquad.ownerId === user?.uid && (
                      <div className="pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50 flex flex-col gap-2">
                        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                          Invite Friends to {selectedSquad.name}
                        </span>
                        {friends.filter(
                          (f) =>
                            !selectedSquad.memberIds.includes(f.uid) &&
                            !selectedSquad.inviteUids.includes(f.uid)
                        ).length === 0 ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            All your accepted friends are already in or invited!
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {friends
                              .filter(
                                (f) =>
                                  !selectedSquad.memberIds.includes(f.uid) &&
                                  !selectedSquad.inviteUids.includes(f.uid)
                              )
                              .map((f) => (
                                <button
                                  key={f.uid}
                                  type="button"
                                  onClick={() => void handleInviteFriendToActiveSquad(f)}
                                  className="px-3 py-1.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]">add</span>
                                  @{f.username}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Right: Live Squad Check-in Board */}
                  <section className="lg:col-span-3 card-3d rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between">
                      <h3 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[20px] text-hot-pink">
                          forum
                        </span>
                        Squad Study Feed
                      </h3>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Live Sync
                      </span>
                    </div>

                    <div className="flex flex-col gap-2.5 max-h-[320px] overflow-y-auto pr-1">
                      {squadPosts.length === 0 ? (
                        <div className="p-5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          No check-ins yet! Post what chapter you&apos;re studying (e.g. &ldquo;Finishing Exploration Ch 3 Motion tonight!&rdquo;).
                        </div>
                      ) : (
                        squadPosts.map((post) => {
                          const isMine = post.authorUid === user?.uid;
                          return (
                            <div
                              key={post.id}
                              className={`p-3 rounded-xl flex flex-col gap-1 ${
                                isMine
                                  ? 'bg-light-primary-container/50 dark:bg-dark-primary-container/40 border border-electric-purple/30 ml-6'
                                  : 'bg-light-surface-container-low dark:bg-dark-surface-container-high mr-6'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                                  {post.authorName}{' '}
                                  <span className="font-mono opacity-80">
                                    @{post.authorUsername}
                                  </span>
                                </span>
                                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {formatRelativeTime(post.createdAtMs)}
                                </span>
                              </div>
                              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface break-words">
                                {post.text}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={(e) => void handlePostSquadUpdate(e)}
                      className="flex items-center gap-2 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/50"
                    >
                      <input
                        type="text"
                        value={postDraft}
                        onChange={(e) => setPostDraft(e.target.value)}
                        placeholder="Share a study check-in or chapter goal..."
                        maxLength={500}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-electric-purple"
                      />
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.94 }}
                        transition={SPRING_TACTILE}
                        disabled={postingUpdate || !postDraft.trim()}
                        className="min-h-[44px] px-4 rounded-xl bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-md inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px]">send</span>
                        Post
                      </motion.button>
                    </form>
                  </section>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
