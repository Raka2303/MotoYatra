import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type {
  ChatMessage,
  MessageKind,
  Registration,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const chatKey = (tripId: string) => ['chat', tripId] as const;
export const chatNamesKey = (tripId: string) => ['chat-names', tripId] as const;
export const unreadKey = (userId: string) => ['chat-unread', userId] as const;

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

/**
 * The latest messages of a trip's chat, oldest first, kept live with Supabase
 * Realtime. The database only returns what this user may read: the whole chat
 * for the organiser and paid riders, announcements for approved riders.
 */
export function useChatMessages(tripId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: chatKey(tripId),
    queryFn: async () => {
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
    },
  });

  useEffect(() => {
    // A unique topic per screen, so two open chat screens don't share a channel.
    const topic = `chat:${tripId}:${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `trip_id=eq.${tripId}`,
        },
        payload => {
          const message = payload.new as ChatMessage;
          queryClient.setQueryData<ChatMessage[]>(chatKey(tripId), list =>
            mergeMessages(list ?? [], [message]),
          );
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [tripId, queryClient]);

  return query;
}

/** Display names of the people in a chat, from their public rider cards. */
export function useSenderNames(tripId: string, senderIds: string[]) {
  const ids = [...new Set(senderIds)].sort();
  return useQuery({
    queryKey: [...chatNamesKey(tripId), ids.join(',')],
    enabled: ids.length > 0,
    placeholderData: previous => previous,
    queryFn: async () => {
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
    },
  });
}

export function useSendMessage(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, kind }: { body: string; kind: MessageKind }) => {
      const { data, error } = await supabase
        .from('messages')
        .insert({ trip_id: tripId, body: body.trim(), kind })
        .select(COLUMNS)
        .single();
      if (error) {
        throw error;
      }
      return data as ChatMessage;
    },
    onSuccess: message => {
      queryClient.setQueryData<ChatMessage[]>(chatKey(tripId), list =>
        mergeMessages(list ?? [], [message]),
      );
    },
  });
}

/** Unread messages from other people, by trip id. Refreshes every 30 s. */
export function useUnreadCounts(userId: string) {
  return useQuery({
    queryKey: unreadKey(userId),
    enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('chat_unread_counts');
      if (error) {
        throw error;
      }
      const counts: Record<string, number> = {};
      for (const row of (data ?? []) as { trip_id: string; unread: number }[]) {
        counts[row.trip_id] = row.unread;
      }
      return counts;
    },
  });
}

/** Marks the chat read whenever the number of messages on screen changes. */
export function useMarkChatRead(
  tripId: string,
  userId: string,
  messageCount: number,
  enabled: boolean,
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) {
      return;
    }
    supabase.rpc('mark_chat_read', { p_trip_id: tripId }).then(({ error }) => {
      if (!error) {
        queryClient.setQueryData<Record<string, number>>(
          unreadKey(userId),
          counts => (counts ? { ...counts, [tripId]: 0 } : counts),
        );
      }
    });
  }, [tripId, userId, messageCount, enabled, queryClient]);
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
