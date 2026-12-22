'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { MessageCircle, X, Send, Loader2, Paperclip, FileText, CircleCheck } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/components/ui/button';
import { NAV_SKIN } from '@/shared/components/common/MobileBottomNav';
import { useChromeTone } from '@/shared/components/ChromeToneContext';
import { useAuthStore as useTraveler } from '@/shared/auth/store';
import { useSupportChat } from '@/features/support/lib/useSupportChat';
import {
    useSupportWidget, openSupportAfterSignIn, takeSupportAfterSignIn, takeSupportCaseAfterSignIn,
} from '@/features/support/lib/supportWidget.store';
import { Link } from '@/i18n/navigation';
import { useAuthStore as useSessionStore } from '@/shared/stores/auth.store';
import { readerView } from '@/features/support/lib/translationView';
import { formatReopen } from '@/features/support/lib/reopenTime';
import type { SupportAttachmentView, SupportMessageView } from '@/features/support/types';
import { QUICK_QUESTIONS, ALWAYS_A_PERSON, type SuggestionId } from '@/features/support/lib/suggestions';
import { attachmentHref, reportSuggestion } from '@/features/support/api/support.api';

/** The address the app header linked to before it opened the chat instead. */
const SUPPORT_EMAIL = 'support@cheapestgo.com';

/**
 * The customer's Support Chat.
 *
 * The chat itself is only for someone signed in — ADR-0032: a chat is answered inside the app,
 * so one started by a visitor with no account is one an Agent answers into a void. The launcher
 * is not: hiding it left a signed-out visitor with no sign that support exists and no route to it
 * (issue #41). So a visitor gets the same button, and it opens a prompt that says what happens
 * next — sign in and the chat is open when they are back — with the Help Centre and email for
 * anyone who would rather not.
 *
 * There is no assistant here and no "talk to a human" button: ADR-0031 settled that support is
 * answered by people, so a new chat is already waiting for one.
 */
export function SupportWidget() {
    const account = useTraveler(s => s.user?.id);
    return <TravelerSupportWidget key={account ?? 'signed-out'} />;
}

function TravelerSupportWidget() {
    const t = useTranslations('support');
    const {
        available, conversation, messages, translating, unread, panelOpen,
        availability, sending, failed, open, close, send, resolved, checkingOnOpen, startNew, followUp, linkError, target, openCase,
        staged, attaching, canAttach, attach, unstage,
    } = useSupportChat();
    // The bottom nav's skin rather than the brand blue: both float over the page, so both
    // take the screen's chrome tone, and invert together on the search map.
    const skin = NAV_SKIN[useChromeTone()];
    // The signed-out prompt, in place of the panel.
    const [promptOpen, setPromptOpen] = useState(false);

    // A page asking for the chat (useSupportWidget) — the account menu, the header, "Ask about tee
    // times". Requests made before this mounted are not replayed: the widget is on every page, so
    // there is no "before".
    const openRequests = useSupportWidget((s) => s.openRequests);
    const answered = useRef(openRequests);
    useEffect(() => {
        if (openRequests === answered.current) return;
        answered.current = openRequests;
        if (!available) setPromptOpen(true);
        else if (!panelOpen) void open();
    }, [openRequests, available, panelOpen, open]);

    // Signed in from the prompt: the prompt goes, and the chat they came for opens — here if the
    // modal signed them in on this page, or on the page they come back to after Google or a new
    // account (`openSupportAfterSignIn`).
    useEffect(() => {
        if (!available) return;
        setPromptOpen(false);
        const id = takeSupportCaseAfterSignIn();
        if (takeSupportAfterSignIn()) {
            if (id) openCase(id); else void open();
        }
    }, [available, open, openCase]);

    useEffect(() => {
        if (target && !available) setPromptOpen(true);
    }, [target, available]);

    // Tells the page the launcher is floating over its foot, so scrolling pages keep their last
    // lines clear of it (`--fab-clear`, globals.css). Always now: the launcher is there signed out too.
    useEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-support-launcher', '');
        return () => root.removeAttribute('data-support-launcher');
    }, []);

    const expanded = available ? panelOpen : promptOpen;
    const toggle = available
        ? (panelOpen ? close : open)
        : () => setPromptOpen((v) => !v);

    return (
        // Below `lg` the bottom nav (z-100) owns the foot of the screen, and at bottom-4 the
        // launcher sat entirely under its Settings button — on a phone there was no way to
        // open the chat. So it rides above the nav there, at the offset the brand switcher
        // keeps on the other side, and drops to the corner where the nav is gone.
        <div className="fixed right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[calc(env(safe-area-inset-bottom,0px)+92px+var(--foot-bar,0px))] z-50 flex flex-col items-end gap-3 print:hidden lg:bottom-[calc(1rem+var(--foot-bar,0px))]">
            {!available && promptOpen && <SignInPrompt onClose={() => setPromptOpen(false)} />}

            {available && panelOpen && (
                <SupportPanel
                    reference={conversation?.reference ?? null}
                    resolved={resolved}
                    checkingOnOpen={checkingOnOpen}
                    onStartNew={startNew}
                    onFollowUp={followUp}
                    conversation={conversation}
                    linkError={linkError}
                    messages={messages}
                    translating={translating}
                    availability={availability}
                    sending={sending}
                    failed={failed}
                    staged={staged}
                    attaching={attaching}
                    canAttach={canAttach}
                    onAttach={attach}
                    onUnstage={unstage}
                    onClose={close}
                    onSend={send}
                />
            )}

            <button
                type="button"
                onClick={toggle}
                aria-label={expanded ? t('close') : t('open')}
                aria-expanded={expanded}
                className={cn(
                    'relative grid h-14 w-14 place-items-center rounded-full outline-none transition-all',
                    'focus-visible:ring-2 active:scale-[0.98]',
                    skin.ring,
                )}
                style={{ background: skin.bar, border: skin.border, boxShadow: skin.shadow, color: skin.icon }}
            >
                {expanded ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
                {available && !panelOpen && unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full
                                     bg-rose-600 px-1 text-xs font-semibold text-white">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
            </button>
        </div>
    );
}

/**
 * What a signed-out visitor gets from the launcher: why the chat needs an account, and the way in.
 *
 * Sign in is the modal, on this page, so the chat opens the moment it closes. Create account is
 * the full page, which lands on home when it is done; the flag opens the chat there. The Help Centre
 * and the support address are for a visitor who wants an answer without an account — the address
 * is the one the app header carried before it opened this.
 */
function SignInPrompt({ onClose }: { onClose: () => void }) {
    const t = useTranslations('support.signedOut');
    const tSupport = useTranslations('support');
    const tNav = useTranslations('nav');
    const openAuthModal = useSessionStore((s) => s.openAuthModal);

    const signIn = () => {
        openSupportAfterSignIn();
        onClose();
        openAuthModal('email');
    };

    return (
        <section
            aria-labelledby="support-signed-out-title"
            // The chat panel's own cap: on a phone on its side there is only a strip above the
            // launcher, and the prompt scrolls inside it rather than running off the top.
            className="max-h-[calc(100dvh-11rem)] w-[22rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl
                       lg:max-h-[calc(100dvh-7rem)] dark:border-white/10 dark:bg-slate-900"
        >
            <header className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-white/10">
                <h2 id="support-signed-out-title" className="text-sm font-semibold text-slate-900 dark:text-white">{tSupport('title')}</h2>
                <button type="button" onClick={onClose} aria-label={tSupport('close')}
                    className="rounded-lg p-1 text-slate-400 outline-none transition-all hover:text-slate-700
                               focus-visible:ring-2 focus-visible:ring-blue-500/20 dark:hover:text-slate-200">
                    <X className="h-4 w-4" />
                </button>
            </header>
            <div className="space-y-3 px-4 py-4">
                <p className="text-sm font-medium text-slate-900 dark:text-white">{t('heading')}</p>
                {/* The way in before the why: on a phone on its side only the top of this shows. */}
                <div className="space-y-2">
                    <Button type="button" onClick={signIn} className="h-11 w-full rounded-xl">
                        {tNav('signIn')}
                    </Button>
                    <Link
                        href="/register"
                        onClick={() => { openSupportAfterSignIn(); onClose(); }}
                        className="grid h-11 w-full place-items-center rounded-xl border border-slate-200 text-sm font-semibold
                                   text-slate-700 outline-none transition-all hover:bg-slate-50 focus-visible:ring-2
                                   focus-visible:ring-blue-500/20 dark:border-white/10 dark:text-white dark:hover:bg-white/5"
                    >
                        {tNav('createAccount')}
                    </Link>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">{t('body')}</p>
            </div>
            <div className="space-y-1 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                <p>
                    <Link href="/help" onClick={onClose} className="font-medium text-slate-700 underline underline-offset-2 dark:text-slate-200">
                        {t('help')}
                    </Link>
                </p>
                <p>
                    {t.rich('email', {
                        address: (chunks) => (
                            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-slate-700 underline underline-offset-2 dark:text-slate-200">
                                {chunks}
                            </a>
                        ),
                        email: SUPPORT_EMAIL,
                    })}
                </p>
            </div>
        </section>
    );
}

function SupportPanel({
    reference, resolved, checkingOnOpen, onStartNew, onFollowUp, conversation, linkError, messages, translating, availability, sending, failed,
    staged, attaching, canAttach, onAttach, onUnstage, onClose, onSend,
}: {
    onFollowUp: () => void;
    conversation: ReturnType<typeof useSupportChat>['conversation'];
    linkError: boolean;
    reference:    string | null;
    resolved:     boolean;
    checkingOnOpen: boolean;
    onStartNew:   () => void;
    messages:     SupportMessageView[];
    translating:  boolean;
    availability: ReturnType<typeof useSupportChat>['availability'];
    sending:      boolean;
    failed:       boolean;
    staged:       SupportAttachmentView[];
    attaching:    boolean;
    canAttach:    boolean;
    onAttach:     (file: File) => void;
    onUnstage:    (id: string) => void;
    onClose:      () => void;
    onSend:       (body: string) => Promise<boolean>;
}) {
    const t      = useTranslations('support');
    const locale = useLocale();
    const [draft, setDraft] = useState('');
    const [answer, setAnswer] = useState<SuggestionId | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const boxRef = useRef<HTMLTextAreaElement>(null);

    const sendDraft = async () => {
        if (sending || !draft.trim()) return;
        setDraft('');
        if (!await onSend(draft)) setDraft(current => current || draft);
    };

    // A draft a page asked with (useSupportWidget) goes into an empty box, never over the
    // customer's own words; it is taken either way, so it cannot turn up later by surprise.
    const pendingDraft = useSupportWidget((s) => s.draft);
    useEffect(() => {
        if (pendingDraft === null) return;
        const offered = useSupportWidget.getState().takeDraft();
        if (!offered) return;
        setDraft((typed) => (typed.trim() ? typed : offered));
        requestAnimationFrame(() => boxRef.current?.focus());
    }, [pendingDraft]);

    /**
     * A tapped question (ADR-0044).
     *
     * The answer is *shown*, never stored: a transcript is what the customer and the Agent said
     * to each other, and every row in it has to have an author. The inbox learns what was shown
     * from the suggestion events instead.
     *
     * The topics only a person handles — a double charge, fraud, a chargeback — are never
     * answered automatically. Those go straight to the queue.
     */
    const pick = (id: SuggestionId) => {
        if (ALWAYS_A_PERSON.includes(id)) {
            reportSuggestion(id, 'sent_anyway', locale);
            onSend(t(`quick.${id}`));
            return;
        }
        reportSuggestion(id, 'opened', locale);
        setAnswer(id);
    };

    // Ends it with no chat in the queue, which is the whole point of answering it here.
    const solved = () => {
        if (answer) reportSuggestion(answer, 'solved', locale);
        setAnswer(null);
    };

    // Sends the question as the customer's own words, starting an ordinary chat.
    const askAPerson = (id: SuggestionId) => {
        reportSuggestion(id, 'sent_anyway', locale);
        setAnswer(null);
        onSend(t(`quick.${id}`));
    };

    /**
     * Keep the newest message against the composer.
     *
     * Not only when a message arrives. The transcript is `flex-1` inside a panel capped to
     * `100dvh`, so it also shrinks when a phone's keyboard opens, when the send-failed line
     * appears under it and when a file is staged — and each of those carried the last message
     * up out of view with nothing to put it back. That is what someone typing actually sees,
     * so the pin follows the box's size rather than the message count alone.
     *
     * `scrollTop` rather than `scrollIntoView`: that one scrolls every scrollable ancestor,
     * which on a phone dragged the page itself under the panel.
     */
    const atBottom = useRef(true);
    const pin = useCallback(() => {
        const box = scrollRef.current;
        if (box && atBottom.current) box.scrollTop = box.scrollHeight;
    }, []);

    useEffect(pin, [messages.length, translating, failed, staged.length, pin]);

    // Guarded because jsdom has no ResizeObserver, and a transcript that cannot measure
    // itself is not a reason for the panel to fail to render.
    useEffect(() => {
        const box = scrollRef.current;
        if (!box || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(pin);
        observer.observe(box);
        return () => observer.disconnect();
    }, [pin]);

    // Someone who scrolled up to re-read is not dragged back down by the next arrival.
    // A few pixels of slack: a flung scroll rarely lands on the last one exactly.
    const followScroll = () => {
        const box = scrollRef.current;
        if (box) atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
    };

    const reopen = availability && !availability.humanAvailable
        ? formatReopen(availability.nextOpening, locale)
        : null;

    return (
        <section
            aria-label={t('title')}
            // Capped to the screen it opens on: above the launcher and, on a phone, the nav
            // under it, 32rem ran off the top of a short screen and took the header with it.
            className="flex h-[32rem] max-h-[calc(100dvh-11rem)] w-[22rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl lg:max-h-[calc(100dvh-7rem)]
                       border border-slate-200 bg-white shadow-2xl
                       dark:border-white/10 dark:bg-slate-900"
        >
            <header className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3
                               dark:border-white/10">
                <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('title')}</h2>
                    {reference && (
                        // The Chat Reference: what a customer quotes when they write in about
                        // the chat itself, so it is on screen rather than only in an email.
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('reference', { reference })}</p>
                    )}
                </div>
                <button type="button" onClick={onClose} aria-label={t('close')}
                    className="rounded-lg p-1 text-slate-400 outline-none transition-all hover:text-slate-700
                               focus-visible:ring-2 focus-visible:ring-blue-500/20 dark:hover:text-slate-200">
                    <X className="h-4 w-4" />
                </button>
            </header>

            {linkError && <p role="alert" className="px-4 py-2 text-sm">{t('caseMissing')}</p>}
            {!resolved && reopen && (
                // Said before they write, not after: someone messaging at 2am should know when
                // an answer is coming rather than watching an empty chat.
                <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900
                              dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                    {reopen.today ? t('reopensToday', { when: reopen.when }) : t('reopens', { when: reopen.when })}
                </p>
            )}

            <div ref={scrollRef} onScroll={followScroll} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
                {availability?.humanAvailable && availability.hoursToday && <p className="text-xs text-slate-500">{t('caseHours', { hours: availability.hoursToday })}</p>}
                {conversation && !resolved && messages.some(m => !m.pending && ['guest', 'customer'].includes(m.senderType)) && (
                    <div role="status" className="sticky top-0 z-10 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-slate-900 dark:border-blue-800 dark:bg-blue-950 dark:text-slate-100">
                        <p className="font-semibold">{conversation.hasOwner
                            ? conversation.ownerName ? t('caseOwner', { name: conversation.ownerName }) : t('caseTeam')
                            : t('caseReceived')}</p>
                        <p>{conversation.waitingOn === 'traveler' ? t('caseTraveler') : conversation.waitingOn === 'hotel' ? t('caseHotel')
                            : conversation.waitingOn === 'payment' ? t('casePayment') : t('caseSaved')}</p>
                        {conversation.nextUpdateAt && <p>{t('caseNext', { when: new Date(conversation.nextUpdateAt).toLocaleString(locale) })}</p>}
                        {!conversation.hasOwner && availability?.typicalMinutes && <p>{t('caseTypical', { minutes: availability.typicalMinutes })}</p>}
                    </div>
                )}
                {conversation?.refundIssued && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{t('caseRefund')}</p>}
                {!resolved && !checkingOnOpen && messages.length === 0 && !answer && (
                    <QuickQuestions onPick={pick} />
                )}
                {!resolved && answer && <AutomatedAnswer id={answer} onSolved={solved} onPerson={() => askAPerson(answer)} />}
                {messages.map(message => <Bubble key={message.id} message={message} />)}
                {translating && (
                    <p className="text-center text-xs text-slate-400">{t('translating')}</p>
                )}
            </div>

            {!resolved && failed && (
                <p role="alert" className="px-4 pb-1 text-xs text-rose-600 dark:text-rose-400">{t('sendFailed')}</p>
            )}

            {!resolved && staged.length > 0 && (
                <ul className="flex flex-wrap gap-1.5 px-3 pb-1">
                    {staged.map(file => (
                        <li key={file.id}
                            className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs
                                       text-slate-900 dark:bg-white/10 dark:text-white">
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="max-w-[10rem] truncate">{file.fileName}</span>
                            <button type="button" onClick={() => onUnstage(file.id)} aria-label={t('removeFile')}
                                className="rounded text-slate-400 outline-none transition-all hover:text-slate-700
                                           focus-visible:ring-2 focus-visible:ring-blue-500/20 dark:text-slate-300 dark:hover:text-white">
                                <X className="h-3 w-3" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {resolved ? (
                <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-900">
                    <p role="status" className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        {t('resolved')}
                    </p>
                    <Button type="button" className="w-full" onClick={() => { onFollowUp(); setAnswer(null); requestAnimationFrame(() => boxRef.current?.focus()); }}>{t('caseFollow')}</Button>
                    <Button type="button" variant="outline" className="w-full" disabled={attaching || sending} onClick={() => {
                        onStartNew();
                        setAnswer(null);
                        requestAnimationFrame(() => boxRef.current?.focus());
                    }}>
                        {t('startNew')}
                    </Button>
                </footer>
            ) : linkError ? null : checkingOnOpen ? (
                <div role="status" aria-label={t('loading')} className="grid h-16 shrink-0 place-items-center border-t border-slate-200 dark:border-white/10">
                    <Loader2 aria-hidden="true" className="size-5 animate-spin text-slate-500" />
                </div>
            ) : <form
                className="flex items-end gap-2 border-t border-slate-200 p-3 dark:border-white/10"
                onSubmit={e => { e.preventDefault(); void sendDraft(); }}
            >
                <textarea
                    ref={boxRef}
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={e => {
                        // Enter sends, Shift+Enter starts a line — a chat, not a form.
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void sendDraft();
                        }
                    }}
                    rows={1}
                    maxLength={4000}
                    placeholder={t('placeholder')}
                    aria-label={t('placeholder')}
                    className="min-h-11 max-h-24 min-w-0 flex-1 resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm
                               text-slate-900 outline-none transition-all focus:border-blue-400
                               focus-visible:ring-2 focus-visible:ring-blue-500/20
                               dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
                {canAttach && (
                    <label className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg
                                      text-slate-500 outline-none transition-all hover:bg-slate-100
                                      focus-within:ring-2 focus-within:ring-blue-500/20 dark:hover:bg-white/10">
                        {attaching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                        <span className="sr-only">{t('attach')}</span>
                        <input
                            type="file"
                            className="hidden"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,application/pdf"
                            onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) onAttach(file);
                                // Cleared so the same file can be chosen twice running.
                                e.target.value = '';
                            }}
                        />
                    </label>
                )}
                <Button
                    type="submit"
                    size="icon"
                    disabled={sending || draft.trim().length === 0}
                    aria-label={t('send')}
                    aria-busy={sending}
                    className="shrink-0 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100
                               disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-300"
                >
                    {sending ? <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin" /> : <Send aria-hidden="true" className="size-5 shrink-0" />}
                </Button>
            </form>}
        </section>
    );
}

/**
 * One message.
 *
 * Which text to show is not this component's decision — `readerView` makes it for both the
 * widget and the Agent's inbox, so the two cannot drift apart. The author's own words stay one
 * click away on anything translated: a stored translation can be wrong, and ADR-0033 keeps the
 * original authoritative wherever they disagree.
 */
/**
 * The common questions, tappable, in the customer's language.
 *
 * Offered before anything is typed. A customer who wants one known answer should not have to
 * compose a question, wait in a queue, and out of hours wait until the morning for it.
 */
function QuickQuestions({ onPick }: { onPick: (id: SuggestionId) => void }) {
    const t = useTranslations('support');
    return (
        <div className="space-y-2 pt-4">
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">{t('empty')}</p>
            <ul className="space-y-1.5">
                {QUICK_QUESTIONS.map(id => (
                    <li key={id}>
                        <button
                            type="button"
                            onClick={() => onPick(id)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-sm
                                       text-slate-700 outline-none transition-all hover:border-slate-400 hover:bg-slate-50
                                       focus-visible:ring-2 focus-visible:ring-blue-500/20 active:scale-[0.98]
                                       dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                            {t(`quick.${id}`)}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * A Help Centre answer, shown in the conversation area.
 *
 * Labelled automated and attributed to the Help Centre, never to an Agent: nothing here is
 * generated — the tap chose which stored paragraph a person had already written — but the
 * customer is still entitled to know they are not being answered by someone.
 */
function AutomatedAnswer({ id, onSolved, onPerson }: {
    id: SuggestionId; onSolved: () => void; onPerson: () => void;
}) {
    const t = useTranslations('support');
    const help = useTranslations('help.sections');

    return (
        <article className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-white/10 dark:bg-white/5">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('automated')}</p>
            <h3 className="mb-1 font-medium text-slate-900 dark:text-white">{help(`${id}.title`)}</h3>
            <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">{help(`${id}.body`)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={onSolved}>
                    {t('thatAnsweredIt')}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onPerson}>
                    {t('talkToAPerson')}
                </Button>
            </div>
        </article>
    );
}

/**
 * One file on a message.
 *
 * A link to a route in the API, never to a bucket (ADR-0040). Following it re-checks that this
 * reader may have it and redirects to a URL that is worthless five minutes later, so there is
 * nothing here that keeps working after it should stop.
 */
function Attachment({ file }: { file: SupportAttachmentView }) {
    const t = useTranslations('support');

    if (file.bytesDeleted) {
        // The row stays so the transcript still says a file was sent; only the bytes are gone.
        return (
            <li className="flex items-center gap-1.5 text-xs opacity-70">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate line-through">{file.fileName}</span>
                <span>· {t('fileExpired')}</span>
            </li>
        );
    }

    return (
        <li>
            <a href={attachmentHref(file.id)} target="_blank" rel="noreferrer"
               className="flex items-center gap-1.5 text-xs underline underline-offset-2">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{file.fileName}</span>
            </a>
        </li>
    );
}

function Bubble({ message }: { message: SupportMessageView }) {
    const t = useTranslations('support');
    const [showOriginal, setShowOriginal] = useState(false);
    const view  = readerView(message, false);
    const mine  = message.senderType === 'guest';
    const notice = message.senderType === 'system';

    if (notice) {
        return (
            <p className="text-center text-xs italic text-slate-400">{view.primary}</p>
        );
    }

    return (
        <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
            <div className={cn(
                'max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words',
                mine
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100',
                message.pending && 'opacity-60',
            )}>
                {showOriginal && view.original ? view.original : view.primary}

                {(message.attachments ?? []).length > 0 && (
                    <ul className="mt-1.5 space-y-1">
                        {message.attachments!.map(file => <Attachment key={file.id} file={file} />)}
                    </ul>
                )}

                {view.label && (
                    <span className={cn('mt-1 block text-[11px]', mine ? 'text-slate-300 dark:text-slate-500' : 'text-slate-500 dark:text-slate-400')}>
                        {view.label === 'translated' && view.original ? (
                            <button type="button" onClick={() => setShowOriginal(v => !v)} className="underline underline-offset-2">
                                {showOriginal ? t('showTranslation') : t('showOriginal')}
                            </button>
                        ) : (
                            t(view.label === 'pending' ? 'translating' : 'notTranslated')
                        )}
                    </span>
                )}
            </div>
        </div>
    );
}
