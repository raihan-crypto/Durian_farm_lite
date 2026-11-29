import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DARK_MODE_TOKENS,
  getContrastRatio,
  loadStoredThemeMode,
  resolveTheme,
  saveThemeMode,
  THEME_STORAGE_KEY,
  type ThemeStorage,
} from '../src/theme/theme';
import {
  describeRoleScope,
  formatAreaM2,
  formatDateId,
  formatDecimalId,
  formatGardenNumber,
  formatNumberId,
  formatRoleLabel,
  isActiveProductRole,
  PRODUCT_ROLE_OPTIONS,
  resolveAreaM2,
} from '../src/utils/format';
import { resolveTreeStatusMeta, TREE_STATUS_META } from '../src/utils/treeStatus';

function createMemoryThemeStorage(): ThemeStorage {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
  };
}

test('theme defaults to system and resolves light/dark consistently per DESIGN_SPEC §7.2', () => {
  const storage = createMemoryThemeStorage();

  assert.equal(loadStoredThemeMode(storage), 'system');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');

  saveThemeMode('dark', storage);
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'dark');
  assert.equal(loadStoredThemeMode(storage), 'dark');

  storage.setItem(THEME_STORAGE_KEY, 'invalid-value');
  assert.equal(loadStoredThemeMode(storage), 'system');
});

test('format helpers output local Indonesian numbers, dates (dd MMM yyyy), and role labels', () => {
  assert.equal(formatNumberId(1250), '1.250');
  assert.equal(formatNumberId(null), '0');
  assert.equal(formatDecimalId(12.5), '12,5');
  assert.equal(formatDateId('2026-11-25'), '25 Nov 2026');
  assert.equal(formatDateId('2026-05-03T10:15:00Z'), '03 Mei 2026');
  assert.equal(formatDateId(null), 'Belum tercatat');

  assert.deepEqual(
    PRODUCT_ROLE_OPTIONS.map((r) => r.value),
    ['petani', 'super_admin'],
  );
  assert.equal(isActiveProductRole('super_admin'), true);
  assert.equal(isActiveProductRole('petani'), true);
  assert.equal(isActiveProductRole('tenaga_kerja'), false);
  assert.equal(isActiveProductRole('pemerintah_desa'), false);
  assert.equal(isActiveProductRole('admin'), false);

  assert.equal(formatRoleLabel('super_admin'), 'Super Admin');
  assert.equal(formatRoleLabel('petani'), 'Petani');
  assert.match(describeRoleScope(['super_admin']), /lintas organisasi/i);
  assert.match(describeRoleScope(['petani']), /kebun milik Anda/i);
});

test('DARK_MODE_TOKENS match TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC §6 and meet WCAG AA contrast', () => {
  assert.deepEqual(DARK_MODE_TOKENS, {
    background: '#1B211D',
    surface: '#252D27',
    surfaceRaised: '#303A33',
    primary: '#A5C7A9',
    primaryHover: '#BDD6BF',
    onPrimary: '#233027',
    primarySubtle: '#2B3A30',
    textPrimary: '#F0F2EC',
    textSecondary: '#BEC7BF',
    outline: '#8B988D',
    divider: '#3B453E',
    success: '#A3CCA8',
    warning: '#E2C885',
    error: '#E7A69C',
    info: '#A9C8DB',
  });

  // Body & secondary text >= 4.5:1 across dark surfaces (NFR-TG-01)
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textPrimary, DARK_MODE_TOKENS.background) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textPrimary, DARK_MODE_TOKENS.surface) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textPrimary, DARK_MODE_TOKENS.surfaceRaised) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textSecondary, DARK_MODE_TOKENS.background) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textSecondary, DARK_MODE_TOKENS.surface) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.textSecondary, DARK_MODE_TOKENS.surfaceRaised) >= 4.5);

  // Primary button label contrast >= 4.5:1
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.onPrimary, DARK_MODE_TOKENS.primary) >= 4.5);
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.onPrimary, DARK_MODE_TOKENS.primaryHover) >= 4.5);

  // Interactive outline boundary >= 3:1 against dark surface
  assert.ok(getContrastRatio(DARK_MODE_TOKENS.outline, DARK_MODE_TOKENS.surface) >= 3.0);
});

test('TREE_STATUS_META maps all 7 domain statuses with distinct labels, semantic tokens, and non-color icons', () => {
  assert.equal(TREE_STATUS_META.active.label, 'Aktif');
  assert.equal(TREE_STATUS_META.inactive.label, 'Nonaktif');
  assert.equal(TREE_STATUS_META.unproductive.label, 'Tidak produktif');
  assert.equal(TREE_STATUS_META.sick.label, 'Sakit');
  assert.equal(TREE_STATUS_META.monitoring.label, 'Dipantau');
  assert.equal(TREE_STATUS_META.dead.label, 'Mati');
  assert.equal(TREE_STATUS_META.removed.label, 'Dikeluarkan');

  const icons = new Set(Object.values(TREE_STATUS_META).map((m) => m.iconName));
  assert.equal(icons.size, 7);

  assert.equal(resolveTreeStatusMeta('monitoring').label, 'Dipantau');
  assert.equal(resolveTreeStatusMeta('removed').tokenRole, 'neutral-divider');
});

test('formatGardenNumber normalizes manual and auto garden numbers to 3 digits', () => {
  assert.equal(formatGardenNumber('27'), '027');
  assert.equal(formatGardenNumber(7), '007');
  assert.equal(formatGardenNumber('100'), '100');
  assert.equal(formatGardenNumber('027'), '027');
  assert.equal(formatGardenNumber(''), '—');
  assert.equal(formatGardenNumber(null), '—');
});

test('resolveAreaM2 and formatAreaM2 display canonical m² and convert legacy hectares (1 ha = 10.000 m²)', () => {
  assert.equal(resolveAreaM2(2500, 0.25), 2500);
  assert.equal(resolveAreaM2(null, 1.5), 15000);
  assert.equal(resolveAreaM2(null, null), null);
  assert.equal(formatAreaM2(2500), '2.500 m²');
  assert.equal(formatAreaM2(null, 1.25), '12.500 m²');
  assert.equal(formatAreaM2(null, null, 'Luas belum diisi'), 'Luas belum diisi');
});
