import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/endpoints';
import type { FrenchError } from '../api/errors';
import type { Me } from '../domain/session';
import { Field, FormError } from '../ui/Field';
import { Logo } from '../ui/icons';

type Mode = 'login' | 'register';

/** SPEC R405: log in or sign up on the same screen (two tabs). */
export function Login({ onLoggedIn }: { onLoggedIn: (me: Me) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<FrenchError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onLoggedIn(user);
    } catch (caught) {
      if (!(caught instanceof ApiError)) throw caught;
      setError(caught.french);
      setBusy(false);
    }
  }

  function fillDemo() {
    setMode('login');
    setEmail('demo@example.com');
    setPassword('demo-password');
    setError(null);
  }

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      className="tab"
      aria-selected={mode === value}
      onClick={() => {
        setMode(value);
        setError(null);
      }}
    >
      {label}
    </button>
  );

  return (
    <main className="login">
      <div className="login-box">
        <h1 className="brand">
          <Logo />
          candidatures
        </h1>
        <div className="tabs" role="tablist" aria-label="Accès au compte">
          {tab('login', 'connexion')}
          {tab('register', 'inscription')}
        </div>
        <form className="form" onSubmit={submit} noValidate>
          {mode === 'register' && (
            <Field label="Nom" error={error?.fields.name}>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
          )}
          <Field label="E-mail" error={error?.fields.email}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </Field>
          <Field
            label={mode === 'register' ? 'Mot de passe (8 caractères min.)' : 'Mot de passe'}
            error={error?.fields.password}
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </Field>
          <FormError message={error?.message} />
          <button className="button primary" disabled={busy}>
            {mode === 'login' ? 'se connecter' : 'créer le compte'}
          </button>
        </form>
        <p className="muted">
          Juste pour voir ?{' '}
          <button type="button" className="link" onClick={fillDemo}>
            essayer avec le compte de démo
          </button>
        </p>
      </div>
    </main>
  );
}
