/**
 * The widget, rendered.
 *
 * The reducer's tests cover what the transcript should contain; these cover that the thing on
 * screen is wired to it at all. A signed-out visitor gets the launcher but not the chat
 * (ADR-0032, issue #41): it opens a sign-in prompt, and the chat opens once they are signed in.
 */

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import { SupportWidget } from '@/features/support/components/SupportWidget';
import en from '@/locales/en.json';
import { useAuthStore } from '@/shared/auth/store';
import { useSupportWidget } from '@/features/support/lib/supportWidget.store';
import { useAuthStore as useSessionStore } from '@/shared/stores/auth.store';

const conversation = {
    id: 'c1', reference: 'CG-4821', status: 'waiting_human', locale: 'ko',
    createdAt: '2026-09-25T09:00:00.000Z', updatedAt: '2026-09-25T09:00:00.000Z',
};

const api = vi.hoisted(() => ({
    uploadAttachment:  vi.fn(),
    attachmentHref:    vi.fn((id: string) => `/api/v2/support/attachments/${id}`),
    reportSuggestion:  vi.fn(),
    fetchAvailability: vi.fn(),
    fetchConversation: vi.fn(),
    openConversation:  vi.fn(),
    markReplyRead: vi.fn().mockResolvedValue(undefined),
    sendMessage:       vi.fn(),
    openStream:        vi.fn(),
}));

vi.mock('@/features/support/api/support.api', () => api);
// The button's skin follows the theme and route, neither of which these tests are about.
vi.mock('@/shared/components/ChromeToneContext', () => ({ useChromeTone: () => 'light' }));

const signedIn = (yes: boolean) =>
    useAuthStore.setState({ user: yes ? ({ id: 'u1', email: 'someone@example.com' } as never) : null });

function renderWidget() {
    return render(
        <NextIntlClientProvider locale="en" messages={en as never}>
            <SupportWidget />
        </NextIntlClientProvider>,
    );
}

describe('SupportWidget', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.fetchAvailability.mockResolvedValue({
            humanAvailable: true, hours: { timezone: 'Asia/Manila', days: {} }, nextOpening: null,
        });
        api.openConversation.mockResolvedValue(conversation);
        api.fetchConversation.mockResolvedValue({ conversation, messages: [] });
        api.openStream.mockReturnValue({ addEventListener: vi.fn(), close: vi.fn() });
        signedIn(true);
    });

    describe('signed out (issue #41)', () => {
        beforeEach(() => {
            signedIn(false);
            sessionStorage.clear();
            useSessionStore.setState({ isAuthModalOpen: false });
        });

        it('still shows the launcher, so support is visibly there', () => {
            renderWidget();
            expect(screen.getByRole('button', { name: /open support chat/i })).toBeInTheDocument();
        });

        it('opens a prompt that says what happens next, never the chat (ADR-0032)', async () => {
            renderWidget();
            await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
            expect(screen.getByRole('heading', { name: 'Support' })).toBeInTheDocument();
            expect(screen.getByText('Sign in to chat with us')).toBeInTheDocument();
            expect(screen.getByRole('link', { name: 'Browse the Help Centre' })).toHaveAttribute('href', '/help');
            expect(screen.getByRole('link', { name: 'support@cheapestgo.com' }))
                .toHaveAttribute('href', 'mailto:support@cheapestgo.com');
            expect(screen.queryByRole('textbox')).toBeNull();
            expect(api.fetchConversation).not.toHaveBeenCalled();
        });

        it('answers a request from elsewhere on the page with the same prompt', async () => {
            renderWidget();
            act(() => useSupportWidget.getState().requestOpen());
            expect(await screen.findByText('Sign in to chat with us')).toBeInTheDocument();
        });

        it('opens the chat once they sign in from the prompt', async () => {
            const view = renderWidget();
            await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
            await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
            expect(useSessionStore.getState().isAuthModalOpen).toBe(true);
            expect(screen.queryByText('Sign in to chat with us')).toBeNull();

            act(() => signedIn(true));
            view.rerender(
                <NextIntlClientProvider locale="en" messages={en as never}>
                    <SupportWidget />
                </NextIntlClientProvider>,
            );
            await waitFor(() => expect(screen.getByRole('textbox', { name: /type your message/i })).toBeInTheDocument());
            expect(api.fetchConversation).toHaveBeenCalled();
        });

        it('does not open the chat for someone who signed in some other way', async () => {
            renderWidget();
            act(() => signedIn(true));
            await waitFor(() => expect(screen.getByRole('button', { name: /open support chat/i })).toBeInTheDocument());
            expect(screen.queryByRole('textbox')).toBeNull();
        });
    });

    it.each(['support', 'open'])('makes a resolved chat read-only on a %s stream event', async (event) => {
        const stream = Object.assign(new EventTarget(), { close: vi.fn() });
        api.openStream.mockReturnValue(stream);
        const reply = { id: 'old-message', senderType: 'agent', body: 'Your booking is confirmed.',
            translationStatus: null, createdAt: conversation.createdAt };
        api.fetchConversation.mockResolvedValue({ conversation, messages: [reply] });
        api.fetchAvailability.mockResolvedValue({ humanAvailable: true, attachments: true });
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await screen.findByText(reply.body);
        expect(screen.getByRole('textbox')).toBeInTheDocument();

        api.fetchConversation.mockResolvedValue({ conversation: { ...conversation, status: 'resolved' }, messages: [reply] });
        await act(async () => { stream.dispatchEvent(new MessageEvent(event)); });

        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.queryByLabelText(/attach a file/i)).toBeNull();
        expect(screen.getByText('This conversation is resolved.')).toBeInTheDocument();
        expect(screen.getByText(reply.body)).toBeInTheDocument();
        expect(screen.getByText(/CG-4821/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Start a new conversation' }));
        expect(screen.queryByText(reply.body)).toBeNull();
        expect(screen.queryByText(/CG-4821/)).toBeNull();
        expect(api.openConversation).not.toHaveBeenCalled();

        api.openConversation.mockResolvedValue({ ...conversation, id: 'c2', reference: 'CS-NEW' });
        api.sendMessage.mockResolvedValue({ ...reply, id: 'new-message', senderType: 'guest', body: 'Another question' });
        await userEvent.type(screen.getByRole('textbox'), 'Another question{Enter}');
        expect(api.sendMessage).toHaveBeenCalledWith('c2', 'Another question', []);
        expect(await screen.findByText(/CS-NEW/)).toBeInTheDocument();
    });

    it('keeps an unsent draft if staff resolve the chat just before Send', async () => {
        api.fetchConversation.mockResolvedValue({ conversation, messages: [] });
        api.sendMessage.mockRejectedValueOnce(Object.assign(new Error('Resolved'), { status: 409 }));
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        const box = await screen.findByRole('textbox');
        await userEvent.type(box, 'Still need help');
        api.fetchConversation.mockResolvedValue({ conversation: { ...conversation, status: 'resolved' }, messages: [] });
        await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
        await userEvent.click(await screen.findByRole('button', { name: 'Start a new conversation' }));
        expect(screen.getByRole('textbox')).toHaveValue('Still need help');
        expect(api.sendMessage).toHaveBeenCalledTimes(1);
        expect(api.openConversation).not.toHaveBeenCalled();
    });

    it('shows the closed state when the first transcript loaded is already resolved', async () => {
        api.fetchConversation.mockResolvedValue({ conversation: { ...conversation, status: 'resolved' }, messages: [] });
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await screen.findByText(/CG-4821/);
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.queryByRole('button', { name: /where's my confirmation/i })).toBeNull();
        expect(screen.getByRole('button', { name: 'Start a new conversation' })).toBeInTheDocument();
        expect(api.openConversation).not.toHaveBeenCalled();
    });

    it('offers itself to someone signed in', () => {
        renderWidget();
        expect(screen.getByRole('button', { name: /open support chat/i })).toBeInTheDocument();
    });

    it('opens when another part of the page asks it to', async () => {
        api.fetchConversation.mockResolvedValue(null);
        renderWidget();
        expect(screen.getByRole('button', { name: /open support chat/i })).toBeInTheDocument();
        act(() => useSupportWidget.getState().requestOpen());
        // Open, the toggle and the panel's own X both say "close", so look for "open" going away.
        await waitFor(() => expect(screen.queryByRole('button', { name: /open support chat/i })).toBeNull());
    });

    it('puts a draft the page asked with into the empty message box, for the customer to send', async () => {
        api.fetchConversation.mockResolvedValue(null);
        renderWidget();
        act(() => useSupportWidget.getState().requestOpen('Hi! I would like to play Wack Wack at 07:30.'));
        const box = await screen.findByRole('textbox', { name: en.support.placeholder });
        await waitFor(() => expect(box).toHaveValue('Hi! I would like to play Wack Wack at 07:30.'));
        expect(api.sendMessage).not.toHaveBeenCalled();
        expect(useSupportWidget.getState().draft).toBeNull();
    });

    it('never overwrites what the customer is already typing', async () => {
        api.fetchConversation.mockResolvedValue(null);
        const user = userEvent.setup();
        renderWidget();
        await user.click(screen.getByRole('button', { name: /open support chat/i }));
        const box = await screen.findByRole('textbox', { name: en.support.placeholder });
        await user.type(box, 'My own words');
        act(() => useSupportWidget.getState().requestOpen('Hi! I would like to play Wack Wack at 07:30.'));
        await waitFor(() => expect(useSupportWidget.getState().draft).toBeNull());
        expect(box).toHaveValue('My own words');
    });

    it('creates no chat for someone who only reads, not even on opening the panel', async () => {
        // ADR-0044: a customer who taps a question, reads the answer and leaves should not be
        // left with a chat, a reference and a doorbell ring behind them. Writing is what starts
        // a chat — looking is not.
        api.fetchConversation.mockResolvedValue(null);
        renderWidget();

        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await waitFor(() => expect(api.fetchConversation).toHaveBeenCalled());
        expect(api.openConversation).not.toHaveBeenCalled();
    });

    it('and starts one on the first message', async () => {
        api.fetchConversation.mockResolvedValue(null);
        api.sendMessage.mockResolvedValue({
            id: 'm1', senderType: 'guest', body: 'hello', noticeCode: null,
            translatedBody: null, translatedLang: null, translationStatus: null,
            createdAt: '2026-09-25T10:00:00.000Z',
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.type(await screen.findByLabelText(/type your message/i), 'hello');
        await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

        await waitFor(() => expect(api.openConversation).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('c1', 'hello', []));
    });

    it('shows the Chat Reference, which is what a customer quotes', async () => {
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        expect(await screen.findByText(/CG-4821/)).toBeInTheDocument();
    });

    it('shows a message the moment it is sent, before the server answers', async () => {
        let settle: (v: unknown) => void = () => {};
        api.sendMessage.mockReturnValue(new Promise(res => { settle = res; }));

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await screen.findByText(/CG-4821/);

        await userEvent.type(screen.getByLabelText(/type your message/i), 'my flight was cancelled');
        await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

        expect(await screen.findByText('my flight was cancelled')).toBeInTheDocument();
        settle({
            id: 'm1', senderType: 'guest', body: 'my flight was cancelled', noticeCode: null,
            translatedBody: null, translatedLang: null, translationStatus: null,
            createdAt: '2026-09-25T10:00:00.000Z',
        });
    });

    it('reads an Agent reply in the language the customer reads, with the original one click away', async () => {
        api.fetchConversation.mockResolvedValue({
            conversation,
            messages: [{
                id: 'm2', senderType: 'agent', body: 'Looking into it now.', noticeCode: null,
                translatedBody: '확인 중입니다.', translatedLang: 'ko', translationStatus: 'translated',
                createdAt: '2026-09-25T10:01:00.000Z',
            }],
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));

        // The rendering, not the English it was made from.
        expect(await screen.findByText('확인 중입니다.')).toBeInTheDocument();
        expect(screen.queryByText('Looking into it now.')).toBeNull();

        // ADR-0033: a stored translation can be wrong, so the author's words stay reachable.
        await userEvent.click(screen.getByRole('button', { name: /show original/i }));
        expect(await screen.findByText('Looking into it now.')).toBeInTheDocument();
    });

    it('says when the desk reopens rather than leaving a message unanswered in silence', async () => {
        api.fetchAvailability.mockResolvedValue({
            humanAvailable: false,
            hours: { timezone: 'Asia/Manila', days: {} },
            nextOpening: { day: 'mon', open: '09:00', timezone: 'Asia/Manila', today: false },
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        expect(await screen.findByText(/we reply from/i)).toBeInTheDocument();
    });
});
describe('the questions it answers itself (ADR-0044)', () => {
    beforeEach(() => {
        // Nothing written yet, which is when the questions are offered.
        api.fetchConversation.mockResolvedValue(null);
    });

    it('opens with the common questions, so nothing has to be typed first', async () => {
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));

        expect(await screen.findByRole('button', { name: /where's my confirmation\?/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /when do i get my refund\?/i })).toBeInTheDocument();
    });

    it('answers one in the chat window, from a person\u2019s writing, labelled as automated', async () => {
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.click(await screen.findByRole('button', { name: /where's my confirmation\?/i }));

        // The stored article, and the customer told plainly that nobody typed it.
        expect(await screen.findByText(/check trips while signed in/i)).toBeInTheDocument();
        expect(screen.getByText(/automated/i)).toBeInTheDocument();
    });

    it('and shows it without writing anything to the transcript', async () => {
        // A transcript is what the customer and the Agent said to each other; every row in it
        // must have an author. What was shown is recorded as a suggestion event instead.
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.click(await screen.findByRole('button', { name: /where's my confirmation\?/i }));

        await screen.findByText(/check trips while signed in/i);
        expect(api.sendMessage).not.toHaveBeenCalled();
        expect(api.openConversation).not.toHaveBeenCalled();
        expect(api.reportSuggestion).toHaveBeenCalledWith('confirmation', 'opened', 'en');
    });

    it('ends it with no chat in the queue when that answered it', async () => {
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.click(await screen.findByRole('button', { name: /where's my confirmation\?/i }));
        await userEvent.click(await screen.findByRole('button', { name: /that answered it/i }));

        expect(api.reportSuggestion).toHaveBeenCalledWith('confirmation', 'solved', 'en');
        expect(api.openConversation).not.toHaveBeenCalled();
        expect(screen.queryByText(/check trips while signed in/i)).toBeNull();
    });

    it('sends the question as the customer\u2019s own words when they ask for a person', async () => {
        api.sendMessage.mockResolvedValue({
            id: 'm1', senderType: 'guest', body: "Where's my confirmation?", noticeCode: null,
            translatedBody: null, translatedLang: null, translationStatus: null,
            createdAt: '2026-09-25T10:00:00.000Z',
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.click(await screen.findByRole('button', { name: /where's my confirmation\?/i }));
        await userEvent.click(await screen.findByRole('button', { name: /talk to a person/i }));

        await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('c1', "Where's my confirmation?", []));
        expect(api.reportSuggestion).toHaveBeenCalledWith('confirmation', 'sent_anyway', 'en');
    });

    it('never answers a payment problem itself \u2014 that goes straight to a person', async () => {
        // Money questions are the ones where a wrong answer in the company's voice costs most:
        // a double charge, suspected fraud, a chargeback. ADR-0044 keeps them out of this.
        api.sendMessage.mockResolvedValue({
            id: 'm1', senderType: 'guest', body: 'A payment problem', noticeCode: null,
            translatedBody: null, translatedLang: null, translationStatus: null,
            createdAt: '2026-09-25T10:00:00.000Z',
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.click(await screen.findByRole('button', { name: /a payment problem/i }));

        await waitFor(() => expect(api.sendMessage).toHaveBeenCalled());
        expect(screen.queryByRole('button', { name: /that answered it/i })).toBeNull();
    });
});
describe('attachments (ADR-0040)', () => {
    const file = () => new File(['%PDF-1.4 pretend'], 'boarding-pass.pdf', { type: 'application/pdf' });

    it('offers no paperclip when there is nowhere to put a file', async () => {
        // A missing bucket is deployment configuration, not something a customer can fix, so the
        // control is absent rather than present and failing.
        api.fetchAvailability.mockResolvedValue({
            humanAvailable: true, attachments: false, hours: { timezone: 'Asia/Manila', days: {} }, nextOpening: null,
        });
        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));

        await screen.findByLabelText(/type your message/i);
        expect(screen.queryByLabelText(/attach a file/i)).toBeNull();
    });

    it('sends a chosen file and shows it waiting to go', async () => {
        api.fetchAvailability.mockResolvedValue({
            humanAvailable: true, attachments: true, hours: { timezone: 'Asia/Manila', days: {} }, nextOpening: null,
        });
        api.uploadAttachment.mockResolvedValue({
            id: 'a1', fileName: 'boarding-pass.pdf', contentType: 'application/pdf',
            sizeBytes: 16, uploadedByType: 'guest', bytesDeleted: false,
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.upload(await screen.findByLabelText(/attach a file/i), file());

        await waitFor(() => expect(api.uploadAttachment).toHaveBeenCalled());
        expect(await screen.findByText('boarding-pass.pdf')).toBeInTheDocument();
    });

    it('names it on the message that carries it, then clears it', async () => {
        api.fetchAvailability.mockResolvedValue({
            humanAvailable: true, attachments: true, hours: { timezone: 'Asia/Manila', days: {} }, nextOpening: null,
        });
        api.uploadAttachment.mockResolvedValue({
            id: 'a1', fileName: 'boarding-pass.pdf', contentType: 'application/pdf',
            sizeBytes: 16, uploadedByType: 'guest', bytesDeleted: false,
        });
        api.sendMessage.mockResolvedValue({
            id: 'm1', senderType: 'guest', body: 'here it is', noticeCode: null,
            translatedBody: null, translatedLang: null, translationStatus: null,
            attachments: [], createdAt: '2026-09-25T10:00:00.000Z',
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await userEvent.upload(await screen.findByLabelText(/attach a file/i), file());
        await screen.findByText('boarding-pass.pdf');

        await userEvent.type(screen.getByLabelText(/type your message/i), 'here it is');
        await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

        await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('c1', 'here it is', ['a1']));
    });

    it('links a received file through the API, never to a bucket', async () => {
        api.fetchConversation.mockResolvedValue({
            conversation,
            messages: [{
                id: 'm2', senderType: 'agent', body: 'Here is your voucher.', noticeCode: null,
                translatedBody: null, translatedLang: null, translationStatus: null,
                createdAt: '2026-09-25T10:01:00.000Z',
                attachments: [{
                    id: 'a9', fileName: 'voucher.pdf', contentType: 'application/pdf',
                    sizeBytes: 900, uploadedByType: 'agent', bytesDeleted: false,
                }],
            }],
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));

        const link = await screen.findByRole('link', { name: /voucher\.pdf/i });
        expect(link.getAttribute('href')).toContain('/support/attachments/a9');
    });

    it('and says so plainly when the bytes are past their retention window', async () => {
        api.fetchConversation.mockResolvedValue({
            conversation,
            messages: [{
                id: 'm3', senderType: 'guest', body: 'my passport', noticeCode: null,
                translatedBody: null, translatedLang: null, translationStatus: null,
                createdAt: '2026-09-25T10:02:00.000Z',
                attachments: [{
                    id: 'a8', fileName: 'passport.jpg', contentType: 'image/jpeg',
                    sizeBytes: 100, uploadedByType: 'guest', bytesDeleted: true,
                }],
            }],
        });

        renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));

        // Still in the transcript — a conversation must not read as though nothing was sent.
        expect(await screen.findByText('passport.jpg')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /passport\.jpg/i })).toBeNull();
    });
});



/**
 * Where the transcript sits when the box around it changes size.
 *
 * Reported from airanggo.com on a phone: "when you put text in, the previous message sits too
 * far up and is barely visible — put it right above what the customer is writing". The pin ran
 * on the message count alone, so anything that shrank the transcript without adding a message
 * — the keyboard opening, the send-failed line appearing under it, a file being staged —
 * carried the last message up and left it there.
 *
 * jsdom does no layout, so the element's metrics are stubbed: without them every element is
 * 0×0, the box always reads as scrolled to the foot, and the test proves nothing.
 */
describe('keeping the newest message against the composer', () => {
    const SCROLL_HEIGHT = 500;
    const CLIENT_HEIGHT = 200;
    let resize: () => void;

    beforeEach(() => {
        vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(SCROLL_HEIGHT);
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(CLIENT_HEIGHT);
        resize = () => {};
        vi.stubGlobal('ResizeObserver', class {
            constructor(cb: () => void) { resize = cb; }
            observe() {}
            disconnect() {}
        });
        signedIn(true);
        api.fetchConversation.mockResolvedValue({
            conversation,
            messages: [{
                id: 'm3', senderType: 'agent', body: 'Looking into it now.', noticeCode: null,
                translatedBody: null, translatedLang: null, translationStatus: 'untranslated',
                createdAt: '2026-09-25T10:01:00.000Z',
            }],
        });
    });

    /** The scrolling element: the only thing in the panel that scrolls. */
    const transcript = (container: HTMLElement) =>
        container.querySelector('.overflow-y-auto') as HTMLElement;

    async function openPanel() {
        const { container } = renderWidget();
        await userEvent.click(screen.getByRole('button', { name: /open support chat/i }));
        await screen.findByText('Looking into it now.');
        return transcript(container);
    }

    it('scrolls to the foot when the transcript loads', async () => {
        expect((await openPanel()).scrollTop).toBe(SCROLL_HEIGHT);
    });

    it('puts it back when the box shrinks under it — the keyboard, the failed line, a staged file', async () => {
        const box = await openPanel();

        // What a shrinking box does: the content stays put and the foot goes out of view.
        box.scrollTop = 0;
        act(() => { resize(); });

        expect(box.scrollTop).toBe(SCROLL_HEIGHT);
    });

    it('leaves someone who scrolled up to re-read where they are', async () => {
        const box = await openPanel();

        box.scrollTop = 0;
        act(() => { box.dispatchEvent(new Event('scroll', { bubbles: true })); });
        act(() => { resize(); });

        expect(box.scrollTop).toBe(0);
    });
});
