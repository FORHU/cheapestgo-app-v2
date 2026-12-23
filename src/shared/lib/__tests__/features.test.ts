import { describe, it, expect, afterEach } from 'vitest';
import { flightReferralsVisible, golfVisible, klookVisible, loungesVisible } from '../features';

/**
 * Which deployments sell golf.
 *
 * The rule has one dangerous direction. Golf is finished and looks finished, so a deployment
 * that shows it by mistake does not look broken — it looks like a product on sale that nobody
 * meant to sell, and the way anyone finds out is a customer trying to book a tee time.
 */
const NODE_ENV = process.env.NODE_ENV;
const SHOW     = process.env.NEXT_PUBLIC_SHOW_GOLF;

function as(nodeEnv: string, shown?: string) {
    (process.env as Record<string, string | undefined>).NODE_ENV = nodeEnv;
    (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_GOLF = shown;
}

afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = NODE_ENV;
    (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_GOLF = SHOW;
});

describe('whether this deployment sells golf', () => {
    /** The one that matters: nobody has to remember anything for production to stay shut. */
    it('is hidden on a deployed build that says nothing', () => {
        as('production', undefined);
        expect(golfVisible()).toBe(false);
    });

    it('is shown on a deployed build that asks for it — staging', () => {
        as('production', 'true');
        expect(golfVisible()).toBe(true);
    });

    it('is hidden when a deployment says so outright', () => {
        as('production', 'false');
        expect(golfVisible()).toBe(false);
    });

    /** So that working on golf needs no variable that exists only to hide it. */
    it('is shown in development and under test without configuration', () => {
        as('development', undefined);
        expect(golfVisible()).toBe(true);
        as('test', undefined);
        expect(golfVisible()).toBe(true);
    });

    /** Anything but the two literals is not an instruction, so the build decides. */
    it('ignores a value that is neither true nor false', () => {
        as('production', 'yes');
        expect(golfVisible()).toBe(false);
        as('development', '1');
        expect(golfVisible()).toBe(true);
    });
});

/**
 * Whether this deployment shows the airport lounges. LoungePair confirms every placement before it
 * goes live, so a production build that says nothing must not show them.
 */
describe('whether this deployment shows airport lounges', () => {
    const LOUNGES = process.env.NEXT_PUBLIC_SHOW_LOUNGES;
    const lounges = (nodeEnv: string, shown?: string) => {
        (process.env as Record<string, string | undefined>).NODE_ENV = nodeEnv;
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_LOUNGES = shown;
    };
    afterEach(() => {
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_LOUNGES = LOUNGES;
    });

    it('is hidden on a deployed build that says nothing', () => {
        lounges('production', undefined);
        expect(loungesVisible()).toBe(false);
    });

    it('is shown on a deployed build that says so', () => {
        lounges('production', 'true');
        expect(loungesVisible()).toBe(true);
    });

    it('is hidden anywhere that says so', () => {
        lounges('development', 'false');
        expect(loungesVisible()).toBe(false);
    });

    it('is shown in development and in tests without a word', () => {
        lounges('development', undefined);
        expect(loungesVisible()).toBe(true);
        lounges('test', undefined);
        expect(loungesVisible()).toBe(true);
    });
});

/**
 * Whether this deployment shows the partner referrals: Klook on the hotel search, Aviasales on the
 * flight search. Each sends the traveller to another site, so a production build that says nothing
 * shows neither.
 */
describe.each([
    ['Klook', 'NEXT_PUBLIC_SHOW_KLOOK', klookVisible],
    ['flight referrals', 'NEXT_PUBLIC_SHOW_FLIGHT_REFERRALS', flightReferralsVisible],
] as const)('whether this deployment shows %s', (_name, variable, visible) => {
    const env = process.env as Record<string, string | undefined>;
    const BEFORE = { nodeEnv: env.NODE_ENV, shown: env[variable] };
    const set = (nodeEnv: string, shown?: string) => {
        env.NODE_ENV = nodeEnv;
        env[variable] = shown;
    };
    afterEach(() => {
        env.NODE_ENV = BEFORE.nodeEnv;
        env[variable] = BEFORE.shown;
    });

    it('is hidden on a deployed build that says nothing', () => {
        set('production', undefined);
        expect(visible()).toBe(false);
    });

    it('is shown on a deployed build that says so', () => {
        set('production', 'true');
        expect(visible()).toBe(true);
    });

    it('is hidden anywhere that says so', () => {
        set('development', 'false');
        expect(visible()).toBe(false);
    });

    it('is shown in development and in tests without a word', () => {
        set('test', undefined);
        expect(visible()).toBe(true);
    });
});
