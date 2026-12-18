export const MAROO_FEATURE_FLAG = 'wcq_maroo_presentation_v1';

export function readMarooFeatureFlag(storage = globalThis.localStorage, search = globalThis.location?.search || '') {
  const query = new URLSearchParams(search);
  if (query.get('maroo') === '1') return true;
  try { return storage?.getItem(MAROO_FEATURE_FLAG) === 'enabled'; } catch { return false; }
}

export function writeMarooFeatureFlag(enabled, storage = globalThis.localStorage) {
  try {
    if (enabled) storage?.setItem(MAROO_FEATURE_FLAG, 'enabled');
    else storage?.removeItem(MAROO_FEATURE_FLAG);
  } catch {}
  return Boolean(enabled);
}
