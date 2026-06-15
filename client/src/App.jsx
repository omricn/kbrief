import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Preferences from './pages/Preferences';
import Admin from './pages/Admin';
import ThemeToggle from './components/ThemeToggle';
import BackgroundPattern from './components/BackgroundPattern';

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
    if (path === '/admin') return 'admin';
    return 'preferences';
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
        <BackgroundPattern />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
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
        <BackgroundPattern />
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
      <BackgroundPattern />
      <Navbar user={user} currentPage={currentPage} onNavigate={navigate} />

      <main style={{ position: 'relative', zIndex: 1 }}>
        {currentPage === 'admin' && user.isAdmin ? (
          <Admin onNavigate={navigate} />
        ) : (
          <Preferences user={user} greeting={greeting} firstName={firstName} onNavigate={navigate} />
        )}
      </main>

      <ThemeToggle />
    </>
  );
}
