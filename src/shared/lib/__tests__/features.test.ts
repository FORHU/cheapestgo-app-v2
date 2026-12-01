import { describe, it, expect, afterEach } from 'vitest';
import { golfVisible } from '../features';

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
