export function isLocalRequest(resource, baseUrl) {
  try {
    const targetText = typeof resource === 'string' || resource instanceof URL ? String(resource) : String(resource?.url || '');
    const target = new URL(targetText, baseUrl);
    if (target.protocol === 'data:' || target.protocol === 'blob:') return true;
    return target.origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

export function installSameOriginFetch(target = window, baseUrl = target.location.href) {
  const originalFetch = target.fetch.bind(target);
  target.fetch = (resource, options) => {
    if (!isLocalRequest(resource, baseUrl)) return Promise.reject(new TypeError('Cross-origin network requests are disabled in the Maroo studio.'));
    return originalFetch(resource, options);
  };
  return () => { target.fetch = originalFetch; };
}
