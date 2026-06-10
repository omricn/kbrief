import kramerLogo from '../assets/kramer_logo.png';

/**
 * Navbar — shown when user is authenticated.
 * Displays logo, user info, navigation links.
 * Admin link is conditional on user.isAdmin (D-13, AUTH-03).
 * Uses onNavigate for in-app SPA navigation (Home, Preferences).
 * Uses href only for Sign out and Admin (full-page navigation).
 */
export default function Navbar({ user, currentPage, onNavigate }) {
  function handleNav(e, page) {
    e.preventDefault();
    if (onNavigate) onNavigate(page);
  }

  return (
    <nav className="navbar">
      <img src={kramerLogo} alt="Kramer" className="navbar-logo" />

      <div className="navbar-links">
        <a
          href="/"
          className={`navbar-link${currentPage === 'home' ? ' active' : ''}`}
          onClick={e => handleNav(e, 'home')}
        >
          Home
        </a>

        <a
          href="/preferences"
          className={`navbar-link${currentPage === 'preferences' ? ' active' : ''}`}
          onClick={e => handleNav(e, 'preferences')}
        >
          Preferences
        </a>

        {user.isAdmin && (
          <a
            href="/admin"
            className={`navbar-link navbar-link-admin${currentPage === 'admin' ? ' active' : ''}`}
            onClick={e => handleNav(e, 'admin')}
          >
            Admin
          </a>
        )}
      </div>

      <div className="navbar-user">
        <span>{user.displayName}</span>
        <a
          href="/auth/logout"
          style={{ color: 'var(--kramer-pink)', fontFamily: 'var(--font-body)', fontSize: 'var(--fs-body)' }}
        >
          Sign out
        </a>
      </div>
    </nav>
  );
}
