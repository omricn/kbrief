import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import Home from './pages/Home';

/**
 * App determines auth state by calling GET /api/me (backend session check).
 * No tokens in React — session cookie is HttpOnly, managed by Express. (D-09)
 *
 * Flow:
 * - Loading: show spinner
 * - Not authenticated: show Home page with login button
 * - Authenticated: show Navbar + main content
 */
export default function App() {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/me')
      .then(r => r.json())
      .then(data => {
        if (data.authenticated) setUser(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <p style={{ color: 'var(--kramer-neutral)', fontFamily: 'var(--font-body)' }}>Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <Home />;
  }

  return (
    <div>
      <Navbar user={user} />
      <main style={{ padding: '2rem' }}>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--fs-title)' }}>
          Good morning, {user.displayName.split(' ')[0]}
        </h1>
        <p style={{ color: 'var(--kramer-neutral)' }}>
          Your KBrief briefings will appear here. Enrollment and preferences are coming in Phase 2.
        </p>
      </main>
    </div>
  );
}
