'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { env } from '@/shared/lib/env';

type Center = { lat: number; lng: number };

/** A single map image shows the destination while the hotel rail loads. WebGL starts on tap. */
export function SearchMapPreview({ center, zoom, dark, onOpen }: {
    center?: Center; zoom: number; dark: boolean; onOpen: () => void;
}) {
    const t = useTranslations('search');
    const [failedUrl, setFailedUrl] = useState('');
    const token = env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const valid = center && Number.isFinite(center.lat) && Number.isFinite(center.lng)
        && Math.abs(center.lat) <= 85 && Math.abs(center.lng) <= 180;
    const coordinates = valid ? `${center.lng.toFixed(4)},${center.lat.toFixed(4)}` : '';
    const style = dark ? 'dark-v11' : 'light-v11';
    const image = (size: string) => coordinates && token
        ? `https://api.mapbox.com/styles/v1/mapbox/${style}/static/pin-s+2563eb(${coordinates})/${coordinates},${zoom}/${size}?access_token=${encodeURIComponent(token)}`
        : '';
    const src = image('360x720');
    return (
        <button type="button" onClick={onOpen} className="relative grid h-full w-full place-items-center bg-slate-200 text-slate-900 focus-visible:outline-offset-[-4px] dark:bg-slate-800">
            {src && src !== failedUrl && (
                <picture className="absolute inset-0">
                    <source media="(min-width: 768px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />
                    <source media="(orientation: landscape)" srcSet={image('640x360')} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" fetchPriority="high" onError={() => setFailedUrl(src)}
                        className="absolute inset-0 h-full w-full object-contain" />
                </picture>
            )}
            <span className="relative inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 py-3 font-semibold text-slate-900 shadow-md">
                <MapPin size={18} aria-hidden />{t('openInteractiveMap')}
            </span>
        </button>
    );
}
