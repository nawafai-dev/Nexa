import { signIn } from 'next-auth/react';
import type { GetServerSideProps } from 'next';
import { useRouter } from 'next/router';
import { ReactElement, useEffect } from 'react';

// This route reads the one-time IdP callback code from the query string.
// Server-side rendering keeps it out of Next's static prerender step, where
// the client router is intentionally unavailable.
export const getServerSideProps: GetServerSideProps = async () => ({
  props: {},
});

export default function SAMLIdPLogin() {
  const router = useRouter();

  const { isReady, query } = router;

  useEffect(() => {
    if (!isReady) {
      return;
    }

    signIn('boxyhq-idp', {
      callbackUrl: '/dashboard',
      code: query?.code,
    });
  }, [isReady, query]);

  return null;
}

SAMLIdPLogin.getLayout = function getLayout(page: ReactElement) {
  return <>{page}</>;
};
