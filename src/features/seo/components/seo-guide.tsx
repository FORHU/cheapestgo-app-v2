import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LINKED_DESTINATIONS, POPULAR_DESTINATIONS, destinationName } from '@/shared/lib/destinations';

/**
 * Readable, server-rendered copy under a page's search, written for the searches people
 * actually type: "cheapest flights", "cheapest hotels", "cheap flights and hotels", "AI OTA".
 *
 * The landing, flights and hotels pages were a search form and one sentence. A crawler reads
 * the HTML, and the HTML said almost nothing about what the page is for, so the only query the
 * site could rank for was its own name. This gives each page a few paragraphs that answer the
 * query, a question list with matching FAQPage structured data, and plain links between the
 * pages so each one is reachable from the others rather than only from the sitemap.
 *
 * A server component on purpose: everything here must be in the first HTML response, not
 * painted in after hydration. Every sentence is a claim a visitor can check on the site, so a
 * new one has to be true of the product, not just good for search.
 */

export type SeoGuideTopic = 'home' | 'flights' | 'stays';

const SECTIONS: Record<SeoGuideTopic, readonly string[]> = {
    home:    ['flights', 'hotels', 'bundle', 'ai'],
    flights: ['compare', 'flexible', 'nearby', 'bundle'],
    stays:   ['compare', 'area', 'cancel', 'bundle'],
};

/** Where each topic's questions live. The landing page keeps using `seo.faq`, which it had. */
const FAQ: Record<SeoGuideTopic, { namespace: string; keys: readonly string[] }> = {
    home:    { namespace: 'seo.faq',              keys: ['1', '2', '3', '4', '5'] },
    flights: { namespace: 'seoGuide.flights.faq', keys: ['1', '2', '3'] },
    stays:   { namespace: 'seoGuide.stays.faq',   keys: ['1', '2', '3'] },
};

/** JSON-LD is HTML-embedded script text: a `<` in a translation must not close the tag. */
export function jsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}

export async function SeoGuide({ topic }: { topic: SeoGuideTopic }) {
    const [t, tFaq, tLinks, tGuide] = await Promise.all([
        getTranslations(`seoGuide.${topic}`),
        getTranslations(FAQ[topic].namespace),
        getTranslations('seoGuide.links'),
        getTranslations('seoGuide'),
    ]);

    const faq = FAQ[topic].keys.map((key) => ({ question: tFaq(`q${key}`), answer: tFaq(`a${key}`) }));
    const faqJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map(({ question, answer }) => ({
            '@type': 'Question',
            name: question,
            acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
    };

    const pageLinks = [
        { href: '/flights', label: tLinks('flights') },
        { href: '/search',  label: tLinks('hotels') },
        { href: '/ai-chat', label: tLinks('ai') },
    ];

    return (
        <section className="mx-auto w-full max-w-5xl px-6 py-14 text-slate-300 sm:py-20">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqJsonLd) }} />

            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t('heading')}</h2>
            <p className="mt-4 max-w-3xl leading-relaxed">{t('intro')}</p>

            <div className="mt-10 grid gap-8 sm:grid-cols-2">
                {SECTIONS[topic].map((key) => (
                    <div key={key}>
                        <h3 className="text-lg font-semibold text-white">{t(`sections.${key}.title`)}</h3>
                        <p className="mt-2 leading-relaxed">{t(`sections.${key}.body`)}</p>
                    </div>
                ))}
            </div>

            <h2 className="mt-16 text-xl font-bold tracking-tight text-white sm:text-2xl">{tGuide('faqTitle')}</h2>
            <dl className="mt-6 divide-y divide-white/10 border-y border-white/10">
                {faq.map(({ question, answer }) => (
                    <div key={question} className="py-5">
                        <dt className="font-semibold text-white">{question}</dt>
                        <dd className="mt-2 leading-relaxed">{answer}</dd>
                    </div>
                ))}
            </dl>

            <nav aria-label={tLinks('title')} className="mt-16">
                <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tLinks('title')}</h2>
                <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                    {pageLinks.map(({ href, label }) => (
                        <li key={href}>
                            <Link href={href} className="text-sky-300 hover:text-white hover:underline">{label}</Link>
                        </li>
                    ))}
                </ul>

                {topic !== 'flights' && <DestinationLinks />}
            </nav>
        </section>
    );
}

/**
 * A plain link to each of the destination pages with the most bookable stays
 * (`LINKED_DESTINATIONS`). The other pages stay up and in the sitemap.
 */
export async function DestinationLinks({ exclude }: { exclude?: string } = {}) {
    const [tLinks, tAll] = await Promise.all([getTranslations('seoGuide.links'), getTranslations()]);
    return (
        <>
            <h3 className="mt-8 text-lg font-semibold text-white">{tLinks('destinationsTitle')}</h3>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
                {LINKED_DESTINATIONS.filter((place) => place.id !== exclude).map((place) => (
                    <li key={place.id}>
                        <Link href={`/destinations/${place.id}`} className="text-sky-300 hover:text-white hover:underline">
                            {tLinks('destination', { place: destinationName(tAll, place.id, place.city) })}
                        </Link>
                    </li>
                ))}
            </ul>
        </>
    );
}

/** The few paragraphs under a destination's hotel list, and a way on to the others. */
export async function SeoDestination({ slug }: { slug: string }) {
    const place = POPULAR_DESTINATIONS.find((p) => p.id === slug);
    if (!place) return null;
    const [t, tAll] = await Promise.all([getTranslations('seoGuide.destination'), getTranslations()]);
    const name = destinationName(tAll, place.id, place.city);
    return (
        <section className="bg-slate-950">
            <div className="mx-auto w-full max-w-5xl px-6 py-14 text-slate-300">
                <h2 className="text-2xl font-bold tracking-tight text-white">{t('heading', { place: name })}</h2>
                <p className="mt-4 max-w-3xl leading-relaxed">{t('body', { place: name, country: place.country })}</p>
                <p className="mt-4">
                    <Link href="/flights" className="text-sky-300 hover:text-white hover:underline">{t('flightsLink')}</Link>
                </p>
                <DestinationLinks exclude={place.id} />
            </div>
        </section>
    );
}
