import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { QrCodeModal } from '../components/QrCodeModal';
import { QrPaperSettings } from '../components/QrPaperSettings';
import { ROUTES } from '../router';
import type {
  BatchQrMode,
  BatchQrResponse,
  BlockItem,
  GardenItem,
  PaginationMeta,
  TreeItem,
  TreeQrSummary,
  VillageItem,
} from '../types/api';
import { formatNumberId } from '../utils/format';
import {
  DEFAULT_EDGE_MARGIN_MM,
  DEFAULT_PAPER_SIZE,
  ID1_LABEL_SPEC,
  openQrLabelPrintWindow,
  preOpenQrPrintWindow,
  type PaperSizeKey,
} from '../utils/qrPrintSheet';

interface QrCodesPageProps {
  onNavigate: (path: string) => void;
}

type QrStatusFilter = '' | 'active' | 'inactive' | 'missing';

function formatBatchModeTitle(mode: BatchQrMode): string {
  switch (mode) {
    case 'regenerate':
      return 'Buat Ulang Token QR';
    case 'activate':
      return 'Aktifkan QR Massal';
    case 'deactivate':
      return 'Nonaktifkan QR Massal';
    default:
      return 'Pastikan QR Siap';
  }
}

export function QrCodesPage({ onNavigate }: QrCodesPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canView = isSuperAdmin || permissions.includes('trees.view');
  const canManage = isSuperAdmin || permissions.includes('trees.manage');

  const [trees, setTrees] = useState<TreeItem[]>([]);
  const [qrSummary, setQrSummary] = useState<TreeQrSummary | null>(null);
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [blocks, setBlocks] = useState<BlockItem[]>([]);
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [villageId, setVillageId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [gardenId, setGardenId] = useState('');
  const [qrStatus, setQrStatus] = useState<QrStatusFilter>('');
  const [showFiltersOnMobile, setShowFiltersOnMobile] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [creatingTreeId, setCreatingTreeId] = useState<string | null>(null);

  // Selected trees for targeted print sheet or batch action
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeQrTree, setActiveQrTree] = useState<TreeItem | null>(null);

  // Batch operation dialog & result report
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchMode, setBatchMode] = useState<BatchQrMode>('ensure');
  const [runningBatch, setRunningBatch] = useState(false);
  const [printingSheet, setPrintingSheet] = useState(false);
  const [paperSize, setPaperSize] = useState<PaperSizeKey>(DEFAULT_PAPER_SIZE);
  const [edgeMarginMm, setEdgeMarginMm] = useState<number>(DEFAULT_EDGE_MARGIN_MM);
  const [batchReport, setBatchReport] = useState<BatchQrResponse | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    Promise.all([
      apiClient.villages({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.blocks({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
    ]).then(([vRes, bRes, gRes]) => {
      if (!controller.signal.aborted) {
        setVillages(vRes?.items ?? []);
        setBlocks(bRes?.items ?? []);
        setGardens(gRes?.items ?? []);
      }
    });
    return () => controller.abort();
  }, [canView]);

  const filteredBlocks = useMemo(
    () => (villageId ? blocks.filter((b) => b.village_id === villageId) : blocks),
    [blocks, villageId],
  );

  const filteredGardens = useMemo(
    () =>
      gardens.filter((g) => {
        if (blockId && g.block_id !== blockId) return false;
        if (villageId && g.block?.village_id && g.block.village_id !== villageId) return false;
        return true;
      }),
    [gardens, blockId, villageId],
  );

  const loadTrees = useCallback(
    async (signal?: AbortSignal) => {
      if (!canView) {
        setLoading(false);
        setIsForbidden(true);
        return;
      }
      setLoading(true);
      setError(null);
      setIsForbidden(false);
      try {
        const res = await apiClient.trees(
          {
            search: appliedSearch || undefined,
            village_id: villageId || undefined,
            block_id: blockId || undefined,
            garden_id: gardenId || undefined,
            qr_status: qrStatus || undefined,
            page,
            per_page: 20,
          },
          signal,
        );
        if (!signal?.aborted) {
          const items = res?.items ?? [];
          setTrees(items);
          if (res?.pagination) setPagination(res.pagination);
          if (res?.qr_summary) {
            setQrSummary(res.qr_summary);
          } else {
            setQrSummary({
              total_scoped: res?.pagination?.total ?? items.length,
              active: items.filter((t) => t.qr_code?.is_active).length,
              inactive: items.filter((t) => t.qr_code && !t.qr_code.is_active).length,
              missing: items.filter((t) => !t.qr_code).length,
            });
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          if (err instanceof ApiError && err.status === 403) {
            setIsForbidden(true);
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar QR pohon.');
          }
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [canView, appliedSearch, villageId, blockId, gardenId, qrStatus, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTrees(controller.signal);
    return () => controller.abort();
  }, [loadTrees]);

  const scopeSummaryLabel = useMemo(() => {
    if (selectedIds.size > 0) {
      return `${formatNumberId(selectedIds.size)} pohon yang dipilih`;
    }
    const parts: string[] = [];
    if (gardenId) {
      const g = gardens.find((x) => x.id === gardenId);
      if (g) parts.push(`Kebun ${g.name}`);
    } else if (blockId) {
      const b = blocks.find((x) => x.id === blockId);
      if (b) parts.push(`Blok ${b.name}`);
    } else if (villageId) {
      const v = villages.find((x) => x.id === villageId);
      if (v) parts.push(`Desa ${v.name}`);
    }
    return parts.length > 0
      ? parts.join(' • ')
      : 'Seluruh pohon dalam cakupan akses (maks. 200 pohon per proses)';
  }, [selectedIds, gardenId, blockId, villageId, gardens, blocks, villages]);

  function toggleSelect(treeId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(treeId)) next.delete(treeId);
      else next.add(treeId);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    const allSelected = trees.length > 0 && trees.every((t) => selectedIds.has(t.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const t of trees) {
        if (allSelected) next.delete(t.id);
        else next.add(t.id);
      }
      return next;
    });
  }

  async function handleQuickEnsureQr(tree: TreeItem) {
    setCreatingTreeId(tree.id);
    setError(null);
    try {
      const created = await apiClient.treeQrCode(tree.id, { includeSvg: true, size: 320 });
      setTrees((prev) => prev.map((t) => (t.id === tree.id ? { ...t, qr_code: created } : t)));
      setQrSummary((prev) =>
        prev
          ? {
              ...prev,
              active: prev.active + (created.is_active ? 1 : 0),
              missing: Math.max(0, prev.missing - 1),
            }
          : prev,
      );
      setFeedback(`QR Code untuk pohon ${tree.tree_name || tree.tree_code} berhasil dibuat.`);
      setActiveQrTree({ ...tree, qr_code: created });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat QR Code pohon.');
    } finally {
      setCreatingTreeId(null);
    }
  }

  async function handleRunBatch() {
    setRunningBatch(true);
    setError(null);
    try {
      const report = await apiClient.batchTreeQrCodes({
        mode: batchMode,
        village_id: selectedIds.size === 0 ? villageId || undefined : undefined,
        block_id: selectedIds.size === 0 ? blockId || undefined : undefined,
        garden_id: selectedIds.size === 0 ? gardenId || undefined : undefined,
        tree_ids: selectedIds.size > 0 ? Array.from(selectedIds) : undefined,
        include_svg: false,
      });
      setBatchReport(report);
      setShowBatchModal(false);
      const updatedCount = report.summary.updated ?? 0;
      setFeedback(
        `Operasi selesai: ${report.summary.created} baru dibuat, ${updatedCount} diperbarui, ${report.summary.regenerated} diregenerasi, ${report.summary.existing} sudah sesuai, ${report.summary.failed} gagal.`,
      );
      void loadTrees();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Operasi QR massal gagal dijalankan.');
    } finally {
      setRunningBatch(false);
    }
  }

  async function handlePrintLabelSheet(explicitTreeIds?: string[]) {
    setPrintingSheet(true);
    setError(null);
    let preOpenedWin: Window | null = null;
    try {
      const hasExplicitIds = Boolean(explicitTreeIds && explicitTreeIds.length > 0);
      const useScopeFilters =
        !hasExplicitIds && selectedIds.size === 0 && !appliedSearch && !qrStatus;

      const targetTreeIds = hasExplicitIds
        ? explicitTreeIds!
        : selectedIds.size > 0
          ? Array.from(selectedIds)
          : trees.map((t) => t.id);

      if (!useScopeFilters && targetTreeIds.length === 0) {
        setError('Pilih minimal satu pohon atau tampilkan daftar pohon terlebih dahulu.');
        return;
      }

      preOpenedWin = preOpenQrPrintWindow();

      const res = await apiClient.batchTreeQrCodes({
        mode: 'ensure',
        village_id: useScopeFilters ? villageId || undefined : undefined,
        block_id: useScopeFilters ? blockId || undefined : undefined,
        garden_id: useScopeFilters ? gardenId || undefined : undefined,
        tree_ids: useScopeFilters ? undefined : targetTreeIds.slice(0, 200),
        include_svg: true,
        size: ID1_LABEL_SPEC.qrRenderSizePx,
      });

      const outcome = openQrLabelPrintWindow(res.items, {
        paperSize,
        edgeMarginMm,
        targetWindow: preOpenedWin,
      });
      if (outcome.error) {
        setError(outcome.error);
        return;
      }
      const totalSkipped = outcome.skippedInactiveOrMissingQr + outcome.skippedMissingCode;
      if (totalSkipped > 0) {
        setFeedback(
          `Lembar cetak dibuka untuk ${outcome.printedCount} label fisik (${totalSkipped} pohon dilewati karena QR nonaktif atau kode singkat belum tersedia).`,
        );
      } else {
        setFeedback(
          `Lembar cetak dibuka untuk ${outcome.printedCount} label fisik (QR + kode singkat pohon).`,
        );
      }
      void loadTrees();
    } catch (err) {
      if (preOpenedWin && !preOpenedWin.closed) {
        try {
          preOpenedWin.close();
        } catch {
          // Ignore popup close failure.
        }
      }
      setError(err instanceof ApiError ? err.message : 'Gagal menyiapkan lembar cetak QR.');
    } finally {
      setPrintingSheet(false);
    }
  }

  function resetPanelFilters() {
    setVillageId('');
    setBlockId('');
    setGardenId('');
    setQrStatus('');
    setPage(1);
  }

  function resetAllFilters() {
    setSearch('');
    setAppliedSearch('');
    resetPanelFilters();
  }

  const activePanelFiltersCount =
    (villageId ? 1 : 0) +
    (blockId ? 1 : 0) +
    (gardenId ? 1 : 0) +
    (qrStatus ? 1 : 0);

  const activeFiltersCount = activePanelFiltersCount + (appliedSearch ? 1 : 0);
  const estimatedPrintCount =
    selectedIds.size > 0
      ? Math.min(selectedIds.size, 200)
      : !appliedSearch && !qrStatus
        ? Math.min(pagination.total, 200)
        : Math.min(trees.length, 200);

  return (
    <AdminLayout
      activePage="qrCodes"
      breadcrumbTitle="Pusat QR Code"
      onNavigate={onNavigate}
    >
      <section className="card">
        <div className="page-header-row">
          <div>
            <h1 className="page-title">Pusat QR Code Pohon</h1>
            <p className="text-body text-secondary">
              Buat, tinjau, unduh, atau cetak label QR pohon sesuai cakupan wilayah tanpa membuka
              form pohon satu per satu.
            </p>
          </div>
          <div className="page-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={printingSheet || loading || trees.length === 0}
              onClick={() => void handlePrintLabelSheet()}
            >
              {printingSheet
                ? 'Menyiapkan…'
                : selectedIds.size > 0
                  ? `Cetak Label (${selectedIds.size})`
                  : 'Cetak Lembar QR'}
            </button>

            {canManage && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isForbidden}
                onClick={() => {
                  setBatchMode('ensure');
                  setShowBatchModal(true);
                }}
              >
                Operasi Massal
              </button>
            )}
          </div>
        </div>

        <search
          className="page-header-actions"
          style={{ justifyContent: 'flex-start', marginTop: 14 }}
        >
          <label htmlFor="qr-tree-search" className="sr-only">
            Cari pohon untuk QR
          </label>
          <input
            id="qr-tree-search"
            type="search"
            className="field-input search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau Kode Pohon…"
          />

          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={showFiltersOnMobile}
            aria-controls="qr-filter-panel"
            onClick={() => setShowFiltersOnMobile((prev) => !prev)}
          >
            Filter{activePanelFiltersCount > 0 ? ` (${activePanelFiltersCount})` : ''}
          </button>
        </search>

        {!isForbidden && (
          <div style={{ marginTop: 14 }}>
            <QrPaperSettings
              paperSize={paperSize}
              onPaperSizeChange={setPaperSize}
              edgeMarginMm={edgeMarginMm}
              onEdgeMarginChange={setEdgeMarginMm}
              totalLabels={estimatedPrintCount}
              idPrefix="adm-qr-sheet"
              compact
            />
          </div>
        )}

        {/* Ringkasan Cakupan Status QR (klik untuk memfilter cepat) */}
        {qrSummary && !isForbidden && (
          <div
            className="summary-ledger-strip qr-summary-strip"
            role="region"
            aria-label="Ringkasan status QR dalam cakupan"
            style={{ marginTop: 16 }}
          >
            <button
              type="button"
              className={qrStatus === '' ? 'qr-summary-btn is-selected' : 'qr-summary-btn'}
              aria-pressed={qrStatus === ''}
              onClick={() => {
                setQrStatus('');
                setPage(1);
              }}
            >
              <span className="summary-ledger-label">Total Pohon</span>
              <span className="summary-ledger-value">{formatNumberId(qrSummary.total_scoped)}</span>
            </button>

            <button
              type="button"
              className={qrStatus === 'active' ? 'qr-summary-btn is-selected' : 'qr-summary-btn'}
              aria-pressed={qrStatus === 'active'}
              onClick={() => {
                setQrStatus((prev) => (prev === 'active' ? '' : 'active'));
                setPage(1);
              }}
            >
              <span className="summary-ledger-label">QR Aktif</span>
              <span className="summary-ledger-value">{formatNumberId(qrSummary.active)}</span>
            </button>

            <button
              type="button"
              className={qrStatus === 'missing' ? 'qr-summary-btn is-selected' : 'qr-summary-btn'}
              aria-pressed={qrStatus === 'missing'}
              onClick={() => {
                setQrStatus((prev) => (prev === 'missing' ? '' : 'missing'));
                setPage(1);
              }}
            >
              <span className="summary-ledger-label">Belum Dibuat</span>
              <span className="summary-ledger-value">{formatNumberId(qrSummary.missing)}</span>
            </button>

            <button
              type="button"
              className={qrStatus === 'inactive' ? 'qr-summary-btn is-selected' : 'qr-summary-btn'}
              aria-pressed={qrStatus === 'inactive'}
              onClick={() => {
                setQrStatus((prev) => (prev === 'inactive' ? '' : 'inactive'));
                setPage(1);
              }}
            >
              <span className="summary-ledger-label">QR Nonaktif</span>
              <span className="summary-ledger-value">{formatNumberId(qrSummary.inactive)}</span>
            </button>
          </div>
        )}

        {/* Filter Wilayah Desa -> Blok -> Kebun + Status QR (dibuka saat diminta) */}
        {showFiltersOnMobile && (
          <div
            id="qr-filter-panel"
            className="filter-panel"
            role="region"
            aria-label="Filter wilayah dan status QR"
            style={{ marginTop: 12 }}
          >
            <div className="field">
              <label htmlFor="qrf-village" className="field-label">
                Desa
              </label>
              <select
                id="qrf-village"
                className="field-input"
                value={villageId}
                onChange={(e) => {
                  setVillageId(e.target.value);
                  setBlockId('');
                  setGardenId('');
                  setPage(1);
                }}
              >
                <option value="">Semua Desa</option>
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="qrf-block" className="field-label">
                Blok
              </label>
              <select
                id="qrf-block"
                className="field-input"
                value={blockId}
                onChange={(e) => {
                  setBlockId(e.target.value);
                  setGardenId('');
                  setPage(1);
                }}
              >
                <option value="">Semua Blok</option>
                {filteredBlocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="qrf-garden" className="field-label">
                Kebun
              </label>
              <select
                id="qrf-garden"
                className="field-input"
                value={gardenId}
                onChange={(e) => {
                  setGardenId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Kebun</option>
                {filteredGardens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="qrf-status" className="field-label">
                Status QR
              </label>
              <select
                id="qrf-status"
                className="field-input"
                value={qrStatus}
                onChange={(e) => {
                  setQrStatus(e.target.value as QrStatusFilter);
                  setPage(1);
                }}
              >
                <option value="">Semua Status</option>
                <option value="active">QR Aktif</option>
                <option value="missing">Belum Dibuat</option>
                <option value="inactive">QR Nonaktif</option>
              </select>
            </div>

            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
            >
              <button
                type="button"
                className="btn btn-outline btn-compact"
                disabled={activePanelFiltersCount === 0}
                onClick={resetPanelFilters}
              >
                Reset filter
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => setShowFiltersOnMobile(false)}
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {(activePanelFiltersCount > 0 || selectedIds.size > 0) && (
          <div className="active-chips-row" aria-label="Filter dan pilihan aktif">
            {selectedIds.size > 0 && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setSelectedIds(new Set())}
              >
                <span>{selectedIds.size} pohon dipilih</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {villageId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setVillageId('');
                  setBlockId('');
                  setGardenId('');
                  setPage(1);
                }}
              >
                <span>
                  Desa: {villages.find((v) => v.id === villageId)?.name ?? 'Terpilih'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {blockId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setBlockId('');
                  setGardenId('');
                  setPage(1);
                }}
              >
                <span>
                  Blok: {blocks.find((b) => b.id === blockId)?.name ?? 'Terpilih'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {gardenId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setGardenId('');
                  setPage(1);
                }}
              >
                <span>
                  Kebun: {gardens.find((g) => g.id === gardenId)?.name ?? 'Terpilih'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {qrStatus && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setQrStatus('');
                  setPage(1);
                }}
              >
                <span>
                  Status:{' '}
                  {qrStatus === 'active'
                    ? 'QR Aktif'
                    : qrStatus === 'missing'
                      ? 'Belum Dibuat'
                      : 'QR Nonaktif'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadTrees()}
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {batchReport && (
          <div className="card-raised" style={{ marginTop: 16, display: 'grid', gap: 12 }}>
            <div className="page-header-row">
              <div>
                <strong>Hasil Operasi Massal — {formatBatchModeTitle(batchReport.mode)}</strong>
                <p className="text-sm text-secondary">
                  Diproses: {batchReport.summary.total} • Baru dibuat: {batchReport.summary.created}{' '}
                  • Diperbarui: {batchReport.summary.updated ?? 0} • Diregenerasi:{' '}
                  {batchReport.summary.regenerated} • Sudah sesuai: {batchReport.summary.existing} •{' '}
                  Gagal: {batchReport.summary.failed}
                </p>
              </div>
              <div className="row-actions">
                {batchReport.items.some((it) => it.is_active) && (
                  <button
                    type="button"
                    className="btn btn-primary btn-compact"
                    disabled={printingSheet}
                    onClick={() =>
                      void handlePrintLabelSheet(
                        batchReport.items.filter((it) => it.is_active).map((it) => it.tree_id),
                      )
                    }
                  >
                    Cetak Label Hasil Ini
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => setBatchReport(null)}
                >
                  Tutup laporan
                </button>
              </div>
            </div>
            <div className="table-wrap" style={{ maxHeight: 220, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Pohon</th>
                    <th scope="col">Kebun</th>
                    <th scope="col">Hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {batchReport.items.map((item) => (
                    <tr key={item.tree_id}>
                      <td>
                        <strong>{item.tree_name || item.tree_code}</strong>
                        <div className="text-sm text-secondary">
                          {item.tree_identity_number || item.tree_code}
                        </div>
                      </td>
                      <td>{item.garden_name || '—'}</td>
                      <td>
                        <span
                          className={
                            item.status === 'failed'
                              ? 'status-badge status-badge--error'
                              : item.status === 'deactivated'
                                ? 'status-badge'
                                : 'status-badge status-badge--success'
                          }
                        >
                          <span>{item.status_label}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {isForbidden ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Akses ditolak</strong>
            <p>Akun Anda tidak memiliki izin untuk melihat dan mengelola QR Code pohon.</p>
          </div>
        ) : loading ? (
          <p className="text-body text-secondary" role="status" style={{ marginTop: 20 }}>
            Memuat daftar QR pohon…
          </p>
        ) : trees.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>
              {activeFiltersCount > 0
                ? 'Tidak ada pohon yang cocok dengan filter'
                : 'Belum ada pohon pada cakupan akun ini'}
            </strong>
            <p>
              {activeFiltersCount > 0
                ? 'Ubah pilihan status QR, wilayah, atau kata kunci pencarian.'
                : 'Tambahkan pohon terlebih dahulu pada menu Pohon Durian agar kode QR dapat dibuat.'}
            </p>
            {activeFiltersCount > 0 ? (
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={resetAllFilters}
                >
                  Hapus pencarian &amp; filter
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => onNavigate(ROUTES.trees)}
                >
                  Buka Pohon Durian →
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div
              className="table-wrap territory-desktop-table"
              tabIndex={0}
              role="region"
              aria-label="Daftar QR pohon"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: 44 }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua pohon di halaman ini"
                        checked={trees.length > 0 && trees.every((t) => selectedIds.has(t.id))}
                        onChange={toggleSelectAllVisible}
                      />
                    </th>
                    <th scope="col">Identitas Pohon</th>
                    <th scope="col">Lokasi Kebun</th>
                    <th scope="col">Varietas</th>
                    <th scope="col">Status QR</th>
                    <th scope="col">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {trees.map((tree) => {
                    const qr = tree.qr_code;
                    return (
                      <tr key={tree.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Pilih pohon ${tree.tree_name || tree.tree_code}`}
                            checked={selectedIds.has(tree.id)}
                            onChange={() => toggleSelect(tree.id)}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                          >
                            {tree.tree_name || tree.tree_code}
                          </button>
                          <div className="text-sm text-secondary">
                            Label:{' '}
                            <span className="inline-code">
                              {tree.print_label_code || 'Belum tersedia'}
                            </span>{' '}
                            • Kode Pohon:{' '}
                            <span className="inline-code">
                              {tree.tree_identity_number || tree.tree_code}
                            </span>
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
                            <strong>Belum tersedia</strong>
                          )}
                          <div className="text-sm text-secondary">
                            {tree.garden?.block?.village?.name ?? '—'} →{' '}
                            {tree.garden?.block?.name ?? '—'}
                          </div>
                        </td>
                        <td>{tree.variety?.name ?? 'Belum tercatat'}</td>
                        <td>
                          {qr ? (
                            <span
                              className={
                                qr.is_active ? 'status-badge status-badge--success' : 'status-badge'
                              }
                            >
                              <span aria-hidden="true">{qr.is_active ? '✓' : '○'}</span>
                              <span>{qr.is_active ? 'Aktif' : 'Nonaktif'}</span>
                            </span>
                          ) : (
                            <span className="status-badge status-badge--warning">
                              <span aria-hidden="true">●</span>
                              <span>Belum dibuat</span>
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="row-actions">
                            {!qr ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-compact"
                                disabled={creatingTreeId === tree.id}
                                onClick={() => void handleQuickEnsureQr(tree)}
                              >
                                {creatingTreeId === tree.id ? 'Membuat…' : 'Buat & Lihat QR'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary btn-compact"
                                onClick={() => setActiveQrTree(tree)}
                              >
                                Lihat &amp; Unduh QR
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                            >
                              Detail
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Responsive Mobile Cards */}
            <div className="territory-mobile-list" style={{ marginTop: 16 }}>
              {trees.map((tree) => {
                const qr = tree.qr_code;
                return (
                  <article key={tree.id} className="garden-mobile-card">
                    <div className="garden-mobile-head">
                      <label className="checkbox-item" style={{ fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(tree.id)}
                          onChange={() => toggleSelect(tree.id)}
                        />
                        <span>{tree.tree_name || tree.tree_code}</span>
                      </label>
                      {qr ? (
                        <span
                          className={
                            qr.is_active ? 'status-badge status-badge--success' : 'status-badge'
                          }
                        >
                          <span aria-hidden="true">{qr.is_active ? '✓' : '○'}</span>
                          <span>{qr.is_active ? 'Aktif' : 'Nonaktif'}</span>
                        </span>
                      ) : (
                        <span className="status-badge status-badge--warning">
                          <span aria-hidden="true">●</span>
                          <span>Belum dibuat</span>
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-secondary">
                      Label:{' '}
                      <span className="inline-code">
                        {tree.print_label_code || 'Belum tersedia'}
                      </span>{' '}
                      • Kode Pohon:{' '}
                      <span className="inline-code">
                        {tree.tree_identity_number || tree.tree_code}
                      </span>
                    </p>
                    <p className="text-sm text-secondary">
                      {tree.garden?.name ?? 'Kebun'} • {tree.variety?.name ?? 'Varietas belum tercatat'}
                    </p>
                    <div className="garden-mobile-actions">
                      {!qr ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={creatingTreeId === tree.id}
                          onClick={() => void handleQuickEnsureQr(tree)}
                        >
                          {creatingTreeId === tree.id ? 'Membuat…' : 'Buat & Lihat QR'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setActiveQrTree(tree)}
                        >
                          Lihat &amp; Unduh QR
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                      >
                        Detail Pohon
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {pagination.last_page > 1 && (
              <div className="pagination-bar">
                <span className="text-sm text-secondary">
                  Halaman {pagination.current_page} dari {pagination.last_page} (
                  {formatNumberId(pagination.total)} pohon)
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

      {activeQrTree && (
        <QrCodeModal
          open={Boolean(activeQrTree)}
          tree={activeQrTree}
          initialQrCode={activeQrTree.qr_code ?? null}
          canManage={canManage}
          onClose={() => setActiveQrTree(null)}
          onNavigate={onNavigate}
          onUpdated={(updatedQr) => {
            setTrees((prev) =>
              prev.map((t) => (t.id === activeQrTree.id ? { ...t, qr_code: updatedQr } : t)),
            );
            setActiveQrTree((prev) => (prev ? { ...prev, qr_code: updatedQr } : null));
            void loadTrees();
          }}
        />
      )}

      <ModalDialog
        open={showBatchModal}
        titleId="batch-qr-title"
        onClose={() => setShowBatchModal(false)}
        busy={runningBatch}
        wide
      >
        <h2 id="batch-qr-title">Operasi QR Code Massal</h2>
        <p className="text-sm text-secondary">
          Cakupan target saat ini: <strong>{scopeSummaryLabel}</strong>.
        </p>

        <div className="auth-form">
          <fieldset style={{ border: 'none', padding: 0, margin: 0 }} className="field">
            <legend className="field-label" style={{ marginBottom: 8 }}>
              Pilih Jenis Operasi
            </legend>
            <div className="role-selector-grid">
              <label className={batchMode === 'ensure' ? 'role-choice is-selected' : 'role-choice'}>
                <input
                  type="radio"
                  name="batchMode"
                  checked={batchMode === 'ensure'}
                  onChange={() => setBatchMode('ensure')}
                />
                <span>
                  <strong>Buat QR untuk pohon yang belum memiliki QR (Aman)</strong>
                  <span className="text-sm text-secondary">
                    QR pohon yang sudah ada tetap dipertahankan sehingga label cetak lama tetap
                    berlaku.
                  </span>
                </span>
              </label>

              <label
                className={batchMode === 'activate' ? 'role-choice is-selected' : 'role-choice'}
              >
                <input
                  type="radio"
                  name="batchMode"
                  checked={batchMode === 'activate'}
                  onChange={() => setBatchMode('activate')}
                />
                <span>
                  <strong>Aktifkan QR pada cakupan ini</strong>
                  <span className="text-sm text-secondary">
                    Memastikan seluruh pohon pada cakupan ini memiliki QR aktif untuk pemindaian
                    publik.
                  </span>
                </span>
              </label>

              <label
                className={batchMode === 'deactivate' ? 'role-choice is-selected' : 'role-choice'}
              >
                <input
                  type="radio"
                  name="batchMode"
                  checked={batchMode === 'deactivate'}
                  onChange={() => setBatchMode('deactivate')}
                />
                <span>
                  <strong>Nonaktifkan QR pada cakupan ini</strong>
                  <span className="text-sm text-secondary">
                    Menyembunyikan halaman publik QR sementara tanpa mengganti kode token cetak.
                  </span>
                </span>
              </label>

              {isSuperAdmin && (
                <label
                  className={batchMode === 'regenerate' ? 'role-choice is-selected' : 'role-choice'}
                >
                  <input
                    type="radio"
                    name="batchMode"
                    checked={batchMode === 'regenerate'}
                    onChange={() => setBatchMode('regenerate')}
                  />
                  <span>
                    <strong>Buat ulang seluruh token QR (Khusus Super Admin)</strong>
                    <span className="text-sm text-secondary">
                      Seluruh kode QR lama pada cakupan ini segera tidak berlaku dan wajib dicetak
                      ulang.
                    </span>
                  </span>
                </label>
              )}
            </div>
          </fieldset>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={runningBatch}
              onClick={() => setShowBatchModal(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className={batchMode === 'regenerate' ? 'btn btn-danger' : 'btn btn-primary'}
              disabled={runningBatch}
              onClick={() => void handleRunBatch()}
            >
              {runningBatch
                ? 'Memproses batch…'
                : batchMode === 'regenerate'
                  ? 'Konfirmasi & Buat Ulang Massal'
                  : 'Jalankan Operasi'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
