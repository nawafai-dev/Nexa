import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useTranslation } from 'next-i18next';
export async function getServerSideProps({ locale }: { locale: string }) {
  return {
    props: { ...(await serverSideTranslations(locale || 'en', ['common'])) },
  };
}
export default function Customers() {
  const { t } = useTranslation('common');
  return (
    <main>
      <h1 className="text-2xl font-semibold">{t('customers')}</h1>
      <p className="mt-2 text-gray-500">
        {t('customer-companies')} · {t('contacts')} · {t('leads')} ·{' '}
        {t('deals')}
      </p>
    </main>
  );
}
