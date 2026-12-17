type ResourceLinkSources = {
  website_url: string | null;
  documentation_url: string | null;
  repository_url: string | null;
  marketplace_url: string | null;
};

function parseHttpsUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function getVerifiedUpdateHref(
  releaseUrl: string | null,
  resource: ResourceLinkSources,
  isOfficial = true,
) {
  if (!isOfficial) return null;
  const candidate = parseHttpsUrl(releaseUrl);
  if (!candidate) return null;

  const repository = parseHttpsUrl(resource.repository_url);
  if (repository && candidate.origin === repository.origin) {
    const repositoryPath = repository.pathname.replace(/\/+$/, "");
    return candidate.pathname === repositoryPath || candidate.pathname.startsWith(`${repositoryPath}/`)
      ? candidate.href
      : null;
  }

  const officialWebsites = [resource.website_url, resource.documentation_url]
    .map(parseHttpsUrl)
    .filter((url): url is URL => Boolean(url));

  return officialWebsites.some((website) => website.origin === candidate.origin)
    ? candidate.href
    : null;
}
