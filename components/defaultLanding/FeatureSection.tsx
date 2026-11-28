import { useTranslation } from 'next-i18next';

const featureIds = [1, 2, 3, 4, 5, 6];

const FeatureSection = () => {
  const { t } = useTranslation('common');

  return (
    <section className="py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center text-3xl font-bold tracking-tight text-[#102A56] sm:text-4xl">
          {t('what-nexa-does')}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center leading-7 text-[#506078]">
          {t('what-nexa-does-description')}
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {featureIds.map((id) => (
            <article
              key={id}
              className="rounded-xl border border-[#DCE3F0] bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#3146F5]"
            >
              <div className="mb-4 h-2 w-10 rounded-full bg-[#00CFE8]" />
              <h3 className="text-lg font-semibold text-[#102A56]">
                {t(`nexa-feature-${id}-title`)}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#506078]">
                {t(`nexa-feature-${id}-description`)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeatureSection;
