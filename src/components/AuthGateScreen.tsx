import { GoogleSignInButton } from './GoogleSignInButton';
import { BuddyMascotLarge } from './MascotSvgs';
import { useMitron } from '../context/MitronContext';

export function AuthGateScreen() {
  const { signInWithGoogle, authLoading, authError } = useMitron();

  return (
    <div className="mitron-ambient-bg min-h-screen text-light-on-background dark:text-dark-on-background flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-[430px] flex flex-col gap-5 mitron-screen-enter">
        <div className="mitron-hero-gradient rounded-2xl p-6 text-white flex flex-col gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center">
            <BuddyMascotLarge className="w-8 h-8" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-display-lg-mobile text-white text-balance">
              Mitron
            </h1>
            <p className="font-body text-body-md text-white/90 text-pretty">
              Your bright, fast CBSE study companion for 2026–27 NCERT notes, exam prep, daily journals, and study squads.
            </p>
          </div>
        </div>

        <section className="card-3d bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant p-6 flex flex-col gap-5">
          <ul className="flex flex-col gap-3.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">auto_stories</span>
              </span>
              <span className="pt-1">Latest 2026–27 NCERT chapters, smart notes, and mind maps saved to your account.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">groups</span>
              </span>
              <span className="pt-1">Add classmates by username, chat directly, and keep Study Squads accountable.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_today</span>
              </span>
              <span className="pt-1">Track real daily check-ins, focus sessions, and live exam countdowns.</span>
            </li>
          </ul>

          <div className="h-px bg-light-outline-variant dark:bg-dark-outline-variant" />

          <GoogleSignInButton
            onClick={() => void signInWithGoogle()}
            loading={authLoading}
            label="Continue with Google"
            fullWidth
          />

          {authError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
            >
              {authError}
            </div>
          )}
        </section>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
          Next, you’ll choose your unique @username, school, and CBSE class.
        </p>
      </div>
    </div>
  );
}
