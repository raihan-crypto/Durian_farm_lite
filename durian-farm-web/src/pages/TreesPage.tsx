import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { PetaniTreesDashboard } from '../components/PetaniTreesDashboard';
import { QrCodeModal } from '../components/QrCodeModal';
import { TREE_STATUS_OPTIONS, TreeStatusBadge } from '../components/TreeStatusBadge';
import { ROUTES } from '../router';
import type {
  DurianVarietyItem,
  GardenItem,
  PaginationMeta,
  TreeItem,
  TreeMeasurementItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

interface TreesPageProps {
  mode?: 'trees' | 'measurements';
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function isMeasurementsView(mode?: 'trees' | 'measurements', searchQuery?: string): boolean {
  if (mode === 'measurements') return true;
  const params = new URLSearchParams(searchQuery ?? '');
  return params.get('view') === 'measurements';
}

export function TreesPage({ mode, searchQuery, onNavigate }: TreesPageProps) {
  const { roles } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');

  if (!isSuperAdmin && !isMeasurementsView(mode, searchQuery)) {
    return <PetaniTreesDashboard onNavigate={onNavigate} />;
  }

  return <AdminTreesPage mode={mode} searchQuery={searchQuery} onNavigate={onNavigate} />;
}

function parsePositivePage(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '1', 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

function AdminTreesPage({ mode, searchQuery = '', onNavigate }: TreesPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('trees.manage');
  const canMeasure = isSuperAdmin || permissions.includes('trees.measure') || canManage;

  const initialParams = useMemo(() => new URLSearchParams(searchQuery), []);

  const [measurementMode, setMeasurementMode] = useState<boolean>(() =>
    isMeasurementsView(mode, searchQuery),
  );

  useEffect(() => {
    setMeasurementMode(isMeasurementsView(mode, searchQuery));
  }, [mode, searchQuery]);

  const [items, setItems] = useState<TreeItem[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [varieties, setVarieties] = useState<DurianVarietyItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });

  const [search, setSearch] = useState(() => initialParams.get('q') ?? '');
  const [appliedSearch, setAppliedSearch] = useState(() => (initialParams.get('q') ?? '').trim());
  const [filterGardenId, setFilterGardenId] = useState(() => initialParams.get('garden_id') ?? '');
  const [filterVarietyId, setFilterVarietyId] = useState(
    () => initialParams.get('variety_id') ?? '',
  );
  const [filterStatus, setFilterStatus] = useState(() => initialParams.get('status') ?? '');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(() => parsePositivePage(initialParams.get('page')));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create tree modal
  const [showCreate, setShowCreate] = useState(false);
  const [qrModalTree, setQrModalTree] = useState<TreeItem | null>(null);
  const [gardenId, setGardenId] = useState('');
  const [varietyId, setVarietyId] = useState('');
  const [treeName, setTreeName] = useState('');
  const [plantedAt, setPlantedAt] = useState('');
  const [status, setStatus] = useState('active');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Measurement workspace state
  const [allScopedTrees, setAllScopedTrees] = useState<TreeItem[]>([]);
  const [measureTreeId, setMeasureTreeId] = useState('');
  const [measurements, setMeasurements] = useState<TreeMeasurementItem[]>([]);
  const [loadingMeasurements, setLoadingMeasurements] = useState(false);
  const [showMeasureModal, setShowMeasureModal] = useState(false);
  const [measuredAt, setMeasuredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [heightM, setHeightM] = useState('');
  const [diameterCm, setDiameterCm] = useState('');
  const [canopyM, setCanopyM] = useState('');
  const [measureNotes, setMeasureNotes] = useState('');
  const [savingMeasure, setSavingMeasure] = useState(false);

  useEffect(() => {
    if (measurementMode) return;
    const params = new URLSearchParams(searchQuery);
    const nextQ = params.get('q') ?? '';
    setSearch(nextQ);
    setAppliedSearch(nextQ.trim());
    setFilterGardenId(params.get('garden_id') ?? '');
    setFilterVarietyId(params.get('variety_id') ?? '');
    setFilterStatus(params.get('status') ?? '');
    setPage(parsePositivePage(params.get('page')));
  }, [searchQuery, measurementMode]);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = search.trim();
      setAppliedSearch((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const buildListQuery = useCallback(
    (searchText: string) => {
      const params = new URLSearchParams();
      if (searchText) params.set('q', searchText);
      if (filterGardenId) params.set('garden_id', filterGardenId);
      if (filterVarietyId) params.set('variety_id', filterVarietyId);
      if (filterStatus) params.set('status', filterStatus);
      if (page > 1) params.set('page', String(page));
      return params.toString();
    },
    [filterGardenId, filterVarietyId, filterStatus, page],
  );

  const listStateQuery = useMemo(
    () => buildListQuery(appliedSearch),
    [buildListQuery, appliedSearch],
  );

  useEffect(() => {
    if (
      measurementMode ||
      typeof window === 'undefined' ||
      window.location.pathname !== ROUTES.trees
    ) {
      return;
    }
    const desiredSearch = listStateQuery ? `?${listStateQuery}` : '';
    if (window.location.search !== desiredSearch) {
      window.history.replaceState(null, '', `${ROUTES.trees}${desiredSearch}`);
    }
  }, [measurementMode, listStateQuery]);

  function openTreeDetail(targetTreeId: string) {
    const currentQuery = buildListQuery(search.trim());
    if (
      !measurementMode &&
      typeof window !== 'undefined' &&
      window.location.pathname === ROUTES.trees
    ) {
      const desiredSearch = currentQuery ? `?${currentQuery}` : '';
      if (window.location.search !== desiredSearch) {
        window.history.replaceState(null, '', `${ROUTES.trees}${desiredSearch}`);
      }
    }
    const base = ROUTES.treeDetail(targetTreeId);
    onNavigate(currentQuery ? `${base}?return=${encodeURIComponent(currentQuery)}` : base);
  }

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.treeVarietyOptions(controller.signal).catch(() => null),
      apiClient.trees({ per_page: 100 }, controller.signal).catch(() => null),
    ]).then(([gRes, vRes, tRes]) => {
      if (!controller.signal.aborted) {
        setGardens(gRes?.items ?? []);
        setVarieties(vRes?.items ?? []);
        const treeList = tRes?.items ?? [];
        setAllScopedTrees(treeList);
        if (treeList.length > 0) {
          setMeasureTreeId((prev) => prev || treeList[0].id);
        }
      }
    });
    return () => controller.abort();
  }, []);

  const loadTrees = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.trees(
          {
            search: appliedSearch || undefined,
            garden_id: filterGardenId || undefined,
            variety_id: filterVarietyId || undefined,
            status: filterStatus || undefined,
            page,
            per_page: 15,
          },
          signal,
        );
        if (!signal?.aborted) {
          setItems(res?.items ?? []);
          if (res?.pagination) setPagination(res.pagination);
          setHasLoadedOnce(true);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar pohon.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [appliedSearch, filterGardenId, filterVarietyId, filterStatus, page],
  );

  useEffect(() => {
    if (measurementMode) return;
    const controller = new AbortController();
    void loadTrees(controller.signal);
    return () => controller.abort();
  }, [loadTrees, measurementMode]);

  const loadMeasurements = useCallback(async (targetTreeId: string, signal?: AbortSignal) => {
    if (!targetTreeId) {
      setMeasurements([]);
      return;
    }
    setLoadingMeasurements(true);
    setError(null);
    try {
      const res = await apiClient.treeMeasurements(targetTreeId, signal);
      if (!signal?.aborted) {
        setMeasurements(res?.items ?? []);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!signal?.aborted) {
        setError(err instanceof ApiError ? err.message : 'Gagal memuat histori pengukuran pohon.');
      }
    } finally {
      if (!signal?.aborted) setLoadingMeasurements(false);
    }
  }, []);

  useEffect(() => {
    if (!measurementMode || !measureTreeId) return;
    const controller = new AbortController();
    void loadMeasurements(measureTreeId, controller.signal);
    return () => controller.abort();
  }, [measurementMode, measureTreeId, loadMeasurements]);

  const activeFilterCount =
    (filterGardenId ? 1 : 0) + (filterVarietyId ? 1 : 0) + (filterStatus ? 1 : 0);

  const visibleMeasureTrees = filterGardenId
    ? allScopedTrees.filter((t) => t.garden_id === filterGardenId)
    : allScopedTrees;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!gardenId) {
      setFormError('Pilih kebun terlebih dahulu.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await apiClient.createTree({
        garden_id: gardenId,
        variety_id: varietyId || null,
        tree_name: treeName.trim() || undefined,
        planted_at: plantedAt || null,
        status,
      });
      setShowCreate(false);
      setTreeName('');
      setPlantedAt('');
      setFeedback(`Pohon "${created.tree_name || created.tree_code}" berhasil ditambahkan.`);
      void loadTrees();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan pohon.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMeasurement(e: FormEvent) {
    e.preventDefault();
    if (!measureTreeId) {
      setFormError('Pilih pohon terlebih dahulu.');
      return;
    }
    if (!heightM.trim() && !diameterCm.trim() && !canopyM.trim()) {
      setFormError('Isi minimal satu ukuran (tinggi, diameter batang, atau lebar tajuk).');
      return;
    }
    setSavingMeasure(true);
    setFormError(null);
    try {
      await apiClient.createTreeMeasurement({
        tree_id: measureTreeId,
        measured_at: measuredAt,
        height_m: heightM.trim() ? Number(heightM) : null,
        diameter_cm: diameterCm.trim() ? Number(diameterCm) : null,
        canopy_width_m: canopyM.trim() ? Number(canopyM) : null,
        notes: measureNotes.trim() || undefined,
      });
      setShowMeasureModal(false);
      setHeightM('');
      setDiameterCm('');
      setCanopyM('');
      setMeasureNotes('');
      setFeedback('Catatan pengukuran baru tersimpan di histori tanpa menimpa ukuran sebelumnya.');
      void loadMeasurements(measureTreeId);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan pengukuran pohon.');
    } finally {
      setSavingMeasure(false);
    }
  }

  const selectedMeasureTreeObj = allScopedTrees.find((t) => t.id === measureTreeId) ?? null;

  return (
    <AdminLayout
      activePage={measurementMode ? 'tree-measurements' : 'trees'}
      breadcrumbTitle={measurementMode ? 'Pengukuran Pohon' : 'Pohon Durian'}
      onNavigate={onNavigate}
    >
      {measurementMode ? (
        <section className="card">
          {isSuperAdmin && (
            <nav
              className="tab-strip"
              aria-label="Bagian Pohon"
              style={{ marginTop: 0, marginBottom: 14 }}
            >
              <a
                href={ROUTES.trees}
                className="tab-btn"
                onClick={(e) => {
                  e.preventDefault();
                  setMeasurementMode(false);
                  onNavigate(ROUTES.trees);
                }}
              >
                Daftar Pohon
              </a>
              <a
                href={ROUTES.treeMeasurements}
                className="tab-btn is-active"
                aria-current="page"
                onClick={(e) => {
                  e.preventDefault();
                  setMeasurementMode(true);
                  onNavigate(ROUTES.treeMeasurements);
                }}
              >
                Pengukuran Pohon
              </a>
            </nav>
          )}
          <div className="page-header-row">
            <div>
              <h1 className="page-title">Pengukuran Pohon</h1>
              <p className="text-body text-secondary">
                Histori ukuran pertumbuhan pohon (tinggi, diameter batang, lebar tajuk). Setiap
                pengukuran disimpan sebagai catatan baru tanpa menimpa histori lama.
              </p>
            </div>
            {canMeasure && measureTreeId && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFormError(null);
                  setShowMeasureModal(true);
                }}
              >
                Tambah Pengukuran
              </button>
            )}
          </div>

          <div
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            <select
              aria-label="Filter kebun pengukuran"
              className="field-input filter-select"
              value={filterGardenId}
              onChange={(e) => {
                const nextGarden = e.target.value;
                setFilterGardenId(nextGarden);
                const filtered = nextGarden
                  ? allScopedTrees.filter((t) => t.garden_id === nextGarden)
                  : allScopedTrees;
                setMeasureTreeId(filtered[0]?.id ?? '');
              }}
            >
              <option value="">Semua Kebun</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Pilih pohon untuk melihat pengukuran"
              className="field-input filter-select"
              value={measureTreeId}
              onChange={(e) => setMeasureTreeId(e.target.value)}
            >
              <option value="">Pilih pohon…</option>
              {visibleMeasureTrees.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tree_name || t.tree_code}
                  {t.garden?.name ? ` — ${t.garden.name}` : ''}
                </option>
              ))}
            </select>
          </div>

          {selectedMeasureTreeObj && (
            <div className="meta-grid" style={{ marginTop: 18 }}>
              <div className="meta-tile">
                <span className="meta-tile-label">Pohon Terpilih</span>
                <button
                  type="button"
                  className="table-primary-link"
                  style={{ textAlign: 'left', justifySelf: 'start' }}
                  onClick={() => onNavigate(ROUTES.treeDetail(selectedMeasureTreeObj.id))}
                >
                  {selectedMeasureTreeObj.tree_name || selectedMeasureTreeObj.tree_code}
                </button>
                <span className="meta-tile-sub">
                  Kode Pohon:{' '}
                  {selectedMeasureTreeObj.tree_identity_number || selectedMeasureTreeObj.tree_code}
                </span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Kebun &amp; Varietas</span>
                {selectedMeasureTreeObj.garden ? (
                  <button
                    type="button"
                    className="table-primary-link"
                    style={{ textAlign: 'left', justifySelf: 'start' }}
                    onClick={() =>
                      onNavigate(ROUTES.gardenDetail(selectedMeasureTreeObj.garden_id))
                    }
                  >
                    {selectedMeasureTreeObj.garden.name}
                  </button>
                ) : (
                  <span className="meta-tile-value">Belum tersedia</span>
                )}
                <span className="meta-tile-sub">
                  {selectedMeasureTreeObj.variety
                    ? `${selectedMeasureTreeObj.variety.name}${
                        selectedMeasureTreeObj.variety.code
                          ? ` (${selectedMeasureTreeObj.variety.code})`
                          : ''
                      }`
                    : 'Varietas belum tercatat'}
                </span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Status Pohon</span>
                <div style={{ marginTop: 2 }}>
                  <TreeStatusBadge status={selectedMeasureTreeObj.status} />
                </div>
              </div>
            </div>
          )}

          {feedback && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
              <span>{error}</span>
            </div>
          )}

          {!measureTreeId ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Pilih pohon untuk melihat histori pengukuran</strong>
              <p>Gunakan pemilih pohon di atas untuk menampilkan atau mencatat ukuran baru.</p>
            </div>
          ) : loadingMeasurements ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat histori pengukuran pohon…
            </p>
          ) : measurements.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada histori pengukuran pada pohon ini</strong>
              <p>Tekan Tambah Pengukuran untuk mencatat tinggi, diameter batang, atau tajuk.</p>
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Histori pengukuran pohon"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Tanggal Ukur</th>
                    <th scope="col">Tinggi (m)</th>
                    <th scope="col">Diameter Batang (cm)</th>
                    <th scope="col">Lebar Tajuk (m)</th>
                    <th scope="col">Pencatat</th>
                    <th scope="col">Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {measurements.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDateId(m.measured_at)}</td>
                      <td>
                        {m.height_m != null ? `${formatDecimalId(m.height_m)} m` : 'Belum diukur'}
                      </td>
                      <td>
                        {m.diameter_cm != null
                          ? `${formatDecimalId(m.diameter_cm)} cm`
                          : 'Belum diukur'}
                      </td>
                      <td>
                        {m.canopy_width_m != null
                          ? `${formatDecimalId(m.canopy_width_m)} m`
                          : 'Belum diukur'}
                      </td>
                      <td>{m.recorder?.name ?? 'Belum tercatat'}</td>
                      <td>{m.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="card">
          {isSuperAdmin && (
            <nav
              className="tab-strip"
              aria-label="Bagian Pohon"
              style={{ marginTop: 0, marginBottom: 14 }}
            >
              <a
                href={ROUTES.trees}
                className="tab-btn is-active"
                aria-current="page"
                onClick={(e) => {
                  e.preventDefault();
                  setMeasurementMode(false);
                  onNavigate(ROUTES.trees);
                }}
              >
                Daftar Pohon
              </a>
              <a
                href={ROUTES.treeMeasurements}
                className="tab-btn"
                onClick={(e) => {
                  e.preventDefault();
                  setMeasurementMode(true);
                  onNavigate(ROUTES.treeMeasurements);
                }}
              >
                Pengukuran Pohon
              </a>
            </nav>
          )}

          <div className="page-header-row">
            <div>
              <h1 className="page-title">Pohon Durian</h1>
              <p className="text-body text-secondary">
                Total {formatNumberId(pagination.total)} pohon dalam cakupan wilayah Anda.
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setGardenId(filterGardenId || (gardens.length === 1 ? gardens[0].id : ''));
                  setVarietyId(filterVarietyId || '');
                  setFormError(null);
                  setShowCreate(true);
                }}
              >
                Tambah Pohon
              </button>
            )}
          </div>

          <search
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            <label htmlFor="trees-search" className="sr-only">
              Cari pohon
            </label>
            <input
              id="trees-search"
              type="search"
              className="field-input search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau Kode Pohon…"
            />
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              aria-controls="trees-filter-panel"
              onClick={() => setShowFilters((p) => !p)}
            >
              Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
          </search>

          {showFilters && (
            <div
              id="trees-filter-panel"
              className="filter-panel"
              role="region"
              aria-label="Filter daftar pohon"
              style={{ marginTop: 12 }}
            >
              <div className="field">
                <label htmlFor="tf-garden" className="field-label">
                  Kebun
                </label>
                <select
                  id="tf-garden"
                  className="field-input"
                  value={filterGardenId}
                  onChange={(e) => {
                    setFilterGardenId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Kebun</option>
                  {gardens.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="tf-variety" className="field-label">
                  Varietas
                </label>
                <select
                  id="tf-variety"
                  className="field-input"
                  value={filterVarietyId}
                  onChange={(e) => {
                    setFilterVarietyId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Varietas</option>
                  {varieties.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                      {v.code ? ` (${v.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="tf-status" className="field-label">
                  Status
                </label>
                <select
                  id="tf-status"
                  className="field-input"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Semua Status</option>
                  {TREE_STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className="field"
                style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-compact"
                  disabled={activeFilterCount === 0}
                  onClick={() => {
                    setFilterGardenId('');
                    setFilterVarietyId('');
                    setFilterStatus('');
                    setPage(1);
                  }}
                >
                  Reset filter
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => setShowFilters(false)}
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {activeFilterCount > 0 && (
            <div className="active-chips-row" aria-label="Filter aktif">
              {filterGardenId && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    setFilterGardenId('');
                    setPage(1);
                  }}
                >
                  <span>
                    Kebun: {gardens.find((g) => g.id === filterGardenId)?.name ?? 'Terpilih'}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {filterVarietyId && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    setFilterVarietyId('');
                    setPage(1);
                  }}
                >
                  <span>
                    Varietas: {varieties.find((v) => v.id === filterVarietyId)?.name ?? 'Terpilih'}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {filterStatus && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    setFilterStatus('');
                    setPage(1);
                  }}
                >
                  <span>
                    Status:{' '}
                    {TREE_STATUS_OPTIONS.find((s) => s.value === filterStatus)?.label ??
                      filterStatus}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div
              className="alert-box alert-box--error"
              role="alert"
              style={{
                marginTop: 16,
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadTrees()}
              >
                Coba lagi
              </button>
            </div>
          )}

          {!hasLoadedOnce && loading ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat daftar pohon…
            </p>
          ) : items.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>
                {appliedSearch || activeFilterCount > 0
                  ? 'Tidak ada pohon yang cocok'
                  : 'Belum ada pohon terdaftar'}
              </strong>
              <p>
                {appliedSearch || activeFilterCount > 0
                  ? 'Ubah kata kunci pencarian atau filter untuk melihat pohon lain.'
                  : 'Tambahkan pohon pada kebun Anda untuk mulai mencatat pengukuran dan QR.'}
              </p>
              {(appliedSearch || activeFilterCount > 0) && (
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setSearch('');
                      setAppliedSearch('');
                      setFilterGardenId('');
                      setFilterVarietyId('');
                      setFilterStatus('');
                      setPage(1);
                    }}
                  >
                    Reset semua
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                className="table-wrap gardens-desktop-table"
                tabIndex={0}
                role="region"
                aria-label="Daftar pohon durian"
                style={{ marginTop: 20 }}
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Pohon &amp; Kode Pohon</th>
                      <th scope="col">Kebun</th>
                      <th scope="col">Varietas</th>
                      <th scope="col">Tanam</th>
                      <th scope="col">Status</th>
                      <th scope="col">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((tree) => (
                      <tr key={tree.id}>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => openTreeDetail(tree.id)}
                          >
                            {tree.tree_name || tree.tree_code}
                          </button>
                          <div className="text-sm text-secondary">
                            Kode Pohon: {tree.tree_identity_number || tree.tree_code}
                          </div>
                        </td>
                        <td>
                          {tree.garden ? (
                            <button
                              type="button"
                              className="breadcrumb-link"
                              onClick={() => onNavigate(ROUTES.gardenDetail(tree.garden_id))}
                            >
                              {tree.garden.name}
                            </button>
                          ) : (
                            'Belum tersedia'
                          )}
                        </td>
                        <td>
                          {tree.variety ? (
                            <>
                              {tree.variety.name}
                              {tree.variety.code ? (
                                <span className="text-sm text-secondary">
                                  {' '}
                                  ({tree.variety.code})
                                </span>
                              ) : null}
                            </>
                          ) : (
                            'Belum tersedia'
                          )}
                        </td>
                        <td>
                          {tree.planted_at ? formatDateId(tree.planted_at) : 'Belum tersedia'}
                        </td>
                        <td>
                          <TreeStatusBadge status={tree.status} />
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Lihat detail Pohon ${tree.tree_name || tree.tree_code}`}
                              onClick={() => openTreeDetail(tree.id)}
                            >
                              Lihat detail
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-compact"
                              aria-label={`QR Pohon ${tree.tree_name || tree.tree_code}`}
                              onClick={() => setQrModalTree(tree)}
                            >
                              QR
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="garden-mobile-list" style={{ marginTop: 16 }}>
                {items.map((tree) => (
                  <article key={tree.id} className="garden-mobile-card">
                    <div className="garden-mobile-head">
                      <div>
                        <h2 className="garden-mobile-title">{tree.tree_name || tree.tree_code}</h2>
                        <p className="text-sm text-secondary">
                          Kode Pohon: {tree.tree_identity_number || tree.tree_code}
                        </p>
                        <p className="text-sm text-secondary">
                          {tree.garden?.name ?? '-'} •{' '}
                          {tree.variety
                            ? `${tree.variety.name}${tree.variety.code ? ` (${tree.variety.code})` : ''}`
                            : 'Varietas belum diisi'}
                        </p>
                      </div>
                      <TreeStatusBadge status={tree.status} />
                    </div>
                    <div className="garden-mobile-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openTreeDetail(tree.id)}
                      >
                        Lihat detail
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setQrModalTree(tree)}
                      >
                        QR
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {pagination.last_page > 1 && (
                <div className="pagination-bar">
                  <span className="text-sm text-secondary">
                    Halaman {pagination.current_page} dari {pagination.last_page}
                  </span>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={pagination.current_page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={pagination.current_page >= pagination.last_page}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Modal Tambah Pengukuran Pohon */}
      <ModalDialog
        open={showMeasureModal}
        titleId="measure-add-title"
        onClose={() => setShowMeasureModal(false)}
        busy={savingMeasure}
        wide
      >
        <h2 id="measure-add-title">Tambah Pengukuran Pohon</h2>
        <p className="text-sm text-secondary">
          Pohon:{' '}
          <strong>{selectedMeasureTreeObj?.tree_name || selectedMeasureTreeObj?.tree_code}</strong>.
          Isi minimal satu ukuran dengan satuan yang tertera.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSaveMeasurement} className="auth-form">
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tm-date" className="field-label">
                Tanggal Pengukuran
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <input
              id="tm-date"
              type="date"
              className="field-input"
              value={measuredAt}
              onChange={(e) => setMeasuredAt(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="tm-height" className="field-label">
                Tinggi Pohon (meter)
              </label>
              <input
                id="tm-height"
                type="number"
                step="0.01"
                min="0"
                className="field-input"
                value={heightM}
                onChange={(e) => setHeightM(e.target.value)}
                placeholder="Contoh: 4.5"
              />
            </div>
            <div className="field">
              <label htmlFor="tm-diam" className="field-label">
                Diameter Batang (cm)
              </label>
              <input
                id="tm-diam"
                type="number"
                step="0.1"
                min="0"
                className="field-input"
                value={diameterCm}
                onChange={(e) => setDiameterCm(e.target.value)}
                placeholder="Contoh: 28.5"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="tm-canopy" className="field-label">
              Lebar Tajuk (meter)
            </label>
            <input
              id="tm-canopy"
              type="number"
              step="0.01"
              min="0"
              className="field-input"
              value={canopyM}
              onChange={(e) => setCanopyM(e.target.value)}
              placeholder="Contoh: 3.8"
            />
          </div>
          <div className="field">
            <label htmlFor="tm-notes" className="field-label">
              Catatan Tambahan (Opsional)
            </label>
            <input
              id="tm-notes"
              type="text"
              className="field-input"
              value={measureNotes}
              onChange={(e) => setMeasureNotes(e.target.value)}
              placeholder="Kondisi daun atau batang"
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingMeasure}
              onClick={() => setShowMeasureModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingMeasure}>
              {savingMeasure ? 'Menyimpan…' : 'Simpan pengukuran'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah Pohon */}
      <ModalDialog
        open={showCreate}
        titleId="tree-add-title"
        onClose={() => setShowCreate(false)}
        busy={saving}
        wide
      >
        <h2 id="tree-add-title">Tambah Pohon Baru</h2>
        <p className="text-sm text-secondary">
          Kode Pohon dan QR publik akan dibuat otomatis oleh sistem.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleCreate} className="auth-form">
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tc-garden" className="field-label">
                Kebun
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <select
              id="tc-garden"
              className="field-input"
              value={gardenId}
              onChange={(e) => setGardenId(e.target.value)}
            >
              <option value="">-- Pilih kebun --</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tc-variety" className="field-label">
                Varietas Durian
              </label>
              <span className="field-required">Opsional</span>
            </div>
            <select
              id="tc-variety"
              className="field-input"
              value={varietyId}
              onChange={(e) => setVarietyId(e.target.value)}
            >
              <option value="">-- Belum dipilih --</option>
              {varieties.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.code ? ` (${v.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tc-name" className="field-label">
                Nama / Label Pohon
              </label>
              <span className="field-required">Opsional</span>
            </div>
            <input
              id="tc-name"
              type="text"
              className="field-input"
              value={treeName}
              onChange={(e) => setTreeName(e.target.value)}
              placeholder="Contoh: Pohon Bawor Blok A-1"
            />
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tc-planted" className="field-label">
                Tanggal Tanam
              </label>
              <span className="field-required">Opsional</span>
            </div>
            <input
              id="tc-planted"
              type="date"
              className="field-input"
              value={plantedAt}
              onChange={(e) => setPlantedAt(e.target.value)}
            />
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="tc-status" className="field-label">
                Status Awal
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <select
              id="tc-status"
              className="field-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {TREE_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowCreate(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan pohon'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {qrModalTree && (
        <QrCodeModal
          open={Boolean(qrModalTree)}
          tree={qrModalTree}
          initialQrCode={qrModalTree.qr_code ?? null}
          canManage={canManage}
          onClose={() => setQrModalTree(null)}
          onNavigate={onNavigate}
          onUpdated={(updatedQr) => {
            setItems((prev) =>
              prev.map((t) => (t.id === qrModalTree.id ? { ...t, qr_code: updatedQr } : t)),
            );
            setQrModalTree((prev) => (prev ? { ...prev, qr_code: updatedQr } : null));
          }}
        />
      )}
    </AdminLayout>
  );
}
