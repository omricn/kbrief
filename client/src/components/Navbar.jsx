export default function Navbar({ user, currentPage, onNavigate }) {
  function handleNav(e, page) {
    e.preventDefault();
    if (onNavigate) onNavigate(page);
  }

  return (
    <nav className="navbar">
      <a
        href="/"
        onClick={e => handleNav(e, 'preferences')}
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}
      >
        <img src="/favicon.svg" alt="KBrief" style={{ width: '32px', height: '32px', borderRadius: '7px' }} />
        <span style={{
          fontFamily: 'var(--font-heading)',
          fontSize:   '20px',
          color:      'var(--kramer-neutral)',
          letterSpacing: '-0.3px',
        }}>KBrief</span>
      </a>

      <div className="navbar-links">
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
