import { skipToken } from '@reduxjs/toolkit/query';
import { useEffect } from 'react';
import type {
  ChatMessage,
  MessageKind,
  Registration,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { useAppDispatch } from '@/store';
import { api, run } from '@/store/api';

const COLUMNS = 'id, trip_id, sender_id, body, kind, created_at';
const PAGE = 200;

/** Adds messages to a list sorted oldest first, skipping ones already there. */
export function mergeMessages<T extends { id: number; created_at: string }>(
  list: T[],
  incoming: T[],
): T[] {
  const seen = new Set(list.map(m => m.id));
  const added = incoming.filter(m => !seen.has(m.id));
  if (added.length === 0) {
    return list;
  }
  return [...list, ...added].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id,
  );
}

const chatApi = api.injectEndpoints({
  endpoints: build => ({
    /**
     * The latest messages of a trip's chat, oldest first, kept live with
     * Supabase Realtime while a screen shows them. The database only returns
     * what this user may read: the organiser and paid riders.
     */
    chatMessages: build.query<ChatMessage[], string>({
      queryFn: tripId =>
        run(async () => {
          const { data, error } = await supabase
            .from('messages')
            .select(COLUMNS)
            .eq('trip_id', tripId)
            .order('created_at', { ascending: false })
            .limit(PAGE);
          if (error) {
            throw error;
          }
          return ((data ?? []) as ChatMessage[]).reverse();
        }),
      providesTags: (_r, _e, tripId) => [{ type: 'Chat', id: tripId }],
      async onCacheEntryAdded(
        tripId,
        { cacheDataLoaded, cacheEntryRemoved, updateCachedData },
      ) {
        await cacheDataLoaded.catch(() => undefined);
        const channel = supabase
          .channel(`chat:${tripId}:${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `trip_id=eq.${tripId}`,
            },
            payload => {
              updateCachedData(list =>
                mergeMessages(list, [payload.new as ChatMessage]),
              );
            },
          )
          .subscribe();
        await cacheEntryRemoved;
        supabase.removeChannel(channel);
      },
    }),

    /** Display names of the people in a chat, from their public rider cards. */
    senderNames: build.query<
      Record<string, string>,
      { tripId: string; ids: string[] }
    >({
      queryFn: ({ ids }) =>
        run(async () => {
          const { data, error } = await supabase
            .from('public_profiles')
            .select('id, name')
            .in('id', ids);
          if (error) {
            throw error;
          }
          const names: Record<string, string> = {};
          for (const row of (data ?? []) as { id: string; name: string }[]) {
            names[row.id] = row.name;
          }
          return names;
        }),
    }),

    sendMessage: build.mutation<
      ChatMessage,
      { tripId: string; body: string; kind: MessageKind }
    >({
      queryFn: ({ tripId, body, kind }) =>
        run(async () => {
          const { data, error } = await supabase
            .from('messages')
            .insert({ trip_id: tripId, body: body.trim(), kind })
            .select(COLUMNS)
            .single();
          if (error) {
            throw error;
          }
          return data as ChatMessage;
        }),
      async onQueryStarted({ tripId }, { dispatch, queryFulfilled }) {
        const { data: message } = await queryFulfilled;
        dispatch(
          chatApi.util.updateQueryData('chatMessages', tripId, list =>
            mergeMessages(list, [message]),
          ),
        );
      },
    }),

    /** Unread messages from other people, by trip id. */
    unreadCounts: build.query<Record<string, number>, string>({
      queryFn: () =>
        run(async () => {
          const { data, error } = await supabase.rpc('chat_unread_counts');
          if (error) {
            throw error;
          }
          const counts: Record<string, number> = {};
          for (const row of (data ?? []) as {
            trip_id: string;
            unread: number;
          }[]) {
            counts[row.trip_id] = row.unread;
          }
          return counts;
        }),
      providesTags: ['Unread'],
    }),
  }),
});

export const {
  useChatMessagesQuery,
  useSenderNamesQuery,
  useSendMessageMutation,
} = chatApi;

/** Unread group chat messages by trip id, refreshed every 30 s for the badges. */
export function useUnreadCounts(userId: string) {
  return chatApi.useUnreadCountsQuery(userId || skipToken, {
    pollingInterval: 30_000,
  });
}

/** Display names for a chat's senders; keeps the last names while new ones load. */
export function useSenderNames(tripId: string, senderIds: string[]) {
  const ids = [...new Set(senderIds)].sort();
  return useSenderNamesQuery(ids.length ? { tripId, ids } : skipToken);
}

/** Marks the chat read whenever the number of messages on screen changes. */
export function useMarkChatRead(
  tripId: string,
  userId: string,
  messageCount: number,
  enabled: boolean,
) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!enabled) {
      return;
    }
    supabase.rpc('mark_chat_read', { p_trip_id: tripId }).then(({ error }) => {
      if (!error) {
        dispatch(
          chatApi.util.updateQueryData('unreadCounts', userId, counts => {
            counts[tripId] = 0;
          }),
        );
      }
    });
  }, [tripId, userId, messageCount, enabled, dispatch]);
}

/** Whether a user can open a trip's group chat: organiser and paid riders only. */
export type ChatAccess = 'full' | 'none';

export function chatAccess(
  isOrganiser: boolean,
  registration: Pick<Registration, 'status'> | null,
): ChatAccess {
  return isOrganiser || registration?.status === 'paid' ? 'full' : 'none';
}

/** The pop-up shown to a rider who taps the group chat before paying. */
export type ChatPrompt = {
  title: string;
  message: string;
  /** The next step for their booking, if there is one to take now. */
  action?: { label: string; to: 'details' | 'payment' };
};

export function groupChatPrompt(
  registration: Pick<Registration, 'status'> | null,
): ChatPrompt {
  const title = 'Group chat is for paid riders';
  switch (registration?.status) {
    case 'approved':
      return {
        title,
        message:
          "You're approved for this trip. Pay to confirm your seat and join the group chat with the organiser and other riders.",
        action: { label: 'Pay now', to: 'payment' },
      };
    case 'requested':
    case 'waitlisted':
      return {
        title,
        message:
          "Your request is waiting for the organiser. Once you're approved and have paid, you can join the group chat.",
      };
    default:
      return {
        title,
        message:
          'Register for this trip to join the group chat. Book a seat, and once the organiser approves you and you pay, you can chat with everyone on the trip.',
        action: { label: 'Book a seat', to: 'details' },
      };
  }
}

/** For tests that drive the endpoints through a real store. */
export const chatApiForTests = chatApi;
