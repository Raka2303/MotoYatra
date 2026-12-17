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
};

export const inboxKey = (userId: string) => ['inbox', userId] as const;
export const directKey = (chatId: string) => ['direct', chatId] as const;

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
        throw new Error(
          error.message === 'cannot_message'
            ? "You can't message this person on this trip."
            : error.message,
        );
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
