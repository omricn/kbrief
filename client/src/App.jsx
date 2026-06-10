import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Preferences from './pages/Preferences';
import Admin from './pages/Admin';
import ThemeToggle from './components/ThemeToggle';

/**
 * App determines auth state by calling GET /api/me (backend session check).
 * No tokens in React — session cookie is HttpOnly, managed by Express. (D-09)
 *
 * Flow:
 * - Loading: show spinner
 * - Not authenticated: show Home page with login button
 * - Authenticated: show Navbar + routed page content
 */
export default function App() {
  const [user,        setUser]        = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [currentPage, setCurrentPage] = useState(() => {
    const path = window.location.pathname;
    if (path === '/preferences') return 'preferences';
    if (path === '/admin')       return 'admin';
    return 'home';
  });

  // Apply stored theme before first render
  useEffect(() => {
    const savedTheme = localStorage.getItem('kbriefTheme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
  }, []);

  // Fetch auth state
  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.authenticated) setUser(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  // Handle browser back/forward buttons
  useEffect(() => {
    function onPopState() {
      const path = window.location.pathname;
      if (path === '/preferences') setCurrentPage('preferences');
      else if (path === '/admin') setCurrentPage('admin');
      else setCurrentPage('home');
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(page) {
    setCurrentPage(page);
    const path = page === 'preferences' ? '/preferences'
               : page === 'admin'       ? '/admin'
               : '/';
    window.history.pushState({}, '', path);
  }

  // ── Loading state ──────────────────────────────────────────────────────────

  if (loading) {
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <p style={{ color: 'var(--kramer-neutral)', fontFamily: 'var(--font-body)' }}>Loading…</p>
        </div>
        <ThemeToggle />
      </>
    );
  }

  // ── Unauthenticated ────────────────────────────────────────────────────────

  if (!user) {
    return (
      <>
        <Home />
        <ThemeToggle />
      </>
    );
  }

  // ── Authenticated ──────────────────────────────────────────────────────────

  const firstName = (user.displayName || '').split(' ')[0];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <Navbar user={user} currentPage={currentPage} onNavigate={navigate} />

      <main>
        {currentPage === 'preferences' ? (
          <Preferences user={user} onNavigate={navigate} />
        ) : currentPage === 'admin' && user.isAdmin ? (
          <Admin onNavigate={navigate} />
        ) : (
          <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>

            {/* Welcome card */}
            <div className="card">
              <div className="card-body">
                <h1 style={{
                  fontFamily: 'var(--font-heading)',
                  fontSize:   'var(--fs-title)',
                  color:      'var(--kramer-neutral)',
                  margin:     '0 0 0.6rem',
                }}>
                  {greeting}, {firstName}
                </h1>
                <p style={{ color: 'var(--kramer-neutral)', opacity: 0.8, margin: '0 0 1.25rem' }}>
                  KBrief delivers your personalized AI-powered Microsoft 365 briefing straight to your inbox and Teams.
                </p>
                <button
                  className="btn btn-primary"
                  onClick={() => navigate('preferences')}
                >
                  Go to My Preferences →
                </button>
              </div>
            </div>

            {/* Recent briefs placeholder */}
            <div className="card">
              <div className="card-header">Recent Briefs</div>
              <div className="card-body">
                <p style={{ color: 'var(--kramer-neutral)', opacity: 0.65, margin: 0 }}>
                  Your delivered briefs will appear here. Head to Preferences to configure your schedule and generate a brief on demand.
                </p>
              </div>
            </div>

          </div>
        )}
      </main>

      <ThemeToggle />
    </>
  );
}
