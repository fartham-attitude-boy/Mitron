import { useState } from 'react';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { AaravAvatarSvg } from '../components/MascotSvgs';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  isValidUsernameHandle,
  normalizeUsername,
  useMitron,
} from '../context/MitronContext';

export function ProfileSettingsScreen() {
  const {
    user,
    gmailConnected,
    authLoading,
    connectGmailAccount,
    signOutUser,
    profile,
    tasks,
    notes,
    friends,
    mySquads,
    pendingSocialCount,
    totalUnreadMessages,
    notificationPermission,
    requestNotifications,
    navigate,
    toggleTheme,
    setLanguage,
    toggleStudyReminders,
    toggleParentalDigest,
    updateProfileDetails,
  } = useMitron();

  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(profile.name);
  const [usernameInput, setUsernameInput] = useState(profile.username);
  const [schoolInput, setSchoolInput] = useState(profile.school);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const hi = profile.language === 'hi';
  const gradeNum = profile.grade.replace(/\D/g, '') || '10';

  const openProfileEdit = () => {
    setNameInput(profile.name);
    setUsernameInput(profile.username);
    setSchoolInput(profile.school);
    setSaveError('');
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    if (!nameInput.trim()) return;
    const cleanHandle = normalizeUsername(usernameInput);
    if (!isValidUsernameHandle(cleanHandle)) {
      setSaveError('Username must be 3–20 lowercase letters, numbers, or _.');
      return;
    }
    if (schoolInput.trim().length < 2) {
      setSaveError('Please enter your school name.');
      return;
    }
    setSaving(true);
    const res = await updateProfileDetails({
      name: nameInput.trim(),
      school: schoolInput.trim(),
      username: cleanHandle,
    });
    setSaving(false);
    if (!res.ok) {
      setSaveError(res.error || 'Could not update profile.');
      return;
    }
    setEditingProfile(false);
  };

  const copyUsername = () => {
    if (!profile.username) return;
    navigator.clipboard?.writeText(`@${profile.username}`).catch(() => {});
    setCopiedHandle(true);
    window.setTimeout(() => setCopiedHandle(false), 1800);
  };

  const openWeeklyDigestInMail = () => {
    const doneTasks = tasks.filter((t) => t.done);
    const quizPct =
      profile.quizTotal > 0
        ? `${Math.round((profile.quizCorrect / profile.quizTotal) * 100)}% (${profile.quizCorrect}/${profile.quizTotal})`
        : 'No quizzes attempted yet';
    const body = [
      `Hi,`,
      ``,
      `Here is ${profile.name}'s Weekly Mitron Study Digest (Class ${gradeNum} CBSE${profile.school ? ` • ${profile.school}` : ''}):`,
      `• Total XP Earned: ${profile.xp.toLocaleString()} XP`,
      `• Focus Time Logged: ${profile.focusMinutes} minutes`,
      `• Mock Quiz Accuracy: ${quizPct}`,
      `• Smart Notes Created: ${notes.length}`,
      `• Subjects: ${profile.subjects.join(', ')}`,
      `• Completed Study Tasks (${doneTasks.length}/${tasks.length}): ${
        doneTasks.length > 0 ? doneTasks.map((t) => t.title).join('; ') : 'Getting started!'
      }`,
      ``,
      `(Privacy note: Shares study progress only—never private AI chats or journal entries.)`,
    ].join('\n');

    navigate('mail', {
      mailSeed: {
        to: user?.email ?? '',
        subject: `Mitron Weekly Study Digest • ${profile.name} (Class ${gradeNum})`,
        body,
      },
    });
  };

  return (
    <div className="scene-3d min-h-screen w-full max-w-full sm:max-w-xl md:max-w-2xl mx-auto px-3.5 sm:px-page-margin pt-gutter-lg pb-32 flex flex-col gap-gutter-lg">
      {/* Profile Identity Header */}
      <header className="card-3d flex flex-col gap-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-4 sm:p-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <div className="w-16 h-16 rounded-full bg-light-primary dark:bg-dark-primary-container p-0.5 shrink-0">
              <div className="w-full h-full rounded-full bg-dark-surface-container-lowest flex items-center justify-center overflow-hidden">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <AaravAvatarSvg className="w-12 h-12" gradId="profAvGrad" />
                )}
              </div>
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                {profile.name}
              </h1>
              {profile.username && (
                <button
                  type="button"
                  onClick={copyUsername}
                  className="self-start inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-electric-purple/15 text-light-primary dark:text-dark-primary font-mono text-label-sm cursor-pointer hover:bg-electric-purple/25 transition-colors"
                >
                  <span>@{profile.username}</span>
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    {copiedHandle ? 'check' : 'content_copy'}
                  </span>
                </button>
              )}
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant pt-0.5">
                Class {gradeNum} • CBSE{profile.school ? ` • ${profile.school}` : ''}
              </span>
              {user?.email && (
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {user.email}
                </span>
              )}
              <button
                type="button"
                onClick={() => navigate('progress')}
                className="text-left text-light-primary dark:text-dark-primary pt-1 cursor-pointer hover:underline"
              >
                <span className="font-label text-label-md">
                  {hi ? 'साप्ताहिक रिपोर्ट देखें →' : 'View Study Progress →'}
                </span>
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openProfileEdit}
              className="min-h-[36px] px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-sm cursor-pointer"
            >
              {hi ? 'प्रोफ़ाइल बदलें' : 'Edit Info'}
            </button>
            <button
              type="button"
              onClick={() => navigate('onboarding')}
              aria-label="Edit study setup"
              className="min-h-[36px] px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface font-label text-label-sm cursor-pointer"
            >
              {hi ? 'कक्षा सेटअप' : 'Class Setup'}
            </button>
          </div>
        </div>

        {editingProfile && (
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="pt-3 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex flex-col gap-gutter-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your Name"
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <div className="relative flex items-center">
                <span className="absolute left-3 font-mono text-body-sm font-bold text-light-primary dark:text-dark-primary">
                  @
                </span>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(normalizeUsername(e.target.value))}
                  placeholder="username"
                  maxLength={20}
                  className="w-full min-h-[40px] pl-7 pr-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 font-mono text-body-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </div>
              <input
                type="text"
                value={schoolInput}
                onChange={(e) => setSchoolInput(e.target.value)}
                placeholder="School Name"
                className="min-h-[40px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/80 text-body-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </div>
            {saveError && (
              <span className="font-body text-body-sm text-light-error dark:text-dark-error">
                {saveError}
              </span>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!nameInput.trim() || saving}
                className="min-h-[36px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="min-h-[36px] px-3 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Friends & Study Squads Shortcut Card */}
      <button
        type="button"
        onClick={() => navigate('squads')}
        className="card-3d card-3d-hover w-full text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex items-center justify-between gap-gutter-md cursor-pointer"
      >
        <div className="flex items-center gap-gutter-md min-w-0">
          <span className="w-12 h-12 rounded-xl bg-light-primary dark:bg-dark-primary-container text-white flex items-center justify-center shrink-0 shadow-md">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              groups
            </span>
          </span>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                {hi ? 'दोस्त और स्टडी स्क्वाड' : 'Friends & Study Squads'}
              </span>
              {(pendingSocialCount + totalUnreadMessages) > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-hot-pink text-white font-mono text-[11px] font-bold">
                  {pendingSocialCount + totalUnreadMessages} new
                </span>
              )}
            </div>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {friends.length} {friends.length === 1 ? 'Friend' : 'Friends'} • {mySquads.length}{' '}
              {mySquads.length === 1 ? 'Squad' : 'Squads'} • Add classmates by @username
            </span>
          </div>
        </div>
        <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0">
          arrow_forward
        </span>
      </button>

      {/* Download / Install PWA App Card */}
      <PWAInstallButton variant="card" />

      {/* Google Account & Gmail Integration Card */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            {hi ? 'Google और Gmail' : 'Google Account & Gmail'}
          </h2>
          <span
            className={`px-3 py-1 rounded-full font-label text-label-sm ${
              gmailConnected
                ? 'bg-mint-container text-on-mint-container'
                : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {gmailConnected ? 'Gmail Active' : 'Reconnect Needed'}
          </span>
        </div>
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Your notes, homework, XP, reflection journal, Study Squads, and Buddy chat history sync automatically with Firebase under your Google account.
        </p>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('mail')}
            className="min-h-[42px] px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              mail
            </span>
            <span className="font-label text-label-md">Open Study Mail</span>
          </button>
          {!gmailConnected && (
            <GoogleSignInButton
              onClick={() => void connectGmailAccount()}
              loading={authLoading}
              label="Connect Gmail"
            />
          )}
        </div>
      </section>

      {/* Preferences Section */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
          {hi ? 'प्राथमिकताएँ' : 'Preferences'}
        </h2>

        {/* Language Selector */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              translate
            </span>
            <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'भाषा' : 'Language'}
            </span>
          </div>
          <div className="p-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                profile.language === 'en'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="font-label text-label-md">English</span>
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                profile.language === 'hi'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="font-label text-label-md">हिंदी</span>
            </button>
          </div>
        </div>

        {/* Theme Toggle */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              dark_mode
            </span>
            <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'डार्क मोड' : 'Dark Mode'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.darkMode}
            onClick={toggleTheme}
            className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer ${
              profile.darkMode
                ? 'bg-dark-primary justify-end'
                : 'bg-light-surface-container-highest justify-start'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full shadow-sm ${
                profile.darkMode ? 'bg-dark-on-primary' : 'bg-light-surface-container-lowest'
              }`}
            />
          </button>
        </div>

        {/* Study Reminders */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              notifications_active
            </span>
            <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'पढ़ाई रिमाइंडर' : 'Study Reminders'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.studyReminders}
            onClick={toggleStudyReminders}
            className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer ${
              profile.studyReminders
                ? 'bg-light-primary dark:bg-dark-primary justify-end'
                : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-light-on-primary dark:bg-dark-on-primary shadow-sm" />
          </button>
        </div>

        {/* Push & Message Notifications */}
        <div className="flex items-center justify-between gap-gutter-sm pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
          <div className="flex items-start gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-[20px] text-hot-pink shrink-0 mt-0.5" aria-hidden="true">
              mark_chat_unread
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                Message &amp; Note Alerts
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Notifies you for friend texts &amp; when background notes finish
              </span>
            </div>
          </div>
          {notificationPermission === 'granted' ? (
            <span className="px-3 py-1 rounded-full bg-mint-container text-on-mint-container font-label text-label-sm inline-flex items-center gap-1 shrink-0">
              <span className="material-symbols-outlined text-[15px]">check_circle</span>
              Enabled
            </span>
          ) : notificationPermission === 'denied' ? (
            <span className="px-3 py-1 rounded-full bg-light-error-container/70 dark:bg-dark-error-container/40 text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm shrink-0">
              Blocked
            </span>
          ) : notificationPermission === 'unsupported' ? (
            <span className="px-3 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm shrink-0">
              In-App Only
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void requestNotifications()}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary-container text-white font-label text-label-sm cursor-pointer shrink-0"
            >
              Enable Alerts
            </button>
          )}
        </div>
      </section>

      {/* Safety & Parental Controls */}
      <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-xl border border-light-outline-variant/60 dark:border-dark-outline-variant/80 p-gutter-lg flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
          {hi ? 'सुरक्षा और गोपनीयता' : 'Safety & Privacy'}
        </h2>
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {hi ? 'अभिभावक साप्ताहिक रिपोर्ट' : 'Parental Weekly Digest'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {hi
                ? 'केवल पढ़ाई के घंटे साझा करता है, चैट कभी नहीं'
                : 'Shares study progress only, never private chats or journal'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.parentalDigest}
            onClick={toggleParentalDigest}
            className={`w-12 h-7 rounded-full p-1 flex items-center shrink-0 cursor-pointer transition-colors ${
              profile.parentalDigest
                ? 'bg-mint justify-end'
                : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-light-surface-container-lowest shadow-sm" />
          </button>
        </div>

        <button
          type="button"
          onClick={openWeeklyDigestInMail}
          className="min-h-[42px] px-4 py-2 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary inline-flex items-center justify-center gap-1.5 cursor-pointer self-start"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            forward_to_inbox
          </span>
          <span className="font-label text-label-md">Send Weekly Digest via Gmail</span>
        </button>
      </section>

      {/* Sign Out Action */}
      <button
        type="button"
        onClick={() => void signOutUser()}
        className="min-h-[46px] px-5 py-2.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-error/40 dark:border-dark-error/50 text-light-error dark:text-dark-error font-label text-label-lg inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          logout
        </span>
        <span>{hi ? 'साइन आउट करें' : 'Sign Out'}</span>
      </button>
    </div>
  );
}
