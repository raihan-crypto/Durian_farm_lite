const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const numberFormatter = new Intl.NumberFormat('id-ID');
const weightFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatNumberId(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) {
    return '0';
  }
  return numberFormatter.format(value);
}

export function formatDecimalId(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) {
    return '0';
  }
  return weightFormatter.format(value);
}

/**
 * Normalizes a garden number to 3 digits for display (e.g., "27" -> "027", "100" -> "100").
 */
export function formatGardenNumber(code: string | number | null | undefined): string {
  if (code == null) {
    return '—';
  }
  const trimmed = String(code).trim();
  if (!trimmed) {
    return '—';
  }
  if (/^\d+$/.test(trimmed)) {
    const numeric = Number.parseInt(trimmed, 10);
    if (Number.isFinite(numeric) && numeric > 0) {
      return String(numeric).padStart(3, '0');
    }
  }
  return trimmed;
}

/**
 * Resolves canonical garden area in m² (converting legacy hectares via 1 ha = 10.000 m² if needed).
 */
export function resolveAreaM2(
  areaM2: number | null | undefined,
  fallbackHectares?: number | null | undefined,
): number | null {
  if (areaM2 != null && !Number.isNaN(Number(areaM2))) {
    return Math.round(Number(areaM2) * 100) / 100;
  }
  if (fallbackHectares != null && !Number.isNaN(Number(fallbackHectares))) {
    return Math.round(Number(fallbackHectares) * 10000 * 100) / 100;
  }
  return null;
}

export function formatAreaM2(
  areaM2: number | null | undefined,
  fallbackHectares?: number | null | undefined,
  emptyLabel = 'Belum tercatat',
): string {
  const resolved = resolveAreaM2(areaM2, fallbackHectares);
  if (resolved == null) {
    return emptyLabel;
  }
  return `${formatDecimalId(resolved)} m²`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD or ISO timestamp) to `dd MMM yyyy`
 * per DESIGN_SPEC.md §6.
 */
export function formatDateId(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return 'Belum tercatat';
  }
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return isoDate;
  }
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = match[3];
  const monthLabel = MONTH_NAMES_ID[monthIndex];
  if (!monthLabel) {
    return isoDate;
  }
  return `${day} ${monthLabel} ${year}`;
}

/**
 * Active product roles supported in this release (PRD_SISTEM_DURIAN_FARM §3 & BUSINESS_RULES_PRODUCT_DRAFT §1).
 */
export const PRODUCT_ROLE_OPTIONS = [
  { value: 'petani', label: 'Petani' },
  { value: 'super_admin', label: 'Super Admin' },
] as const;

const ROLE_LABELS_ID: Record<string, string> = {
  super_admin: 'Super Admin',
  petani: 'Petani',
  owner: 'Petani',
};

export function isActiveProductRole(role: string): boolean {
  return role === 'super_admin' || role === 'petani';
}

export function formatRoleLabel(role: string): string {
  return ROLE_LABELS_ID[role] ?? role;
}

export function describeRoleScope(roles: string[]): string {
  if (roles.includes('super_admin')) {
    return 'Cakupan administrasi dan pengawasan lintas organisasi sesuai kebijakan sistem.';
  }
  if (roles.includes('petani') || roles.includes('owner')) {
    return 'Cakupan kebun milik Anda atau yang terhubung ke akun beserta pohon, aktivitas, dan panen.';
  }
  return 'Cakupan data mengikuti izin akun Anda di server.';
}
