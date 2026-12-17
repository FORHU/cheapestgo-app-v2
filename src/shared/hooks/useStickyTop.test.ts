import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useStickyTop } from './useStickyTop';

/**
 * Where a sticky panel pins, from its height and the window's — neither of which jsdom lays out,
 * so each test sets the window's height and hands the hook an element whose height it controls,
 * with a ResizeObserver it can fire the way a browser does when the panel grows.
 */

let observed: Array<() => void> = [];
const RealResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
    observed = [];
    globalThis.ResizeObserver = class {
        constructor(private cb: ResizeObserverCallback) {}
        observe() { observed.push(() => this.cb([], this as unknown as ResizeObserver)); }
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
    setWindowHeight(800);
});
afterEach(() => {
    globalThis.ResizeObserver = RealResizeObserver;
});

function setWindowHeight(h: number) {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
}

function panel(height: number) {
    const el = document.createElement('div');
    Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => height });
    return {
        el,
        grow(next: number) {
            height = next;
            observed.forEach(fire => fire());
        },
    };
}

function mount(height: number) {
    const p = panel(height);
    const hook = renderHook(() => useStickyTop(96, 16));
    act(() => hook.result.current.ref(p.el));
    return { ...hook, panel: p };
}

describe('useStickyTop', () => {
    it('pins a panel that fits at the top it asks for', () => {
        const { result } = mount(500);
        expect(result.current.top).toBe(96);
    });

    it('pins a panel taller than the window by its bottom, a gap above the window’s foot', () => {
        const { result } = mount(1000);
        // 800 - 1000 - 16: its top goes above the window so all of the rest is on screen.
        expect(result.current.top).toBe(-216);
    });

    it('moves the pin when the panel grows past the window', () => {
        const { result, panel: p } = mount(500);
        act(() => p.grow(900));
        expect(result.current.top).toBe(800 - 900 - 16);
    });

    it('moves the pin when the window gets shorter', () => {
        const { result } = mount(600);
        expect(result.current.top).toBe(96);
        act(() => {
            setWindowHeight(500);
            window.dispatchEvent(new Event('resize'));
        });
        expect(result.current.top).toBe(500 - 600 - 16);
    });

    it('goes back to the top it asks for once the panel is gone', () => {
        const { result } = mount(1000);
        act(() => result.current.ref(null));
        expect(result.current.top).toBe(96);
    });
});
