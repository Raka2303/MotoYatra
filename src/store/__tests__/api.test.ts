import { chatApiForTests } from '@/features/chat/api';
import { messagesApiForTests } from '@/features/messages/api';
import { store } from '@/store';
import { api, toApiError } from '@/store/api';

// A tiny stand-in for the Supabase client: each call returns the next reply.
const mockReplies: { data: unknown; error: unknown }[] = [];
jest.mock('@/lib/supabase', () => {
  const chain: Record<string, unknown> = {};
  const reply = () => Promise.resolve(mockReplies.shift());
  for (const name of ['select', 'eq', 'order', 'insert', 'in']) {
    chain[name] = () => chain;
  }
  chain.limit = reply;
  chain.single = reply;
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      from: () => chain,
      rpc: reply,
      channel: () => channel,
      removeChannel: jest.fn(),
    },
  };
});

const message = (id: number, created_at: string) => ({
  id,
  trip_id: 'trip-1',
  sender_id: 'rider-2',
  body: `Message ${id}`,
  kind: 'chat',
  created_at,
});

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  store.dispatch(api.util.resetApiState());
  mockReplies.length = 0;
});

describe('RTK Query store', () => {
  it('loads a chat and adds a sent message to it', async () => {
    mockReplies.push({
      data: [message(1, '2026-12-22T09:00:00Z')],
      error: null,
    });
    const sub = store.dispatch(
      chatApiForTests.endpoints.chatMessages.initiate('trip-1'),
    );
    await sub;
    mockReplies.push({ data: message(2, '2026-12-22T09:01:00Z'), error: null });
    await store.dispatch(
      chatApiForTests.endpoints.sendMessage.initiate({
        tripId: 'trip-1',
        body: 'Hello',
        kind: 'chat',
      }),
    );
    const cached = chatApiForTests.endpoints.chatMessages.select('trip-1')(
      store.getState(),
    );
    expect(cached.data?.map(m => m.id)).toEqual([1, 2]);
    sub.unsubscribe();
  });

  it('turns database errors into readable errors with a code', async () => {
    mockReplies.push({ data: null, error: { message: 'needs_request' } });
    const result = await store.dispatch(
      messagesApiForTests.endpoints.openDirectChat.initiate({
        tripId: 'trip-1',
        otherId: 'rider-2',
      }),
    );
    expect('error' in result && result.error).toEqual({
      message: 'Send a message request first. You can chat once they accept.',
      code: 'needs_request',
    });
  });

  it('keeps Postgres error codes', () => {
    expect(toApiError({ message: 'denied', code: '42501' })).toEqual({
      message: 'denied',
      code: '42501',
    });
    expect(toApiError('boom')).toEqual({ message: 'boom' });
  });
});
