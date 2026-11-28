export function getDisabledBetaRedirect(
  pathname: string,
  requestUrl: string,
  deferredRoutes: ReadonlyMap<string, boolean>
) {
  const match = pathname.match(/^\/(ar\/)?teams\/([^/]+)\/([^/]+)/);
  if (!match) return null;

  const [, arabicPrefix, teamSlug, page] = match;
  if (!deferredRoutes.has(page) || deferredRoutes.get(page)) return null;

  return new URL(
    `/${arabicPrefix || ''}teams/${teamSlug}/overview`,
    requestUrl
  );
}
