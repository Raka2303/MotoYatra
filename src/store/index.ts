import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { authReducer } from '@/features/auth/authSlice';
import { notificationsReducer } from '@/features/notifications/notificationsSlice';
import { api } from './api';

// Redux Toolkit holds app state (who is signed in), and RTK Query (`api`)
// holds data loaded from Supabase, with caching and refetching.
export const store = configureStore({
  reducer: {
    auth: authReducer,
    notifications: notificationsReducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware().concat(api.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
