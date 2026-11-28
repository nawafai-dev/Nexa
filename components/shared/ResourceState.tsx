import { useTranslation } from 'next-i18next';
import type { ReactNode } from 'react';

interface ResourceStateProps {
  isLoading?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  onRetry?: () => void;
  children: ReactNode;
}

const ResourceState = ({
  isLoading = false,
  error,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  onRetry,
  children,
}: ResourceStateProps) => {
  const { t } = useTranslation('common');

  if (isLoading) {
    return (
      <section
        aria-busy="true"
        data-testid="resource-loading-state"
        className="rounded-xl border border-[#DCE3F0] bg-white p-8 text-center shadow-sm"
      >
        <span className="mx-auto mb-3 block h-8 w-8 animate-spin rounded-full border-2 border-[#E9ECFF] border-t-[#3146F5]" />
        <p className="text-sm font-medium text-[#102A56]">
          {t('loading-resource')}
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        data-testid="resource-error-state"
        className="rounded-xl border border-[#F4D7DC] bg-[#FFF7F8] p-6 text-center shadow-sm"
      >
        <p className="font-semibold text-[#102A56]">
          {t('resource-load-error')}
        </p>
        <p className="mt-1 text-sm text-[#506078]">
          {t('resource-load-error-description')}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-lg border border-[#DCE3F0] bg-white px-4 py-2 text-sm font-semibold text-[#102A56] transition hover:border-[#3146F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3146F5]"
          >
            {t('try-again')}
          </button>
        )}
      </section>
    );
  }

  if (isEmpty) {
    return (
      <section
        data-testid="resource-empty-state"
        className="rounded-xl border border-dashed border-[#B8C5DD] bg-[#F5F7FC] p-8 text-center"
      >
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8FBFE] text-sm font-bold text-[#102A56]">
          N
        </div>
        <h2 className="font-semibold text-[#102A56]">{emptyTitle}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#506078]">
          {emptyDescription}
        </p>
      </section>
    );
  }

  return <>{children}</>;
};

export default ResourceState;
