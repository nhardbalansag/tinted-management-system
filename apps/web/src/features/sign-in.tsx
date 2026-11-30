import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { signInSchema } from '@tint/validation';
import { Brand } from '../components/brand.js';
import { ApiError, login, sessionKey } from '../lib/api.js';

export function SignIn() {
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState('');
  const signIn = useMutation({
    mutationFn: login,
    gcTime: 0,
    onSuccess: async (owner) => {
      await queryClient.cancelQueries({ queryKey: sessionKey });
      queryClient.setQueryData(sessionKey, owner);
    },
  });
  const errorMessage = validationError || (signIn.isError
    ? (signIn.error instanceof ApiError ? signIn.error.message : 'Couldn’t reach the workspace. Try again.')
    : '');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError('');
    signIn.reset();
    const form = new FormData(event.currentTarget);
    const credentials = signInSchema.safeParse({ email: form.get('email'), password: form.get('password') });
    if (!credentials.success) {
      setValidationError('Enter a valid email and password.');
      return;
    }
    signIn.mutate(credentials.data);
  }

  return (
    <main className="login-page">
      <div className="login-brand"><Brand /></div>
      <section className="login-card" aria-labelledby="login-title">
        <span className="icon-tile"><LockKeyhole aria-hidden="true" size={19} /></span>
        <h1 id="login-title">Sign in</h1>
        <p>Use your owner account to open the workspace.</p>
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="username" maxLength={254} required />
          <label htmlFor="password">Password</label>
          <div className="password-field">
            <input
              id="password" name="password" type={showPassword ? 'text' : 'password'}
              autoComplete="current-password" maxLength={128} required
            />
            <button
              className="icon-button" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          <button className="button-primary" disabled={signIn.isPending}>
            {signIn.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
