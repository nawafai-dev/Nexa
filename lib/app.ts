import packageInfo from '../package.json';
import env from './env';

const app = {
  version: packageInfo.version,
  name: 'Nexa',
  logoUrl: '/brand/nexa-mark.png',
  darkLogoUrl: '/brand/nexa-mark.png',
  url: env.appUrl,
  tagline: 'AI digital employees for real work.',
};

export default app;
