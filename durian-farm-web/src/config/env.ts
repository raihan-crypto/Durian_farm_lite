const rawApiBaseUrl =
  typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_API_BASE_URL : undefined;
const rawAppName =
  typeof import.meta.env !== 'undefined' ? import.meta.env.VITE_APP_NAME : undefined;

export const env = {
  apiBaseUrl: (
    rawApiBaseUrl ||
    (import.meta.env.PROD ? 'https://api.durian.giotee.com' : 'http://127.0.0.1:8000')
  ).replace(/\/+$/, ''),
  appName: rawAppName || 'Durian Farm Web',
} as const;
