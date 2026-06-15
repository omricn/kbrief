import kramerLogo from '../assets/kramer_logo.png';

/**
 * Home — pre-authentication login page.
 * Shown when /api/me returns { authenticated: false }.
 * "Sign in with Microsoft" navigates to the backend /auth/login route,
 * which redirects to Microsoft login. (D-08)
 */
export default function Home() {
  const containerStyle = {
    position:       'relative',
    zIndex:         1,
    display:        'flex',
    flexDirection:  'column',
    alignItems:     'center',
    justifyContent: 'center',
    minHeight:      '100vh',
    gap:            '2rem',
    padding:        '2rem',
  };

  const cardStyle = {
    backgroundColor: 'var(--kramer-surface)',
    border:          '1px solid var(--kramer-border)',
    borderRadius:    '8px',
    padding:         '3rem 4rem',
    textAlign:       'center',
    maxWidth:        '400px',
    width:           '100%',
  };

  const logoStyle = {
    height:       '48px',
    objectFit:    'contain',
    marginBottom: '1.5rem',
  };

  const titleStyle = {
    fontFamily: 'var(--font-heading)',
    fontSize:   'var(--fs-title)',
    color:      'var(--kramer-neutral)',
    margin:     '0 0 0.5rem',
  };

  const subtitleStyle = {
    fontFamily: 'var(--font-body)',
    fontSize:   'var(--fs-body)',
    color:      'var(--kramer-neutral)',
    opacity:    0.7,
    margin:     '0 0 2rem',
  };

  const buttonStyle = {
    display:         'inline-block',
    backgroundColor: 'var(--kramer-purple)',
    color:           '#ffffff',
    fontFamily:      'var(--font-heading)',
    fontSize:        'var(--fs-body)',
    padding:         '0.75rem 2rem',
    borderRadius:    '4px',
    textDecoration:  'none',
    border:          'none',
    cursor:          'pointer',
    transition:      'background-color 0.15s',
  };

  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        <img src={kramerLogo} alt="Kramer" style={logoStyle} />
        <img
          src="/favicon.svg"
          alt="KBrief"
          style={{ width: '72px', height: '72px', borderRadius: '16px', marginBottom: '1rem' }}
        />
        <h1 style={titleStyle}>KBrief</h1>
        <p style={subtitleStyle}>Your personal briefing partner</p>
        {/* Navigates to Express /auth/login route — proxied by Vite in dev */}
        <a href="/auth/login" style={buttonStyle}>
          Sign in with Microsoft
        </a>
      </div>
    </div>
  );
}
