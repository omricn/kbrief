import { useEffect, useState } from 'react';

/**
 * Preferences page — lets enrolled users configure their briefing settings.
 * Calls GET /api/preferences on mount, PUT /api/preferences on save,
 * POST/DELETE /api/enrollment for enrollment toggle,
 * POST /api/briefing/generate for on-demand brief.
 */

const COMPLEXITY_LEVELS = [
  {
    label: 'Short & Direct',
    desc:  'Quick-scan summary of the 3-5 things that matter most today.',
  },
  {
    label: 'Concise',
    desc:  'Balanced overview with key highlights, action items, and today\'s schedule.',
  },
  {
    label: 'Detailed',
    desc:  'Full context — email threads, meeting prep, and priority analysis.',
  },
  {
    label: 'In-Depth',
    desc:  'Comprehensive deep-dive covering all significant emails, detailed meeting briefs, and trends.',
  },
];

const DATA_SOURCE_OPTIONS = [
  { key: 'mailbox',     label: 'Mailbox',              sub: '(inbox, sent, all folders)' },
  { key: 'calendar',    label: 'Calendar & Meetings',  sub: null },
  { key: 'teams',       label: 'Teams Chats',          sub: null },
  { key: 'transcripts', label: 'Meeting Transcripts',  sub: null },
];

export default function Preferences({ user, greeting, firstName, onNavigate }) {
  const [prefs,          setPrefs]          = useState(null);
  const [saving,         setSaving]         = useState(false);
  const [saveResult,     setSaveResult]     = useState(null);   // null | 'success' | 'error'
  const [saveMsg,        setSaveMsg]        = useState('');
  const [generating,     setGenerating]     = useState(false);
  const [generateResult, setGenerateResult] = useState(null);   // null | 'error'
  const [generateMsg,    setGenerateMsg]    = useState('');
  const [briefData,      setBriefData]      = useState(null);   // null | { brief, dataFetched, tokens }
  const [loadError,      setLoadError]      = useState(null);

  // Load preferences on mount
  useEffect(() => {
    fetch('/api/preferences')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => setPrefs(data))
      .catch(err => setLoadError(err.message));
  }, []);

  // Auto-clear save result after 4 seconds
  useEffect(() => {
    if (saveResult) {
      const t = setTimeout(() => setSaveResult(null), 4000);
      return () => clearTimeout(t);
    }
  }, [saveResult]);

  // Auto-clear generate result after 6 seconds
  useEffect(() => {
    if (generateResult) {
      const t = setTimeout(() => setGenerateResult(null), 6000);
      return () => clearTimeout(t);
    }
  }, [generateResult]);

  function updatePref(field, value) {
    setPrefs(prev => ({ ...prev, [field]: value }));
  }

  function toggleDataScope(key) {
    setPrefs(prev => {
      const current = prev.dataScope || [];
      const next = current.includes(key)
        ? current.filter(k => k !== key)
        : [...current, key];
      return { ...prev, dataScope: next };
    });
  }

  function toggleDeliveryMethod(method) {
    setPrefs(prev => {
      const current = prev.deliveryMethod || 'both';
      const emailOn = current === 'email' || current === 'both';
      const teamsOn = current === 'teams' || current === 'both';

      let nextEmail = emailOn;
      let nextTeams = teamsOn;

      if (method === 'email') nextEmail = !emailOn;
      if (method === 'teams') nextTeams = !teamsOn;

      // At least one must remain checked
      if (!nextEmail && !nextTeams) return prev;

      let next;
      if (nextEmail && nextTeams) next = 'both';
      else if (nextEmail)         next = 'email';
      else                        next = 'teams';

      return { ...prev, deliveryMethod: next };
    });
  }

  async function handleEnrollmentToggle() {
    if (!prefs) return;
    const method = prefs.isEnrolled ? 'DELETE' : 'POST';
    try {
      const r = await fetch('/api/enrollment', { method });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      setPrefs(prev => ({ ...prev, isEnrolled: data.enrolled }));
    } catch (err) {
      setSaveMsg('Failed to update enrollment: ' + err.message);
      setSaveResult('error');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setSaveResult(null);

    try {
      const r = await fetch('/api/preferences', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(prefs),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${r.status}`);
      }
      setSaveMsg('Preferences saved.');
      setSaveResult('success');
    } catch (err) {
      setSaveMsg('Failed to save: ' + err.message);
      setSaveResult('error');
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateBrief() {
    setGenerating(true);
    setGenerateResult(null);
    setGenerateMsg('');
    setBriefData(null);
    try {
      const r = await fetch('/api/briefing/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lookbackDays:       prefs.lookbackDays,
          reportComplexity:   prefs.reportComplexity,
          dataScope:          prefs.dataScope,
          deliveryMethod:     prefs.deliveryMethod,
          customInstructions: prefs.customInstructions,
        }),
      });
      const data = await r.json();
      if (!r.ok || data.error) {
        setGenerateResult('error');
        setGenerateMsg(data.error || `HTTP ${r.status}`);
      } else {
        setBriefData(data);
        if (data.deliveryErrors?.email) {
          setGenerateResult('error');
          setGenerateMsg('Brief generated but email failed: ' + data.deliveryErrors.email);
        }
      }
    } catch (err) {
      setGenerateResult('error');
      setGenerateMsg('Network error: ' + err.message);
    } finally {
      setGenerating(false);
    }
  }

  // ── Loading / error states ──────────────────────────────────────────────────

  if (loadError) {
    return (
      <div style={{ padding: '2rem' }}>
        <div className="alert alert-danger">
          Failed to load preferences: {loadError}
        </div>
      </div>
    );
  }

  if (!prefs) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <p style={{ color: 'var(--kramer-neutral)', fontFamily: 'var(--font-body)' }}>
          Loading preferences…
        </p>
      </div>
    );
  }

  // ── Derived values ──────────────────────────────────────────────────────────

  const complexity    = typeof prefs.reportComplexity === 'number' ? prefs.reportComplexity : 1;
  const currentLevel  = COMPLEXITY_LEVELS[complexity];
  const sliderPct     = (complexity / 3) * 100;

  const emailOn = prefs.deliveryMethod === 'email' || prefs.deliveryMethod === 'both';
  const teamsOn = prefs.deliveryMethod === 'teams' || prefs.deliveryMethod === 'both';

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }}>

      {/* Page header */}
      <div style={{ marginBottom: '1.75rem' }}>
        {greeting && firstName && (
          <p style={{ fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--kramer-neutral)', opacity: 0.6, margin: '0 0 0.25rem' }}>
            {greeting}, {firstName}
          </p>
        )}
        <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--fs-title)', margin: 0, color: 'var(--kramer-neutral)' }}>
          My Preferences
        </h1>
      </div>

      {/* Two-column grid */}
      <form onSubmit={handleSave}>
        <div className="prefs-grid" style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)',
          gap: '1.5rem',
          alignItems: 'start',
        }}>

          {/* ── LEFT COLUMN ── */}
          <div>

            {/* Report Style card */}
            <div className="card">
              <div className="card-header">✦ Report Style</div>
              <div className="card-body">

                {/* Complexity slider */}
                <div className="form-group">
                  <div style={{ marginBottom: '1rem' }}>
                    <div style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: 'var(--fs-subhead)',
                      color: 'var(--kramer-neutral)',
                      marginBottom: '0.3rem',
                    }}>
                      {currentLevel.label}
                    </div>
                    <div style={{ color: 'var(--kramer-neutral)', opacity: 0.75, fontSize: 'var(--fs-body)' }}>
                      {currentLevel.desc}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={complexity}
                    onChange={e => updatePref('reportComplexity', Number(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, var(--kramer-purple) 0%, var(--kramer-purple) ${sliderPct}%, var(--kramer-surface2) ${sliderPct}%, var(--kramer-surface2) 100%)`,
                    }}
                  />

                  <div className="slider-ticks">
                    {COMPLEXITY_LEVELS.map(l => (
                      <span key={l.label}>{l.label}</span>
                    ))}
                  </div>
                </div>

                <div className="section-divider" />

                {/* Custom Instructions */}
                <div className="form-group">
                  <label className="form-label">Custom Instructions</label>
                  <div className="form-text" style={{ marginBottom: '0.5rem' }}>
                    Describe how you'd like your brief structured, what to focus on, or any special requests.
                  </div>
                  <textarea
                    className="form-control"
                    rows={4}
                    dir="auto"
                    placeholder="e.g. Always start with my most important unread email, then cover today's meetings. Skip forwarded messages."
                    value={prefs.customInstructions || ''}
                    onChange={e => updatePref('customInstructions', e.target.value)}
                    style={{ resize: 'vertical' }}
                  />
                </div>

              </div>
            </div>

            {/* Data Sources card */}
            <div className="card">
              <div className="card-header">⊞ Data Sources</div>
              <div className="card-body">
                <p style={{ margin: '0 0 1rem', color: 'var(--kramer-neutral)', opacity: 0.8 }}>
                  Select which Microsoft 365 data sources to include in your brief.
                </p>

                {DATA_SOURCE_OPTIONS.map(({ key, label, sub }) => (
                  <label key={key} className="form-check">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={(prefs.dataScope || []).includes(key)}
                      onChange={() => toggleDataScope(key)}
                    />
                    <span className="form-check-label">
                      {label}
                      {sub && (
                        <span style={{ opacity: 0.6, marginLeft: '0.35rem', fontSize: '14px' }}>
                          {sub}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </div>

          </div>

          {/* ── RIGHT COLUMN ── */}
          <div>

            {/* Delivery card */}
            <div className="card">
              <div className="card-header">↗ Delivery</div>
              <div className="card-body">

                {/* Deliver via */}
                <div className="form-group">
                  <label className="form-label">Deliver via</label>
                  <div style={{ display: 'flex', gap: '1.5rem' }}>
                    <label className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={emailOn}
                        onChange={() => toggleDeliveryMethod('email')}
                      />
                      <span className="form-check-label">Email</span>
                    </label>
                    <label className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={teamsOn}
                        onChange={() => toggleDeliveryMethod('teams')}
                      />
                      <span className="form-check-label">Teams Chat</span>
                    </label>
                  </div>
                </div>

                <div className="section-divider" />

                {/* Send at */}
                <div className="form-group">
                  <label className="form-label">Send at</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <select
                      className="form-select"
                      style={{ flex: '0 0 auto', width: '80px', textAlign: 'center' }}
                      value={(prefs.deliveryTime || '07:00').split(':')[0]}
                      onChange={e => {
                        const min = (prefs.deliveryTime || '07:00').split(':')[1] || '00';
                        updatePref('deliveryTime', `${e.target.value}:${min}`);
                      }}
                    >
                      {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(h => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                    <span style={{ color: 'var(--kramer-neutral)', fontFamily: 'var(--font-heading)', fontSize: '20px', lineHeight: 1 }}>:</span>
                    <select
                      className="form-select"
                      style={{ flex: '0 0 auto', width: '80px', textAlign: 'center' }}
                      value={(prefs.deliveryTime || '07:00').split(':')[1] || '00'}
                      onChange={e => {
                        const hr = (prefs.deliveryTime || '07:00').split(':')[0] || '07';
                        updatePref('deliveryTime', `${hr}:${e.target.value}`);
                      }}
                    >
                      {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-text">Israel time (Asia/Jerusalem)</div>
                </div>

                <div className="section-divider" />

                {/* Work week only */}
                <div className="form-group">
                  <label className="form-label">Delivery days</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={prefs.workDaysOnly !== false}
                        onChange={e => updatePref('workDaysOnly', e.target.checked)}
                      />
                      <span className="form-check-label">Work week only (Sun–Thu)</span>
                    </label>
                    {prefs.workDaysOnly === false && (
                      <div className="form-text" style={{ marginTop: 0 }}>Brief will also be sent on Fridays and Saturdays.</div>
                    )}
                  </div>
                </div>

                <div className="section-divider" />

                {/* Look back */}
                <div className="form-group">
                  <label className="form-label">Briefing covers</label>
                  <select
                    className="form-select"
                    value={prefs.lookbackDays || 14}
                    onChange={e => updatePref('lookbackDays', Number(e.target.value))}
                  >
                    <option value={1}>Last 24 hours</option>
                    <option value={3}>Last 3 days</option>
                    <option value={7}>Last week</option>
                    <option value={14}>Last 2 weeks</option>
                  </select>
                </div>

              </div>
            </div>

            {/* Enrollment card */}
            <div className="card">
              <div className="card-header">◉ Briefing Status</div>
              <div className="card-body">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.3rem 0.75rem',
                    borderRadius: '20px',
                    fontSize: '14px',
                    fontFamily: 'var(--font-heading)',
                    background: prefs.isEnrolled ? 'rgba(105,255,195,0.12)' : 'rgba(72,72,72,0.4)',
                    border: `1px solid ${prefs.isEnrolled ? 'rgba(105,255,195,0.3)' : 'var(--kramer-border)'}`,
                    color: prefs.isEnrolled ? 'var(--kramer-mint)' : 'var(--kramer-neutral)',
                  }}>
                    <span style={{
                      width: '7px', height: '7px', borderRadius: '50%',
                      background: prefs.isEnrolled ? 'var(--kramer-mint)' : 'var(--kramer-border)',
                      display: 'inline-block',
                    }} />
                    {prefs.isEnrolled ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <button
                  type="button"
                  className={prefs.isEnrolled ? 'btn btn-danger-outline btn-sm' : 'btn btn-success btn-sm'}
                  onClick={handleEnrollmentToggle}
                  style={{ marginBottom: '0.75rem' }}
                >
                  {prefs.isEnrolled ? 'Pause briefings' : 'Activate briefings'}
                </button>

                <div className="form-text">
                  {prefs.isEnrolled
                    ? 'Your daily brief will be delivered according to the schedule above.'
                    : 'Activate to start receiving your daily AI-powered briefing.'}
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* ── Bottom action row ── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
          marginTop: '0.5rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--kramer-border)',
        }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving ? (
              <>
                <span style={{
                  display: 'inline-block', width: '14px', height: '14px',
                  border: '2px solid rgba(255,255,255,0.3)',
                  borderTopColor: '#fff',
                  borderRadius: '50%',
                  animation: 'kbrief-spin 0.7s linear infinite',
                }} />
                Saving…
              </>
            ) : 'Save Preferences'}
          </button>

          <button
            type="button"
            className="btn btn-success"
            disabled={generating}
            onClick={handleGenerateBrief}
            style={{ backgroundColor: '#69FFC3', color: '#0d0d0d', border: 'none', opacity: generating ? 0.6 : 1 }}
          >
            {generating ? 'Generating…' : 'Generate Brief Now'}
          </button>

          {saveResult === 'success' && (
            <div className="alert alert-success" style={{ margin: 0 }}>
              {saveMsg}
            </div>
          )}
          {saveResult === 'error' && (
            <div className="alert alert-danger" style={{ margin: 0 }}>
              {saveMsg}
            </div>
          )}
          {generateResult === 'error' && (
            <div className="alert alert-danger" style={{ margin: 0 }}>
              {generateMsg}
            </div>
          )}
        </div>

      </form>

      {/* ── Generated brief ── */}
      {briefData && (
        <div className="card" style={{ marginTop: '2rem' }}>
          <div className="card-header" style={{ justifyContent: 'space-between' }}>
            <span>✦ Your Brief</span>
            <span style={{ fontSize: '13px', color: '#888', fontFamily: 'var(--font-body)', fontWeight: 'normal' }}>
              {[
                briefData.dataFetched.emails      && `${briefData.dataFetched.emails} emails`,
                briefData.dataFetched.calendar    && `${briefData.dataFetched.calendar} events`,
                briefData.dataFetched.chats       && `${briefData.dataFetched.chats} chats`,
                briefData.dataFetched.transcripts && `${briefData.dataFetched.transcripts} transcripts`,
              ].filter(Boolean).join(' · ')}
              {briefData.tokens && ` · ${briefData.tokens.input + briefData.tokens.output} tokens`}
            </span>
          </div>
          <div className="card-body">
            {briefData.fetchErrors && (
              <div className="alert alert-warning" style={{ marginBottom: '1rem', fontSize: '13px' }}>
                <strong>Data source errors:</strong>
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.25rem' }}>
                  {Object.entries(briefData.fetchErrors).map(([src, msg]) => (
                    <li key={src}><strong>{src}:</strong> {msg}</li>
                  ))}
                </ul>
              </div>
            )}
            <pre style={{
              fontFamily:  'var(--font-body)',
              fontSize:    'var(--fs-body)',
              color:       'var(--kramer-neutral)',
              whiteSpace:  'pre-wrap',
              wordBreak:   'break-word',
              margin:      0,
              lineHeight:  1.65,
            }}>
              {briefData.brief}
            </pre>
          </div>
        </div>
      )}

      {/* Spinner keyframe */}
      <style>{`
        @keyframes kbrief-spin {
          to { transform: rotate(360deg); }
        }
        @media (max-width: 720px) {
          .prefs-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
