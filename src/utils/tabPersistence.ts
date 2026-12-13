import { ActiveTab } from '../types';

export const ACTIVE_TAB_STORAGE_KEY = 'ytl_active_tab_v1';
const WINDOW_NAME_PREFIX = '__YTL_NAV_STATE__:';

export const VALID_PAGE_TABS: readonly ActiveTab[] = [
  'dashboard',
  'bookings',
  'customSi',
  'drayage',
  'quotations',
  'invoices',
  'customerPayments',
  'customers',
  'kyc',
  'salary',
  'masters',
  'admin',
];

const SUB_STATE_KEYS = [
  'ytl_owner_subtab_v1',
  'ytl_owner_pl_filter_v1',
  'ytl_admin_subtab_v1',
  'ytl_masters_cat_v1',
  'ytl_cust_pay_filter_v1',
];

function normalizeCandidateTab(raw: string | null | undefined): ActiveTab | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#\/?/, '').replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  const matched = VALID_PAGE_TABS.find(
    (tab) => tab.toLowerCase() === cleaned.toLowerCase()
  );
  return matched || null;
}

function readWindowNameMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const rawName = window.name || '';
    if (!rawName.startsWith(WINDOW_NAME_PREFIX)) return {};
    const parsed = JSON.parse(rawName.slice(WINDOW_NAME_PREFIX.length));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // Ignore non-JSON window.name
  }
  return {};
}

function writeWindowNameValue(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const rawName = window.name || '';
    if (rawName && !rawName.startsWith(WINDOW_NAME_PREFIX)) {
      // Do not clobber third-party window.name if one already exists
      return;
    }
    const map = readWindowNameMap();
    if (value === null) {
      delete map[key];
    } else {
      map[key] = value;
    }
    const keys = Object.keys(map);
    window.name = keys.length > 0 ? `${WINDOW_NAME_PREFIX}${JSON.stringify(map)}` : '';
  } catch {
    // Ignore window.name write failures
  }
}

export function readTabFromUrl(): ActiveTab | null {
  if (typeof window === 'undefined') return null;

  // 1. Check URL hash (#bookings or #/bookings)
  const fromHash = normalizeCandidateTab(window.location.hash);
  if (fromHash) return fromHash;

  // 2. Check query parameter (?tab=bookings or ?module=bookings)
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery =
      normalizeCandidateTab(params.get('tab')) ||
      normalizeCandidateTab(params.get('module'));
    if (fromQuery) return fromQuery;
  } catch {
    // Ignore malformed query strings
  }

  // 3. Check pathname last segment (/bookings)
  try {
    const segments = window.location.pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      const fromPath = normalizeCandidateTab(segments[segments.length - 1]);
      if (fromPath) return fromPath;
    }
  } catch {
    // Ignore pathname parse errors
  }

  return null;
}

export function readPersistedActiveTab(): ActiveTab {
  if (typeof window === 'undefined') return 'dashboard';

  const fromUrl = readTabFromUrl();
  if (fromUrl) return fromUrl;

  try {
    const fromSession = normalizeCandidateTab(
      window.sessionStorage.getItem(ACTIVE_TAB_STORAGE_KEY)
    );
    if (fromSession) return fromSession;
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    const fromLocal = normalizeCandidateTab(
      window.localStorage.getItem(ACTIVE_TAB_STORAGE_KEY)
    );
    if (fromLocal) return fromLocal;
  } catch {
    // Ignore localStorage errors
  }

  const windowMap = readWindowNameMap();
  const fromWindowName = normalizeCandidateTab(windowMap[ACTIVE_TAB_STORAGE_KEY]);
  if (fromWindowName) return fromWindowName;

  return 'dashboard';
}

export function writePersistedActiveTab(
  tab: ActiveTab,
  options: { historyMode?: 'push' | 'replace' | 'none' } = {}
): void {
  const safeTab: ActiveTab = VALID_PAGE_TABS.includes(tab) ? tab : 'dashboard';
  const historyMode = options.historyMode ?? 'push';

  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, safeTab);
  } catch {
    // Ignore storage quota/partition errors
  }

  try {
    window.sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, safeTab);
  } catch {
    // Ignore storage quota/partition errors
  }

  writeWindowNameValue(ACTIVE_TAB_STORAGE_KEY, safeTab);

  if (historyMode === 'none') return;

  try {
    const url = new URL(window.location.href);
    const currentQueryTab = url.searchParams.get('tab');
    const targetHash = `#${safeTab}`;
    if (currentQueryTab === safeTab && url.hash === targetHash) {
      return;
    }
    url.searchParams.set('tab', safeTab);
    url.hash = targetHash;
    const nextRelativeUrl = `${url.pathname}${url.search}${url.hash}`;
    if (historyMode === 'push') {
      window.history.pushState({ activeTab: safeTab }, '', nextRelativeUrl);
    } else {
      window.history.replaceState({ activeTab: safeTab }, '', nextRelativeUrl);
    }
  } catch {
    // Fallback to simple hash update
    const targetHash = `#${safeTab}`;
    if (window.location.hash !== targetHash) {
      if (historyMode === 'push') {
        window.history.pushState({ activeTab: safeTab }, '', targetHash);
      } else {
        window.history.replaceState({ activeTab: safeTab }, '', targetHash);
      }
    }
  }
}

export function clearPersistedNavigation(): void {
  if (typeof window === 'undefined') return;

  const keysToRemove = [ACTIVE_TAB_STORAGE_KEY, ...SUB_STATE_KEYS];
  keysToRemove.forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
    writeWindowNameValue(key, null);
  });

  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('tab');
    url.searchParams.delete('module');
    url.hash = '';
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  } catch {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
}

export function readPersistedSubState<T extends string>(
  key: string,
  validValues: readonly T[],
  fallback: T
): T {
  if (typeof window === 'undefined') return fallback;

  const tryMatch = (val: string | null | undefined): T | null => {
    if (!val) return null;
    return (validValues as readonly string[]).includes(val) ? (val as T) : null;
  };

  try {
    const fromSession = tryMatch(window.sessionStorage.getItem(key));
    if (fromSession) return fromSession;
  } catch {
    // Ignore
  }

  try {
    const fromLocal = tryMatch(window.localStorage.getItem(key));
    if (fromLocal) return fromLocal;
  } catch {
    // Ignore
  }

  const windowMap = readWindowNameMap();
  const fromWindow = tryMatch(windowMap[key]);
  if (fromWindow) return fromWindow;

  return fallback;
}

export function writePersistedSubState(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore
  }
  writeWindowNameValue(key, value);
}
