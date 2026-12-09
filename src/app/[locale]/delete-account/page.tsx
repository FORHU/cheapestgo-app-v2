import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LegalPage } from '@/features/legal/legal-page';
import { hreflangAlternates } from '@/shared/lib/seo';

/**
 * The account deletion page Google Play requires.
 *
 * An app that lets people create an account has to offer deletion from inside the app *and*
 * from a web page, and the URL of that page goes in the Data safety form. The page has to
 * name the app as the store listing does, make the way to ask prominent, and say what is
 * removed and what is kept — all of which is in `legal.content.deleteAccount`.
 *
 * **Reachable signed out, and that is the point.** Someone who has uninstalled the app, or
 * cannot get back into their account, is exactly who needs this page; Play asks that the
 * route not send them back to the app to re-download it. It is a legal page like the other
 * four and sits beside them, outside anything that checks for a session.
 *
 * The request is handled by support rather than by a button here. Play's own guidance allows
 * a customer service email as the pathway, and this way one page serves both brands and the
 * website without each needing its own flow. A self-service control inside the account area
 * can replace the email later without this page changing.
 */
export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('legal.deleteAccountPolicy');
    return {
        title:       t('title'),
        description: t('description'),
        alternates:  await hreflangAlternates('/delete-account'),
    };
}

export default function Page() {
    return <LegalPage doc="deleteAccount" titleKey="deleteAccountPolicy" />;
}
