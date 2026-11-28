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
export default function Activity() {
  const { t } = useTranslation('common');
  const r = useRouter();
  const slug = String(r.query.slug || '');
  const { data } = useSWR(slug ? `/api/teams/${slug}/activity` : null, fetcher);
  return (
    <main>
      <h1 className="text-2xl font-semibold">{t('activity')}</h1>
      <div className="mt-4 space-y-2">
        {(data?.data || []).map((a: any) => (
          <div key={a.id} className="rounded-lg border p-4">
            {a.action} · {a.status}
          </div>
        ))}
      </div>
    </main>
  );
}
