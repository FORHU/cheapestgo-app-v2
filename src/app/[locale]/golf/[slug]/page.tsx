import type { Metadata } from 'next';
import { cache } from 'react';
import type { GolfCourse } from '@/features/golf/types';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { GolfCourseView } from '@/features/golf/components/golf-course-view';
import { courseShown } from '@/features/golf/lib/partner';
import { teeTimeSelection } from '@/features/golf/lib/selection';
import { hreflangAlternates } from '@/shared/lib/seo';

/**
 * Share the public course between the document title and first render within this request.
 * Each navigation checks publication again. The browser can retry a temporary supplier failure.
 */
const lookUp = cache(async (slug: string): Promise<GolfCourse | 'missing' | null> => {
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (!base) return null;
    try {
        const res = await fetch(`${base}/golf/courses/${encodeURIComponent(slug)}`, {
            signal: AbortSignal.timeout(4000),
            cache:  'no-store',
        });
        if (res.status === 404) return 'missing';
        if (!res.ok) return null;
        const body = await res.json() as { data?: GolfCourse };
        if (body.data?.slug !== slug) return null;
        // One of our own courses while ours are kept and not shown (ADR-0010) is as missing as one never published.
        return courseShown(body.data) ? body.data : 'missing';
    } catch {
        return null;
    }
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const [found, t] = await Promise.all([lookUp(slug), getTranslations('golf')]);
    return {
        title:      found && found !== 'missing' ? t('courseMetaTitle', { name: found.name }) : t('metaTitle'),
        alternates: await hreflangAlternates(`/golf/${slug}`),
    };
}

type Query = Record<string, string | string[] | undefined>;

export default async function GolfCoursePage({ params, searchParams }: {
    params: Promise<{ slug: string }>;
    searchParams: Promise<Query>;
}) {
    const [{ slug }, query] = await Promise.all([params, searchParams]);
    const course = await lookUp(slug);
    if (course === 'missing') notFound();
    return <GolfCourseView key={slug} slug={slug} initialCourse={course} initial={teeTimeSelection(query)} />;
}
