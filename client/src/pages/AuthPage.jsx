import { useState } from 'react';
import { authenticate } from '../api.js';

export default function AuthPage({ mode, onSuccess, navigate }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const values = new FormData(event.currentTarget);
    const credentials = { email: values.get('email'), password: values.get('password') };
    if (signup) credentials.name = values.get('name');
    try {
      onSuccess(await authenticate(mode, credentials));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel auth-page" aria-labelledby="auth-title">
    <p className="eyebrow">KRIKBUZZ LIVE</p>
    <h1 id="auth-title">{signup ? 'Create your account' : 'Welcome back'}</h1>
    <p className="muted">{signup ? 'Join the conversation and predict the next over.' : 'Sign in to chat and make predictions.'}</p>
    <form onSubmit={handleSubmit} className="form-stack">
      {signup && <label>Name<input name="name" required maxLength="80" autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" minLength="8" required autoComplete={signup ? 'new-password' : 'current-password'} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="control primary-control" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
    </form>
    <p className="auth-switch">{signup ? 'Already have an account?' : 'New here?'}{' '}
      <button className="text-link" onClick={() => { setError(''); navigate(signup ? '/login' : '/signup'); }}>{signup ? 'Log in' : 'Sign up'}</button>
    </p>
  </section>;
}
