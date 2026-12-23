'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import type { NearbyExplorer as Explorer } from './NearbyExplorer';

const NearbyExplorer = dynamic(() => import('./NearbyExplorer').then(mod => mod.NearbyExplorer), { ssr: false });

export function NearbyWhenVisible(props: ComponentProps<typeof Explorer>) {
    const marker = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        if (!marker.current || !('IntersectionObserver' in window)) {
            setVisible(true);
            return;
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
        }, { rootMargin: '200px' });
        observer.observe(marker.current);
        return () => observer.disconnect();
    }, []);
    return visible ? <NearbyExplorer {...props} /> : <div ref={marker} className="min-h-80" aria-hidden />;
}
