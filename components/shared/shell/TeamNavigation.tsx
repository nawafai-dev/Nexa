import {
  BookOpenIcon,
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  HomeIcon,
  ListBulletIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from 'next-i18next';
import NavigationItems from './NavigationItems';
import type { MenuItem, NavigationProps } from './NavigationItems';

interface NavigationItemsProps extends NavigationProps {
  slug: string;
}

const TeamNavigation = ({ slug, activePathname }: NavigationItemsProps) => {
  const { t } = useTranslation('common');
  const items: Array<[string, string, MenuItem['icon']]> = [
    ['overview', `/teams/${slug}/overview`, HomeIcon],
    ['employees', `/teams/${slug}/employees`, UserGroupIcon],
    ['tasks', `/teams/${slug}/tasks`, ClipboardDocumentListIcon],
    ['knowledge', `/teams/${slug}/knowledge`, BookOpenIcon],
    ['approvals', `/teams/${slug}/approvals`, CheckCircleIcon],
    ['activity', `/teams/${slug}/activity`, ListBulletIcon],
    ['settings', `/teams/${slug}/settings`, Cog6ToothIcon],
  ];

  const menus: MenuItem[] = items.map(([key, href, icon]) => ({
    name: t(key),
    href,
    icon,
    active:
      activePathname === href ||
      (key === 'settings' && activePathname?.startsWith(href)),
  }));

  return <NavigationItems menus={menus} />;
};

export default TeamNavigation;
