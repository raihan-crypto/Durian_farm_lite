import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type {
  GardenItem,
  HarvestRecordItem,
  HarvestSeasonItem,
  HarvestSessionItem,
  HarvestSummaryPayload,
  TreeItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

export type HarvestModuleView = 'seasons' | 'sessions';
type SessionInternalSection = 'sessions' | 'reports';

interface HarvestPageProps {
  fixedView?: HarvestModuleView;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function resolveHarvestModuleView(
  fixedView?: HarvestModuleView,
  searchQuery?: string,
): HarvestModuleView {
  if (fixedView) return fixedView;
  const params = new URLSearchParams(searchQuery ?? '');
  if (params.get('tab') === 'seasons') return 'seasons';
  return 'sessions';
}

function resolveSessionSection(searchQuery?: string): SessionInternalSection {
  const params = new URLSearchParams(searchQuery ?? '');
  const s = params.get('section') || params.get('tab');
  return s === 'reports' ? 'reports' : 'sessions';
}

const GROUP_BY_OPTIONS = [
  { value: 'garden', label: 'Per Kebun' },
  { value: 'block', label: 'Per Blok' },
  { value: 'village', label: 'Per Desa' },
  { value: 'variety', label: 'Per Varietas' },
  { value: 'season', label: 'Per Musim Panen' },
  { value: 'session', label: 'Per Sesi Panen' },
  { value: 'tree', label: 'Per Pohon' },
];

export function HarvestPage({ fixedView, searchQuery, onNavigate }: HarvestPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('harvest.manage');
  const canRecord =
    isSuperAdmin ||
    permissions.includes('harvest.record') ||
    permissions.includes('harvest.manage');
  const canViewReports =
    isSuperAdmin || permissions.includes('reports.view') || permissions.includes('harvest.view');
  const canExport = isSuperAdmin || permissions.includes('reports.export');

  const moduleView = resolveHarvestModuleView(fixedView, searchQuery);
  const [section, setSection] = useState<SessionInternalSection>(() =>
    resolveSessionSection(searchQuery),
  );
  const [selectedSessionFilterId, setSelectedSessionFilterId] = useState('');

  useEffect(() => {
    if (moduleView === 'sessions') {
      setSection(resolveSessionSection(searchQuery));
    }
  }, [moduleView, searchQuery]);

  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [trees, setTrees] = useState<TreeItem[]>([]);
  const [seasons, setSeasons] = useState<HarvestSeasonItem[]>([]);
  const [sessions, setSessions] = useState<HarvestSessionItem[]>([]);
  const [records, setRecords] = useState<HarvestRecordItem[]>([]);
  const [summary, setSummary] = useState<HarvestSummaryPayload | null>(null);

  // Shared scope filters preserved across Sesi & Hasil Panen <-> Laporan & Ekspor (PRD §4.3 & Design Spec §8)
  const [groupBy, setGroupBy] = useState('garden');
  const [filterGardenId, setFilterGardenId] = useState('');
  const [filterSeasonId, setFilterSeasonId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [seasonSearch, setSeasonSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modals: Season, Session, Record
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [seasonGardenId, setSeasonGardenId] = useState('');
  const [seasonName, setSeasonName] = useState('');
  const [seasonStart, setSeasonStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [seasonEnd, setSeasonEnd] = useState('');
  const [seasonStatus, setSeasonStatus] = useState('active');

  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionGardenId, setSessionGardenId] = useState('');
  const [sessionSeasonId, setSessionSeasonId] = useState('');
  const [sessionHistoricalMode, setSessionHistoricalMode] = useState(false);
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionName, setSessionName] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recSessionId, setRecSessionId] = useState('');
  const [recTreeId, setRecTreeId] = useState('');
  const [recFruitCount, setRecFruitCount] = useState('');
  const [recWeightKg, setRecWeightKg] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [useGradeDetails, setUseGradeDetails] = useState(false);
  const [gradeRows, setGradeRows] = useState<
    Array<{ fruit_grade: string; fruit_count: string; weight_kg: string }>
  >([{ fruit_grade: 'Grade A', fruit_count: '', weight_kg: '' }]);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.trees({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.harvestSeasons({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.harvestSessions({ per_page: 100 }, controller.signal).catch(() => null),
    ]).then(([gRes, tRes, seaRes, sesRes]) => {
      if (!controller.signal.aborted) {
        setGardens(gRes?.items ?? []);
        setTrees(tRes?.items ?? []);
        setSeasons(seaRes?.items ?? []);
        setSessions(sesRes?.items ?? []);
      }
    });
    return () => controller.abort();
  }, []);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        if (moduleView === 'seasons') {
          const res = await apiClient.harvestSeasons(
            {
              garden_id: filterGardenId || undefined,
              search: seasonSearch.trim() || undefined,
              per_page: 30,
            },
            signal,
          );
          if (!signal?.aborted) setSeasons(res?.items ?? []);
        } else if (section === 'sessions') {
          const [sesRes, recRes] = await Promise.all([
            apiClient.harvestSessions(
              {
                garden_id: filterGardenId || undefined,
                season_id: filterSeasonId || undefined,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                per_page: 30,
              },
              signal,
            ),
            apiClient.harvestRecords(
              {
                garden_id: filterGardenId || undefined,
                session_id: selectedSessionFilterId || undefined,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                per_page: 50,
              },
              signal,
            ),
          ]);
          if (!signal?.aborted) {
            setSessions(sesRes?.items ?? []);
            setRecords(recRes?.items ?? []);
          }
        } else {
          const res = await apiClient.harvestSummary(
            {
              group_by: groupBy,
              garden_id: filterGardenId || undefined,
              season_id: filterSeasonId || undefined,
              session_id: selectedSessionFilterId || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
            },
            signal,
          );
          if (!signal?.aborted) setSummary(res ?? null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat data panen.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [
      moduleView,
      section,
      groupBy,
      filterGardenId,
      filterSeasonId,
      selectedSessionFilterId,
      fromDate,
      toDate,
      seasonSearch,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const selectedSessionObj = useMemo(
    () => sessions.find((s) => s.id === recSessionId) ?? null,
    [sessions, recSessionId],
  );

  const contextualTrees = useMemo(() => {
    if (!selectedSessionObj) return trees;
    return trees.filter((t) => t.garden_id === selectedSessionObj.garden_id);
  }, [trees, selectedSessionObj]);

  const filteredSeasonOptions = useMemo(
    () => (filterGardenId ? seasons.filter((s) => s.garden_id === filterGardenId) : seasons),
    [seasons, filterGardenId],
  );

  async function handleCreateSeason(e: FormEvent) {
    e.preventDefault();
    if (!seasonGardenId || !seasonName.trim() || !seasonStart) {
      setFormError('Kebun, nama musim, dan tanggal mulai wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.createHarvestSeason({
        garden_id: seasonGardenId,
        name: seasonName.trim(),
        start_date: seasonStart,
        end_date: seasonEnd || null,
        status: seasonStatus,
      });
      setShowSeasonModal(false);
      setSeasonName('');
      setFeedback('Musim panen baru berhasil disimpan.');
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat musim panen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault();
    if (!sessionGardenId || !sessionDate) {
      setFormError('Pilih kebun dan tanggal panen terlebih dahulu.');
      return;
    }
    const activeForGarden = seasons.filter(
      (s) => s.garden_id === sessionGardenId && s.status === 'active',
    );
    const needsExplicitSeason = activeForGarden.length > 1 || sessionHistoricalMode;
    if (needsExplicitSeason && !sessionSeasonId) {
      setFormError('Pilih musim panen untuk kebun ini.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await apiClient.createHarvestSession({
        season_id: needsExplicitSeason ? sessionSeasonId : undefined,
        garden_id: sessionGardenId,
        harvest_date: sessionDate,
        session_name: sessionName.trim() || undefined,
        notes: sessionNotes.trim() || undefined,
      });
      setShowSessionModal(false);
      setSessionName('');
      setSessionNotes('');
      setSessionHistoricalMode(false);
      const gardenName = created.garden?.name ?? gardens.find((g) => g.id === sessionGardenId)?.name ?? 'kebun';
      setFeedback(
        `Sesi panen tanggal ${formatDateId(sessionDate)} untuk ${gardenName} berhasil dibuat${
          created.season?.name ? ` (${created.season.name})` : ''
        }.`,
      );
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat sesi panen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRecord(e: FormEvent) {
    e.preventDefault();
    if (!recSessionId || !recTreeId) {
      setFormError('Pilih sesi panen dan pohon yang dipanen.');
      return;
    }

    const totalFruitsNum = Number(recFruitCount);
    const totalWeightNum = Number(recWeightKg);

    const parsedGrades = useGradeDetails
      ? gradeRows
          .filter((g) => g.fruit_count !== '' || g.weight_kg !== '')
          .map((g) => ({
            fruit_grade: g.fruit_grade.trim() || 'Umum',
            fruit_count: Number(g.fruit_count) || 0,
            weight_kg: Number(g.weight_kg) || 0,
          }))
      : [];

    if (!useGradeDetails && (!recFruitCount || !recWeightKg)) {
      setFormError('Isi jumlah buah dan berat total panen.');
      return;
    }

    if (useGradeDetails && parsedGrades.length > 0 && recFruitCount && recWeightKg) {
      const sumFruits = parsedGrades.reduce((s, g) => s + g.fruit_count, 0);
      const sumWeight = parsedGrades.reduce((s, g) => s + g.weight_kg, 0);
      if (sumFruits !== totalFruitsNum || Math.abs(sumWeight - totalWeightNum) > 0.05) {
        setFormError(
          `Total rincian grade (${sumFruits} buah, ${formatDecimalId(
            sumWeight,
          )} kg) harus cocok dengan jumlah total (${totalFruitsNum} buah, ${formatDecimalId(
            totalWeightNum,
          )} kg).`,
        );
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      await apiClient.createHarvestRecord({
        session_id: recSessionId,
        tree_id: recTreeId,
        fruit_count: recFruitCount ? totalFruitsNum : undefined,
        total_weight_kg: recWeightKg ? totalWeightNum : undefined,
        notes: recNotes.trim() || undefined,
        details: parsedGrades.length > 0 ? parsedGrades : undefined,
      });
      setShowRecordModal(false);
      setRecFruitCount('');
      setRecWeightKg('');
      setRecNotes('');
      setFeedback('Catatan hasil panen per pohon berhasil disimpan.');
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan hasil panen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    try {
      const csv = await apiClient.exportHarvestCsv({
        garden_id: filterGardenId || undefined,
        season_id: filterSeasonId || undefined,
        session_id: selectedSessionFilterId || undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-panen-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback('File laporan CSV berhasil disiapkan dan diunduh.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengekspor laporan CSV.');
    } finally {
      setExporting(false);
    }
  }

  const reportTotals = summary?.totals ?? {
    total_records: summary?.total_records ?? 0,
    total_fruits: summary?.total_fruits ?? 0,
    total_weight_kg: summary?.total_weight_kg ?? 0,
    total_trees_harvested: 0,
    average_weight_per_fruit_kg: 0,
  };

  const showSeasonsTab = isSuperAdmin || moduleView === 'seasons';

  function handleTabListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    if (tabs.length === 0) return;
    const currentIdx = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIdx === -1) return;
    e.preventDefault();
    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tabs.length - 1
          : e.key === 'ArrowRight'
            ? (currentIdx + 1) % tabs.length
            : (currentIdx - 1 + tabs.length) % tabs.length;
    tabs[nextIdx]?.focus();
  }

  function renderHarvestTabStrip() {
    return (
      <div
        className="tab-strip tab-strip--scroll"
        role="tablist"
        aria-label="Bagian Panen"
        style={{ marginTop: 0, marginBottom: 14 }}
        onKeyDown={handleTabListKeyDown}
      >
        <button
          type="button"
          role="tab"
          aria-selected={moduleView === 'sessions' && section === 'sessions'}
          className={
            moduleView === 'sessions' && section === 'sessions' ? 'tab-btn is-active' : 'tab-btn'
          }
          onClick={() => {
            setSection('sessions');
            onNavigate(ROUTES.harvestSessions);
          }}
        >
          Sesi &amp; Hasil Panen
        </button>
        {canViewReports && (
          <button
            type="button"
            role="tab"
            aria-selected={moduleView === 'sessions' && section === 'reports'}
            className={
              moduleView === 'sessions' && section === 'reports' ? 'tab-btn is-active' : 'tab-btn'
            }
            onClick={() => {
              setSection('reports');
              onNavigate(`${ROUTES.harvestSessions}?section=reports`);
            }}
          >
            Laporan &amp; Ekspor
          </button>
        )}
        {showSeasonsTab && (
          <button
            type="button"
            role="tab"
            aria-selected={moduleView === 'seasons'}
            className={moduleView === 'seasons' ? 'tab-btn is-active' : 'tab-btn'}
            onClick={() => onNavigate(ROUTES.harvestSeasons)}
          >
            Musim Panen
          </button>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: MUSIM PANEN
  // =========================================================================
  if (moduleView === 'seasons') {
    return (
      <AdminLayout
        activePage="harvest-seasons"
        breadcrumbTitle="Musim Panen"
        onNavigate={onNavigate}
      >
        <section className="card">
          {renderHarvestTabStrip()}
          <div className="page-header-row">
            <div>
              <h1 className="page-title">Musim Panen</h1>
              <p className="text-body text-secondary">
                Kelola periode musim panen yang direncanakan, aktif, dan selesai untuk setiap kebun.
              </p>
            </div>
            <div className="page-header-actions">
              <input
                type="search"
                aria-label="Cari musim panen"
                className="field-input search-input"
                value={seasonSearch}
                onChange={(e) => setSeasonSearch(e.target.value)}
                placeholder="Cari nama musim…"
              />
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{filterGardenId ? ' (1)' : ''}
              </button>
              {canManage && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFormError(null);
                    setSeasonGardenId(
                      filterGardenId || (gardens.length === 1 ? gardens[0].id : ''),
                    );
                    setShowSeasonModal(true);
                  }}
                >
                  Buat Musim Panen
                </button>
              )}
            </div>
          </div>

          {showFilters && (
            <div className="filter-panel" aria-label="Filter musim panen">
              <div className="field">
                <label htmlFor="hsn-garden-filter" className="field-label">
                  Kebun
                </label>
                <select
                  id="hsn-garden-filter"
                  className="field-input"
                  value={filterGardenId}
                  onChange={(e) => setFilterGardenId(e.target.value)}
                >
                  <option value="">Semua Kebun</option>
                  {gardens.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ alignSelf: 'end' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  disabled={!filterGardenId}
                  onClick={() => setFilterGardenId('')}
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {filterGardenId && (
            <div className="active-chips-row">
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterGardenId('')}
              >
                <span>
                  Kebun: {gardens.find((g) => g.id === filterGardenId)?.name ?? filterGardenId}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )}

          {feedback && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
              <span className="alert-icon" aria-hidden="true">✓</span>
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat daftar musim panen…
            </p>
          ) : seasons.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada data musim panen untuk ditampilkan.</strong>
              <p>Buat musim panen baru pada kebun yang dikelola sesuai periode musim berjalan.</p>
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Daftar musim panen"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Musim</th>
                    <th scope="col">Kebun</th>
                    <th scope="col">Periode</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                      </td>
                      <td>{s.garden?.name ?? '—'}</td>
                      <td>
                        {s.start_date ? formatDateId(s.start_date) : '—'} —{' '}
                        {s.end_date ? formatDateId(s.end_date) : 'Berjalan'}
                      </td>
                      <td>
                        <span
                          className={
                            s.status === 'active'
                              ? 'status-badge status-badge--success'
                              : s.status === 'planned'
                                ? 'status-badge status-badge--info'
                                : 'status-badge'
                          }
                        >
                          <span aria-hidden="true">
                            {s.status === 'active' ? '✓' : s.status === 'planned' ? '●' : '○'}
                          </span>
                          <span>
                            {s.status === 'active'
                              ? 'Aktif'
                              : s.status === 'planned'
                                ? 'Direncanakan'
                                : 'Selesai'}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <ModalDialog
          open={showSeasonModal}
          titleId="sea-title"
          onClose={() => setShowSeasonModal(false)}
          busy={saving}
          wide
        >
          <h2 id="sea-title">Buat Musim Panen</h2>
          {formError && (
            <div className="alert-box alert-box--error" role="alert">
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{formError}</span>
            </div>
          )}
          <form onSubmit={handleCreateSeason} className="auth-form">
            <div className="field">
              <label htmlFor="hs-garden" className="field-label">
                Kebun
              </label>
              <select
                id="hs-garden"
                className="field-input"
                value={seasonGardenId}
                onChange={(e) => setSeasonGardenId(e.target.value)}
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
              <label htmlFor="hs-name" className="field-label">
                Nama Musim Panen
              </label>
              <input
                id="hs-name"
                type="text"
                className="field-input"
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                placeholder="Contoh: Musim Panen Raya 2026"
              />
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="hs-start" className="field-label">
                  Tanggal Mulai
                </label>
                <input
                  id="hs-start"
                  type="date"
                  className="field-input"
                  value={seasonStart}
                  onChange={(e) => setSeasonStart(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hs-end" className="field-label">
                  Tanggal Selesai (Opsional)
                </label>
                <input
                  id="hs-end"
                  type="date"
                  className="field-input"
                  value={seasonEnd}
                  onChange={(e) => setSeasonEnd(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="hs-status" className="field-label">
                Status Musim
              </label>
              <select
                id="hs-status"
                className="field-input"
                value={seasonStatus}
                onChange={(e) => setSeasonStatus(e.target.value)}
              >
                <option value="planned">Direncanakan</option>
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
              </select>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => setShowSeasonModal(false)}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan musim'}
              </button>
            </div>
          </form>
        </ModalDialog>
      </AdminLayout>
    );
  }

  // =========================================================================
  // VIEW 2: SESI & HASIL PANEN / LAPORAN & EKSPOR
  // Single consolidated tab strip across the entire Panen workspace
  // =========================================================================
  const activeSectionTitle =
    section === 'reports' ? 'Laporan & Ekspor' : 'Sesi & Hasil Panen';
  const activeSectionSubtitle =
    section === 'reports'
      ? 'Tinjau ringkasan produktivitas panen terkelompok serta unduh ekspor CSV sesuai filter cakupan.'
      : 'Kelola sesi panen dan catatan hasil panen per pohon pada cakupan kebun Anda.';

  return (
    <AdminLayout
      activePage={section === 'reports' ? 'harvest-reports' : 'harvest-sessions'}
      breadcrumbTitle={activeSectionTitle}
      onNavigate={onNavigate}
    >
      <section className="card">
        {renderHarvestTabStrip()}

        <div className="page-header-row">
          <div>
            <h1 className="page-title">{activeSectionTitle}</h1>
            <p className="text-body text-secondary">{activeSectionSubtitle}</p>
          </div>

          {/* Contextual section actions: Buat Sesi ONLY in Sesi & Hasil; Ekspor ONLY in Laporan & Ekspor */}
          <div className="page-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((prev) => !prev)}
            >
              Filter
              {(filterGardenId ? 1 : 0) + (filterSeasonId ? 1 : 0) + (fromDate ? 1 : 0) + (toDate ? 1 : 0) > 0
                ? ` (${(filterGardenId ? 1 : 0) + (filterSeasonId ? 1 : 0) + (fromDate ? 1 : 0) + (toDate ? 1 : 0)})`
                : ''}
            </button>
            {section === 'sessions' && canRecord && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFormError(null);
                    setSessionGardenId(
                      filterGardenId || (gardens.length === 1 ? gardens[0].id : sessionGardenId),
                    );
                    setSessionSeasonId('');
                    setSessionHistoricalMode(false);
                    setShowSessionModal(true);
                  }}
                >
                  Buat Sesi
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFormError(null);
                    setRecSessionId(
                      selectedSessionFilterId ||
                        (sessions.length === 1 ? sessions[0].id : recSessionId),
                    );
                    setShowRecordModal(true);
                  }}
                >
                  Catat Hasil Panen
                </button>
              </>
            )}

            {section === 'reports' && canExport && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={exporting}
                onClick={() => void handleExportCsv()}
              >
                {exporting ? 'Menyiapkan CSV…' : 'Ekspor CSV'}
              </button>
            )}
          </div>
        </div>

        {/* Shared filters retained across Sesi & Hasil Panen <-> Laporan & Ekspor (dibuka saat diminta) */}
        {showFilters && (
        <div className="filter-panel" aria-label="Filter cakupan sesi dan laporan panen">
          <div className="field">
            <label htmlFor="hsf-garden" className="field-label">
              Kebun
            </label>
            <select
              id="hsf-garden"
              className="field-input"
              value={filterGardenId}
              onChange={(e) => {
                setFilterGardenId(e.target.value);
                setFilterSeasonId('');
                setSelectedSessionFilterId('');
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
            <label htmlFor="hsf-season" className="field-label">
              Musim Panen
            </label>
            <select
              id="hsf-season"
              className="field-input"
              value={filterSeasonId}
              onChange={(e) => {
                setFilterSeasonId(e.target.value);
                setSelectedSessionFilterId('');
              }}
            >
              <option value="">Semua Musim</option>
              {filteredSeasonOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="hsf-from" className="field-label">
              Dari Tanggal
            </label>
            <input
              id="hsf-from"
              type="date"
              className="field-input"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="hsf-to" className="field-label">
              Sampai Tanggal
            </label>
            <input
              id="hsf-to"
              type="date"
              className="field-input"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </div>
        )}

        {(filterGardenId || filterSeasonId || selectedSessionFilterId || fromDate || toDate) && (
          <div className="active-chips-row">
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setFilterGardenId('');
                setFilterSeasonId('');
                setSelectedSessionFilterId('');
                setFromDate('');
                setToDate('');
              }}
            >
              Reset filter panen
            </button>
          </div>
        )}

        {feedback && (
          <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">✓</span>
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            Memuat data sesi panen…
          </p>
        ) : section === 'sessions' ? (
          <div style={{ marginTop: 20, display: 'grid', gap: 28 }}>
            <div>
              <h2 className="panel-heading">Daftar Sesi Panen</h2>
              <p className="panel-sub">
                Pilih salah satu sesi untuk menyaring rincian Data Hasil Panen di bawahnya.
              </p>
              {sessions.length === 0 ? (
                <div className="empty-state">
                  <strong>Belum ada sesi panen pada filter ini</strong>
                  <p>Tekan Buat Sesi untuk membuat sesi panen pada musim yang aktif.</p>
                </div>
              ) : (
                <div
                  className="table-wrap"
                  tabIndex={0}
                  role="region"
                  aria-label="Daftar sesi panen"
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Tanggal Sesi</th>
                        <th scope="col">Nama Sesi</th>
                        <th scope="col">Kebun &amp; Musim</th>
                        <th scope="col">Ringkasan Hasil</th>
                        <th scope="col">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((s) => {
                        const isSelected = selectedSessionFilterId === s.id;
                        return (
                          <tr key={s.id}>
                            <td>{formatDateId(s.harvest_date)}</td>
                            <td>
                              <strong>{s.session_name || 'Sesi Panen'}</strong>
                            </td>
                            <td>
                              <div>{s.garden?.name ?? '—'}</div>
                              <div className="text-sm text-secondary">{s.season?.name ?? '—'}</div>
                            </td>
                            <td>
                              {s.total_weight_kg != null
                                ? `${formatDecimalId(s.total_weight_kg)} kg (${formatNumberId(
                                    s.total_fruits ?? 0,
                                  )} buah)`
                                : `${formatNumberId(s.records_count ?? 0)} catatan`}
                            </td>
                            <td>
                              <button
                                type="button"
                                className={
                                  isSelected
                                    ? 'btn btn-primary btn-compact'
                                    : 'btn btn-secondary btn-compact'
                                }
                                onClick={() =>
                                  setSelectedSessionFilterId(isSelected ? '' : s.id)
                                }
                              >
                                {isSelected ? 'Menampilkan hasil' : 'Lihat hasil sesi'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{ paddingTop: 20, borderTop: '1px solid var(--divider)' }}>
              <div className="page-header-row" style={{ marginBottom: 12 }}>
                <div>
                  <h2 className="panel-heading">Data Hasil Panen</h2>
                  <p className="panel-sub" style={{ marginBottom: 0 }}>
                    {selectedSessionFilterId
                      ? `Menampilkan hasil panen pada sesi terpilih (${formatNumberId(
                          records.length,
                        )} pohon).`
                      : `Menampilkan catatan hasil panen per pohon sesuai filter (${formatNumberId(
                          records.length,
                        )} catatan).`}
                  </p>
                </div>
                {selectedSessionFilterId && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setSelectedSessionFilterId('')}
                  >
                    Tampilkan semua sesi
                  </button>
                )}
              </div>

              {records.length === 0 ? (
                <div className="empty-state">
                  <strong>Belum ada catatan hasil panen</strong>
                  <p>
                    Tekan Catat Hasil Panen untuk menyimpan jumlah buah dan berat panen per pohon
                    pada sesi yang sesuai.
                  </p>
                </div>
              ) : (
                <div
                  className="table-wrap"
                  tabIndex={0}
                  role="region"
                  aria-label="Data hasil panen per pohon"
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Tanggal</th>
                        <th scope="col">Pohon</th>
                        <th scope="col">Kebun</th>
                        <th scope="col">Jumlah Buah</th>
                        <th scope="col">Total Berat (kg)</th>
                        <th scope="col">Rata-rata</th>
                        <th scope="col">Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.id}>
                          <td>
                            {r.session?.harvest_date ? formatDateId(r.session.harvest_date) : '—'}
                          </td>
                          <td>
                            <strong>{r.tree?.tree_name || r.tree?.tree_code || '—'}</strong>
                            {r.tree?.variety_name && (
                              <div className="text-sm text-secondary">{r.tree.variety_name}</div>
                            )}
                          </td>
                          <td>{r.garden?.name ?? '—'}</td>
                          <td>{formatNumberId(r.fruit_count)} buah</td>
                          <td>
                            <strong>{formatDecimalId(r.total_weight_kg)} kg</strong>
                          </td>
                          <td>
                            {r.average_weight_per_fruit_kg
                              ? `${formatDecimalId(r.average_weight_per_fruit_kg)} kg/buah`
                              : '—'}
                          </td>
                          <td>{r.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 20, display: 'grid', gap: 18 }}>
            <div className="page-header-row">
              <div>
                <h2 className="panel-heading">Laporan Produktivitas &amp; Ekspor</h2>
                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  Cakupan aktif:{' '}
                  <strong>
                    {filterGardenId
                      ? gardens.find((g) => g.id === filterGardenId)?.name || 'Kebun dipilih'
                      : 'Semua kebun dalam cakupan akses'}
                  </strong>
                  {fromDate || toDate
                    ? ` • Periode ${fromDate || 'awal'} s/d ${toDate || 'kini'}`
                    : ' • Seluruh periode tercatat'}{' '}
                  • Satuan berat: <strong>kilogram (kg)</strong>
                </p>
              </div>
              <div className="field" style={{ minWidth: 210 }}>
                <label htmlFor="hr-group" className="field-label">
                  Kelompokkan Menurut
                </label>
                <select
                  id="hr-group"
                  className="field-input"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                >
                  {GROUP_BY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="summary-ledger-strip" aria-label="Ringkasan total laporan panen">
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Catatan Panen</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_records ?? 0)}
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Pohon Terpanen</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_trees_harvested ?? 0)} pohon
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Total Buah</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_fruits ?? 0)} buah
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Total Berat</span>
                <span className="summary-ledger-value">
                  {formatDecimalId(reportTotals.total_weight_kg ?? 0)} kg
                </span>
              </div>
            </div>

            {(summary?.grade_breakdown ?? []).length > 0 && (
              <div className="variety-pills" aria-label="Rincian grade laporan panen">
                {(summary?.grade_breakdown ?? []).map((g) => (
                  <span key={g.fruit_grade} className="status-badge status-badge--success">
                    <span>
                      {g.fruit_grade}: {formatNumberId(g.total_fruits)} buah (
                      {formatDecimalId(g.total_weight_kg)} kg)
                    </span>
                  </span>
                ))}
              </div>
            )}

            {summary?.breakdown && summary.breakdown.length > 0 ? (
              <div
                className="table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Tabel rincian produktivitas panen"
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">
                        {GROUP_BY_OPTIONS.find((g) => g.value === groupBy)?.label || 'Kelompok'}
                      </th>
                      <th scope="col">Pohon</th>
                      <th scope="col">Jumlah Buah</th>
                      <th scope="col">Total Berat (kg)</th>
                      <th scope="col">Rata-rata / Buah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.breakdown.map((row, idx) => (
                      <tr key={row.id || idx}>
                        <td>
                          <strong>{row.label}</strong>
                        </td>
                        <td>{formatNumberId(row.total_trees)}</td>
                        <td>{formatNumberId(row.total_fruits)} buah</td>
                        <td>
                          <strong>{formatDecimalId(row.total_weight_kg)} kg</strong>
                        </td>
                        <td>{formatDecimalId(row.average_weight_per_fruit_kg)} kg</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <strong>Belum ada data laporan pada filter ini</strong>
                <p>Sesuaikan filter tanggal/kebun atau catat hasil panen pada bagian Sesi &amp; Hasil Panen.</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal Buat Sesi Panen */}
      <ModalDialog
        open={showSessionModal}
        titleId="ses-title"
        onClose={() => setShowSessionModal(false)}
        busy={saving}
        wide
      >
        <h2 id="ses-title">Buat Sesi Panen</h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSession} className="auth-form">
          <div className="field">
            <label htmlFor="hse-garden" className="field-label">
              Kebun
            </label>
            <select
              id="hse-garden"
              className="field-input"
              required
              value={sessionGardenId}
              disabled={saving}
              onChange={(e) => {
                setSessionGardenId(e.target.value);
                setSessionSeasonId('');
                setSessionHistoricalMode(false);
              }}
            >
              <option value="">-- Pilih kebun --</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {(() => {
            if (!sessionGardenId) return null;
            const activeForGarden = seasons.filter(
              (s) => s.garden_id === sessionGardenId && s.status === 'active',
            );
            const inactiveForGarden = seasons.filter(
              (s) => s.garden_id === sessionGardenId && s.status !== 'active',
            );
            const selectable = sessionHistoricalMode ? inactiveForGarden : activeForGarden;
            const mustSelectSeason = activeForGarden.length > 1 || sessionHistoricalMode;

            return (
              <>
                {mustSelectSeason && (
                  <div className="field">
                    <label htmlFor="hse-season" className="field-label">
                      {sessionHistoricalMode ? 'Musim Panen Historis' : 'Musim Panen Aktif'}
                    </label>
                    <select
                      id="hse-season"
                      className="field-input"
                      value={sessionSeasonId}
                      disabled={saving}
                      onChange={(e) => setSessionSeasonId(e.target.value)}
                    >
                      <option value="">-- Pilih musim panen --</option>
                      {selectable.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatDateId(s.start_date)}
                          {s.end_date ? ` – ${formatDateId(s.end_date)}` : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {canManage && inactiveForGarden.length > 0 && (
                  <label className="field" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={sessionHistoricalMode}
                      disabled={saving}
                      onChange={(e) => {
                        setSessionHistoricalMode(e.target.checked);
                        setSessionSeasonId('');
                      }}
                    />
                    <span className="text-sm text-secondary">
                      Catat historis pada musim nonaktif (Direncanakan/Selesai)
                    </span>
                  </label>
                )}
              </>
            );
          })()}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hse-date" className="field-label">
                Tanggal Panen
              </label>
              <input
                id="hse-date"
                type="date"
                required
                className="field-input"
                value={sessionDate}
                disabled={saving}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hse-name" className="field-label">
                Nama Sesi (Opsional)
              </label>
              <input
                id="hse-name"
                type="text"
                className="field-input"
                value={sessionName}
                disabled={saving}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="Contoh: Petik Pagi Tahap 1"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="hse-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="hse-notes"
              type="text"
              className="field-input"
              value={sessionNotes}
              disabled={saving}
              onChange={(e) => setSessionNotes(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowSessionModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !sessionGardenId}>
              {saving ? 'Menyimpan…' : 'Simpan sesi'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Catat Hasil Panen */}
      <ModalDialog
        open={showRecordModal}
        titleId="rec-title"
        onClose={() => setShowRecordModal(false)}
        busy={saving}
        wide
      >
        <h2 id="rec-title">Catat Hasil Panen Pohon</h2>
        <p className="text-sm text-secondary">
          Pilih sesi panen terlebih dahulu agar daftar pohon dibatasi ke kebun sesi tersebut.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleCreateRecord} className="auth-form">
          <div className="field">
            <label htmlFor="hrc-session" className="field-label">
              Sesi Panen
            </label>
            <select
              id="hrc-session"
              className="field-input"
              value={recSessionId}
              onChange={(e) => {
                setRecSessionId(e.target.value);
                setRecTreeId('');
              }}
            >
              <option value="">-- Pilih sesi panen --</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatDateId(s.harvest_date)} — {s.session_name || 'Sesi'} (
                  {s.garden?.name ?? 'Kebun'})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="hrc-tree" className="field-label">
              Pohon Durian
            </label>
            <select
              id="hrc-tree"
              className="field-input"
              value={recTreeId}
              onChange={(e) => setRecTreeId(e.target.value)}
            >
              <option value="">-- Pilih pohon --</option>
              {contextualTrees.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tree_name || t.tree_code} ({t.variety?.name ?? 'Varietas belum diisi'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hrc-fruits" className="field-label">
                Jumlah Buah Total
              </label>
              <input
                id="hrc-fruits"
                type="number"
                min="0"
                step="1"
                className="field-input"
                value={recFruitCount}
                onChange={(e) => setRecFruitCount(e.target.value)}
                placeholder="Contoh: 12"
              />
            </div>
            <div className="field">
              <label htmlFor="hrc-weight" className="field-label">
                Berat Total (kg)
              </label>
              <input
                id="hrc-weight"
                type="number"
                min="0"
                step="0.01"
                className="field-input"
                value={recWeightKg}
                onChange={(e) => setRecWeightKg(e.target.value)}
                placeholder="Contoh: 28.5"
              />
            </div>
          </div>

          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={useGradeDetails}
              onChange={(e) => setUseGradeDetails(e.target.checked)}
            />
            <span>Tambahkan rincian kualitas / grade buah (opsional)</span>
          </label>

          {useGradeDetails && (
            <div className="card-raised" style={{ display: 'grid', gap: 8 }}>
              <div className="field-label-row">
                <span className="field-label">Rincian Grade</span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() =>
                    setGradeRows((prev) => [
                      ...prev,
                      {
                        fruit_grade: `Grade ${String.fromCharCode(65 + prev.length)}`,
                        fruit_count: '',
                        weight_kg: '',
                      },
                    ])
                  }
                >
                  + Tambah grade
                </button>
              </div>
              {gradeRows.map((g, idx) => (
                <div key={idx} className="product-row-3">
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Grade"
                    value={g.fruit_grade}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, fruit_grade: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    placeholder="Buah"
                    value={g.fruit_count}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, fruit_count: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="field-input"
                    placeholder="Berat (kg)"
                    value={g.weight_kg}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, weight_kg: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <div className="field">
            <label htmlFor="hrc-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="hrc-notes"
              type="text"
              className="field-input"
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowRecordModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan panen'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
