/**
 * Where a golfer flies and stays for a course, read off its town and address. Every course below is
 * one of Deemples' own, as its sandbox lists it.
 */
import { describe, it, expect } from 'vitest';
import { airportTitle, placeWords, tripPlace } from '@/features/golf/lib/trip-place';

const at = (city: string, country: string, address: string) => tripPlace({ city, country, address });
const code = (p: ReturnType<typeof tripPlace>) => p?.airport?.code ?? null;

describe('tripPlace', () => {
    it('flies a big city to its own airport', () => {
        expect(code(at('Kuala Lumpur', 'Malaysia', 'Jalan Jalil Perkasa 3, Bukit Jalil, 57000 Kuala Lumpur, Malaysia'))).toBe('KUL');
        expect(code(at('Singapore', 'Singapore', '249 Sembawang Road, Singapore 758352'))).toBe('SIN');
        expect(code(at('Phuket', 'Thailand', '165 Thep Krasattri Rd, Mai Khao, Thalang District, Phuket 83110'))).toBe('HKT');
    });

    it('flies a small town or a province to the airport that serves the area', () => {
        const famosa = at('Alor Gajah', 'Malaysia', "A'Famosa Golf Resort, Simpang Ampat, 78000 Alor Gajah, Melaka, Malaysia");
        expect(code(famosa)).toBe('KUL');
        expect(famosa?.town).toBe('Melaka');
        expect(code(at('Pathumthani', 'Thailand', '99 Moo2 Tiwanon Road, Bang Kadi, Pathum Thani 12000'))).toBe('BKK');
        expect(code(at('Tien Phong', 'Vietnam', 'Tien Phong, Bac Ninh, Vietnam'))).toBe('HAN');
    });

    it('finds the area of a course with no town in its address', () => {
        const p = at('', 'Thailand', '89/1, Hua Samrong, Plaeng Yao District, Chachoengsao 24190');
        expect(code(p)).toBe('BKK');
        expect(p?.town).toBe('Bangkok');
        expect(code(at('', 'Malaysia', 'Pekan Penerok, 82300 Pontian, Johor, Malaysia'))).toBe('JHB');
    });

    it('takes a Batam course filed under Malaysia to Indonesia', () => {
        const p = at('Batam', 'Malaysia', 'Jl. Diponegoro No.24, Kota Batam, Kepulauan Riau 29425, Indonesia');
        expect(code(p)).toBe('BTH');
        expect(p?.countryCode).toBe('ID');
        expect(p?.country).toBe('Indonesia');
    });

    it('goes by the course town over an address that names another country', () => {
        // Changi Golf Club's address is a place in Pahang; the course is in Singapore.
        expect(code(at('Singapore', 'Singapore', '6X6G+C8 Padang Tengku, Pahang, Malaysia'))).toBe('SIN');
    });

    it('lets a town that flies elsewhere win over the area around it', () => {
        expect(code(at('Langkawi', 'Malaysia', 'Jln Teluk Datai, 07000 Langkawi, Kedah, Malaysia'))).toBe('LGK');
        expect(code(at('Thành phố Huế', 'Vietnam', 'Thôn Cảnh Dương, Chân Mây - Lăng Cô, Huế 530000, Vietnam'))).toBe('DAD');
        expect(code(at('Duc Hue', 'Vietnam', 'Duc Hue, Tay Ninh 850000, Vietnam'))).toBe('SGN');
        expect(code(at('Thành phố Phan Thiết', 'Vietnam', 'Đường tỉnh 706B, Thành phố Phan Thiết, Lâm Đồng 800000, Vietnam'))).toBe('SGN');
        expect(code(at('Pekan', 'Malaysia', 'Jalan Padang Polo, 26600 Pekan, Pahang, Malaysia'))).toBe('KUA');
    });

    it('flies to Singapore for Bintan, which golfers reach by ferry, and stays in Lagoi', () => {
        const p = at('Bintan', 'Indonesia', 'Jl. Perigi Raja, Lagoi North Bintan, Kabupaten Bintan, Kepulauan Riau 29152, Indonesia');
        expect(code(p)).toBe('SIN');
        expect(p?.ferry).toBe(true);
        expect(p?.town).toBe('Bintan');
        expect(p?.stay).toBe('Lagoi');
        expect(p?.countryCode).toBe('ID');
    });

    it('stays where hotels list the area, which is its main town unless told otherwise', () => {
        expect(at('Pak Chong', 'Thailand', 'Khanong Phra, Pak Chong District, Nakhon Ratchasima 30130')?.stay).toBe('Pak Chong');
        const melaka = at('Alor Gajah', 'Malaysia', 'Simpang Ampat, 78000 Alor Gajah, Melaka, Malaysia');
        expect(melaka?.stay).toBe('Melaka');
        expect(melaka?.ferry).toBe(false);
    });

    it('knows nothing of a place it was not told about, and of another country', () => {
        expect(at('Atlantis', 'Thailand', 'Under the sea')).toBeNull();
        expect(at('Phuket', 'Japan', 'Phuket')).toBeNull();
    });

    it('reads Vietnamese places without their accents', () => {
        expect(placeWords('Đà Nẵng')).toBe(' da nang ');
        expect(code(at('Trung Giã', 'Vietnam', 'Cộng Hòa, Trung Giã, Hà Nội, Vietnam'))).toBe('HAN');
    });

    it('names an airport the way the flight search does', () => {
        expect(airportTitle({ code: 'KUL', city: 'Kuala Lumpur', name: 'x', countryCode: 'MY' })).toBe('Kuala Lumpur (KUL)');
    });
});
