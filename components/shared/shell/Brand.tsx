import app from '@/lib/app';
import Image from 'next/image';
import useTheme from 'hooks/useTheme';

const Brand = () => {
  const { theme } = useTheme();
  return (
    <div className="flex pt-6 shrink-0 items-center text-xl font-bold gap-2 dark:text-gray-100">
      <Image
        src={theme !== 'dark' ? app.logoUrl : app.darkLogoUrl}
        alt={app.name}
        width={32}
        height={32}
        priority
      />
      <span className="tracking-tight">{app.name}</span>
    </div>
  );
};

export default Brand;
