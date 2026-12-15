import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';

export interface TerritoryFilterValue {
  provinceName: string;
  regencyName: string;
  districtName: string;
  villageId: string;
  villageName: string;
  blockId: string;
  blockName: string;
}

export const EMPTY_TERRITORY_FILTER: TerritoryFilterValue = {
  provinceName: '',
  regencyName: '',
  districtName: '',
  villageId: '',
  villageName: '',
  blockId: '',
  blockName: '',
};

interface OptionItem {
  id: string;
  value: string;
  name: string;
}

interface LevelOptionsState {
  items: OptionItem[];
  page: number;
  lastPage: number;
  loading: boolean;
}

const EMPTY_OPTIONS: LevelOptionsState = { items: [], page: 1, lastPage: 1, loading: false };

interface TerritoryFilterControlProps {
  idPrefix: string;
  /** 'district' for Desa, 'village' for Blok, 'block' for Kebun */
  maxLevel: 'district' | 'village' | 'block';
  searchValue: string;
  searchPlaceholder: string;
  searchAriaLabel: string;
  onSearchChange: (next: string) => void;
  territory: TerritoryFilterValue;
  onTerritoryChange: (next: TerritoryFilterValue) => void;
  statusValue?: string;
  statusLabel?: string;
  statusOptions?: Array<{ value: string; label: string }>;
  onStatusChange?: (next: string) => void;
  /** Resets only panel filters (territory + status), preserving search text */
  onResetFilters: () => void;
  extraActions?: React.ReactNode;
}

export function TerritoryFilterControl({
  idPrefix,
  maxLevel,
  searchValue,
  searchPlaceholder,
  searchAriaLabel,
  onSearchChange,
  territory,
  onTerritoryChange,
  statusValue = '',
  statusLabel = 'Status',
  statusOptions,
  onStatusChange,
  onResetFilters,
  extraActions,
}: TerritoryFilterControlProps) {
  const [open, setOpen] = useState(false);
  const [optionQuery, setOptionQuery] = useState('');
  const [provinces, setProvinces] = useState<LevelOptionsState>(EMPTY_OPTIONS);
  const [regencies, setRegencies] = useState<LevelOptionsState>(EMPTY_OPTIONS);
  const [districts, setDistricts] = useState<LevelOptionsState>(EMPTY_OPTIONS);
  const [villages, setVillages] = useState<LevelOptionsState>(EMPTY_OPTIONS);
  const [blocks, setBlocks] = useState<LevelOptionsState>(EMPTY_OPTIONS);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadLevel = useCallback(
    async (
      level: 'province' | 'regency' | 'district' | 'village' | 'block',
      scope: { province?: string; regency?: string; district?: string; village_id?: string },
      page = 1,
      append = false,
    ) => {
      const setter =
        level === 'province'
          ? setProvinces
          : level === 'regency'
            ? setRegencies
            : level === 'district'
              ? setDistricts
              : level === 'village'
                ? setVillages
                : setBlocks;

      setter((prev) => ({ ...prev, loading: true }));
      setLoadError(null);
      try {
        const res = await apiClient.operationalTerritoryOptions({
          level,
          province: scope.province || undefined,
          regency: scope.regency || undefined,
          district: scope.district || undefined,
          village_id: scope.village_id || undefined,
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
      } catch {
        setLoadError('Opsi wilayah operasional belum dapat dimuat.');
        setter((prev) => ({ ...prev, loading: false }));
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    if (provinces.items.length === 0) {
      void loadLevel('province', {});
    }
    if ((maxLevel === 'village' || maxLevel === 'block') && villages.items.length === 0) {
      void loadLevel('village', {
        province: territory.provinceName || undefined,
        regency: territory.regencyName || undefined,
        district: territory.districtName || undefined,
      });
    }
    if (maxLevel === 'block' && blocks.items.length === 0) {
      void loadLevel('block', {
        province: territory.provinceName || undefined,
        regency: territory.regencyName || undefined,
        district: territory.districtName || undefined,
        village_id: territory.villageId || undefined,
      });
    }
  }, [
    open,
    maxLevel,
    provinces.items.length,
    villages.items.length,
    blocks.items.length,
    territory.provinceName,
    territory.regencyName,
    territory.districtName,
    territory.villageId,
    loadLevel,
  ]);

  function handleProvinceChange(provinceName: string) {
    onTerritoryChange({
      ...EMPTY_TERRITORY_FILTER,
      provinceName,
    });
    setRegencies(EMPTY_OPTIONS);
    setDistricts(EMPTY_OPTIONS);
    if (provinceName) {
      void loadLevel('regency', { province: provinceName });
    }
    if (maxLevel === 'village' || maxLevel === 'block') {
      void loadLevel('village', { province: provinceName });
    }
    if (maxLevel === 'block') {
      void loadLevel('block', { province: provinceName });
    }
  }

  function handleRegencyChange(regencyName: string) {
    onTerritoryChange({
      ...territory,
      regencyName,
      districtName: '',
      villageId: '',
      villageName: '',
      blockId: '',
      blockName: '',
    });
    setDistricts(EMPTY_OPTIONS);
    if (regencyName) {
      void loadLevel('district', {
        province: territory.provinceName || undefined,
        regency: regencyName,
      });
    }
    if (maxLevel === 'village' || maxLevel === 'block') {
      void loadLevel('village', {
        province: territory.provinceName || undefined,
        regency: regencyName,
      });
    }
    if (maxLevel === 'block') {
      void loadLevel('block', {
        province: territory.provinceName || undefined,
        regency: regencyName,
      });
    }
  }

  function handleDistrictChange(districtName: string) {
    onTerritoryChange({
      ...territory,
      districtName,
      villageId: '',
      villageName: '',
      blockId: '',
      blockName: '',
    });
    if (maxLevel === 'village' || maxLevel === 'block') {
      void loadLevel('village', {
        province: territory.provinceName || undefined,
        regency: territory.regencyName || undefined,
        district: districtName,
      });
    }
    if (maxLevel === 'block') {
      void loadLevel('block', {
        province: territory.provinceName || undefined,
        regency: territory.regencyName || undefined,
        district: districtName,
      });
    }
  }

  function handleVillageChange(villageId: string) {
    const selected = villages.items.find((v) => v.value === villageId);
    onTerritoryChange({
      ...territory,
      villageId,
      villageName: selected?.name ?? '',
      blockId: '',
      blockName: '',
    });
    if (maxLevel === 'block') {
      void loadLevel('block', {
        province: territory.provinceName || undefined,
        regency: territory.regencyName || undefined,
        district: territory.districtName || undefined,
        village_id: villageId || undefined,
      });
    }
  }

  function handleBlockChange(blockId: string) {
    const selected = blocks.items.find((b) => b.value === blockId);
    onTerritoryChange({
      ...territory,
      blockId,
      blockName: selected?.name ?? '',
    });
  }

  const activeFilterCount =
    [
      territory.provinceName,
      territory.regencyName,
      territory.districtName,
      territory.villageId,
      territory.blockId,
      statusValue,
    ].filter(Boolean).length;

  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (territory.provinceName) {
    chips.push({
      key: 'province',
      label: `Provinsi: ${territory.provinceName}`,
      onRemove: () => handleProvinceChange(''),
    });
  }
  if (territory.regencyName) {
    chips.push({
      key: 'regency',
      label: `Kab/Kota: ${territory.regencyName}`,
      onRemove: () => handleRegencyChange(''),
    });
  }
  if (territory.districtName) {
    chips.push({
      key: 'district',
      label: `Kecamatan: ${territory.districtName}`,
      onRemove: () => handleDistrictChange(''),
    });
  }
  if (territory.villageId && territory.villageName) {
    chips.push({
      key: 'village',
      label: `Desa: ${territory.villageName}`,
      onRemove: () => handleVillageChange(''),
    });
  }
  if (territory.blockId && territory.blockName) {
    chips.push({
      key: 'block',
      label: `Blok: ${territory.blockName}`,
      onRemove: () => handleBlockChange(''),
    });
  }
  if (statusValue && statusOptions && onStatusChange) {
    const opt = statusOptions.find((o) => o.value === statusValue);
    if (opt) {
      chips.push({
        key: 'status',
        label: `${statusLabel}: ${opt.label}`,
        onRemove: () => onStatusChange(''),
      });
    }
  }

  const normalizedOptQuery = optionQuery.trim().toLowerCase();
  const filterOpts = (list: OptionItem[], selectedVal: string) =>
    !normalizedOptQuery
      ? list
      : list.filter(
          (it) => it.value === selectedVal || it.name.toLowerCase().includes(normalizedOptQuery),
        );

  const totalLoadedOptions =
    provinces.items.length +
    regencies.items.length +
    districts.items.length +
    villages.items.length +
    blocks.items.length;

  return (
    <>
      <search className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
        <input
          id={`${idPrefix}-search`}
          type="search"
          aria-label={searchAriaLabel}
          className="field-input search-input"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
        />

        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={open}
          aria-controls={`${idPrefix}-filter-panel`}
          onClick={() => setOpen((prev) => !prev)}
        >
          Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>

        {extraActions}
      </search>

      {open && (
        <div
          id={`${idPrefix}-filter-panel`}
          className="filter-panel"
          role="region"
          aria-label="Filter wilayah dan status"
          style={{ marginTop: 12 }}
        >
          {loadError && (
            <p className="text-sm text-secondary" style={{ gridColumn: '1 / -1', margin: 0 }}>
              {loadError}
            </p>
          )}

          {totalLoadedOptions > 8 && (
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor={`${idPrefix}-option-filter`} className="field-label">
                Saring cepat daftar opsi wilayah
              </label>
              <input
                id={`${idPrefix}-option-filter`}
                type="search"
                className="field-input"
                value={optionQuery}
                onChange={(e) => setOptionQuery(e.target.value)}
                placeholder="Ketik nama provinsi, kabupaten, kecamatan, desa, atau blok…"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor={`${idPrefix}-filter-province`} className="field-label">
              Provinsi
            </label>
            <select
              id={`${idPrefix}-filter-province`}
              className="field-input"
              value={territory.provinceName}
              disabled={provinces.loading && provinces.items.length === 0}
              onChange={(e) => handleProvinceChange(e.target.value)}
            >
              <option value="">
                {provinces.loading && provinces.items.length === 0
                  ? 'Memuat provinsi…'
                  : 'Semua Provinsi'}
              </option>
              {filterOpts(provinces.items, territory.provinceName).map((p) => (
                <option key={p.id} value={p.value}>
                  {p.name}
                </option>
              ))}
            </select>
            {provinces.page < provinces.lastPage && (
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                style={{ marginTop: 4 }}
                disabled={provinces.loading}
                onClick={() => void loadLevel('province', {}, provinces.page + 1, true)}
              >
                Muat provinsi lainnya
              </button>
            )}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-filter-regency`} className="field-label">
              Kabupaten/Kota
            </label>
            <select
              id={`${idPrefix}-filter-regency`}
              className="field-input"
              value={territory.regencyName}
              disabled={!territory.provinceName || regencies.loading}
              onChange={(e) => handleRegencyChange(e.target.value)}
            >
              <option value="">
                {regencies.loading ? 'Memuat kabupaten/kota…' : 'Semua Kabupaten/Kota'}
              </option>
              {filterOpts(regencies.items, territory.regencyName).map((r) => (
                <option key={r.id} value={r.value}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-filter-district`} className="field-label">
              Kecamatan
            </label>
            <select
              id={`${idPrefix}-filter-district`}
              className="field-input"
              value={territory.districtName}
              disabled={!territory.regencyName || districts.loading}
              onChange={(e) => handleDistrictChange(e.target.value)}
            >
              <option value="">
                {districts.loading ? 'Memuat kecamatan…' : 'Semua Kecamatan'}
              </option>
              {filterOpts(districts.items, territory.districtName).map((d) => (
                <option key={d.id} value={d.value}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {(maxLevel === 'village' || maxLevel === 'block') && (
            <div className="field">
              <label htmlFor={`${idPrefix}-filter-village`} className="field-label">
                Desa
              </label>
              <select
                id={`${idPrefix}-filter-village`}
                className="field-input"
                value={territory.villageId}
                disabled={villages.loading}
                onChange={(e) => handleVillageChange(e.target.value)}
              >
                <option value="">{villages.loading ? 'Memuat desa…' : 'Semua Desa'}</option>
                {filterOpts(villages.items, territory.villageId).map((v) => (
                  <option key={v.id} value={v.value}>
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
                    void loadLevel(
                      'village',
                      {
                        province: territory.provinceName || undefined,
                        regency: territory.regencyName || undefined,
                        district: territory.districtName || undefined,
                      },
                      villages.page + 1,
                      true,
                    )
                  }
                >
                  Muat desa lainnya
                </button>
              )}
            </div>
          )}

          {maxLevel === 'block' && (
            <div className="field">
              <label htmlFor={`${idPrefix}-filter-block`} className="field-label">
                Blok
              </label>
              <select
                id={`${idPrefix}-filter-block`}
                className="field-input"
                value={territory.blockId}
                disabled={blocks.loading}
                onChange={(e) => handleBlockChange(e.target.value)}
              >
                <option value="">{blocks.loading ? 'Memuat blok…' : 'Semua Blok'}</option>
                {filterOpts(blocks.items, territory.blockId).map((b) => (
                  <option key={b.id} value={b.value}>
                    {b.name}
                  </option>
                ))}
              </select>
              {blocks.page < blocks.lastPage && (
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  style={{ marginTop: 4 }}
                  disabled={blocks.loading}
                  onClick={() =>
                    void loadLevel(
                      'block',
                      {
                        province: territory.provinceName || undefined,
                        regency: territory.regencyName || undefined,
                        district: territory.districtName || undefined,
                        village_id: territory.villageId || undefined,
                      },
                      blocks.page + 1,
                      true,
                    )
                  }
                >
                  Muat blok lainnya
                </button>
              )}
            </div>
          )}

          {statusOptions && onStatusChange && (
            <div className="field">
              <label htmlFor={`${idPrefix}-status`} className="field-label">
                {statusLabel}
              </label>
              <select
                id={`${idPrefix}-status`}
                className="field-input"
                value={statusValue}
                onChange={(e) => onStatusChange(e.target.value)}
              >
                <option value="">Semua {statusLabel}</option>
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className="field"
            style={{
              alignSelf: 'end',
              display: 'flex',
              flexDirection: 'row',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="btn btn-outline btn-compact"
              disabled={activeFilterCount === 0 && !optionQuery}
              onClick={() => {
                setOptionQuery('');
                setRegencies(EMPTY_OPTIONS);
                setDistricts(EMPTY_OPTIONS);
                onResetFilters();
                if (maxLevel === 'village' || maxLevel === 'block') {
                  void loadLevel('village', {});
                }
                if (maxLevel === 'block') {
                  void loadLevel('block', {});
                }
              }}
            >
              Reset filter
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => setOpen(false)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="active-chips-row" aria-label="Filter aktif">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="filter-chip"
              onClick={chip.onRemove}
              aria-label={`Hapus filter ${chip.label}`}
            >
              <span>{chip.label}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
