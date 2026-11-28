import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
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

export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? 'en', ['common'])),
  },
});

export default function EmployeesPage() {
  const router = useRouter();
  const { t } = useTranslation('common');
  const slug = String(router.query.slug || '');
  const { data, mutate, isLoading, error } = useSWR(
    slug ? `/api/teams/${slug}/employees` : null,
    fetcher
  );
  const [form, setForm] = useState({
    name: '',
    role: 'Sales Assistant',
    goal: '',
    systemInstructions: '',
    allowManusDelegation: false,
  });
  const [saving, setSaving] = useState(false);
  const employees = data?.data || [];

  async function createEmployee(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/teams/${slug}/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          role: form.role,
          goal: form.goal,
          systemInstructions: form.systemInstructions,
          tools: form.allowManusDelegation ? ['manus_delegate'] : [],
          permissions: form.allowManusDelegation ? ['MANUS.DELEGATE'] : [],
        }),
      });
      if (!response.ok) throw new Error('Unable to create employee');
      setForm({
        name: '',
        role: 'Sales Assistant',
        goal: '',
        systemInstructions: '',
        allowManusDelegation: false,
      });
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
          {t('digital-employees')}
        </h1>
        <p className="mt-1 text-sm text-[#506078]">
          {t('digital-employees-description')}
        </p>
      </header>
      <form
        data-testid="employee-create-form"
        onSubmit={createEmployee}
        className="space-y-4 rounded-xl border border-[#DCE3F0] bg-white p-6 shadow-sm"
      >
        <h2 className="font-semibold text-[#102A56]">{t('create-employee')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <input
            data-testid="employee-name-input"
            className="rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
            placeholder={t('name')}
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            required
          />
          <input
            data-testid="employee-role-input"
            className="rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
            placeholder={t('role')}
            value={form.role}
            onChange={(event) => setForm({ ...form, role: event.target.value })}
            required
          />
        </div>
        <textarea
          data-testid="employee-goal-input"
          className="min-h-24 w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          placeholder={t('goal')}
          value={form.goal}
          onChange={(event) => setForm({ ...form, goal: event.target.value })}
          required
        />
        <textarea
          data-testid="employee-instructions-input"
          className="min-h-24 w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          placeholder={t('system-instructions')}
          value={form.systemInstructions}
          onChange={(event) =>
            setForm({ ...form, systemInstructions: event.target.value })
          }
        />
        <label className="flex items-start gap-3 rounded-lg border border-[#DCE3F0] bg-[#F5F7FC] p-3 text-sm text-[#102A56]">
          <input
            type="checkbox"
            checked={form.allowManusDelegation}
            onChange={(event) =>
              setForm({ ...form, allowManusDelegation: event.target.checked })
            }
            className="mt-1 h-4 w-4 accent-[#3146F5]"
          />
          <span>
            <strong>{t('manus-delegation-employee-label')}</strong>
            <br />
            {t('manus-delegation-employee-help')}
          </span>
        </label>
        <button
          data-testid="employee-create-submit"
          disabled={saving}
          className="rounded-lg bg-[#3146F5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2436D8] disabled:opacity-50"
        >
          {saving ? t('creating') : t('create-employee')}
        </button>
      </form>
      <ResourceState
        isLoading={!slug || isLoading}
        error={error}
        isEmpty={!isLoading && !error && employees.length === 0}
        emptyTitle={t('no-digital-employees')}
        emptyDescription={t('employees-empty-description')}
        onRetry={() => void mutate()}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {employees.map((employee: any) => (
            <button
              data-testid="employee-card"
              key={employee.id}
              type="button"
              onClick={() =>
                void router.push(`/teams/${slug}/employees/${employee.id}`)
              }
              className="rounded-xl border border-[#DCE3F0] bg-white p-5 text-left shadow-sm transition hover:border-[#3146F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5]"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold text-[#102A56]">
                  {employee.name}
                </h2>
                <span className="rounded-full bg-[#E9ECFF] px-2 py-1 text-xs font-medium text-[#193B72]">
                  {employee.status}
                </span>
              </div>
              <p className="mt-1 text-sm text-[#506078]">{employee.role}</p>
              <p className="mt-3 text-sm leading-6 text-[#102A56]">
                {employee.goal}
              </p>
            </button>
          ))}
        </div>
      </ResourceState>
    </div>
  );
}
