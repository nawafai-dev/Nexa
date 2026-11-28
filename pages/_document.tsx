import Document, { Html, Head, Main, NextScript } from 'next/document';

/**
 * Custom Document to set the initial "dir" attribute based on locale.
 * It mirrors the RTL logic used in _app.tsx (locale === 'ar').
 * The locale is obtained from Next.js hydration data (__NEXT_DATA__).
 */
export default class NexaDocument extends Document {
  render() {
    const locale = (this.props as any).__NEXT_DATA__?.locale || 'en';
    const isRtl = locale === 'ar';
    return (
      <Html dir={isRtl ? 'rtl' : 'ltr'}>
        <Head />
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
