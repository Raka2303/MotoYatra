import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '@/store';
import type { PushMessage } from './push';

type Banner = PushMessage & { id: number };

type NotificationsState = { banner: Banner | null };

const initialState: NotificationsState = { banner: null };
let nextId = 1;

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    bannerShown: {
      reducer(state, action: PayloadAction<Banner>) {
        state.banner = action.payload;
      },
      prepare: (message: PushMessage) => ({
        payload: { ...message, id: nextId++ },
      }),
    },
    bannerHidden(state, action: PayloadAction<number | undefined>) {
      // Only hide the banner that asked, not a newer one.
      if (action.payload === undefined || state.banner?.id === action.payload) {
        state.banner = null;
      }
    },
  },
});

export const { bannerShown, bannerHidden } = notificationsSlice.actions;
export const notificationsReducer = notificationsSlice.reducer;
export const selectBanner = (state: RootState) => state.notifications.banner;
