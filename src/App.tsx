import { AuthGateScreen } from './components/AuthGateScreen';
import { BottomNav } from './components/BottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BuddyMascotSmall } from './components/MascotSvgs';
import { ScreenTransition } from './components/MotionPrimitives';
import { NotificationBanner } from './components/NotificationBanner';
import { OfflineIndicator } from './components/PWAInstallButton';
import { MitronProvider, useMitron } from './context/MitronContext';
import { BuddyChatScreen } from './screens/BuddyChatScreen';
import { ChillZoneScreen } from './screens/ChillZoneScreen';
import { CyberSafeScreen } from './screens/CyberSafeScreen';
import { ExamPrepScreen } from './screens/ExamPrepScreen';
import { FriendsSquadScreen } from './screens/FriendsSquadScreen';
import { HomeDashboardScreen } from './screens/HomeDashboardScreen';
import { HomeworkScreen } from './screens/HomeworkScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ProfileSettingsScreen } from './screens/ProfileSettingsScreen';
import { ProgressRewardsScreen } from './screens/ProgressRewardsScreen';
import { SmartNotesScreen } from './screens/SmartNotesScreen';
import { StudyMailScreen } from './screens/StudyMailScreen';

function MitronRouter() {
  const { authReady, user, screen } = useMitron();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex flex-col items-center justify-center gap-3 p-page-margin">
        <div className="w-14 h-14 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
          <BuddyMascotSmall className="w-10 h-10" />
        </div>
        <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Loading Mitron...
        </span>
      </div>
    );
  }

  if (!user) {
    return <AuthGateScreen />;
  }

  const renderScreen = () => {
    switch (screen) {
      case 'onboarding':
        return <OnboardingScreen />;
      case 'home':
        return <HomeDashboardScreen />;
      case 'notes':
        return <SmartNotesScreen />;
      case 'homework':
        return <HomeworkScreen />;
      case 'exams':
        return <ExamPrepScreen />;
      case 'buddy':
        return <BuddyChatScreen />;
      case 'chill':
        return <ChillZoneScreen />;
      case 'cyber':
        return <CyberSafeScreen />;
      case 'progress':
        return <ProgressRewardsScreen />;
      case 'profile':
        return <ProfileSettingsScreen />;
      case 'mail':
        return <StudyMailScreen />;
      case 'squads':
        return <FriendsSquadScreen />;
      default:
        return <HomeDashboardScreen />;
    }
  };

  return (
    <div className="mitron-ambient-bg min-h-screen text-light-on-background dark:text-dark-on-background overflow-x-clip">
      <ScreenTransition screenKey={screen}>{renderScreen()}</ScreenTransition>
      {screen !== 'onboarding' && <BottomNav />}
      <NotificationBanner />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MitronProvider>
        <MitronRouter />
      </MitronProvider>
    </ErrorBoundary>
  );
}
