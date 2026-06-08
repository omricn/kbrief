import kramerLogo from '../assets/kramer_logo.png';

/**
 * Navbar — shown when user is authenticated.
 * Displays logo, user info, navigation links.
 * Admin link is conditional on user.isAdmin (D-13, AUTH-03).
 */
export default function Navbar({ user }) {
  const navStyle = {
    display:         'flex',
    alignItems:      'center',
    justifyContent:  'space-between',
    padding:         '0 2rem',
    height:          '56px',
    backgroundColor: 'var(--kramer-surface)',
    borderBottom:    '1px solid var(--kramer-border)',
  };

  const logoStyle = {
    height:     '28px',
    objectFit:  'contain',
  };

  const linksStyle = {
    display:    'flex',
    gap:        '1.5rem',
    alignItems: 'center',
  };

  const linkStyle = {
    color:          'var(--kramer-neutral)',
    textDecoration: 'none',
    fontFamily:     'var(--font-body)',
    fontSize:       'var(--fs-body)',
    cursor:         'pointer',
  };

  const adminLinkStyle = {
    ...linkStyle,
    color: 'var(--kramer-mint)',
    fontFamily: 'var(--font-heading)',
  };

  const userInfoStyle = {
    display:    'flex',
    alignItems: 'center',
    gap:        '1rem',
    fontSize:   '0.9rem',
    color:      'var(--kramer-neutral)',
  };

  return (
    <nav style={navStyle}>
      <img src={kramerLogo} alt="Kramer" style={logoStyle} />

      <div style={linksStyle}>
        <a href="/" style={linkStyle}>Home</a>
        {/* Admin link — visible only when isAdmin is true (AUTH-03) */}
        {user.isAdmin && (
          <a href="/admin" style={adminLinkStyle}>Admin</a>
        )}
      </div>

      <div style={userInfoStyle}>
        <span>{user.displayName}</span>
        <a
          href="/auth/logout"
          style={{ ...linkStyle, color: 'var(--kramer-pink)' }}
        >
          Sign out
        </a>
      </div>
    </nav>
  );
}
