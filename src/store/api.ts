import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';

/**
 * RTK Query holds everything the app loads from Supabase (trips, profiles,
 * registrations, chats). Each feature adds its endpoints to this one API with
 * `api.injectEndpoints`, in its own `api.ts`.
 *
 * Endpoints call Supabase directly (there's no REST base URL), so they use
 * `queryFn` with `fakeBaseQuery` and return errors as plain `ApiError` objects
 * that can live in the Redux store.
 */

/** An error from Supabase or our functions, safe to keep in the store. */
export type ApiError = {
  message: string;
  /** A short code the app can act on, e.g. 'needs_request', or a Postgres code. */
  code?: string;
};

export function toApiError(e: unknown): ApiError {
  if (e && typeof e === 'object' && 'message' in e) {
    const { message, code } = e as { message: unknown; code?: unknown };
    return {
      message: String(message),
      ...(typeof code === 'string' ? { code } : {}),
    };
  }
  return { message: String(e) };
}

/** Runs a Supabase call that throws on error, in the shape `queryFn` returns. */
export async function run<T>(
  fn: () => Promise<T>,
): Promise<{ data: T } | { error: ApiError }> {
  try {
    return { data: await fn() };
  } catch (e) {
    return { error: toApiError(e) };
  }
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fakeBaseQuery<ApiError>(),
  // Data older than a minute is refetched when a screen opens it again.
  refetchOnMountOrArgChange: 60,
  tagTypes: [
    'Trips',
    'Trip',
    'Registration',
    'PrivateDetails',
    'MyTrips',
    'Payment',
    'RefundQuote',
    'Profile',
    'Organiser',
    'OrganisedTrips',
    'TripRequests',
    'TripEdit',
    'Chat',
    'Unread',
    'Inbox',
    'Direct',
    'TripRiders',
    'NotificationPrefs',
  ],
  endpoints: () => ({}),
});
