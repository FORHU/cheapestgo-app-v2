'use client';

import { useTranslations } from 'next-intl';
import React, { useEffect, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { User, Settings, Heart, Bell } from 'lucide-react';
import { Header } from '@/shared/components/header';
import { useAuthStore } from '@/shared/stores/auth.store';
import { ProfileSection } from '@/features/account/components/profile-section';
import { PreferencesSection } from '@/features/account/components/preferences-section';
import { SavedTripsSection } from '@/features/account/components/saved-trips-section';
import { PriceAlertsSection } from '@/features/account/components/price-alerts-section';
import { cn } from '@/shared/lib/cn';
import { AdBanner } from '@/features/ads/components/ad-banner';

type TabId = 'profile' | 'preferences' | 'saved' | 'alerts';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'profile',     label: 'Profile',      icon: <User size={15} /> },
    { id: 'preferences', label: 'Preferences',  icon: <Settings size={15} /> },
    { id: 'saved',       label: 'Saved',        icon: <Heart size={15} /> },
    { id: 'alerts',      label: 'Alerts',       icon: <Bell size={15} /> },
];

export function AccountView() {
    const tAll = useTranslations();
    const router = useRouter();
    const { user, isLoading, initSession } = useAuthStore();
    const [activeTab, setActiveTab] = useState<TabId>('profile');
    // The tab whose list has loaded: the ad under it waits for that, so the list's skeleton giving
    // way to rows of another height never moves it. Each tab's list loads afresh when opened.
    const [loadedTab, setLoadedTab] = useState<TabId | null>(null);
    useEffect(() => setLoadedTab(null), [activeTab]);

    useEffect(() => {
        initSession();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!isLoading && !user) {
            router.push('/login?next=/account');
        }
    }, [user, isLoading, router]);

    if (isLoading) {
        return (
            <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
                <Header />
                <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 animate-pulse">
                    <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded mb-6" />
                    <div className="flex gap-2 mb-6">
                        {TABS.map(t => (
                            <div key={t.id} className="h-9 w-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
                        ))}
                    </div>
                    <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
                </div>
            </div>
        );
    }

    if (!user) return null;

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
            <Header />
            <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-8">
                <div className="mb-6">
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{tAll('account.title')}</h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                        {tAll('account.subtitle')}
                    </p>
                </div>

                <div className="flex flex-wrap gap-1 mb-6 border-b border-slate-200 dark:border-white/10">
                    {TABS.map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                'flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium transition-colors relative whitespace-nowrap',
                                activeTab === tab.id
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
                            )}
                        >
                            {tab.icon}
                            {tab.label}
                            {activeTab === tab.id && (
                                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400" />
                            )}
                        </button>
                    ))}
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-white/5 p-6">
                    {activeTab === 'profile'     && <ProfileSection />}
                    {activeTab === 'preferences' && <PreferencesSection />}
                    {activeTab === 'saved'       && <SavedTripsSection onLoaded={() => setLoadedTab('saved')} />}
                    {activeTab === 'alerts'      && <PriceAlertsSection onLoaded={() => setLoadedTab('alerts')} />}
                </div>

                {/* At the foot of the page, and only under the lists, once loaded: the Profile and
                    Preferences tabs are forms, whose Save button would sit right above it. */}
                {(activeTab === 'saved' || activeTab === 'alerts') && loadedTab === activeTab && (
                    <AdBanner slot="account_bottom" className="mt-12 text-slate-500 dark:text-white/60" />
                )}
            </main>
        </div>
    );
}
