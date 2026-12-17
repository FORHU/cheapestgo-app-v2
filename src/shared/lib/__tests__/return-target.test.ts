import { describe, it, expect } from 'vitest';
import { sameOriginTarget, isApiTarget } from '../return-target';

/**
 * This helper decides where someone lands after signing in or after approving a partner, and
 * both of those are reached by following a link a partner controls. Getting it wrong is an open
 * redirect: a convincing `?returnTo=` on our own sign-in page, with our own address bar, that
 * drops the person on a copy of it. So the cases that matter here are the refusals.
 */
const ORIGIN = 'https://dev.cheapestgo.com';

describe('sameOriginTarget', () => {
    it('follows a path on this site', () => {
        expect(sameOriginTarget('/trips', ORIGIN)).toBe('/trips');
    });

    it('keeps the query and hash, which carry the OAuth request', () => {
        expect(sameOriginTarget('/api/v2/oauth/authorize?client_id=x&state=y#z', ORIGIN))
            .toBe('/api/v2/oauth/authorize?client_id=x&state=y#z');
    });

    it('follows a fully-qualified URL on this origin, which is the shape api-v2 sends', () => {
        expect(sameOriginTarget(`${ORIGIN}/api/v2/oauth/authorize?client_id=x`, ORIGIN))
            .toBe('/api/v2/oauth/authorize?client_id=x');
    });

    it('refuses another origin', () => {
        expect(sameOriginTarget('https://evil.example/steal', ORIGIN)).toBe('/');
    });

    it('refuses a scheme-relative URL, which looks like a path but is not', () => {
        expect(sameOriginTarget('//evil.example/steal', ORIGIN)).toBe('/');
    });

    it('refuses the backslash variant browsers normalise into one', () => {
        expect(sameOriginTarget('/\\evil.example/steal', ORIGIN)).toBe('/');
    });

    it('refuses a host that merely starts with ours', () => {
        expect(sameOriginTarget('https://dev.cheapestgo.com.evil.example/x', ORIGIN)).toBe('/');
    });

    it('refuses a non-http scheme', () => {
        expect(sameOriginTarget('javascript:alert(1)', ORIGIN)).toBe('/');
    });

    it('goes home when there is nothing to follow', () => {
        expect(sameOriginTarget(null, ORIGIN)).toBe('/');
        expect(sameOriginTarget('', ORIGIN)).toBe('/');
        expect(sameOriginTarget(undefined, ORIGIN)).toBe('/');
    });
});

describe('isApiTarget', () => {
    it('recognises a route api-v2 owns, which Next cannot route to', () => {
        expect(isApiTarget('/api/v2/oauth/authorize?client_id=x')).toBe(true);
    });

    it('leaves ordinary pages to the SPA router', () => {
        expect(isApiTarget('/trips')).toBe(false);
        // Not a prefix match on "api": this is a page, and a real navigation to it would throw
        // away the client-side state the router keeps.
        expect(isApiTarget('/apifoo')).toBe(false);
    });
});
