import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, type Campaign } from './supabase';
import { Login } from './Login';
import { Lobby } from './Lobby';
import { Room } from './Room';
import { Profile } from './Profile';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [profile, setProfile] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setCampaign(null); setProfile(false); } });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!session) return <Login />;
  const name: string = session.user.user_metadata.name ?? 'Anônimo';
  if (profile) return <Profile userId={session.user.id} email={session.user.email ?? ''} fallback={name} onBack={() => setProfile(false)} />;
  return campaign
    ? <Room campaign={campaign} name={name} onBack={() => setCampaign(null)} />
    : <Lobby name={name} userId={session.user.id} onOpen={setCampaign} onProfile={() => setProfile(true)} />;
}
