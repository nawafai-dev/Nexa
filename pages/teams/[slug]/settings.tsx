import { Error, Loading } from '@/components/shared';
import { AccessControl } from '@/components/shared/AccessControl';
import { RemoveTeam, TeamSettings, TeamTab } from '@/components/team';
import env from '@/lib/env';
import useTeam from 'hooks/useTeam';
import type { GetServerSidePropsContext } from 'next';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import type { TeamFeature } from 'types';
import Link from 'next/link';

const Settings = ({ teamFeatures }: { teamFeatures: TeamFeature }) => {
  const { t } = useTranslation('common');
  const { isLoading, isError, team } = useTeam();

  if (isLoading) {
    return <Loading />;
  }

  if (isError) {
    return <Error message={isError.message} />;
  }

  if (!team) {
    return <Error message={t('team-not-found')} />;
  }

  return (
    <>
      <TeamTab activeTab="settings" team={team} teamFeatures={teamFeatures} />
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href={`/teams/${team.slug}/employees`}
            className="rounded-lg border bg-white p-5 shadow-sm hover:border-blue-400"
          >
            <h2 className="font-semibold">{t('digital-employees')}</h2>
            <p className="mt-1 text-sm text-gray-500">
              {t('digital-employees-description')}
            </p>
          </Link>
          <Link
            href={`/teams/${team.slug}/tasks`}
            className="rounded-lg border bg-white p-5 shadow-sm hover:border-blue-400"
          >
            <h2 className="font-semibold">{t('tasks')}</h2>
            <p className="mt-1 text-sm text-gray-500">
              {t('tasks-settings-description')}
            </p>
          </Link>
          <Link
            href={`/teams/${team.slug}/knowledge`}
            className="rounded-lg border bg-white p-5 shadow-sm hover:border-blue-400"
          >
            <h2 className="font-semibold">{t('knowledge')}</h2>
            <p className="mt-1 text-sm text-gray-500">
              {t('knowledge-settings-description')}
            </p>
          </Link>
        </div>
        <TeamSettings team={team} />
        <AccessControl resource="team" actions={['delete']}>
          <RemoveTeam team={team} allowDelete={teamFeatures.deleteTeam} />
        </AccessControl>
      </div>
    </>
  );
};

export async function getServerSideProps({
  locale,
}: GetServerSidePropsContext) {
  return {
    props: {
      ...(locale ? await serverSideTranslations(locale, ['common']) : {}),
      teamFeatures: env.teamFeatures,
    },
  };
}

export default Settings;
