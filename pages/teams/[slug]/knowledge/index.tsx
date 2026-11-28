import { useState, type FormEvent } from 'react';
import type { GetServerSideProps } from 'next';
import { useTranslation } from 'next-i18next';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import useSWR from 'swr';
import ResourceState from '@/components/shared/ResourceState';

const fetcher = async (url: string) => {
  const response = await fetch(url);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error('Unable to load resource');
  return body;
};

export const getServerSideProps: GetServerSideProps = async () => ({
  props: {},
});

export default function KnowledgePage() {
  const router = useRouter();
  const { t } = useTranslation('common');
  const slug = String(router.query.slug || '');
  const { data, mutate, isLoading, error } = useSWR(
    slug ? `/api/teams/${slug}/knowledge` : null,
    fetcher
  );
  const [form, setForm] = useState({
    name: 'Company Knowledge',
    description: '',
    documentName: 'company.txt',
    content: '',
  });
  const [saving, setSaving] = useState(false);
  const knowledgeBases = data?.data || [];

  async function create(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/teams/${slug}/knowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          description: form.description,
          document: { name: form.documentName, content: form.content },
        }),
      });
      if (!response.ok) throw new Error('Unable to create knowledge');
      setForm({ ...form, content: '' });
      await mutate();
    } catch {
      toast.error(t('resource-load-error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A56]">
          {t('knowledge')}
        </h1>
        <p className="mt-1 text-sm text-[#506078]">
          {t('knowledge-description')}
        </p>
      </header>
      <form
        data-testid="knowledge-create-form"
        onSubmit={create}
        className="space-y-4 rounded-xl border border-[#DCE3F0] bg-white p-6 shadow-sm"
      >
        <input
          data-testid="knowledge-name-input"
          className="w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          placeholder={t('knowledge-base-name')}
          required
        />
        <textarea
          data-testid="knowledge-description-input"
          className="w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          value={form.description}
          onChange={(event) =>
            setForm({ ...form, description: event.target.value })
          }
          placeholder={t('description')}
        />
        <input
          data-testid="knowledge-document-name-input"
          className="w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          value={form.documentName}
          onChange={(event) =>
            setForm({ ...form, documentName: event.target.value })
          }
          placeholder={t('document-name')}
          required
        />
        <textarea
          data-testid="knowledge-content-input"
          className="min-h-40 w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          value={form.content}
          onChange={(event) =>
            setForm({ ...form, content: event.target.value })
          }
          placeholder={t('paste-company-knowledge')}
          required
        />
        <button
          data-testid="knowledge-create-submit"
          disabled={saving}
          className="rounded-lg bg-[#3146F5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2436D8] disabled:opacity-50"
        >
          {saving ? t('creating') : t('create-knowledge-base')}
        </button>
      </form>
      <ResourceState
        isLoading={!slug || isLoading}
        error={error}
        isEmpty={!isLoading && !error && knowledgeBases.length === 0}
        emptyTitle={t('knowledge')}
        emptyDescription={t('knowledge-empty-description')}
        onRetry={() => void mutate()}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {knowledgeBases.map((knowledgeBase: any) => (
            <article
              data-testid="knowledge-card"
              key={knowledgeBase.id}
              className="rounded-xl border border-[#DCE3F0] bg-white p-5 shadow-sm"
            >
              <h2 className="font-semibold text-[#102A56]">
                {knowledgeBase.name}
              </h2>
              <p className="mt-1 text-sm text-[#506078]">
                {knowledgeBase.description}
              </p>
              <p className="mt-3 text-xs text-[#506078]">
                {t('knowledge-store')}:{' '}
                {knowledgeBase.collectionId || t('not-configured')}
              </p>
            </article>
          ))}
        </div>
      </ResourceState>
    </div>
  );
}
