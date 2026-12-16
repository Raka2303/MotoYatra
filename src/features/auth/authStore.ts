import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

type AuthState = {
  session: Session | null;
  initialised: boolean;
  init: () => () => void;
};

export const useAuthStore = create<AuthState>(set => ({
  session: null,
  initialised: false,
  init: () => {
    supabase.auth.getSession().then(({ data }) => {
      set({ session: data.session, initialised: true });
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      set({ session, initialised: true });
    });
    return () => data.subscription.unsubscribe();
  },
}));
