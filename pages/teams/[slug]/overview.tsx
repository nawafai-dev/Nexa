import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useTranslation } from 'next-i18next';
import useSWR from 'swr';
import { useRouter } from 'next/router';
const fetcher = (u: string) => fetch(u).then((r) => r.json());
export async function getServerSideProps({ locale }: { locale: string }) {
  return {
    props: { ...(await serverSideTranslations(locale || 'en', ['common'])) },
  };
}
export default function Overview() {
  const { t } = useTranslation('common');
  const r = useRouter();
  const slug = String(r.query.slug || '');
  const { data } = useSWR(
    slug ? `/api/teams/${slug}/employees` : null,
    fetcher
  );
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('overview')}</h1>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border p-5">
          <div className="text-sm text-gray-500">{t('digital-employees')}</div>
          <div className="text-3xl font-semibold">
            {data?.data?.length ?? 0}
          </div>
        </div>
        <div className="rounded-lg border p-5">
          <div className="text-sm text-gray-500">{t('tasks')}</div>
          <div className="text-3xl font-semibold">—</div>
        </div>
        <div className="rounded-lg border p-5">
          <div className="text-sm text-gray-500">{t('pending-approvals')}</div>
          <div className="text-3xl font-semibold">—</div>
        </div>
      </div>
    </main>
  );
}
