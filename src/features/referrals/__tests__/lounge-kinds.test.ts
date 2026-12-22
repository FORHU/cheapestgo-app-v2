import { describe, it, expect } from 'vitest';
import { loungeAt } from './lounge-fixtures';
import { LOUNGE_KINDS, type Lounge } from '../api/lounges.api';
import { KIND_ICONS, byKind, hasOtherKinds } from '../lib/lounge-kinds';

/** LoungePair's offers a row per kind: lounges first, then spas, sleep pods, dining and activities. */

describe('byKind', () => {
    it('puts lounges first, then the rest in order, each in the order given, with no empty row', () => {
        const offers = [
            loungeAt('DXB', 1, { kind: 'dining' }), loungeAt('DXB', 2), loungeAt('DXB', 3, { kind: 'spa' }),
            loungeAt('DXB', 4), loungeAt('DXB', 5, { kind: 'activity' }),
        ];
        expect(byKind(offers, l => l.kind).map(r => [r.kind, r.items.map(l => l.id)])).toEqual([
            ['lounge', ['DXB-2', 'DXB-4']],
            ['spa', ['DXB-3']],
            ['dining', ['DXB-1']],
            ['activity', ['DXB-5']],
        ]);
    });

    it('is no rows for nothing', () => {
        expect(byKind([] as Lounge[], l => l.kind)).toEqual([]);
    });
});

describe('hasOtherKinds', () => {
    it('is whether anything is not a lounge', () => {
        expect(hasOtherKinds([loungeAt('MNL', 1), loungeAt('MNL', 2)])).toBe(false);
        expect(hasOtherKinds([loungeAt('MNL', 1), loungeAt('MNL', 2, { kind: 'sleep' })])).toBe(true);
        expect(hasOtherKinds([])).toBe(false);
    });
});

describe('KIND_ICONS', () => {
    it('has an icon for every kind', () => {
        LOUNGE_KINDS.forEach(kind => expect(KIND_ICONS[kind]).toBeTruthy());
    });
});
