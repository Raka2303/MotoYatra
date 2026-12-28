import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { api } from '@/store/api';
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
  supabase.auth.getSession().then(async ({ data }) => {
    const session = data.session;
    if (session) {
      // A stored session can outlive its user, e.g. after `npm run db:reset`
      // locally or if the account is deleted. Check with the server and sign
      // out if the user no longer exists, instead of failing later.
      const { error } = await supabase.auth.getUser();
      if (
        error &&
        (error.status === 401 || error.status === 403 || error.status === 404)
      ) {
        await supabase.auth.signOut({ scope: 'local' });
        dispatch(sessionChanged(null));
        return;
      }
    }
    dispatch(sessionChanged(session));
  });
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      // Drop the previous user's cached data.
      dispatch(api.util.resetApiState());
    }
    dispatch(sessionChanged(session));
  });
  return () => data.subscription.unsubscribe();
}
