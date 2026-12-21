import React from 'react';
import Image from 'next/image';
import { Sofa } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

/**
 * A lounge's photo, filling the box `className` sizes; without one, a quiet tile with a sofa in its
 * place. Always beside the lounge's name, so it says nothing to a screen reader.
 */
export function LoungePhoto({ src, sizes, className }: { src: string | null; sizes: string; className?: string }) {
    return (
        <span aria-hidden className={cn('relative block shrink-0 overflow-hidden bg-slate-200 dark:bg-slate-800', className)}>
            {src ? (
                <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
            ) : (
                <span className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-slate-400 to-slate-600 dark:from-slate-700 dark:to-slate-900">
                    <Sofa className="size-2/5 max-h-10 max-w-10 text-white/45" />
                </span>
            )}
        </span>
    );
}
