/**
 * A resolved chat is finished: the API refuses messages to it with 409 (support.service), and
 * `openConversation` is what mints its replacement. The widget had no notion of `resolved`, so
 * the chat it loaded on open became the chat it wrote to — and every send failed behind a
 * "try again" that never could. Found on CS-JAYCNG, airanggo.com, 2026-12-15.
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const api = vi.hoisted(() => ({
    fetchAvailability:  vi.fn(),
    fetchConversation:  vi.fn(),
    openConversation:   vi.fn(),
    markReplyRead: vi.fn().mockResolvedValue(undefined),
    sendMessage:        vi.fn(),
    uploadAttachment:   vi.fn(),
    openStream:         vi.fn(),
}));
vi.mock('@/features/support/api/support.api', () => api);
vi.mock('next-intl', () => ({ useLocale: () => 'ko' }));
vi.mock('@/shared/auth/store', () => ({
    useAuthStore: (select: (s: { user: unknown }) => unknown) => select({ user: { id: 'u1' } }),
}));

import { useSupportChat } from './useSupportChat';

const conversation = (status: string) => ({
    id: `conv-${status}`, reference: 'CS-JAYCNG', status,
    locale: 'ko', createdAt: '2026-09-28T09:30:45Z', updatedAt: '2026-09-28T10:11:01Z',
});

const message = {
    id: 'm1', senderType: 'guest', body: 'hi', noticeCode: null,
    translatedBody: null, translatedLang: null, translationStatus: null,
    attachments: [], createdAt: '2026-12-15T02:35:00Z',
};

beforeEach(() => {
    vi.clearAllMocks();
    api.fetchAvailability.mockResolvedValue({ attachments: false });
    api.openStream.mockReturnValue({ addEventListener: vi.fn(), close: vi.fn() });
    api.sendMessage.mockResolvedValue(message);
});

async function openedWith(status: string) {
    api.fetchConversation.mockResolvedValue({ conversation: conversation(status), messages: [] });
    const hook = renderHook(() => useSupportChat());
    await act(async () => { await hook.result.current.open(); });
    await waitFor(() => expect(hook.result.current.conversation).not.toBeNull());
    return hook;
}

describe('useSupportChat — writing into a chat that is already resolved', () => {
    it('keeps the reference and transcript on an explicit follow-up', async () => {
        const { result } = await openedWith('resolved');
        act(() => result.current.followUp());
        expect(api.sendMessage).not.toHaveBeenCalled();
        api.uploadAttachment.mockResolvedValue({ id: 'file' });
        await act(async () => { await result.current.attach(new File(['x'], 'receipt.png')); });
        expect(api.uploadAttachment).toHaveBeenCalledWith('conv-resolved', expect.any(File), true);
        await act(async () => { await result.current.send('Any news on my refund?'); });
        expect(api.sendMessage).toHaveBeenCalledWith('conv-resolved', 'Any news on my refund?', ['file'], true);
        expect(result.current.resolved).toBe(true); // A later resolution needs fresh consent to follow up.
        expect(api.openConversation).not.toHaveBeenCalled();
    });

    it('starts a new chat rather than sending into the resolved one', async () => {
        api.openConversation.mockResolvedValue(conversation('open'));
        const { result } = await openedWith('resolved');

        await act(async () => { await result.current.send('텍스트를 넣을때'); });
        expect(api.sendMessage).not.toHaveBeenCalled();
        act(() => result.current.startNew());
        await act(async () => { await result.current.send('텍스트를 넣을때'); });

        expect(api.openConversation).toHaveBeenCalledWith('ko');
        expect(api.sendMessage).toHaveBeenCalledWith('conv-open', '텍스트를 넣을때', []);
        expect(result.current.failed).toBe(false);
    });

    it('keeps writing into a chat that is still open', async () => {
        const { result } = await openedWith('open');

        await act(async () => { await result.current.send('hi'); });

        expect(api.openConversation).not.toHaveBeenCalled();
        expect(api.sendMessage).toHaveBeenCalledWith('conv-open', 'hi', []);
    });

    it('attaching to a resolved chat also starts a new one', async () => {
        api.openConversation.mockResolvedValue(conversation('open'));
        api.uploadAttachment.mockResolvedValue({ id: 'a1' });
        const { result } = await openedWith('resolved');

        const file = new File(['x'], 'x.png');
        await act(async () => { await result.current.attach(file); });
        expect(api.uploadAttachment).not.toHaveBeenCalled();
        act(() => result.current.startNew());
        await act(async () => { await result.current.attach(file); });

        expect(api.uploadAttachment).toHaveBeenCalledWith('conv-open', expect.any(File));
    });
});
