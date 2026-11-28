import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { useEffect, useState, type FormEvent } from 'react';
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

const runnableStates = new Set(['PENDING', 'FAILED', 'NEEDS_ATTENTION']);
const cancellableStates = new Set([
  'PENDING',
  'STARTING',
  'RUNNING',
  'WAITING_APPROVAL',
  'NEEDS_ATTENTION',
]);

function normalizeCapability(value: string) {
  return value.trim().toLowerCase().replace(/\./g, '_');
}

function employeeCanDelegateToManus(employee: any) {
  const toolEnabled = (employee?.tools || []).some(
    (tool: any) =>
      tool.enabled !== false &&
      normalizeCapability(String(tool.toolName)) === 'manus_delegate'
  );
  const permissionGranted = (employee?.permissions || []).some((entry: any) => {
    const value = normalizeCapability(String(entry.permission || entry));
    return (
      value === '*' ||
      value === 'manus_delegate' ||
      value === 'tool:manus_delegate'
    );
  });
  return toolEnabled && permissionGranted;
}

export const getServerSideProps: GetServerSideProps = async ({ locale }) => ({
  props: {
    ...(await serverSideTranslations(locale ?? 'en', ['common'])),
  },
});

export default function TasksPage() {
  const router = useRouter();
  const { t } = useTranslation('common');
  const slug = String(router.query.slug || '');
  const {
    data: tasksData,
    mutate: mutateTasks,
    isLoading: tasksLoading,
    error: tasksError,
  } = useSWR(slug ? `/api/teams/${slug}/tasks` : null, fetcher);
  const {
    data: employeesData,
    isLoading: employeesLoading,
    error: employeesError,
  } = useSWR(slug ? `/api/teams/${slug}/employees` : null, fetcher);
  const [form, setForm] = useState({
    employeeId: '',
    title: '',
    input: '',
    executionProvider: 'HERMES' as 'HERMES' | 'MANUS',
  });
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const tasks = tasksData?.data || [];
  const employees = employeesData?.data || [];
  const selectedEmployee = employees.find(
    (employee: any) => employee.id === form.employeeId
  );
  const canDelegateToManus = employeeCanDelegateToManus(selectedEmployee);
  const activeTasks = tasks.filter((task: any) => task.status === 'RUNNING');
  const isLoading = !slug || tasksLoading || employeesLoading;
  const error = tasksError || employeesError;

  useEffect(() => {
    if (!slug || !activeTasks.length) return;
    const refreshActiveTasks = async () => {
      await Promise.all(
        activeTasks.map((task: any) =>
          fetch(`/api/teams/${slug}/tasks/${task.id}`).catch(() => undefined)
        )
      );
      await mutateTasks();
    };
    void refreshActiveTasks();
    const timer = setInterval(() => void refreshActiveTasks(), 3_000);
    return () => clearInterval(timer);
  }, [activeTasks, mutateTasks, slug]);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      const response = await fetch(`/api/teams/${slug}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!response.ok) throw new Error('Unable to create task');
      setForm({
        employeeId: '',
        title: '',
        input: '',
        executionProvider: 'HERMES',
      });
      await mutateTasks();
    } catch {
      toast.error(t('resource-load-error'));
    }
  }

  async function run(id: string) {
    setBusyTaskId(id);
    try {
      const response = await fetch(`/api/teams/${slug}/tasks/${id}/run`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Unable to run task');
      await mutateTasks();
    } catch {
      toast.error(t('resource-load-error'));
    } finally {
      setBusyTaskId(null);
    }
  }

  async function cancel(id: string) {
    setBusyTaskId(id);
    try {
      const response = await fetch(`/api/teams/${slug}/tasks/${id}/cancel`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Unable to cancel task');
      await mutateTasks();
    } catch {
      toast.error(t('resource-load-error'));
    } finally {
      setBusyTaskId(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A56]">
          {t('tasks')}
        </h1>
        <p className="mt-1 text-sm text-[#506078]">{t('tasks-description')}</p>
      </header>
      <form
        data-testid="task-create-form"
        onSubmit={create}
        className="space-y-4 rounded-xl border border-[#DCE3F0] bg-white p-6 shadow-sm"
      >
        <select
          data-testid="task-employee-select"
          className="w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          value={form.employeeId}
          onChange={(event) => {
            const employeeId = event.target.value;
            const employee = employees.find(
              (item: any) => item.id === employeeId
            );
            setForm({
              ...form,
              employeeId,
              executionProvider: employeeCanDelegateToManus(employee)
                ? form.executionProvider
                : 'HERMES',
            });
          }}
          required
          disabled={employees.length === 0}
        >
          <option value="">{t('select-employee')}</option>
          {employees.map((employee: any) => (
            <option key={employee.id} value={employee.id}>
              {employee.name}
            </option>
          ))}
        </select>
        <label className="block text-sm font-medium text-[#102A56]">
          {t('manus-execution-provider-label')}
          <select
            data-testid="task-execution-provider-select"
            className="mt-2 w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
            value={form.executionProvider}
            onChange={(event) =>
              setForm({
                ...form,
                executionProvider: event.target.value as 'HERMES' | 'MANUS',
              })
            }
          >
            <option value="HERMES">
              {t('manus-execution-provider-hermes')}
            </option>
            {canDelegateToManus && (
              <option value="MANUS">
                {t('manus-execution-provider-manus')}
              </option>
            )}
          </select>
          {canDelegateToManus ? (
            <span className="mt-1 block text-xs font-normal text-[#506078]">
              {t('manus-execution-provider-help')}
            </span>
          ) : (
            <span className="mt-1 block text-xs font-normal text-[#506078]">
              {t('manus-execution-provider-disabled-help')}
            </span>
          )}
        </label>
        <input
          data-testid="task-title-input"
          className="w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          placeholder={t('task-title')}
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          required
        />
        <textarea
          data-testid="task-input-textarea"
          className="min-h-28 w-full rounded-lg border border-[#DCE3F0] p-2.5 text-[#102A56] focus:border-[#3146F5] focus:outline-none focus:ring-2 focus:ring-[#E9ECFF]"
          placeholder={t('task-instructions')}
          value={form.input}
          onChange={(event) => setForm({ ...form, input: event.target.value })}
          required
        />
        <button
          data-testid="task-create-submit"
          disabled={employees.length === 0}
          className="rounded-lg bg-[#3146F5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2436D8] disabled:opacity-50"
        >
          {t('create-task')}
        </button>
      </form>
      <ResourceState
        isLoading={isLoading}
        error={error}
        isEmpty={!isLoading && !error && tasks.length === 0}
        emptyTitle={t('no-tasks')}
        emptyDescription={t('tasks-empty-description')}
        onRetry={() => void mutateTasks()}
      >
        <div className="space-y-3">
          {tasks.map((task: any) => {
            const execution = task.executions?.[0];
            const usage = task.usageRecords?.[0];
            return (
              <article
                data-testid="task-card"
                key={task.id}
                className="rounded-xl border border-[#DCE3F0] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-semibold text-[#102A56]">
                      {task.title}
                    </h2>
                    <p className="text-sm text-[#506078]">
                      {task.employee?.name}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#193B72]">
                      {task.executionProvider === 'MANUS'
                        ? t('manus-provider-name')
                        : t('hermes-provider-name')}
                    </p>
                  </div>
                  <span
                    data-testid="task-status"
                    className="rounded-full bg-[#E9ECFF] px-2.5 py-1 text-xs font-semibold text-[#193B72]"
                  >
                    {task.status}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#102A56]">
                  {task.result || task.input}
                </p>
                {execution && (
                  <div
                    data-testid="task-execution-summary"
                    className="mt-4 grid gap-2 rounded-lg bg-[#F5F7FC] p-3 text-xs text-[#506078] sm:grid-cols-3"
                  >
                    <span>
                      {t('execution-status')}: {execution.status}
                    </span>
                    <span>
                      {t('duration')}: {execution.durationMs ?? 0}{' '}
                      {t('milliseconds')}
                    </span>
                    <span>
                      {t('usage')}:{' '}
                      {usage?.inputTokens ?? execution.inputTokens ?? 0}/
                      {usage?.outputTokens ?? execution.outputTokens ?? 0}
                    </span>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {runnableStates.has(task.status) && (
                    <button
                      data-testid="task-run-button"
                      type="button"
                      disabled={busyTaskId === task.id}
                      onClick={() => void run(task.id)}
                      className="rounded-lg bg-[#3146F5] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#2436D8] disabled:opacity-50"
                    >
                      {t('run-employee')}
                    </button>
                  )}
                  {cancellableStates.has(task.status) && (
                    <button
                      data-testid="task-cancel-button"
                      type="button"
                      disabled={busyTaskId === task.id}
                      onClick={() => void cancel(task.id)}
                      className="rounded-lg border border-[#DCE3F0] px-3 py-2 text-sm font-semibold text-[#102A56] transition hover:border-[#3146F5] disabled:opacity-50"
                    >
                      {t('cancel')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </ResourceState>
    </div>
  );
}
