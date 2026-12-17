import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { mergeMessages } from '@/features/chat/api';
import { supabase } from '@/lib/supabase';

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
export class ChatError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

const CHAT_ERRORS: Record<string, string> = {
  cannot_message: "You can't message this person on this trip.",
  needs_request: 'Send a message request first. You can chat once they accept.',
  already_requested: 'You already sent a request. Wait for them to accept.',
  no_request: 'This request is no longer waiting for a reply.',
  bad_body: 'Write a message of up to 2000 characters.',
};

function chatError(error: { message: string }): ChatError {
  return new ChatError(
    CHAT_ERRORS[error.message] ?? error.message,
    error.message in CHAT_ERRORS ? error.message : undefined,
  );
}

export const inboxKey = (userId: string) => ['inbox', userId] as const;
export const directKey = (chatId: string) => ['direct', chatId] as const;
export const tripRidersKey = (tripId: string) =>
  ['tripRiders', tripId] as const;

const COLUMNS = 'id, chat_id, sender_id, body, created_at';

/** My private chats, newest first. Refreshes every 30 s for the badges. */
export function useInbox(userId: string) {
  return useQuery({
    queryKey: inboxKey(userId),
    enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_direct_chats');
      if (error) {
        throw error;
      }
      return (data ?? []) as InboxChat[];
    },
  });
}

export function totalUnread(chats: InboxChat[] | undefined): number {
  return (chats ?? []).reduce((sum, c) => sum + c.unread, 0);
}

/** Refreshes the inbox whenever a private message I can see arrives. */
export function useInboxLive(userId: string) {
  const queryClient = useQueryClient();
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
          queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}

/** Finds or starts the private chat with someone on a trip. */
export function useOpenDirectChat() {
  return useMutation({
    mutationFn: async ({
      tripId,
      otherId,
    }: {
      tripId: string;
      otherId: string;
    }) => {
      const { data, error } = await supabase.rpc('open_direct_chat', {
        p_trip_id: tripId,
        p_other: otherId,
      });
      if (error) {
        throw chatError(error);
      }
      return data as string;
    },
  });
}

export function useDirectMessages(chatId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: directKey(chatId),
    queryFn: async () => {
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
    },
  });

  useEffect(() => {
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
          queryClient.setQueryData<DirectMessage[]>(directKey(chatId), list =>
            mergeMessages(list ?? [], [payload.new as DirectMessage]),
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [chatId, queryClient]);

  return query;
}

export function useSendDirect(chatId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const { data, error } = await supabase
        .from('direct_messages')
        .insert({ chat_id: chatId, body: body.trim() })
        .select(COLUMNS)
        .single();
      if (error) {
        throw new Error(
          error.code === '42501'
            ? 'This chat is closed, so the message was not sent.'
            : error.message,
        );
      }
      return data as DirectMessage;
    },
    onSuccess: message => {
      queryClient.setQueryData<DirectMessage[]>(directKey(chatId), list =>
        mergeMessages(list ?? [], [message]),
      );
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
    },
  });
}

/** Marks the chat read whenever the number of messages on screen changes. */
export function useMarkDirectRead(
  chatId: string,
  userId: string,
  messageCount: number,
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    supabase
      .rpc('mark_direct_read', { p_chat_id: chatId })
      .then(({ error }) => {
        if (!error) {
          queryClient.setQueryData<InboxChat[]>(inboxKey(userId), chats =>
            chats?.map(c => (c.chat_id === chatId ? { ...c, unread: 0 } : c)),
          );
        }
      });
  }, [chatId, userId, messageCount, queryClient]);
}

export function useSetBlocked(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      otherId,
      blocked,
    }: {
      otherId: string;
      blocked: boolean;
    }) => {
      const { error } = blocked
        ? await supabase.from('blocks').insert({ blocked_id: otherId })
        : await supabase.from('blocks').delete().eq('blocked_id', otherId);
      if (error) {
        throw error;
      }
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) }),
  });
}

/** The other riders going on a trip, with my chat state with each. */
export function useTripRiders(tripId: string) {
  return useQuery({
    queryKey: tripRidersKey(tripId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('trip_riders', {
        p_trip_id: tripId,
      });
      if (error) {
        throw error;
      }
      return (data ?? []) as TripRider[];
    },
  });
}

/** How many other riders are going, per trip I'm going on. */
export function useRiderCounts(userId: string) {
  return useQuery({
    queryKey: ['riderCounts', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_trip_rider_counts');
      if (error) {
        throw error;
      }
      return Object.fromEntries(
        ((data ?? []) as { trip_id: string; others: number }[]).map(r => [
          r.trip_id,
          r.others,
        ]),
      ) as Record<string, number>;
    },
  });
}

/** Sends a first message to another rider as a message request. */
export function useSendChatRequest(tripId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      otherId,
      body,
    }: {
      otherId: string;
      body: string;
    }) => {
      const { data, error } = await supabase.rpc('send_chat_request', {
        p_trip_id: tripId,
        p_other: otherId,
        p_body: body.trim(),
      });
      if (error) {
        throw chatError(error);
      }
      return data as string;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: tripRidersKey(tripId) });
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
    },
  });
}

/** Accepts or declines a message request sent to me. */
export function useRespondChatRequest(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      chatId,
      accept,
    }: {
      chatId: string;
      accept: boolean;
      tripId?: string;
    }) => {
      const { error } = await supabase.rpc('respond_chat_request', {
        p_chat_id: chatId,
        p_accept: accept,
      });
      if (error) {
        throw chatError(error);
      }
    },
    onSettled: (_data, _error, { tripId }) => {
      queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
      if (tripId) {
        queryClient.invalidateQueries({ queryKey: tripRidersKey(tripId) });
      }
    },
  });
}

/** Refreshes the inbox when a request I'm part of is accepted or declined. */
export function useChatStatusLive(userId: string, onChange?: () => void) {
  const queryClient = useQueryClient();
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
          queryClient.invalidateQueries({ queryKey: inboxKey(userId) });
          onChange?.();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient, onChange]);
}
