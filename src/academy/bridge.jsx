import { gp } from '@/academy/lib/paths.js';
// Game mode, as the school site's router sees it.
// Everything the school app needs from the game comes through this one file,
// so the game stays in its own folder and its own chunk.
import { Outlet } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { useBootDone } from '@/lib/boot';
import { AppProvider, useApp } from './lib/app.jsx';
import Shell from './components/Shell.jsx';
import { Loader } from './components/ui.jsx';
import HomeScreen from './pages/Home.jsx';
import LeaderboardScreen from './pages/Leaderboard.jsx';
import CertificatesScreen from './pages/Certificates.jsx';
import VerifyScreen from './pages/Verify.jsx';
import PremiumScreen from './pages/Premium.jsx';
import FarmHomeScreen, { FarmPlay as FarmPlayScreen } from './pages/Farm.jsx';
import FarmStudioScreen from './pages/FarmStudio.jsx';
import './academy.css';

export { useApp };
export { gp, GAME_BASE } from './lib/paths.js';
export { signIn, signUp, resetPassword, LOCAL } from './lib/store.js';

/** Every game address sits inside this: the game's own sign in and data. */
export function AcademyRoot() {
  return (
    <AppProvider>
      <Outlet />
    </AppProvider>
  );
}

/** Game screens wear the game's own styles, kept inside this box. */
function Scoped({ children }) {
  useBootDone();
  return <div className="academy">{children}</div>;
}

/** The game's front door: straight into the game when signed in, otherwise to its sign in. */
export function GameIndex() {
  const { authUser } = useApp();
  if (authUser === undefined) return <Scoped><Loader /></Scoped>;
  return <Navigate to={authUser ? gp('/app') : gp('/login')} replace />;
}

export const GameShell = () => <Scoped><Shell /></Scoped>;
export const GameVerify = () => <Scoped><VerifyScreen /></Scoped>;
export const GameStudio = () => <Scoped><FarmStudioScreen /></Scoped>;
export const GameHome = HomeScreen;
export const GameFarm = FarmHomeScreen;
export const GameFarmPlay = FarmPlayScreen;
export const GameLeaderboard = LeaderboardScreen;
export const GameCertificates = CertificatesScreen;
export const GamePremium = PremiumScreen;
