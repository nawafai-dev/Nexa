import { useEffect } from 'react';
import { SessionProvider } from 'next-auth/react';
import { appWithTranslation } from 'next-i18next';
import Head from 'next/head';
import { Toaster } from 'react-hot-toast';
import mixpanel from 'mixpanel-browser';
import { Themer } from '@boxyhq/react-ui/shared';
import '@boxyhq/react-ui/dist/react-ui.css';
import '../styles/globals.css';
import type { AppPropsWithLayout } from 'types';
import { AccountLayout } from '@/components/layouts';
import app from '@/lib/app';
import env from '@/lib/env';
import { type Theme, applyTheme } from '@/lib/theme';

function MyApp({ Component, pageProps, router }: AppPropsWithLayout) {
  const { locale } = router;
  const { session, ...props } = pageProps;
  const isRtl = locale === 'ar';

  useEffect(() => {
    if (env.mixpanel.token) {
      mixpanel.init(env.mixpanel.token, {
        debug: true,
        ignore_dnt: true,
        track_pageview: true,
      });
    }

    if (env.darkModeEnabled) {
      applyTheme(localStorage.getItem('theme') as Theme);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale || 'en';
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = 'nexa';
  }, [isRtl, locale]);

  const isErrorPage = ['/404', '/500', '/_error'].includes(router.pathname);
  const getLayout = isErrorPage
    ? (page) => page
    : Component.getLayout || ((page) => <AccountLayout>{page}</AccountLayout>);
  const socialImage = `${app.url}/og-nexa.png`;

  return (
    <>
      <Head>
        <title>{app.name}</title>
        <meta name="application-name" content={app.name} />
        <meta name="theme-color" content="#102A56" />
        <meta
          name="description"
          content="A controlled workspace for digital employees and AI task execution."
        />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link
          rel="icon"
          href="/icon-192.png"
          type="image/png"
          sizes="192x192"
        />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={app.name} />
        <meta property="og:title" content={app.name} />
        <meta
          property="og:description"
          content="A controlled workspace for digital employees and AI task execution."
        />
        <meta property="og:image" content={socialImage} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={app.name} />
        <meta
          name="twitter:description"
          content="A controlled workspace for digital employees and AI task execution."
        />
        <meta name="twitter:image" content={socialImage} />
      </Head>
      <SessionProvider session={session}>
        <Toaster
          position={isRtl ? 'top-left' : 'top-right'}
          toastOptions={{
            duration: 4000,
            style: { direction: isRtl ? 'rtl' : 'ltr' },
          }}
        />
        <Themer
          overrideTheme={{
            '--primary-color': '#3146F5',
            '--primary-hover': '#2436D8',
            '--primary-color-50': '#F5F7FC',
            '--primary-color-100': '#E9ECFF',
            '--primary-color-200': '#D5DAFF',
            '--primary-color-300': '#AFB9FF',
            '--primary-color-500': '#3146F5',
            '--primary-color-600': '#2436D8',
            '--primary-color-700': '#193B72',
            '--primary-color-800': '#102A56',
            '--primary-color-900': '#102A56',
            '--primary-color-950': '#0B1D3C',
          }}
        >
          {getLayout(<Component {...props} />)}
        </Themer>
      </SessionProvider>
    </>
  );
}

export default appWithTranslation<never>(MyApp);
