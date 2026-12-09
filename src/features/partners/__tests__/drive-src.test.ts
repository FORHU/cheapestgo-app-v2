import { describe, it, expect } from 'vitest';
import { driveSrcSchema } from '@/shared/lib/env';

const SRC = 'https://emrldtp.com/NjExMjAy.js?t=611202';

describe('NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC', () => {
    it("accepts the script URL Travelpayouts' dashboard gives", () => {
        expect(driveSrcSchema.parse(SRC)).toBe(SRC);
    });

    it('reads unset and empty as off', () => {
        expect(driveSrcSchema.parse(undefined)).toBeUndefined();
        expect(driveSrcSchema.parse('')).toBeUndefined();
    });

    it('refuses any other host, since whatever it names runs on the landing page', () => {
        expect(() => driveSrcSchema.parse('https://example.com/drive.js')).toThrow(/emrldtp\.com/);
        expect(() => driveSrcSchema.parse('http://emrldtp.com/NjExMjAy.js?t=611202')).toThrow(/emrldtp\.com/);
    });
});
