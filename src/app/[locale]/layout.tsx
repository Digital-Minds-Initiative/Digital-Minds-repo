import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';

import { AppProviders } from '@/components/providers/app-providers';
import { parseTheme, THEME_COOKIE, themeInitScript } from '@/components/shell/theme';
import { resolveLocale } from '@/i18n/locale';
import { localeDirection, routing } from '@/i18n/routing';
import { fontArabicSerif, fontHand, fontMono, fontSans, fontSerif } from '@/styles/fonts';

import '@/styles/globals.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** The colour the phone paints its status bar with, and iOS «Add to Home Screen» opens full screen. */
export const viewport: Viewport = { themeColor: '#14112b', viewportFit: 'cover' };

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'common' });
  return {
    title: { default: t('appName'), template: `%s · ${t('appName')}` },
    description: t('university'),
    // iPhone: opened from the home-screen icon it runs full screen, named like the site.
    appleWebApp: { capable: true, title: t('appName'), statusBarStyle: 'black-translucent' },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const locale = await resolveLocale(params);
  // Without a saved choice, the init script applies the device's theme before paint.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const direction = localeDirection[locale];
  // The Content-Security-Policy is built per request in src/proxy.ts, which passes its nonce
  // along; Next.js puts it on its own scripts, and this is the one script we write ourselves.
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang={locale}
      dir={direction}
      data-theme={theme ?? undefined}
      className={`${fontSans.variable} ${fontSerif.variable} ${fontArabicSerif.variable} ${fontMono.variable} ${fontHand.variable}`}
      // The theme script may set data-theme before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <AppProviders direction={direction}>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
