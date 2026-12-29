import { useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import { Logo } from './Brand';

export function Login() {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email')), password = String(f.get('password'));
    const { error } = signup
      ? await supabase.auth.signUp({ email, password, options: { data: { name: String(f.get('name')).trim() } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setError(error?.message ?? '');
  }
  return (
    <main className="login">
      <Logo />
      <p className="slogan">Sua mesa de RPG, onde a turma estiver.</p>
      <div className="panel">
      <form onSubmit={submit} className="stack">
        {signup && <input name="name" placeholder="Seu nome" required />}
        <input name="email" type="email" placeholder="E-mail" required />
        <input name="password" type="password" placeholder="Senha (mín. 6)" minLength={6} required />
        <button>{signup ? 'Criar conta' : 'Entrar'}</button>
      </form>
      <button className="link" onClick={() => setSignup(!signup)}>{signup ? 'Já tenho conta' : 'Criar uma conta'}</button>
      {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}
