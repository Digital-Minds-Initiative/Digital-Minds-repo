import type { MetadataRoute } from 'next';

/**
 * What a phone reads when someone chooses «Add to Home Screen» (iPhone Safari, Android Chrome): the
 * site opens as an app, with no browser bars, on the dashboard. The colours are literal because a
 * manifest is read by the operating system, before any of our CSS exists.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Digital Minds',
    short_name: 'Digital Minds',
    description: 'بطاقة العضو ونقاطك وملصقاتك في نوادي جامعة أم القرى التقنية',
    id: '/dashboard',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'ar',
    dir: 'rtl',
    background_color: '#14112b',
    theme_color: '#14112b',
    icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png', purpose: 'any' }],
  };
}
