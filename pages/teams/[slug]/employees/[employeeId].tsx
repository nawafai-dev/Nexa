import { useRouter } from 'next/router';
import type { GetServerSideProps } from 'next';
import useSWR from 'swr';
import { useState, useEffect } from 'react';
import { useTranslation } from 'next-i18next';
import { Loading } from '@/components/shared';
const fetcher = (url: string) => fetch(url).then((r) => r.json());

export const getServerSideProps: GetServerSideProps = async () => ({
  props: {},
});

export default function EmployeePage() {
  const router = useRouter();
  const { t } = useTranslation('common');
  const slug = String(router.query.slug || '');
  const id = String(router.query.employeeId || '');
  const { data, mutate, isLoading } = useSWR(
    slug && id ? `/api/teams/${slug}/employees/${id}` : null,
    fetcher
  );
  const employee = data?.data;
  const [form, setForm] = useState<any>(null);
  useEffect(() => {
    if (employee)
      setForm({
        name: employee.name,
        role: employee.role,
        goal: employee.goal,
        systemInstructions: employee.systemInstructions || '',
        model: employee.model || '',
        tools: employee.tools || [],
        permissions: employee.permissions?.map((p: any) => p.permission) || [],
      });
  }, [employee]);
  if (isLoading || !form) return <Loading />;
  async function save() {
    const r = await fetch(`/api/teams/${slug}/employees/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const body = await r.json();
    if (!r.ok) return alert(body.error?.message || 'Failed');
    await mutate();
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{form.name}</h1>
        <p className="text-gray-500">{t('digital-employee-configuration')}</p>
      </div>
      <div className="rounded-lg border bg-white p-6 space-y-4">
        <input
          className="w-full rounded border p-2"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <input
          className="w-full rounded border p-2"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
        />
        <textarea
          className="w-full rounded border p-2"
          value={form.goal}
          onChange={(e) => setForm({ ...form, goal: e.target.value })}
        />
        <textarea
          className="w-full rounded border p-2 min-h-32"
          value={form.systemInstructions}
          onChange={(e) =>
            setForm({ ...form, systemInstructions: e.target.value })
          }
        />
        <div>
          <h3 className="font-medium">{t('tools')}</h3>
          <div className="mt-2 flex flex-wrap gap-3">
            {['knowledge_search', 'web_search'].map((tool) => (
              <label key={tool} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.tools.some((t: any) => t.toolName === tool)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tools: e.target.checked
                        ? [...form.tools, { toolName: tool, enabled: true }]
                        : form.tools.filter((t: any) => t.toolName !== tool),
                    })
                  }
                />
                {tool}
              </label>
            ))}
          </div>
        </div>
        <div>
          <h3 className="font-medium">{t('permissions')}</h3>
          <div className="mt-2 flex flex-wrap gap-3">
            {[
              { value: 'knowledge_search', label: 'KNOWLEDGE.READ' },
              { value: 'web_search', label: 'WEB.SEARCH' },
            ].map(({ value, label }) => (
              <label key={value} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.permissions.includes(value)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      permissions: e.target.checked
                        ? [...form.permissions, value]
                        : form.permissions.filter((p: string) => p !== value),
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <button
          onClick={save}
          className="rounded bg-blue-600 px-4 py-2 text-white"
        >
          {t('save-changes')}
        </button>
      </div>
    </div>
  );
}
