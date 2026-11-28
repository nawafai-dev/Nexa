import Image from 'next/image';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';

const HeroSection = () => {
  const { t } = useTranslation('common');

  return (
    <section className="relative overflow-hidden rounded-3xl border border-[#DCE3F0] bg-[#F5F7FC] px-6 py-16 sm:px-12 sm:py-24">
      <div className="absolute inset-x-0 top-0 h-1 bg-[#00CFE8]" />
      <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
        <Image
          src="/brand/nexa-logo-lockup.png"
          alt={t('nexa-logo-alt')}
          width={560}
          height={217}
          priority
          className="h-auto w-full max-w-[360px] sm:max-w-[440px]"
        />
        <span className="mt-8 rounded-full bg-[#E9ECFF] px-3 py-1 text-xs font-semibold tracking-wide text-[#193B72]">
          {t('nexa-beta')}
        </span>
        <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight text-[#102A56] sm:text-5xl">
          {t('nexa-hero-title')}
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-[#506078] sm:text-lg">
          {t('nexa-hero-description')}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/auth/join"
            className="rounded-lg bg-[#3146F5] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#2436D8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5]"
          >
            {t('get-started')}
          </Link>
          <Link
            href="/auth/login"
            className="rounded-lg border border-[#DCE3F0] bg-white px-5 py-3 text-sm font-semibold text-[#102A56] transition hover:border-[#3146F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5]"
          >
            {t('sign-in')}
          </Link>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
