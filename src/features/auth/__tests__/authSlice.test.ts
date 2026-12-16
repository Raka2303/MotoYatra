import type { Session } from '@supabase/supabase-js';
import { authReducer, sessionChanged } from '../authSlice';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

it('starts signed out and not yet initialised', () => {
  expect(authReducer(undefined, { type: 'init' })).toEqual({
    session: null,
    initialised: false,
  });
});

it('stores the session when Supabase reports one', () => {
  const session = { user: { id: 'u1' } } as Session;
  const state = authReducer(undefined, sessionChanged(session));
  expect(state.session?.user.id).toBe('u1');
  expect(state.initialised).toBe(true);
});

it('clears the session on sign-out', () => {
  const signedIn = authReducer(
    undefined,
    sessionChanged({ user: { id: 'u1' } } as Session),
  );
  expect(authReducer(signedIn, sessionChanged(null)).session).toBeNull();
});
