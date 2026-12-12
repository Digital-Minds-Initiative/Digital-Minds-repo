'use client';

import { useEffect } from 'react';

/**
 * Registers the offline service worker (`public/sw.js`) in a production build. Development has
 * none, so a hot-reloading dev server is never served a stale page, and a browser without service
 * workers just goes without.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // No offline page; the site itself is unaffected.
    });
  }, []);
  return null;
}
