import { Suspense, lazy, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { AuthProvider, isStaff, useAuth } from './lib/auth';
import { SyncProvider } from './lib/syncContext';
import { ToastProvider } from './components/ui';
import { Nav } from './components/Nav';
import { db } from './lib/db';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import MatchSetup from './pages/MatchSetup';
import ServerPick from './pages/ServerPick';
import LiveMatch from './pages/LiveMatch';
import Roster from './pages/Roster';
import Settings from './pages/Settings';

// Chart pages pull in Recharts: load them on demand (still precached for offline use).
const MatchPage = lazy(() => import('./pages/MatchPage'));
const PlayerProfile = lazy(() => import('./pages/PlayerProfile'));
const Guide = lazy(() => import('./pages/Guide'));

function Loading({ what = 'Loading…' }: { what?: string }) {
  return <div className="page muted">{what}</div>;
}

function WithNav({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <Nav />
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </div>
  );
}

function StaffOnly({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  return isStaff(profile) ? <>{children}</> : <Navigate to="/" replace />;
}

/** A player's home is their own profile. */
function PlayerHome() {
  const { profile, mode } = useAuth();
  const mine = useLiveQuery(() => (profile ? db.players.where('profile_id').equals(profile.id).first() : undefined), [profile?.id]);
  const all = useLiveQuery(() => db.players.orderBy('name').toArray(), []);
  if (mine) return <Navigate to={`/player/${mine.id}`} replace />;
  if (mode === 'local') {
    return (
      <div className="page">
        <h1>Player view preview</h1>
        <p className="subtitle">On this device there are no accounts. Pick a player to see what they would see.</p>
        <div className="grid3">
          {(all ?? []).map((p) => (
            <a key={p.id} className="card link" href={`#/player/${p.id}`}>
              <b>{p.name}</b>
            </a>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="page">
      <div className="empty">
        <h2>No stats yet</h2>
        <p>Your coach has not linked your account to a player yet. Once they do, your matches and plus-minus show up here.</p>
      </div>
    </div>
  );
}

function Home() {
  const { profile } = useAuth();
  return isStaff(profile) ? <Dashboard /> : <PlayerHome />;
}

function PlayerRoute() {
  const { id = '' } = useParams();
  return <PlayerProfile key={id} />;
}

/** A new page starts at the top (the browser keeps the old scroll position otherwise). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Shell() {
  const { ready, mode, session, profile } = useAuth();
  if (!ready) return <Loading what="Starting…" />;
  if (mode === 'supabase' && !session) return <Login />;
  if (!profile) return <Loading what="Loading your profile…" />;
  return (
    <Routes>
      <Route path="/match/:id/live" element={<StaffOnly><LiveMatch /></StaffOnly>} />
      <Route path="/" element={<WithNav><Home /></WithNav>} />
      <Route path="/new" element={<WithNav><StaffOnly><MatchSetup /></StaffOnly></WithNav>} />
      <Route path="/match/:id/servers" element={<WithNav><StaffOnly><ServerPick /></StaffOnly></WithNav>} />
      <Route path="/match/:id" element={<WithNav><MatchPage /></WithNav>} />
      <Route path="/player/:id" element={<WithNav><PlayerRoute /></WithNav>} />
      <Route path="/roster" element={<WithNav><StaffOnly><Roster /></StaffOnly></WithNav>} />
      <Route path="/users" element={<Navigate to="/roster" replace />} />
      <Route path="/guide" element={<WithNav><Guide /></WithNav>} />
      <Route path="/settings" element={<WithNav><Settings /></WithNav>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SyncProvider>
        <ToastProvider>
          <HashRouter>
            <ScrollToTop />
            <Shell />
          </HashRouter>
        </ToastProvider>
      </SyncProvider>
    </AuthProvider>
  );
}
