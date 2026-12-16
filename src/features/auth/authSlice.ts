import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { AppDispatch, RootState } from '@/store';

type AuthState = {
  session: Session | null;
  initialised: boolean;
};

const initialState: AuthState = { session: null, initialised: false };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionChanged(state, action: PayloadAction<Session | null>) {
      state.session = action.payload;
      state.initialised = true;
    },
  },
});

export const { sessionChanged } = authSlice.actions;
export const authReducer = authSlice.reducer;

export const selectSession = (state: RootState) => state.auth.session;
export const selectUser = (state: RootState) => state.auth.session?.user;
export const selectAuthInitialised = (state: RootState) =>
  state.auth.initialised;

/** Keeps the store in sync with Supabase auth. Returns an unsubscribe function. */
export function listenToAuth(dispatch: AppDispatch): () => void {
  supabase.auth.getSession().then(({ data }) => {
    dispatch(sessionChanged(data.session));
  });
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    dispatch(sessionChanged(session));
  });
  return () => data.subscription.unsubscribe();
}
