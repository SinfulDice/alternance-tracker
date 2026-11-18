import { type FormEvent, useState } from 'react';
import type { ApiCall } from '../api/client';
import { ErrorLine, Field, fieldError, type Run } from '../ui';

/**
 * SPEC R105: sign-up, login, logout, GET and PATCH /me.
 * Each form keeps the answer of its own last submit, to show its errors next
 * to it (R106); the raw answer is shown by <LastResponse> (R102).
 */
export function AccountSection({ run }: { run: Run }) {
  return (
    <section>
      <h2>Compte</h2>
      <RegisterForm run={run} />
      <LoginForm run={run} />
      <MeForm run={run} />
      <p>
        <button type="button" onClick={() => void run('POST', '/auth/refresh')}>
          POST /auth/refresh
        </button>{' '}
        <button type="button" onClick={() => void run('POST', '/auth/logout')}>
          Se déconnecter (POST /auth/logout)
        </button>
      </p>
    </section>
  );
}

function RegisterForm({ run }: { run: Run }) {
  const [call, setCall] = useState<ApiCall | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); // the browser would otherwise reload the page
    const form = new FormData(event.currentTarget);
    setCall(await run('POST', '/auth/register', Object.fromEntries(form)));
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Inscription (POST /auth/register)</legend>
        <Field label="Email" error={fieldError(call, 'email')}>
          <input name="email" type="email" autoComplete="email" />
        </Field>
        <Field label="Mot de passe (8 caractères min.)" error={fieldError(call, 'password')}>
          <input name="password" type="password" autoComplete="new-password" />
        </Field>
        <Field label="Nom" error={fieldError(call, 'name')}>
          <input name="name" autoComplete="name" />
        </Field>
        <ErrorLine call={call} />
        <button type="submit">S'inscrire</button>
      </fieldset>
    </form>
  );
}

function LoginForm({ run }: { run: Run }) {
  const [call, setCall] = useState<ApiCall | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCall(await run('POST', '/auth/login', Object.fromEntries(form)));
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Connexion (POST /auth/login)</legend>
        <Field label="Email" error={fieldError(call, 'email')}>
          <input name="email" type="email" autoComplete="username" />
        </Field>
        <Field label="Mot de passe" error={fieldError(call, 'password')}>
          <input name="password" type="password" autoComplete="current-password" />
        </Field>
        <ErrorLine call={call} />
        <button type="submit">Se connecter</button>
      </fieldset>
    </form>
  );
}

function MeForm({ run }: { run: Run }) {
  const [call, setCall] = useState<ApiCall | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCall(await run('PATCH', '/me', { name: form.get('name') }));
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Mon profil (GET /me, PATCH /me)</legend>
        <p>
          <button type="button" onClick={async () => setCall(await run('GET', '/me'))}>
            GET /me
          </button>
        </p>
        <Field label="Nouveau nom" error={fieldError(call, 'name')}>
          <input name="name" />
        </Field>
        <ErrorLine call={call} />
        <button type="submit">Changer mon nom</button>
      </fieldset>
    </form>
  );
}
