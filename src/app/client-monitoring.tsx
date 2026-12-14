'use client';
import { useEffect } from 'react';
import { installMonitoring } from '@/shared/lib/client-monitoring';

export function ClientMonitoring() {
    useEffect(() => installMonitoring(window), []);
    return null;
}
