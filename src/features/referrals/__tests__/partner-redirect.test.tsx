import React from 'react';
import { act, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import ko from '@/locales/ko.json';

/**
 * "Taking you to Aviasales…": says whose site the booking happens on, asks api-v2 for
 * Travelpayouts' own link to the fare (the one that counts the click on the Travelpayouts
 * dashboard), then replaces itself with it. Without that link it still goes, on the fare's own. A
 * link that is not the partner's is not opened, and nothing is asked for it.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(), post: api.post, delete: vi.fn() } }));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('@/features/landing/components/logo-wordmark', () => ({ LogoWordmark: () => <span>CheapestGo</span> }));
// The tag LoungePair credits follows the build's brand; these tests are a CheapestGo build.
vi.mock('@/shared/lib/brand', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/lib/brand')>()),
    DEPLOYMENT_BRAND_NAME: 'CheapestGo',
}));

import { PartnerRedirect, REDIRECT_DELAY_MS, TRACKED_LINK_TIMEOUT_MS } from '../components/partner-redirect';

const LINK = 'https://www.aviasales.com/search/MNL1201ICN2?t=abc&marker=123456';
const TRACKED = 'https://aviasales.tpo.li/kYdrdOoe';

const replace = vi.fn();
const realLocation = window.location;
let warn: ReturnType<typeof vi.spyOn>;

/** Answers after `ms`, or fails when the page gives up on it, as a fetch does. */
const answerAfter = (ms: number, answer: unknown) =>
    (_path: string, _body: unknown, { signal }: { signal: AbortSignal }) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(answer), ms);
        signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')); });
    });

const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
    vi.useFakeTimers();
    replace.mockReset();
    api.post.mockReset();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, replace } });
});
afterEach(() => {
    vi.useRealTimers();
    warn.mockRestore();
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
});

describe('the partner redirect page', () => {
    it('says where it is taking them, then goes on Travelpayouts\' link, replacing itself', async () => {
        api.post.mockImplementation(answerAfter(300, { url: TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        expect(screen.getByRole('heading', { name: 'Taking you to Aviasales…' })).toBeInTheDocument();
        expect(screen.getByText('You\'ll book and pay on Aviasales. The price is confirmed there.')).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith('/referrals/link', { partner: 'aviasales', url: LINK }, expect.objectContaining({ signal: expect.any(AbortSignal) }));

        await advance(REDIRECT_DELAY_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TRACKED);
        expect(replace).toHaveBeenCalledTimes(1);
    });

    it('points "Continue" at Travelpayouts\' link once it is in', async () => {
        api.post.mockImplementation(answerAfter(300, { url: TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        const continueLink = () => screen.getByRole('link', { name: 'Not moving? Continue to Aviasales' });
        expect(continueLink()).toHaveAttribute('href', LINK);
        await advance(300);
        expect(continueLink()).toHaveAttribute('href', TRACKED);
    });

    it('waits for the link when it is slower than the screen', async () => {
        api.post.mockImplementation(answerAfter(2_500, { url: TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        await advance(2_499);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TRACKED);
    });

    it('goes on the fare\'s own link when the tracked one cannot be had', async () => {
        api.post.mockRejectedValue(new Error('502 Bad Gateway'));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        await advance(REDIRECT_DELAY_MS);
        expect(replace).toHaveBeenCalledWith(LINK);
        expect(warn).toHaveBeenCalled();
    });

    it('stops waiting for the tracked link after a few seconds', async () => {
        api.post.mockImplementation(answerAfter(60_000, { url: TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        await advance(TRACKED_LINK_TIMEOUT_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(LINK);
    });

    it('never opens an answer that is not an https link', async () => {
        api.post.mockResolvedValue({ url: 'javascript:alert(1)', tracked: true });
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);

        await advance(REDIRECT_DELAY_MS);
        expect(replace).toHaveBeenCalledWith(LINK);
    });

    it('does not go if they leave first', async () => {
        api.post.mockImplementation(answerAfter(300, { url: TRACKED, tracked: true }));
        const { unmount } = renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />);
        unmount();
        await advance(TRACKED_LINK_TIMEOUT_MS * 2);
        expect(replace).not.toHaveBeenCalled();
    });

    it.each([
        ['no link', null],
        ['someone else\'s link', 'https://evil.example/search/MNL1201ICN2'],
    ])('opens nothing for %s, asks nothing, and offers the way home', async (_, to) => {
        renderWithIntl(<PartnerRedirect partner="aviasales" to={to} />);

        expect(screen.getByRole('heading', { name: 'This link can\'t be opened.' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute('href', '/');
        await advance(TRACKED_LINK_TIMEOUT_MS * 2);
        expect(api.post).not.toHaveBeenCalled();
        expect(replace).not.toHaveBeenCalled();
    });

    it('speaks the page\'s language', () => {
        api.post.mockImplementation(answerAfter(300, { url: TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="aviasales" to={LINK} />, { locale: 'ko', messages: ko as never });
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(ko.flights.referrals.redirect.title.replace('{partner}', 'Aviasales'));
    });
});

describe('the partner redirect page for Klook', () => {
    const KLOOK = 'https://www.klook.com/destination/c13-seoul/4-transport/';
    const KLOOK_TRACKED = 'https://klook.tpo.li/AbCdEf12';

    it('names Klook, and asks for its link with where it was clicked', async () => {
        api.post.mockImplementation(answerAfter(300, { url: KLOOK_TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="klook" to={KLOOK} placement="map_menu" />);

        expect(screen.getByRole('heading', { name: 'Taking you to Klook…' })).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/link',
            { partner: 'klook', url: KLOOK, placement: 'map_menu' },
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );

        await advance(REDIRECT_DELAY_MS);
        expect(replace).toHaveBeenCalledWith(KLOOK_TRACKED);
    });

    it("opens nothing for a link that is not Klook's", async () => {
        renderWithIntl(<PartnerRedirect partner="klook" to="https://www.aviasales.com/search/MNL1201ICN2" />);

        expect(screen.getByRole('heading', { name: 'This link can\'t be opened.' })).toBeInTheDocument();
        await advance(TRACKED_LINK_TIMEOUT_MS * 2);
        expect(api.post).not.toHaveBeenCalled();
    });
});

describe('the redirect to LoungePair', () => {
    const LOUNGE = 'https://www.loungepair.com/at/ICN/';
    const TAGGED = 'https://www.loungepair.com/at/ICN/?ref=cheapestgo';

    it('asks api-v2 nothing, and goes on the link with our tag once the page has been read', async () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to={LOUNGE} />);
        expect(screen.getByRole('heading', { name: 'Taking you to LoungePair…' })).toBeInTheDocument();

        await advance(REDIRECT_DELAY_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TAGGED);
        expect(replace).toHaveBeenCalledTimes(1);
        expect(api.post).not.toHaveBeenCalled();
    });

    it('points "Continue" at the tagged link from the start', () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to={LOUNGE} />);
        expect(screen.getByRole('link', { name: 'Not moving? Continue to LoungePair' })).toHaveAttribute('href', TAGGED);
    });

    it('opens no LoungePair page it does not sell on', async () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to="https://www.loungepair.com/account/signup" />);
        expect(screen.getByRole('heading', { name: "This link can't be opened." })).toBeInTheDocument();
        await advance(REDIRECT_DELAY_MS);
        expect(replace).not.toHaveBeenCalled();
    });
});

describe('the redirect to Deemples', () => {
    const COURSE = 'https://deemples.com/my/course/palm-ridge-golf-club';
    const TAGGED = `${COURSE}?utm_source=cheapestgo&utm_medium=referral&utm_content=course_page`;

    it('asks api-v2 nothing, and goes on the link with our tags once the page has been read', async () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to={COURSE} placement="course_page" />);
        expect(screen.getByRole('heading', { name: 'Taking you to Deemples…' })).toBeInTheDocument();

        await advance(REDIRECT_DELAY_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TAGGED);
        expect(replace).toHaveBeenCalledTimes(1);
        expect(api.post).not.toHaveBeenCalled();
    });

    it('points "Continue" at the tagged link from the start', () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to={COURSE} placement="course_page" />);
        expect(screen.getByRole('link', { name: 'Not moving? Continue to Deemples' })).toHaveAttribute('href', TAGGED);
    });

    it('opens no Deemples page it does not sell on', async () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to="https://deemples.com/login" placement="course_page" />);
        expect(screen.getByRole('heading', { name: "This link can't be opened." })).toBeInTheDocument();
        await advance(REDIRECT_DELAY_MS);
        expect(replace).not.toHaveBeenCalled();
    });
});
