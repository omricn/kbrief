import { useEffect, useState, useCallback } from 'react';

const STATUS_LABEL = {
  success:  { text: 'Delivered',   color: 'var(--kramer-mint)',   bg: 'rgba(105,255,195,0.12)', border: 'rgba(105,255,195,0.3)' },
  error:    { text: 'Error',       color: '#f8b4d9',              bg: 'rgba(190,0,120,0.15)',   border: 'rgba(190,0,120,0.3)' },
  started:  { text: 'In progress', color: '#fcd34d',              bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.3)' },
};

function StatusBadge({ status, error }) {
  if (!status) {
    return (
      <span style={{ color: '#666', fontSize: '13px' }}>—</span>
    );
  }
  const s = STATUS_LABEL[status] || { text: status, color: '#888', bg: 'transparent', border: '#666' };
  return (
    <span title={error || ''} style={{
      display: 'inline-flex', alignItems: 'center', gap: '5px',
      padding: '2px 10px', borderRadius: '20px', fontSize: '13px',
      fontFamily: 'var(--font-body)',
      color: s.color, background: s.bg, border: `1px solid ${s.border}`,
    }}>
      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: s.color, flexShrink: 0 }} />
      {s.text}
      {error && status === 'error' && (
        <span style={{ fontSize: '11px', opacity: 0.8, maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {' — '}{error}
        </span>
      )}
    </span>
  );
}

function fmt(isoStr) {
  if (!isoStr) return '';
  try {
    return new Date(isoStr).toLocaleTimeString('en-IL', {
      timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit',
    });
  } catch { return isoStr; }
}

export default function Admin({ onNavigate }) {
  const [users,    setUsers]    = useState(null);
  const [loadErr,  setLoadErr]  = useState(null);
  const [resetting, setResetting] = useState(new Set());
  const [resetMsg,  setResetMsg]  = useState({});  // userId → 'ok' | 'err'

  const load = useCallback(() => {
    fetch('/api/admin/users')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setUsers)
      .catch(err => setLoadErr(err.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function resetToday(userId) {
    setResetting(prev => new Set(prev).add(userId));
    try {
      const r = await fetch(`/api/admin/users/${userId}/delivery-logs/today`, { method: 'DELETE' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setResetMsg(prev => ({ ...prev, [userId]: 'ok' }));
      // Refresh table row
      load();
    } catch {
      setResetMsg(prev => ({ ...prev, [userId]: 'err' }));
    } finally {
      setResetting(prev => { const s = new Set(prev); s.delete(userId); return s; });
      setTimeout(() => setResetMsg(prev => { const n = {...prev}; delete n[userId]; return n; }), 3000);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: '1.75rem' }}>
        <button
          onClick={() => onNavigate('home')}
          style={{
            background: 'none', border: 'none',
            color: 'var(--kramer-mint)', fontFamily: 'var(--font-body)',
            fontSize: 'var(--fs-body)', cursor: 'pointer',
            padding: 0, marginBottom: '0.5rem',
            display: 'flex', alignItems: 'center', gap: '0.3rem',
          }}
        >
          ← Back
        </button>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--fs-title)', margin: 0, color: 'var(--kramer-neutral)' }}>
            Admin Dashboard
          </h1>
          <button
            className="btn btn-outline-secondary btn-sm"
            onClick={load}
            style={{ fontFamily: 'var(--font-body)' }}
          >
            ↻ Refresh
          </button>
        </div>
        <p style={{ color: 'var(--kramer-neutral)', opacity: 0.65, margin: '0.4rem 0 0', fontFamily: 'var(--font-body)', fontSize: 'var(--fs-body)' }}>
          Manage enrolled users and reset daily brief delivery.
        </p>
      </div>

      {/* Error */}
      {loadErr && (
        <div className="alert alert-danger">Failed to load users: {loadErr}</div>
      )}

      {/* Loading */}
      {!users && !loadErr && (
        <p style={{ color: 'var(--kramer-neutral)', opacity: 0.6, fontFamily: 'var(--font-body)' }}>Loading…</p>
      )}

      {/* Users table */}
      {users && (
        <div className="card">
          <div className="card-header" style={{ justifyContent: 'space-between' }}>
            <span>Users</span>
            <span style={{ fontSize: '13px', color: '#888', fontFamily: 'var(--font-body)', fontWeight: 'normal' }}>
              {users.filter(u => u.isEnrolled).length} enrolled of {users.length} total
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ minWidth: '160px' }}>User</th>
                  <th style={{ minWidth: '120px' }}>Status</th>
                  <th style={{ minWidth: '100px' }}>Schedule</th>
                  <th style={{ minWidth: '140px' }}>Today's Brief</th>
                  <th style={{ minWidth: '130px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    {/* User */}
                    <td>
                      <div style={{ fontFamily: 'var(--font-heading)', fontSize: '15px', color: 'var(--kramer-neutral)' }}>
                        {u.displayName || u.email}
                      </div>
                      <div style={{ fontSize: '13px', color: '#888', marginTop: '2px' }}>{u.email}</div>
                    </td>

                    {/* Enrollment status */}
                    <td>
                      {u.isEnrolled ? (
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '5px',
                          padding: '2px 10px', borderRadius: '20px', fontSize: '13px',
                          color: 'var(--kramer-mint)', background: 'rgba(105,255,195,0.12)',
                          border: '1px solid rgba(105,255,195,0.3)',
                        }}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--kramer-mint)' }} />
                          Enrolled
                        </span>
                      ) : (
                        <span style={{ color: '#666', fontSize: '13px' }}>Not enrolled</span>
                      )}
                    </td>

                    {/* Delivery schedule */}
                    <td>
                      <span style={{ fontSize: '15px', color: 'var(--kramer-neutral)', fontFamily: 'var(--font-body)' }}>
                        {u.deliveryTime}
                      </span>
                      <span style={{ fontSize: '12px', color: '#666', marginLeft: '4px' }}>
                        ({u.deliveryMethod})
                      </span>
                    </td>

                    {/* Today's brief status */}
                    <td>
                      <StatusBadge status={u.todayStatus} error={u.todayError} />
                      {u.todayAt && (
                        <div style={{ fontSize: '12px', color: '#666', marginTop: '3px' }}>
                          at {fmt(u.todayAt)}
                        </div>
                      )}
                    </td>

                    {/* Actions */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          className="btn btn-sm btn-outline-secondary"
                          disabled={resetting.has(u.id) || !u.todayStatus}
                          onClick={() => resetToday(u.id)}
                          title={!u.todayStatus ? 'No delivery log to clear today' : 'Clear today\'s delivery log so the brief can be re-sent'}
                          style={{ fontFamily: 'var(--font-body)', whiteSpace: 'nowrap' }}
                        >
                          {resetting.has(u.id) ? '…' : '↺ Reset today'}
                        </button>

                        {resetMsg[u.id] === 'ok' && (
                          <span style={{ fontSize: '13px', color: 'var(--kramer-mint)' }}>✓ Cleared</span>
                        )}
                        {resetMsg[u.id] === 'err' && (
                          <span style={{ fontSize: '13px', color: '#f8b4d9' }}>✗ Failed</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}
