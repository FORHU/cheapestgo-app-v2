'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { useAuthStore } from '@/shared/auth/store';
import {
    fetchAvailability, fetchConversation, openConversation, openStream, sendMessage, uploadAttachment,
} from '@/features/support/api/support.api';
import {
    initialSupportState, supportReducer, visibleMessages, awaitingTranslation,
} from '@/features/support/lib/supportReducer';
import type { SupportAttachmentView, SupportAvailability } from '@/features/support/types';

/**
 * The customer's Support Chat: one conversation, held open.
 *
 * The reducer owns what is on screen (`lib/supportReducer`); this owns talking to the server.
 * Three things it has to get right, all of them about the same message arriving twice:
 *
 *  - a stream event names a message, it does not carry one, so the transcript is refetched and
 *    every row replayed through the reducer, which keeps the newer copy
 *  - the customer's own message is shown before the server answers, and removed again by
 *    whichever of the two confirmations arrives first
 *  - the stream is opened only once a conversation exists; before that the endpoint answers
 *    204 and an EventSource would simply fail and retry forever
 */
export function useSupportChat() {
    const locale = useLocale();
    const user   = useAuthStore(s => s.user);

    const [state, dispatch] = useReducer(supportReducer, initialSupportState);
    const [availability, setAvailability] = useState<SupportAvailability | null>(null);
    const [sending, setSending]           = useState(false);
    const [failed, setFailed]             = useState(false);
    // Uploaded and waiting for the message that will carry them. Held here rather than in the
    // reducer because nothing is on the transcript yet — there is no message to attach them to.
    const [staged, setStaged]             = useState<SupportAttachmentView[]>([]);
    const [attaching, setAttaching]       = useState(false);

    // A new draft stays local until the customer writes or attaches a file (ADR-0044).
    const [draftAfter, setDraftAfter] = useState<string | null>(null);
    const draftingNew = state.conversation?.status === 'resolved' && state.conversation.id === draftAfter;
    const resolved = state.conversation?.status === 'resolved' && !draftingNew;
    const readVersion = useRef(0);
    const [checkingOnOpen, setCheckingOnOpen] = useState(false);

    useEffect(() => {
        fetchAvailability().then(setAvailability).catch(() => setAvailability(null));
    }, []);

    /** Pull the transcript and replay it; the reducer decides what is new. */
    const refresh = useCallback(async () => {
        const version = ++readVersion.current;
        const found = await fetchConversation().catch(() => null);
        if (!found || version !== readVersion.current) return;
        dispatch({ type: 'opened', conversation: found.conversation, messages: found.messages });
    }, []);

    const open = useCallback(async () => {
        setCheckingOnOpen(true);
        dispatch({ type: 'opened_panel' });
        try { await refresh(); }
        finally { setCheckingOnOpen(false); }
    }, [refresh]);

    const close = useCallback(() => dispatch({ type: 'closed' }), []);

    // The live stream, once there is something to follow.
    const conversationId = state.conversation?.id ?? null;
    useEffect(() => {
        if (!conversationId) return;
        const source = openStream();
        // The API emits its named open frame after subscribing, including on reconnect.
        source.addEventListener('open', event => { if (event instanceof MessageEvent) void refresh(); });
        source.addEventListener('support', () => { void refresh(); });
        return () => source.close();
    }, [conversationId, refresh]);

    /**
     * A chat to write into, created on demand.
     *
     * Both attaching and sending are writing, and either can be the first thing a customer does
     * — so both come through here rather than one of them assuming the other happened first.
     */
    const conversationForWriting = useCallback(async () => {
        // Only one that still takes messages. A resolved chat is finished and never reopens
        // (support.service.openConversation), so reusing the one `open` loaded would 409 every
        // send behind a "try again" that never can. `openConversation` mints the next chat,
        // and the reducer swaps the finished transcript out for it.
        if (state.conversation && state.conversation.status !== 'resolved') return state.conversation;
        const conversation = await openConversation(locale);
        ++readVersion.current; // Discard reads started while the old conversation was current.
        dispatch({ type: 'opened', conversation, messages: [] });
        return conversation;
    }, [state.conversation, locale]);

    const startNew = () => {
        if (!resolved || !state.conversation || attaching || sending) return;
        setDraftAfter(state.conversation.id);
        setStaged([]);
        setFailed(false);
    };

    const attach = useCallback(async (file: File) => {
        if (resolved) return;
        setAttaching(true);
        setFailed(false);
        try {
            const conversation = await conversationForWriting();
            const stored = await uploadAttachment(conversation.id, file);
            setStaged(prev => [...prev, stored]);
        } catch {
            setFailed(true);
        } finally {
            setAttaching(false);
        }
    }, [conversationForWriting, resolved]);

    const unstage = useCallback((id: string) => setStaged(prev => prev.filter(a => a.id !== id)), []);

    const send = useCallback(async (body: string) => {
        const text = body.trim();
        if (!text || resolved || sending) return false;
        const files = staged;

        const clientId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        dispatch({ type: 'sent', clientId, body: text, at: new Date().toISOString() });
        setSending(true);
        setFailed(false);

        try {
            const conversation = await conversationForWriting();
            const message = await sendMessage(conversation.id, text, files.map(f => f.id));
            dispatch({ type: 'confirmed', clientId, message });
            // Only once they are bound to a message; a failed send leaves them staged to retry.
            setStaged([]);
            return true;
        } catch (error) {
            if (error instanceof Error && 'status' in error && error.status === 409) await refresh();
            dispatch({ type: 'send_failed', clientId });
            setFailed(true);
            return false;
        } finally {
            setSending(false);
        }
    }, [conversationForWriting, staged, resolved, sending, refresh]);

    return {
        // ADR-0032: a chat is answered inside the app, so it is offered only to an account.
        available:    Boolean(user),
        conversation: draftingNew ? null : state.conversation,
        messages:     draftingNew ? [] : visibleMessages(state),
        translating:  !draftingNew && awaitingTranslation(state),
        resolved,
        checkingOnOpen,
        startNew,
        unread:       state.unread,
        panelOpen:    state.panelOpen,
        availability,
        sending,
        failed,
        staged,
        attaching,
        // Hidden rather than offered-and-refused when no bucket is configured: that is a
        // deployment fact, not something a customer can do anything about.
        canAttach: availability?.attachments === true,
        attach,
        unstage,
        open,
        close,
        send,
    };
}
