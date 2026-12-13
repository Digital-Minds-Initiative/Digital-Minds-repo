import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ClubInsights } from '@/client/features/insights';
import { PageHeader } from '@/components/patterns/page-header';
import { resolveLocale } from '@/i18n/locale';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/dashboard/insights'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'insights' });
  return { title: t('title') };
}

export default async function InsightsPage({ params }: PageProps<'/[locale]/dashboard/insights'>) {
  await resolveLocale(params);
  const t = await getTranslations('insights');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <ClubInsights />
    </div>
  );
}
