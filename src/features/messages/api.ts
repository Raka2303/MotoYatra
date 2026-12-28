import { skipToken } from '@reduxjs/toolkit/query';
import { useEffect } from 'react';
import { mergeMessages } from '@/features/chat/api';
import { supabase } from '@/lib/supabase';
import { useAppDispatch } from '@/store';
import { api, run, toApiError, type ApiError } from '@/store/api';

/** A private message between two people on a trip. */
export type DirectMessage = {
  id: number;
  chat_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

/** One row of the Messages inbox. */
export type InboxChat = {
  chat_id: string;
  trip_id: string;
  trip_title: string;
  other_id: string;
  other_name: string;
  last_body: string | null;
  last_sender_id: string | null;
  last_at: string;
  unread: number;
  /** False once either person left the trip or someone blocked the other. */
  can_send: boolean;
  blocked_by_me: boolean;
  /**
   * Message request state between two riders: 'none' (an open chat),
   * 'sent' (waiting for them), 'received' (waiting for me), 'declined' (I declined).
   */
  request: ChatRequest;
};

export type ChatRequest = 'none' | 'sent' | 'received' | 'declined';

/** A fellow rider on the "Riders on this trip" screen. */
export type TripRider = {
  rider_id: string;
  first_name: string;
  city: string | null;
  bike: string | null;
  paid: boolean;
  chat_id: string | null;
  /**
   * 'chat' (chatting), 'sent' (my request is waiting), 'received' (their
   * request is waiting for me), 'none' (I can send a request), 'locked'
   * (one of us hasn't paid), 'blocked' (I blocked them).
   */
  state: 'chat' | 'sent' | 'received' | 'none' | 'locked' | 'blocked';
  request_body: string | null;
  request_at: string | null;
};

/** An error from the database with a short code the app can act on. */
const CHAT_ERRORS: Record<string, string> = {
  cannot_message: "You can't message this person on this trip.",
  needs_request: 'Send a message request first. You can chat once they accept.',
  already_requested: 'You already sent a request. Wait for them to accept.',
  no_request: 'This request is no longer waiting for a reply.',
  bad_body: 'Write a message of up to 2000 characters.',
};

/** Turns a database error into a readable one, keeping its code (e.g. 'needs_request'). */
function chatError(error: { message: string; code?: string }): ApiError {
  return error.message in CHAT_ERRORS
    ? { message: CHAT_ERRORS[error.message], code: error.message }
    : toApiError(error);
}

const COLUMNS = 'id, chat_id, sender_id, body, created_at';

/** Runs a Supabase call, mapping chat errors to readable messages. */
async function runChat<T>(
  fn: () => Promise<T>,
): Promise<{ data: T } | { error: ApiError }> {
  try {
    return { data: await fn() };
  } catch (e) {
    return { error: chatError(toApiError(e)) };
  }
}

const messagesApi = api.injectEndpoints({
  endpoints: build => ({
    /** My private chats, newest first. */
    inbox: build.query<InboxChat[], string>({
      queryFn: () =>
        run(async () => {
          const { data, error } = await supabase.rpc('my_direct_chats');
          if (error) {
            throw error;
          }
          return (data ?? []) as InboxChat[];
        }),
      providesTags: ['Inbox'],
    }),

    /** Finds the private chat with someone on a trip, or opens one with the organiser. */
    openDirectChat: build.mutation<string, { tripId: string; otherId: string }>(
      {
        queryFn: ({ tripId, otherId }) =>
          runChat(async () => {
            const { data, error } = await supabase.rpc('open_direct_chat', {
              p_trip_id: tripId,
              p_other: otherId,
            });
            if (error) {
              throw error;
            }
            return data as string;
          }),
        invalidatesTags: ['Inbox'],
      },
    ),

    /** A private chat's latest messages, kept live while a screen shows them. */
    directMessages: build.query<DirectMessage[], string>({
      queryFn: chatId =>
        run(async () => {
          const { data, error } = await supabase
            .from('direct_messages')
            .select(COLUMNS)
            .eq('chat_id', chatId)
            .order('created_at', { ascending: false })
            .limit(200);
          if (error) {
            throw error;
          }
          return ((data ?? []) as DirectMessage[]).reverse();
        }),
      providesTags: (_r, _e, chatId) => [{ type: 'Direct', id: chatId }],
      async onCacheEntryAdded(
        chatId,
        { cacheDataLoaded, cacheEntryRemoved, updateCachedData },
      ) {
        await cacheDataLoaded.catch(() => undefined);
        const channel = supabase
          .channel(`direct:${chatId}:${Math.random().toString(36).slice(2)}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'direct_messages',
              filter: `chat_id=eq.${chatId}`,
            },
            payload => {
              updateCachedData(list =>
                mergeMessages(list, [payload.new as DirectMessage]),
              );
            },
          )
          .subscribe();
        await cacheEntryRemoved;
        supabase.removeChannel(channel);
      },
    }),

    sendDirect: build.mutation<DirectMessage, { chatId: string; body: string }>(
      {
        queryFn: ({ chatId, body }) =>
          run(async () => {
            const { data, error } = await supabase
              .from('direct_messages')
              .insert({ chat_id: chatId, body: body.trim() })
              .select(COLUMNS)
              .single();
            if (error) {
              throw error.code === '42501'
                ? {
                    message:
                      'This chat is closed, so the message was not sent.',
                    code: error.code,
                  }
                : error;
            }
            return data as DirectMessage;
          }),
        async onQueryStarted({ chatId }, { dispatch, queryFulfilled }) {
          const { data: message } = await queryFulfilled;
          dispatch(
            messagesApi.util.updateQueryData('directMessages', chatId, list =>
              mergeMessages(list, [message]),
            ),
          );
        },
        invalidatesTags: ['Inbox'],
      },
    ),

    setBlocked: build.mutation<void, { otherId: string; blocked: boolean }>({
      queryFn: ({ otherId, blocked }) =>
        run(async () => {
          const { error } = blocked
            ? await supabase.from('blocks').insert({ blocked_id: otherId })
            : await supabase.from('blocks').delete().eq('blocked_id', otherId);
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: ['Inbox', 'TripRiders'],
    }),

    /** The other riders going on a trip, with my chat state with each. */
    tripRiders: build.query<TripRider[], string>({
      queryFn: tripId =>
        run(async () => {
          const { data, error } = await supabase.rpc('trip_riders', {
            p_trip_id: tripId,
          });
          if (error) {
            throw error;
          }
          return (data ?? []) as TripRider[];
        }),
      providesTags: (_r, _e, tripId) => [{ type: 'TripRiders', id: tripId }],
    }),

    /** Sends a first message to another rider as a message request. */
    sendChatRequest: build.mutation<
      string,
      { tripId: string; otherId: string; body: string }
    >({
      queryFn: ({ tripId, otherId, body }) =>
        runChat(async () => {
          const { data, error } = await supabase.rpc('send_chat_request', {
            p_trip_id: tripId,
            p_other: otherId,
            p_body: body.trim(),
          });
          if (error) {
            throw error;
          }
          return data as string;
        }),
      invalidatesTags: (_r, _e, { tripId }) => [
        { type: 'TripRiders', id: tripId },
        'Inbox',
      ],
    }),

    /** Accepts or declines a message request sent to me. */
    respondChatRequest: build.mutation<
      void,
      { chatId: string; accept: boolean; tripId?: string }
    >({
      queryFn: ({ chatId, accept }) =>
        runChat(async () => {
          const { error } = await supabase.rpc('respond_chat_request', {
            p_chat_id: chatId,
            p_accept: accept,
          });
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: (_r, _e, { tripId }) =>
        tripId ? ['Inbox', { type: 'TripRiders', id: tripId }] : ['Inbox'],
    }),
  }),
});

export const {
  useOpenDirectChatMutation,
  useDirectMessagesQuery,
  useSendDirectMutation,
  useSetBlockedMutation,
  useSendChatRequestMutation,
  useRespondChatRequestMutation,
} = messagesApi;

/** My private chats, refreshed every 30 s for the badges. */
export function useInbox(userId: string) {
  return messagesApi.useInboxQuery(userId || skipToken, {
    pollingInterval: 30_000,
  });
}

/** Fellow riders on a trip, refreshed every 30 s; skipped until the rider is going. */
export function useTripRiders(tripId: string, enabled = true) {
  return messagesApi.useTripRidersQuery(enabled ? tripId : skipToken, {
    pollingInterval: 30_000,
  });
}

export function totalUnread(chats: InboxChat[] | undefined): number {
  return (chats ?? []).reduce((sum, c) => sum + c.unread, 0);
}

/** Refreshes the inbox whenever a private message I can see arrives. */
export function useInboxLive(userId: string) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!userId) {
      return;
    }
    const channel = supabase
      .channel(`inbox:${userId}:${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        () => {
          dispatch(api.util.invalidateTags(['Inbox']));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, dispatch]);
}

/** Marks the chat read whenever the number of messages on screen changes. */
export function useMarkDirectRead(
  chatId: string,
  userId: string,
  messageCount: number,
) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    supabase
      .rpc('mark_direct_read', { p_chat_id: chatId })
      .then(({ error }) => {
        if (!error) {
          dispatch(
            messagesApi.util.updateQueryData('inbox', userId, chats => {
              const chat = chats.find(c => c.chat_id === chatId);
              if (chat) {
                chat.unread = 0;
              }
            }),
          );
        }
      });
  }, [chatId, userId, messageCount, dispatch]);
}

/** Refreshes chats and rider lists when a request I'm part of is accepted or declined. */
export function useChatStatusLive(userId: string) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (!userId) {
      return;
    }
    const channel = supabase
      .channel(`chats:${userId}:${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'direct_chats' },
        () => {
          dispatch(api.util.invalidateTags(['Inbox', 'TripRiders']));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, dispatch]);
}

/** For tests that drive the endpoints through a real store. */
export const messagesApiForTests = messagesApi;
