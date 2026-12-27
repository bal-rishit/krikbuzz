import { useEffect, useState } from 'react';
import { useLiveMatch } from './hooks/useLiveMatch.js';
import AuthPage from './pages/AuthPage.jsx';
import MatchPage from './pages/MatchPage.jsx';
import MatchesPage from './pages/MatchesPage.jsx';
import './styles.css';

export default function App() {
  const live = useLiveMatch();
  const [path, setPath] = useState(window.location.pathname);
  const [profileOpen, setProfileOpen] = useState(false);
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('krikbuzz-auth')); } catch { return null; }
  });

  useEffect(() => {
    const onPopState = () => { setPath(window.location.pathname); setProfileOpen(false); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onKeyDown = (event) => { if (event.key === 'Escape') setProfileOpen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profileOpen]);

  function navigate(nextPath) {
    if (nextPath !== window.location.pathname) window.history.pushState({}, '', nextPath);
    setPath(nextPath);
    setProfileOpen(false);
    window.scrollTo(0, 0);
  }

  function signIn(result) {
    sessionStorage.setItem('krikbuzz-auth', JSON.stringify(result));
    setSession(result);
    navigate('/');
  }

  function signOut() {
    sessionStorage.removeItem('krikbuzz-auth');
    setSession(null);
    setProfileOpen(false);
  }

  const authPage = path === '/login' || path === '/signup';
  const matchesPage = path === '/matches';
  const archiveMatch = path.match(/^\/matches\/([^/]+)\/?$/);
  const selectedId = archiveMatch ? decodeURIComponent(archiveMatch[1]) : 'demo';
  const knownPage = path === '/' || authPage || matchesPage || archiveMatch;

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="/" onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) { event.preventDefault(); navigate('/'); } }}>krik<span>buzz</span></a>
      <nav className="header-actions" aria-label="Main navigation">
        <span className={`connection ${live.status}`}>{live.status === 'live' ? '● Live' : live.status}</span>
        <button className="control" onClick={() => navigate('/matches')}>Matches</button>
        {session ? <div className="profile-wrap">
          <button className="profile-button" aria-label="Account menu" aria-haspopup="true" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}>{session.user.name.trim().charAt(0).toUpperCase() || '?'}</button>
          {profileOpen && <div className="profile-menu"><span className="profile-label">Signed in as</span><strong>{session.user.name}</strong><button className="profile-signout" onClick={signOut}>Sign out</button></div>}
        </div> : <button className="control login-button" onClick={() => navigate('/login')}>Log in</button>}
      </nav>
    </header>
    {authPage ? <AuthPage key={path} mode={path.slice(1)} onSuccess={signIn} navigate={navigate} /> :
      matchesPage ? <MatchesPage matches={live.matches} status={live.status} error={live.error} navigate={navigate} /> :
      knownPage ? <MatchPage selectedId={selectedId} {...live} session={session} navigate={navigate} /> :
      <section className="panel"><h1>Page not found</h1><button className="control" onClick={() => navigate('/')}>Back to live match</button></section>}
  </main>;
}
