// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '@/locales/en.json';
import ko from '@/locales/ko.json';

vi.mock('next-intl/server', () => ({ getRequestConfig: (make: unknown) => make }));
const brand = vi.hoisted(() => ({ name: 'AirangGo' }));
vi.mock('@/shared/lib/brand.server', () => ({ getBrandName: async () => brand.name }));

import request from '../request';

/** Which language's words a page gets, for the segment the middleware routed it to. */
const load = (segment: string | undefined) => (request as unknown as (params: { requestLocale: Promise<string | undefined> }) =>
    Promise<{ locale: string; messages: typeof en }>)({ requestLocale: Promise.resolve(segment) });

afterEach(() => vi.unstubAllEnvs());

describe('the words on AirangGo', () => {
    it('are Korean, and English on the page a visitor picked English for', async () => {
        vi.stubEnv('NEXT_PUBLIC_LOCALE', 'ko');
        const korean = await load('ko');
        expect(korean.locale).toBe('ko');
        expect(korean.messages.nav.signIn).toBe(ko.nav.signIn);

        const english = await load('en');
        expect(english.locale).toBe('en');
        expect(english.messages.nav.signIn).toBe(en.nav.signIn);
        expect(JSON.stringify(english.messages.legal)).not.toContain('CheapestGo ("we');
        expect(english.messages.seo.faq.q1).toContain('AirangGo');
    });

    it('are Korean where there is no segment, or one AirangGo has no language for', async () => {
        vi.stubEnv('NEXT_PUBLIC_LOCALE', 'ko');
        expect((await load(undefined)).locale).toBe('ko');
        expect((await load('ja')).locale).toBe('ko');
    });
});

describe('the words on CheapestGo', () => {
    it('follow the address, and stay English on a build locked to it', async () => {
        brand.name = 'CheapestGo';
        vi.stubEnv('NEXT_PUBLIC_LOCALE', '');
        expect((await load('ko')).locale).toBe('ko');
        expect((await load(undefined)).locale).toBe('en');
        vi.stubEnv('NEXT_PUBLIC_LOCALE', 'en');
        expect((await load('ko')).locale).toBe('en');
    });
});
