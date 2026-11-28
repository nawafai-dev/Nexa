import Image from 'next/image';
import Link from 'next/link';
import Head from 'next/head';
import type { GetServerSidePropsContext } from 'next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useTranslation } from 'next-i18next';
import type { ReactElement } from 'react';
import type { NextPageWithLayout } from 'types';
import FeatureSection from '@/components/defaultLanding/FeatureSection';
import HeroSection from '@/components/defaultLanding/HeroSection';
import env from '@/lib/env';
import useTheme from 'hooks/useTheme';

const Home: NextPageWithLayout = () => {
  const { t } = useTranslation('common');
  const { toggleTheme, selectedTheme } = useTheme();

  return (
    <>
      <Head>
        <title>{t('homepage-title')}</title>
        <meta name="description" content={t('nexa-hero-description')} />
      </Head>
      <main className="min-h-screen bg-white px-4 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[#DCE3F0] bg-white px-4 py-3 shadow-sm sm:px-6">
            <Link
              href="/"
              className="inline-flex items-center"
              aria-label={t('nexa-logo-alt')}
            >
              <Image
                src="/brand/nexa-logo-lockup.png"
                alt=""
                width={170}
                height={66}
                priority
                className="h-auto w-[124px] sm:w-[150px]"
              />
            </Link>
            <nav
              aria-label={t('primary-navigation')}
              className="flex items-center gap-2 sm:gap-3"
            >
              {env.darkModeEnabled && (
                <button
                  type="button"
                  aria-label={t('toggle-theme')}
                  className="rounded-lg p-2 text-[#102A56] transition hover:bg-[#E9ECFF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5]"
                  onClick={toggleTheme}
                >
                  <selectedTheme.icon className="h-5 w-5" />
                </button>
              )}
              <Link
                href="/auth/login"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#102A56] transition hover:bg-[#E9ECFF] sm:px-4"
              >
                {t('sign-in')}
              </Link>
              <Link
                href="/auth/join"
                className="rounded-lg bg-[#3146F5] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#2436D8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5] sm:px-4"
              >
                {t('sign-up')}
              </Link>
            </nav>
          </header>
          <HeroSection />
          <FeatureSection />
        </div>
      </main>
    </>
  );
};

export const getServerSideProps = async ({
  locale,
}: GetServerSidePropsContext) => {
  if (env.hideLandingPage) {
    return {
      redirect: { destination: '/auth/login', permanent: true },
    };
  }

  return {
    props: {
      ...(locale ? await serverSideTranslations(locale, ['common']) : {}),
    },
  };
};

Home.getLayout = function getLayout(page: ReactElement) {
  return <>{page}</>;
};

export default Home;
