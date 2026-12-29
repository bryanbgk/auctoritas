import { useState, type FormEvent } from 'react';
import { AuthError, PASSWORD_MIN } from '../auth/AuthService';
import { useServices } from './App';

export function AuthScreen() {
  const { auth } = useServices();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignup = mode === 'signup';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSignup) await auth.signUp({ email, password, displayName: name });
      else await auth.signIn(email, password);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : 'Algo deu errado. Tente de novo.');
      if (!(err instanceof AuthError)) console.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1 className="brand">Auctoritas</h1>
        <p className="muted">{isSignup ? 'Crie sua conta' : 'Entre para ver suas tarefas'}</p>

        {isSignup && (
          <label className="field">
            <span>Nome</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              placeholder="Como quer ser chamado"
            />
          </label>
        )}

        <label className="field">
          <span>E-mail</span>
          <input
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            required
          />
        </label>

        <label className="field">
          <span>Senha</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            minLength={isSignup ? PASSWORD_MIN : undefined}
            required
          />
          {isSignup && <small className="muted">Mínimo de {PASSWORD_MIN} caracteres.</small>}
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button className="btn primary block" disabled={busy}>
          {busy ? 'Aguarde…' : isSignup ? 'Criar conta' : 'Entrar'}
        </button>

        <button
          type="button"
          className="btn link block"
          onClick={() => {
            setMode(isSignup ? 'signin' : 'signup');
            setError(null);
          }}
        >
          {isSignup ? 'Já tenho conta' : 'Criar uma conta'}
        </button>

        <p className="hint muted">Por enquanto a conta e as tarefas ficam só neste aparelho.</p>
      </form>
    </main>
  );
}
