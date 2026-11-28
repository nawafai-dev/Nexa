import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import { useState } from 'react';
import toast from 'react-hot-toast';
import useSWR from 'swr';
import ResourceState from '@/components/shared/ResourceState';

const fetcher = async (url: string) => {
  const response = await fetch(url);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error('Unable to load resource');
  return body;
};

export async function getServerSideProps({ locale }: { locale: string }) {
  return {
    props: {
      ...(await serverSideTranslations(locale || 'en', ['common'])),
    },
  };
}

export default function Approvals() {
  const { t } = useTranslation('common');
  const router = useRouter();
  const slug = String(router.query.slug || '');
  const { data, mutate, isLoading, error } = useSWR(
    slug ? `/api/teams/${slug}/approvals` : null,
    fetcher
  );
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const approvals = data?.data || [];

  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    setDecidingId(id);
    try {
      const response = await fetch(`/api/teams/${slug}/approvals/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      if (!response.ok) throw new Error('Unable to decide approval');
      await mutate();
    } catch {
      toast.error(t('resource-load-error'));
    } finally {
      setDecidingId(null);
    }
  }

  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A56]">
          {t('approvals')}
        </h1>
        <p className="mt-1 text-sm text-[#506078]">{t('pending-approvals')}</p>
      </header>
      <ResourceState
        isLoading={!slug || isLoading}
        error={error}
        isEmpty={!isLoading && !error && approvals.length === 0}
        emptyTitle={t('approvals-empty-title')}
        emptyDescription={t('approvals-empty-description')}
        onRetry={() => void mutate()}
      >
        <div className="space-y-3">
          {approvals.map((approval: any) => (
            <article
              data-testid="approval-card"
              key={approval.id}
              className="rounded-xl border border-[#DCE3F0] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-[#102A56]">
                    {approval.action}
                  </h2>
                  {approval.reason && (
                    <p className="mt-1 text-sm leading-6 text-[#506078]">
                      {approval.reason}
                    </p>
                  )}
                </div>
                <span
                  data-testid="approval-status"
                  className="rounded-full bg-[#E8FBFE] px-2.5 py-1 text-xs font-semibold text-[#193B72]"
                >
                  {approval.status}
                </span>
              </div>
              {approval.status === 'PENDING' && (
                <div className="mt-5 flex flex-wrap gap-3 border-t border-[#DCE3F0] pt-4">
                  <button
                    data-testid="approval-approve-button"
                    type="button"
                    disabled={decidingId === approval.id}
                    onClick={() => void decide(approval.id, 'APPROVED')}
                    className="rounded-lg bg-[#3146F5] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2436D8] disabled:opacity-50"
                  >
                    {t('approve')}
                  </button>
                  <button
                    data-testid="approval-reject-button"
                    type="button"
                    disabled={decidingId === approval.id}
                    onClick={() => void decide(approval.id, 'REJECTED')}
                    className="rounded-lg border border-[#DCE3F0] px-4 py-2 text-sm font-semibold text-[#102A56] transition hover:border-[#D6455D] hover:text-[#D6455D] disabled:opacity-50"
                  >
                    {t('reject')}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </ResourceState>
    </main>
  );
}
