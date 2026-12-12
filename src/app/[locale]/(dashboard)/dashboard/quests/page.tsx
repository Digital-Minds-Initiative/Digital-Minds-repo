import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { QuestsManager } from '@/client/features/quests';
import { PageHeader } from '@/components/patterns/page-header';
import { resolveLocale } from '@/i18n/locale';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/dashboard/quests'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'quests.manage' });
  return { title: t('title') };
}

export default async function QuestsPage({ params }: PageProps<'/[locale]/dashboard/quests'>) {
  await resolveLocale(params);
  const t = await getTranslations('quests.manage');
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('title')} description={t('description')} />
      <QuestsManager />
    </div>
  );
}
