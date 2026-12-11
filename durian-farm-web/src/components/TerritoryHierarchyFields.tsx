import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type { TerritoryCatalogItem } from '../types/api';

export interface TerritorySelection {
  provinceCode: string;
  provinceName: string;
  regencyCode: string;
  regencyName: string;
  districtCode: string;
  districtName: string;
  villageCode: string;
  villageName: string;
}

interface LevelListState {
  items: TerritoryCatalogItem[];
  page: number;
  lastPage: number;
  loading: boolean;
}

const EMPTY_LEVEL: LevelListState = { items: [], page: 1, lastPage: 1, loading: false };

interface TerritoryHierarchyFieldsProps {
  idPrefix: string;
  open: boolean;
  disabled?: boolean;
  initialNames?: {
    province?: string | null;
    regency?: string | null;
    district?: string | null;
    village?: string | null;
  };
  value: TerritorySelection;
  onChange: (next: TerritorySelection) => void;
  onVillageSelected?: (item: TerritoryCatalogItem | null) => void;
  onResetNotice?: (message: string | null) => void;
}

/**
 * Shared cascading Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa selector
 * backed by `/api/v1/territory/catalog` with parent filtering, server-side search,
 * and pagination ("Muat lebih banyak") so national datasets never load all at once.
 */
export function TerritoryHierarchyFields({
  idPrefix,
  open,
  disabled = false,
  initialNames,
  value,
  onChange,
  onVillageSelected,
  onResetNotice,
}: TerritoryHierarchyFieldsProps) {
  const [provinces, setProvinces] = useState<LevelListState>(EMPTY_LEVEL);
  const [regencies, setRegencies] = useState<LevelListState>(EMPTY_LEVEL);
  const [districts, setDistricts] = useState<LevelListState>(EMPTY_LEVEL);
  const [villages, setVillages] = useState<LevelListState>(EMPTY_LEVEL);
  const [villageSearch, setVillageSearch] = useState('');
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const loadLevel = useCallback(
    async (
      level: 'province' | 'regency' | 'district' | 'village',
      parentCode?: string,
      search?: string,
      page = 1,
      append = false,
    ): Promise<TerritoryCatalogItem[]> => {
      const setter =
        level === 'province'
          ? setProvinces
          : level === 'regency'
            ? setRegencies
            : level === 'district'
              ? setDistricts
              : setVillages;

      setter((prev) => ({ ...prev, loading: true }));
      setCatalogError(null);
      try {
        const res = await apiClient.territoryCatalog({
          level,
          parent_code: parentCode || undefined,
          search: search?.trim() || undefined,
          search_by: 'name',
          page,
          per_page: 100,
        });
        const fetched = res.items ?? [];
        const lastPage = res.pagination?.last_page ?? 1;
        setter((prev) => ({
          items: append ? [...prev.items, ...fetched] : fetched,
          page,
          lastPage,
          loading: false,
        }));
        return fetched;
      } catch {
        setCatalogError('Daftar wilayah belum dapat dimuat. Coba lagi.');
        setter((prev) => ({ ...prev, loading: false }));
        return [];
      }
    },
    [],
  );

  // Load provinces (and prefill matching hierarchy if editing an existing village/garden)
  useEffect(() => {
    if (!open) return;
    setVillageSearch('');
    setRegencies(EMPTY_LEVEL);
    setDistricts(EMPTY_LEVEL);
    setVillages(EMPTY_LEVEL);

    void loadLevel('province').then(async (provItems) => {
      const pTarget = initialNames?.province?.trim().toLowerCase();
      if (!pTarget) return;
      const matchedProv = provItems.find((p) => p.name.toLowerCase() === pTarget);
      if (!matchedProv) return;

      const next: TerritorySelection = {
        provinceCode: matchedProv.code,
        provinceName: matchedProv.name,
        regencyCode: '',
        regencyName: '',
        districtCode: '',
        districtName: '',
        villageCode: '',
        villageName: '',
      };

      const regItems = await loadLevel('regency', matchedProv.code);
      const rTarget = initialNames?.regency?.trim().toLowerCase();
      const matchedReg = rTarget
        ? regItems.find((r) => r.name.toLowerCase() === rTarget)
        : undefined;

      if (matchedReg) {
        next.regencyCode = matchedReg.code;
        next.regencyName = matchedReg.name;
        const distItems = await loadLevel('district', matchedReg.code);
        const dTarget = initialNames?.district?.trim().toLowerCase();
        const matchedDist = dTarget
          ? distItems.find((d) => d.name.toLowerCase() === dTarget)
          : undefined;

        if (matchedDist) {
          next.districtCode = matchedDist.code;
          next.districtName = matchedDist.name;
          const vilItems = await loadLevel('village', matchedDist.code);
          const vTarget = initialNames?.village?.trim().toLowerCase();
          const matchedVil = vTarget
            ? vilItems.find((v) => v.name.toLowerCase() === vTarget)
            : undefined;
          if (matchedVil) {
            next.villageCode = matchedVil.code;
            next.villageName = matchedVil.name;
          }
        }
      }

      onChange(next);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Debounced server-side search for villages inside the selected district
  useEffect(() => {
    if (!open || !value.districtCode) return;
    const timer = setTimeout(() => {
      void loadLevel('village', value.districtCode, villageSearch, 1, false);
    }, 250);
    return () => clearTimeout(timer);
  }, [open, value.districtCode, villageSearch, loadLevel]);

  async function handleProvinceChange(nextCode: string) {
    const selected = provinces.items.find((p) => p.code === nextCode);
    const hadChild = Boolean(value.regencyCode || value.districtCode || value.villageCode);
    setRegencies(EMPTY_LEVEL);
    setDistricts(EMPTY_LEVEL);
    setVillages(EMPTY_LEVEL);
    setVillageSearch('');
    onChange({
      provinceCode: nextCode,
      provinceName: selected?.name ?? '',
      regencyCode: '',
      regencyName: '',
      districtCode: '',
      districtName: '',
      villageCode: '',
      villageName: '',
    });
    onVillageSelected?.(null);
    onResetNotice?.(
      hadChild ? 'Kabupaten/Kota, Kecamatan, dan Desa perlu dipilih ulang.' : null,
    );
    if (nextCode) {
      await loadLevel('regency', nextCode);
    }
  }

  async function handleRegencyChange(nextCode: string) {
    const selected = regencies.items.find((r) => r.code === nextCode);
    const hadChild = Boolean(value.districtCode || value.villageCode);
    setDistricts(EMPTY_LEVEL);
    setVillages(EMPTY_LEVEL);
    setVillageSearch('');
    onChange({
      ...value,
      regencyCode: nextCode,
      regencyName: selected?.name ?? '',
      districtCode: '',
      districtName: '',
      villageCode: '',
      villageName: '',
    });
    onVillageSelected?.(null);
    onResetNotice?.(hadChild ? 'Kecamatan dan Desa perlu dipilih ulang.' : null);
    if (nextCode) {
      await loadLevel('district', nextCode);
    }
  }

  async function handleDistrictChange(nextCode: string) {
    const selected = districts.items.find((d) => d.code === nextCode);
    const hadChild = Boolean(value.villageCode);
    setVillages(EMPTY_LEVEL);
    setVillageSearch('');
    onChange({
      ...value,
      districtCode: nextCode,
      districtName: selected?.name ?? '',
      villageCode: '',
      villageName: '',
    });
    onVillageSelected?.(null);
    onResetNotice?.(hadChild ? 'Desa perlu dipilih ulang.' : null);
    if (nextCode) {
      await loadLevel('village', nextCode);
    }
  }

  function handleVillageChange(nextCode: string) {
    const selected = villages.items.find((v) => v.code === nextCode) ?? null;
    onChange({
      ...value,
      villageCode: nextCode,
      villageName: selected?.name ?? '',
    });
    onVillageSelected?.(selected);
  }

  return (
    <>
      {catalogError && (
        <div className="alert-box alert-box--error" role="alert">
          <span>{catalogError}</span>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={() => void loadLevel('province')}
          >
            Coba lagi
          </button>
        </div>
      )}

      <div className="form-grid-2">
        <div className="field">
          <label htmlFor={`${idPrefix}-province`} className="field-label">
            Provinsi <span aria-hidden="true">*</span>
          </label>
          <select
            id={`${idPrefix}-province`}
            className="field-input"
            value={value.provinceCode}
            disabled={disabled || (provinces.loading && provinces.items.length === 0)}
            onChange={(e) => void handleProvinceChange(e.target.value)}
          >
            <option value="">
              {provinces.loading && provinces.items.length === 0
                ? 'Memuat provinsi…'
                : '-- Pilih provinsi --'}
            </option>
            {provinces.items.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-regency`} className="field-label">
            Kabupaten/Kota <span aria-hidden="true">*</span>
          </label>
          <select
            id={`${idPrefix}-regency`}
            className="field-input"
            value={value.regencyCode}
            disabled={!value.provinceCode || disabled || regencies.loading}
            onChange={(e) => void handleRegencyChange(e.target.value)}
          >
            <option value="">
              {regencies.loading ? 'Memuat kabupaten/kota…' : '-- Pilih kabupaten/kota --'}
            </option>
            {regencies.items.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          {regencies.page < regencies.lastPage && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              style={{ marginTop: 4 }}
              disabled={regencies.loading}
              onClick={() =>
                void loadLevel('regency', value.provinceCode, undefined, regencies.page + 1, true)
              }
            >
              Muat kabupaten/kota lainnya
            </button>
          )}
        </div>
      </div>

      <div className="form-grid-2">
        <div className="field">
          <label htmlFor={`${idPrefix}-district`} className="field-label">
            Kecamatan <span aria-hidden="true">*</span>
          </label>
          <select
            id={`${idPrefix}-district`}
            className="field-input"
            value={value.districtCode}
            disabled={!value.regencyCode || disabled || districts.loading}
            onChange={(e) => void handleDistrictChange(e.target.value)}
          >
            <option value="">
              {districts.loading ? 'Memuat kecamatan…' : '-- Pilih kecamatan --'}
            </option>
            {districts.items.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>
          {districts.page < districts.lastPage && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              style={{ marginTop: 4 }}
              disabled={districts.loading}
              onClick={() =>
                void loadLevel('district', value.regencyCode, undefined, districts.page + 1, true)
              }
            >
              Muat kecamatan lainnya
            </button>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-village`} className="field-label">
            Desa <span aria-hidden="true">*</span>
          </label>
          {value.districtCode && (
            <input
              id={`${idPrefix}-village-search`}
              type="search"
              className="field-input"
              style={{ marginBottom: 6 }}
              placeholder="Cari nama desa…"
              value={villageSearch}
              disabled={disabled}
              onChange={(e) => setVillageSearch(e.target.value)}
            />
          )}
          <select
            id={`${idPrefix}-village`}
            className="field-input"
            value={value.villageCode}
            disabled={!value.districtCode || disabled || villages.loading}
            onChange={(e) => handleVillageChange(e.target.value)}
          >
            <option value="">
              {villages.loading ? 'Memuat desa…' : '-- Pilih desa --'}
            </option>
            {villages.items.map((v) => (
              <option key={v.code} value={v.code}>
                {v.name}
              </option>
            ))}
          </select>
          {villages.page < villages.lastPage && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              style={{ marginTop: 4 }}
              disabled={villages.loading}
              onClick={() =>
                void loadLevel('village', value.districtCode, villageSearch, villages.page + 1, true)
              }
            >
              Muat desa lainnya
            </button>
          )}
        </div>
      </div>
    </>
  );
}
