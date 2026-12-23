import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const STATUSES = ['available', 'in_use', 'maintenance', 'retired'];
const EMPTY_FORM = { name: '', type: '', status: 'available' };

async function request(path, options = {}, token = null, base = '/api/equipment') {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = await response.json();
      message = body.error || Object.values(body.errors || {}).join(' ') || message;
    } catch {
      // Keep the status-based message if the response body is not JSON.
    }
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function StatusBadge({ status }) {
  return <span className={`status status-${status}`}>{status.replace('_', ' ')}</span>;
}

function EquipmentForm({ initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial || EMPTY_FORM);

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  function submit(event) {
    event.preventDefault();
    onSave({ name: form.name.trim(), type: form.type.trim(), status: form.status });
  }

  return (
    <form className="equipment-form" onSubmit={submit}>
      <label>
        Equipment name
        <input autoFocus required name="name" value={form.name} onChange={update} placeholder="e.g. Survey drone" />
      </label>
      <label>
        Type
        <input required name="type" value={form.type} onChange={update} placeholder="e.g. Electronics" />
      </label>
      <label>
        Status
        <select name="status" value={form.status} onChange={update}>
          {STATUSES.map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}
        </select>
      </label>
      <div className="form-actions">
        <button type="button" className="button button-quiet" onClick={onCancel}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? 'Saving…' : initial ? 'Save changes' : 'Add equipment'}
        </button>
      </div>
    </form>
  );
}

export default function App() {
  const [token, setToken] = useState('');
  const [username, setUsername] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formItem, setFormItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  async function loadEquipment(showLoading = true) {
    if (showLoading) setLoading(true);
    setError('');
    try {
      setEquipment(await request('', {}, token));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  useEffect(() => {
    if (token) loadEquipment();
    else {
      setEquipment([]);
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    const socket = io({ auth: { token } });
    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('equipment:changed', () => loadEquipment(false));
    return () => socket.disconnect();
  }, [token]);

  async function login(event) {
    event.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await request('/login', {
        method: 'POST',
        body: JSON.stringify({ username: form.get('username'), password: form.get('password') }),
      }, null, '/api/auth');
      setUsername(result.user.username);
      setToken(result.token);
    } catch (error) {
      setLoginError(error.message);
    } finally {
      setLoginLoading(false);
    }
  }

  async function saveEquipment(values) {
    setSaving(true);
    setError('');
    try {
      if (formItem?.id) {
        await request(`/${formItem.id}`, { method: 'PUT', body: JSON.stringify(values) }, token);
      } else {
        await request('', { method: 'POST', body: JSON.stringify(values) }, token);
      }
      setFormItem(null);
      await loadEquipment();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteEquipment(item) {
    if (!window.confirm(`Delete “${item.name}”? This cannot be undone.`)) return;
    setError('');
    try {
      await request(`/${item.id}`, { method: 'DELETE' }, token);
      setEquipment((current) => current.filter((entry) => entry.id !== item.id));
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  const counts = equipment.reduce((result, item) => {
    result[item.status] = (result[item.status] || 0) + 1;
    return result;
  }, {});

  if (!token) {
    return (
      <main className="login-page">
        <form className="login-card" onSubmit={login}>
          <a className="brand login-brand" href="#top"><span className="brand-mark">F</span><span>fieldnote<span className="brand-period">.</span></span></a>
          <div className="eyebrow"><span className="eyebrow-line" /> OPERATIONS WORKSPACE</div>
          <h1>Welcome back</h1>
          <p className="login-subtitle">Sign in to manage your equipment.</p>
          <label>Username<input name="username" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <div className="error-banner login-error" role="alert">{loginError}</div>}
          <button className="button button-primary login-button" disabled={loginLoading}>{loginLoading ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </main>
    );
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Fieldnote home">
          <span className="brand-mark">F</span><span>fieldnote<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-right"><span className="workspace-label">WORKSPACE</span><span className="workspace-name">Operations</span><span className="avatar">{username.slice(0, 2).toUpperCase()}</span><button className="icon-button" onClick={() => { setToken(''); setUsername(''); }}>Sign out</button></div>
      </header>

      <main id="top" className="main-content">
        <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Equipment</strong></div>
        <section className="page-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> ASSET DIRECTORY</div>
            <h1>Equipment</h1>
            <p className="subtitle">A clear view of the tools your team depends on.</p>
          </div>
          <button className="button button-primary add-button" onClick={() => setFormItem({ ...EMPTY_FORM })}>
            <span className="plus">+</span> Add equipment
          </button>
        </section>

        <section className="summary-row" aria-label="Equipment summary">
          <div className="summary-card summary-total"><span className="summary-label">TOTAL ASSETS</span><strong>{loading ? '—' : equipment.length.toString().padStart(2, '0')}</strong><span className="summary-caption">Tracked equipment</span></div>
          <div className="summary-card"><span className="summary-label">AVAILABLE</span><strong>{loading ? '—' : (counts.available || 0).toString().padStart(2, '0')}</strong><span className="summary-caption"><i className="dot dot-available" />Ready to assign</span></div>
          <div className="summary-card"><span className="summary-label">IN USE</span><strong>{loading ? '—' : (counts.in_use || 0).toString().padStart(2, '0')}</strong><span className="summary-caption"><i className="dot dot-in-use" />Currently assigned</span></div>
          <div className="summary-card"><span className="summary-label">NEEDS ATTENTION</span><strong>{loading ? '—' : (counts.maintenance || 0).toString().padStart(2, '0')}</strong><span className="summary-caption"><i className="dot dot-maintenance" />In maintenance</span></div>
        </section>

        <section className="list-panel">
          <div className="list-heading"><div><h2>All equipment</h2><p>Manage and review your asset inventory</p></div><span className="record-count">{equipment.length} {equipment.length === 1 ? 'RECORD' : 'RECORDS'}</span></div>
          {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={loadEquipment}>Retry</button></div>}
          {formItem && <div className="form-panel"><div className="form-title"><h3>{formItem.id ? 'Edit equipment' : 'New equipment'}</h3><span>Fields marked required</span></div><EquipmentForm key={formItem.id || 'new'} initial={formItem.id ? formItem : null} onSave={saveEquipment} onCancel={() => setFormItem(null)} saving={saving} /></div>}
          {loading ? (
            <div className="state-panel"><span className="spinner" /><p>Loading your equipment…</p></div>
          ) : error && equipment.length === 0 ? (
            <div className="state-panel empty-state"><span className="empty-icon">!</span><h3>Couldn’t load equipment</h3><p>Check the server connection and try again.</p><button className="button button-primary" onClick={loadEquipment}>Retry</button></div>
          ) : equipment.length === 0 ? (
            <div className="state-panel empty-state"><span className="empty-icon">↗</span><h3>No equipment yet</h3><p>Add your first asset to start building the inventory.</p><button className="button button-primary" onClick={() => setFormItem({ ...EMPTY_FORM })}>Add equipment</button></div>
          ) : (
            <div className="table-wrap"><table><thead><tr><th>NAME</th><th>TYPE</th><th>STATUS</th><th>LAST UPDATED</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {equipment.map((item) => <tr key={item.id}><td><div className="item-cell"><span className="item-icon">{item.name.slice(0, 1).toUpperCase()}</span><span className="item-name">{item.name}</span></div></td><td className="type-cell">{item.type}</td><td><StatusBadge status={item.status} /></td><td className="date-cell">{new Date(`${item.updated_at}Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</td><td><div className="row-actions"><button className="icon-button" aria-label={`Edit ${item.name}`} onClick={() => setFormItem(item)}>Edit</button><button className="icon-button delete-action" aria-label={`Delete ${item.name}`} onClick={() => deleteEquipment(item)}>Delete</button></div></td></tr>)}
            </tbody></table></div>
          )}
          <footer className="table-footer"><span><i className={`live-dot${socketConnected ? '' : ' live-dot-offline'}`} />{socketConnected ? 'Live updates connected' : 'Live updates reconnecting'}</span><span>Showing {equipment.length} {equipment.length === 1 ? 'item' : 'items'}</span></footer>
        </section>
        <p className="page-note">A good record keeps every team moving.</p>
      </main>
    </div>
  );
}
