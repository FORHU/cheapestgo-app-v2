import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/shared/lib/env', () => ({ env: { NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC: undefined } }));
vi.mock('next/script', () => ({
    default: (props: Record<string, unknown>) => <script {...props} />,
}));

import { TravelpayoutsDrive } from '../components/travelpayouts-drive';

const SRC = 'https://emrldtp.com/NjExMjAy.js?t=611202';

describe('TravelpayoutsDrive', () => {
    it('loads the Drive script once the page is interactive', () => {
        const { container } = render(<TravelpayoutsDrive src={SRC} />);
        const script = container.querySelector('script');
        expect(script).toHaveAttribute('src', SRC);
        expect(script).toHaveAttribute('id', 'travelpayouts-drive');
        expect(script).toHaveAttribute('strategy', 'afterInteractive');
        expect(script).toHaveAttribute('data-cmp-ab', '2');
    });

    it('is off while its env var is unset', () => {
        const { container } = render(<TravelpayoutsDrive />);
        expect(container).toBeEmptyDOMElement();
    });
});
