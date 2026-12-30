import { describe, it, expect } from 'vitest';
import { countryCodeOf, stayCandidates } from '@/features/golf/lib/hotel-stay';

describe('stayCandidates', () => {
    it('tries the course town, then the larger places its address names after it', () => {
        expect(stayCandidates('Lapu-Lapu', 'Punta Engaño Road, Lapu-Lapu, Cebu')).toEqual(['Lapu-Lapu', 'Cebu']);
        expect(stayCandidates('Clark', 'Clark Freeport Zone, Angeles, Pampanga')).toEqual(['Clark', 'Angeles', 'Pampanga']);
        expect(stayCandidates('Kutchan', 'Yamada, Kutchan, Abuta District, Hokkaido')).toEqual(['Kutchan', 'Abuta District', 'Hokkaido']);
    });

    it('is the town alone without an address, and never names it twice', () => {
        expect(stayCandidates('Seoul', null)).toEqual(['Seoul']);
        expect(stayCandidates('Seoul', 'Ttukseom-ro, Seongdong-gu, Seoul')).toEqual(['Seoul']);
    });

    it('drops postcodes and street numbers, and tries the area\'s main town last', () => {
        expect(stayCandidates('Alor Gajah', 'Simpang Ampat, 78000 Alor Gajah, Melaka, Malaysia', 'Melaka'))
            .toEqual(['Alor Gajah', 'Melaka', 'Malaysia']);
        expect(stayCandidates('', '89/1, Hua Samrong, Plaeng Yao District, Chachoengsao 24190', 'Bangkok'))
            .toEqual(['Hua Samrong', 'Plaeng Yao District', 'Chachoengsao', 'Bangkok']);
    });

    it('asks about a few places at most', () => {
        expect(stayCandidates('A', 'x, A, B, C, D, E, F, G', 'Town')).toEqual(['A', 'B', 'C', 'D', 'Town']);
    });
});

describe('countryCodeOf', () => {
    it('reads a country name as its code', () => {
        expect(countryCodeOf('Philippines')).toBe('PH');
        expect(countryCodeOf('South Korea')).toBe('KR');
        expect(countryCodeOf('Japan')).toBe('JP');
        expect(countryCodeOf('Atlantis')).toBeNull();
    });
});
