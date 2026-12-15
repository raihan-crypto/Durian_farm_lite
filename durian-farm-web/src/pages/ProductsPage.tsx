import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type {
  ActivityRecordItem,
  AgriculturalProductItem,
  ProductCategoryItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

interface ProductsPageProps {
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

interface ProductActivityUsageEntry {
  key: string;
  kindLabel: 'Pemupukan' | 'Penyemprotan';
  date: string | null;
  targetLabel: string;
  dosageLabel: string;
  recorderName: string;
}

function collectProductUsage(
  kindLabel: 'Pemupukan' | 'Penyemprotan',
  records: ActivityRecordItem[],
  product: AgriculturalProductItem,
): ProductActivityUsageEntry[] {
  const matches: ProductActivityUsageEntry[] = [];
  for (const rec of records) {
    const matchedItems = (rec.items ?? []).filter(
      (it) =>
        it.product_id === product.id ||
        (it.product_name && it.product_name.toLowerCase() === product.name.toLowerCase()),
    );
    if (matchedItems.length === 0) continue;
    const dosageLabel = matchedItems
      .map((it) =>
        it.quantity != null
          ? `${formatDecimalId(it.quantity)}${it.unit || product.unit ? ` ${it.unit || product.unit}` : ''}`
          : product.name,
      )
      .join(', ');
    const gardenName = rec.garden?.name || rec.tree?.garden_name || rec.tree?.garden?.name || null;
    const treeLabel = rec.tree?.tree_name || rec.tree?.tree_code || null;
    const targetLabel = [gardenName, treeLabel].filter(Boolean).join(' · ') || 'Cakupan kebun';
    matches.push({
      key: `${kindLabel}-${rec.id}`,
      kindLabel,
      date: rec.activity_date ?? null,
      targetLabel,
      dosageLabel,
      recorderName: rec.recorder?.name ?? 'Petugas',
    });
  }
  return matches;
}

/**
 * Kategori & Produk Pertanian per PRD_SISTEM_DURIAN_FARM §4.5, PRODUCT_DESIGN_SPEC §6,
 * dan ADMIN_WORKSPACE_UX_DESIGN_SPEC §5:
 * - Daftar Produk menggunakan satu aksi "Selengkapnya" untuk membuka halaman detail Produk.
 * - Halaman detail Produk mengikuti pola halaman detail Varietas + menampilkan pemakaian aktivitas sesuai izin.
 * - Tombol Edit dan Hapus berada pada halaman detail sesuai permission & dependency guard.
 */
export function ProductsPage({ searchQuery = '', onNavigate }: ProductsPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('products.manage');
  const canViewActivities = isSuperAdmin || permissions.includes('activities.view');

  const queryParams = useMemo(() => new URLSearchParams(searchQuery), [searchQuery]);
  const detailId = queryParams.get('detail')?.trim() || '';

  const [tab, setTab] = useState<'products' | 'categories'>(() =>
    queryParams.get('tab') === 'categories' ? 'categories' : 'products',
  );
  const [products, setProducts] = useState<AgriculturalProductItem[]>([]);
  const [categories, setCategories] = useState<ProductCategoryItem[]>([]);
  const [search, setSearch] = useState(() => queryParams.get('q') ?? '');
  const [filterActive, setFilterActive] = useState(() => {
    const raw = queryParams.get('active');
    return raw === 'true' || raw === 'false' ? raw : '';
  });
  const [filterCategoryId, setFilterCategoryId] = useState(
    () => queryParams.get('cat') ?? '',
  );
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Detail Product state
  const [detailProduct, setDetailProduct] = useState<AgriculturalProductItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [usageEntries, setUsageEntries] = useState<ProductActivityUsageEntry[]>([]);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  // Product form modal
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AgriculturalProductItem | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodIngredient, setProdIngredient] = useState('');
  const [prodUnit, setProdUnit] = useState('gram');
  const [prodDesc, setProdDesc] = useState('');
  const [prodActive, setProdActive] = useState(true);

  // Delete confirmation modals
  const [showDeleteProduct, setShowDeleteProduct] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [deletingCategoryTarget, setDeletingCategoryTarget] = useState<ProductCategoryItem | null>(
    null,
  );
  const [deletingCategory, setDeletingCategory] = useState(false);

  // Category modal
  const [showCatForm, setShowCatForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ProductCategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catActive, setCatActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const listStateQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (tab === 'categories') params.set('tab', 'categories');
    if (search.trim()) params.set('q', search.trim());
    if (tab === 'products' && filterActive) params.set('active', filterActive);
    if (tab === 'products' && filterCategoryId) params.set('cat', filterCategoryId);
    return params.toString();
  }, [tab, search, filterActive, filterCategoryId]);

  const visibleProducts = useMemo(
    () =>
      filterCategoryId
        ? products.filter((p) => (p.category_id ?? p.category?.id ?? '') === filterCategoryId)
        : products,
    [products, filterCategoryId],
  );
  const productFilterCount = (filterActive ? 1 : 0) + (filterCategoryId ? 1 : 0);

  const backToListPath = listStateQuery ? `${ROUTES.products}?${listStateQuery}` : ROUTES.products;

  useEffect(() => {
    if (detailId || typeof window === 'undefined' || window.location.pathname !== ROUTES.products) {
      return;
    }
    const desiredSearch = listStateQuery ? `?${listStateQuery}` : '';
    if (window.location.search !== desiredSearch) {
      window.history.replaceState(null, '', `${ROUTES.products}${desiredSearch}`);
    }
  }, [detailId, listStateQuery]);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [catRes, prodRes] = await Promise.all([
          apiClient.productCategories(
            {
              search: tab === 'categories' ? search.trim() || undefined : undefined,
              per_page: 100,
            },
            signal,
          ),
          apiClient.products(
            {
              search: tab === 'products' ? search.trim() || undefined : undefined,
              is_active: filterActive !== '' ? filterActive : undefined,
              per_page: 100,
            },
            signal,
          ),
        ]);
        if (!signal?.aborted) {
          setCategories(catRes?.items ?? []);
          setProducts(prodRes?.items ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(
            err instanceof ApiError ? err.message : 'Gagal memuat katalog produk pertanian.',
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [tab, search, filterActive],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => void loadData(controller.signal), 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadData]);

  const loadProductDetail = useCallback(async (targetId: string, signal?: AbortSignal) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await apiClient.productDetail(targetId, signal);
      if (!signal?.aborted) {
        setDetailProduct(data);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!signal?.aborted) {
        setDetailError(
          err instanceof ApiError ? err.message : 'Gagal memuat detail produk pertanian.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setDetailLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!detailId) {
      setDetailProduct(null);
      setDetailError(null);
      setUsageEntries([]);
      setUsageError(null);
      setShowDeleteProduct(false);
      return;
    }
    const cached = products.find((p) => p.id === detailId) ?? null;
    if (cached) {
      setDetailProduct((prev) => (prev?.id === detailId ? prev : cached));
    }
    const controller = new AbortController();
    void loadProductDetail(detailId, controller.signal);
    return () => controller.abort();
  }, [detailId, loadProductDetail]);

  const activeProduct = useMemo(() => {
    if (!detailId) return null;
    if (detailProduct?.id === detailId) return detailProduct;
    return products.find((p) => p.id === detailId) ?? null;
  }, [detailId, detailProduct, products]);

  useEffect(() => {
    if (!detailId || !activeProduct || !canViewActivities) {
      setUsageEntries([]);
      setUsageError(null);
      setUsageLoading(false);
      return;
    }
    const controller = new AbortController();
    setUsageLoading(true);
    setUsageError(null);
    Promise.all([
      apiClient.activities('fertilization', { per_page: 50 }, controller.signal),
      apiClient.activities('spraying', { per_page: 50 }, controller.signal),
    ])
      .then(([fertRes, sprayRes]) => {
        if (controller.signal.aborted) return;
        const combined = [
          ...collectProductUsage('Pemupukan', fertRes?.items ?? [], activeProduct),
          ...collectProductUsage('Penyemprotan', sprayRes?.items ?? [], activeProduct),
        ].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
        setUsageEntries(combined.slice(0, 10));
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setUsageError('Riwayat pemakaian aktivitas belum dapat dimuat.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setUsageLoading(false);
        }
      });

    return () => controller.abort();
  }, [detailId, activeProduct?.id, activeProduct?.name, canViewActivities]);

  function openProductDetail(item: AgriculturalProductItem) {
    setFeedback(null);
    setDetailError(null);
    setDetailProduct(item);
    const params = new URLSearchParams(listStateQuery);
    params.set('detail', item.id);
    onNavigate(`${ROUTES.products}?${params.toString()}`);
  }

  function openCreateProduct() {
    setEditingProduct(null);
    setProdName('');
    setProdCategoryId(categories[0]?.id ?? '');
    setProdBrand('');
    setProdIngredient('');
    setProdUnit('gram');
    setProdDesc('');
    setProdActive(true);
    setFormError(null);
    setShowProductForm(true);
  }

  function openEditProduct(item: AgriculturalProductItem) {
    setEditingProduct(item);
    setProdName(item.name);
    setProdCategoryId(item.category_id ?? item.category?.id ?? '');
    setProdBrand(item.brand ?? '');
    setProdIngredient(item.active_ingredient ?? '');
    setProdUnit(item.unit ?? 'gram');
    setProdDesc(item.description ?? '');
    setProdActive(item.is_active !== false);
    setFormError(null);
    setShowProductForm(true);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!prodName.trim()) {
      setFormError('Nama produk wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        category_id: prodCategoryId || null,
        name: prodName.trim(),
        brand: prodBrand.trim() || undefined,
        active_ingredient: prodIngredient.trim() || undefined,
        unit: prodUnit.trim() || 'gram',
        description: prodDesc.trim() || undefined,
        is_active: prodActive,
      };
      if (editingProduct) {
        const updated = await apiClient.updateProduct(editingProduct.id, payload);
        setDetailProduct((prev) => (prev?.id === editingProduct.id ? updated : prev));
        setFeedback(`Produk "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createProduct(payload);
        setFeedback(`Produk "${payload.name}" berhasil ditambahkan.`);
      }
      setShowProductForm(false);
      void loadData();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'Gagal menyimpan produk pertanian.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteProduct() {
    if (!activeProduct) return;
    setDeletingProduct(true);
    setDetailError(null);
    try {
      await apiClient.deleteProduct(activeProduct.id);
      setShowDeleteProduct(false);
      setFeedback('Data dipindahkan ke Data Terhapus.');
      void loadData();
      onNavigate(backToListPath);
    } catch (err) {
      setShowDeleteProduct(false);
      setDetailError(
        err instanceof ApiError
          ? err.message
          : 'Produk sudah dipakai pada riwayat aktivitas. Ubah status menjadi Nonaktif sebagai gantinya.',
      );
    } finally {
      setDeletingProduct(false);
    }
  }

  function openCreateCategory() {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCatActive(true);
    setFormError(null);
    setShowCatForm(true);
  }

  function openEditCategory(item: ProductCategoryItem) {
    setEditingCategory(item);
    setCatName(item.name);
    setCatDesc(item.description ?? '');
    setCatActive(item.is_active !== false);
    setFormError(null);
    setShowCatForm(true);
  }

  async function handleSaveCategory(e: FormEvent) {
    e.preventDefault();
    if (!catName.trim()) {
      setFormError('Nama kategori wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: catName.trim(),
        description: catDesc.trim() || undefined,
        is_active: catActive,
      };
      if (editingCategory) {
        await apiClient.updateProductCategory(editingCategory.id, payload);
        setFeedback(`Kategori "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createProductCategory(payload);
        setFeedback(`Kategori "${payload.name}" berhasil ditambahkan.`);
      }
      setShowCatForm(false);
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan kategori produk.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!deletingCategoryTarget) return;
    setDeletingCategory(true);
    setError(null);
    try {
      await apiClient.deleteProductCategory(deletingCategoryTarget.id);
      setFeedback(`Kategori "${deletingCategoryTarget.name}" dipindahkan ke Data Terhapus.`);
      setDeletingCategoryTarget(null);
      void loadData();
    } catch (err) {
      setDeletingCategoryTarget(null);
      setError(
        err instanceof ApiError ? err.message : 'Kategori masih memiliki produk terdaftar.',
      );
    } finally {
      setDeletingCategory(false);
    }
  }

  return (
    <AdminLayout
      activePage="products"
      breadcrumbTitle={
        detailId
          ? activeProduct
            ? `Produk Pertanian / ${activeProduct.name}`
            : 'Detail Produk Pertanian'
          : 'Produk Pertanian'
      }
      onNavigate={onNavigate}
    >
      {detailId ? (
        <>
          {feedback && (
            <div className="alert-box alert-box--info" role="status">
              <span className="alert-icon" aria-hidden="true">
                ✓
              </span>
              <span>{feedback}</span>
            </div>
          )}

          {detailError && (
            <div
              className="alert-box alert-box--error"
              role="alert"
              style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="alert-icon" aria-hidden="true">
                  !
                </span>
                <span>{detailError}</span>
              </div>
              {!activeProduct && (
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => onNavigate(backToListPath)}
                >
                  Kembali ke daftar
                </button>
              )}
            </div>
          )}

          {detailLoading && !activeProduct ? (
            <div className="card" role="status">
              <p className="text-body text-secondary">Memuat detail produk pertanian…</p>
            </div>
          ) : activeProduct ? (
            <>
              <section className="card" aria-labelledby="product-detail-title">
                <nav className="breadcrumb-trail" aria-label="Jejak katalog produk">
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onNavigate(backToListPath)}
                  >
                    Produk Pertanian
                  </button>
                  <span aria-hidden="true">/</span>
                  <span>{activeProduct.name}</span>
                </nav>

                <div className="page-header-row">
                  <div>
                    <span
                      className={
                        activeProduct.is_active !== false
                          ? 'status-badge status-badge--success'
                          : 'status-badge'
                      }
                    >
                      <span aria-hidden="true">
                        {activeProduct.is_active !== false ? '✓' : '○'}
                      </span>
                      <span>{activeProduct.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                    </span>
                    <h1 id="product-detail-title" className="page-title" style={{ marginTop: 8 }}>
                      {activeProduct.name}
                    </h1>
                    <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                      Kategori:{' '}
                      <strong>{activeProduct.category?.name ?? 'Belum tersedia'}</strong>
                    </p>
                  </div>

                  {canManage && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`Edit Produk ${activeProduct.name}`}
                        onClick={() => openEditProduct(activeProduct)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        aria-label={`Hapus Produk ${activeProduct.name}`}
                        onClick={() => setShowDeleteProduct(true)}
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>

                <div className="meta-grid" style={{ marginTop: 18 }}>
                  <div className="meta-tile">
                    <span className="meta-tile-label">Kategori</span>
                    <span className="meta-tile-value">
                      {activeProduct.category?.name ?? 'Belum tersedia'}
                    </span>
                  </div>
                  <div className="meta-tile">
                    <span className="meta-tile-label">Merek</span>
                    <span className="meta-tile-value">
                      {activeProduct.brand || 'Belum tercatat'}
                    </span>
                  </div>
                  <div className="meta-tile">
                    <span className="meta-tile-label">Bahan Aktif</span>
                    <span className="meta-tile-value">
                      {activeProduct.active_ingredient || 'Belum tercatat'}
                    </span>
                  </div>
                  <div className="meta-tile">
                    <span className="meta-tile-label">Satuan Dosis</span>
                    <span className="meta-tile-value">
                      {activeProduct.unit || 'Belum tersedia'}
                    </span>
                  </div>
                </div>

                <div className="meta-grid" style={{ marginTop: 16 }}>
                  <div className="meta-tile">
                    <span className="meta-tile-label">Deskripsi</span>
                    <span className="meta-tile-value">
                      {activeProduct.description || 'Belum tercatat'}
                    </span>
                  </div>
                </div>
              </section>

              {canViewActivities && (
                <section className="card" aria-labelledby="product-usage-heading">
                  <div className="page-header-row">
                    <div>
                      <h2 id="product-usage-heading" className="panel-heading">
                        Pemakaian pada Catatan Aktivitas
                      </h2>
                      <p className="panel-sub">
                        Riwayat terbaru catatan pemupukan dan penyemprotan dalam cakupan akses Anda
                        yang memakai produk ini.
                      </p>
                    </div>
                  </div>

                  {usageLoading ? (
                    <p className="text-body text-secondary" style={{ marginTop: 14 }}>
                      Memuat riwayat pemakaian produk…
                    </p>
                  ) : usageError ? (
                    <div
                      className="alert-box alert-box--error"
                      role="alert"
                      style={{ marginTop: 14 }}
                    >
                      <span className="alert-icon" aria-hidden="true">
                        !
                      </span>
                      <span>{usageError}</span>
                    </div>
                  ) : usageEntries.length === 0 ? (
                    <div className="empty-state" style={{ marginTop: 16 }}>
                      <strong>Belum tercatat pada riwayat aktivitas terbaru</strong>
                      <p>
                        Pemakaian pada catatan pemupukan atau penyemprotan akan muncul di sini
                        setelah dicatat.
                      </p>
                    </div>
                  ) : (
                    <div
                      className="table-wrap"
                      tabIndex={0}
                      role="region"
                      aria-labelledby="product-usage-heading"
                      style={{ marginTop: 16 }}
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Tanggal</th>
                            <th scope="col">Jenis Aktivitas</th>
                            <th scope="col">Kebun / Pohon</th>
                            <th scope="col">Dosis</th>
                            <th scope="col">Pencatat</th>
                          </tr>
                        </thead>
                        <tbody>
                          {usageEntries.map((u) => (
                            <tr key={u.key}>
                              <td>{u.date ? formatDateId(u.date) : '—'}</td>
                              <td>{u.kindLabel}</td>
                              <td>{u.targetLabel}</td>
                              <td>{u.dosageLabel}</td>
                              <td>{u.recorderName}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : null}
        </>
      ) : (
        <section className="card">
          <div
            className="tab-strip tab-strip--scroll"
            role="tablist"
            aria-label="Katalog produk dan kategori"
            style={{ marginTop: 0, marginBottom: 14 }}
            onKeyDown={(e) => {
              if (
                e.key !== 'ArrowRight' &&
                e.key !== 'ArrowLeft' &&
                e.key !== 'Home' &&
                e.key !== 'End'
              ) {
                return;
              }
              const tabs = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
              );
              const idx = tabs.indexOf(document.activeElement as HTMLButtonElement);
              if (idx === -1) return;
              e.preventDefault();
              const next =
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? tabs.length - 1
                    : e.key === 'ArrowRight'
                      ? (idx + 1) % tabs.length
                      : (idx - 1 + tabs.length) % tabs.length;
              tabs[next]?.focus();
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'products'}
              className={tab === 'products' ? 'tab-btn is-active' : 'tab-btn'}
              onClick={() => setTab('products')}
            >
              Produk Pertanian ({formatNumberId(visibleProducts.length)})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'categories'}
              className={tab === 'categories' ? 'tab-btn is-active' : 'tab-btn'}
              onClick={() => setTab('categories')}
            >
              Kategori Produk ({formatNumberId(categories.length)})
            </button>
          </div>

          <div className="page-header-row">
            <div>
              <h1 className="page-title">Produk Pertanian</h1>
              <p className="text-body text-secondary">
                Master pupuk, pestisida, dan sarana perawatan yang dipakai pada pencatatan aktivitas
                kebun.
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={tab === 'products' ? openCreateProduct : openCreateCategory}
              >
                {tab === 'products' ? 'Tambah Produk' : 'Tambah Kategori'}
              </button>
            )}
          </div>

          <search
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            <input
              type="search"
              aria-label="Cari produk atau kategori"
              className="field-input search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'products' ? 'Cari nama, merek, bahan aktif…' : 'Cari kategori…'
              }
            />
            {tab === 'products' && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                aria-controls="products-filter-panel"
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{productFilterCount > 0 ? ` (${productFilterCount})` : ''}
              </button>
            )}
          </search>

          {tab === 'products' && showFilters && (
            <div
              id="products-filter-panel"
              className="filter-panel"
              role="region"
              aria-label="Filter produk pertanian"
              style={{ marginTop: 12 }}
            >
              <div className="field">
                <label htmlFor="prod-category-filter" className="field-label">
                  Kategori Produk
                </label>
                <select
                  id="prod-category-filter"
                  className="field-input"
                  value={filterCategoryId}
                  onChange={(e) => setFilterCategoryId(e.target.value)}
                >
                  <option value="">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="prod-status-filter" className="field-label">
                  Status Produk
                </label>
                <select
                  id="prod-status-filter"
                  className="field-input"
                  value={filterActive}
                  onChange={(e) => setFilterActive(e.target.value)}
                >
                  <option value="">Semua Status</option>
                  <option value="true">Aktif</option>
                  <option value="false">Nonaktif</option>
                </select>
              </div>
              <div
                className="field"
                style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-compact"
                  disabled={!filterActive && !filterCategoryId}
                  onClick={() => {
                    setFilterActive('');
                    setFilterCategoryId('');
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

          {tab === 'products' && productFilterCount > 0 && (
            <div className="active-chips-row" aria-label="Filter aktif">
              {filterCategoryId && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => setFilterCategoryId('')}
                >
                  <span>
                    Kategori:{' '}
                    {categories.find((c) => c.id === filterCategoryId)?.name ?? 'Terpilih'}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {filterActive && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => setFilterActive('')}
                >
                  <span>Status: {filterActive === 'true' ? 'Aktif' : 'Nonaktif'}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
              <span className="alert-icon" aria-hidden="true">
                ✓
              </span>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="alert-icon" aria-hidden="true">
                  !
                </span>
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadData()}
              >
                Coba lagi
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat katalog…
            </p>
          ) : tab === 'products' ? (
            visibleProducts.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 20 }}>
                {search.trim() || productFilterCount > 0 ? (
                  <>
                    <strong>Tidak ada produk yang cocok</strong>
                    <p>Ubah kata kunci pencarian atau hapus filter kategori/status produk.</p>
                    <div style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setSearch('');
                          setFilterActive('');
                          setFilterCategoryId('');
                        }}
                      >
                        Reset semua
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <strong>Belum ada produk pertanian</strong>
                    <p>
                      Tambahkan produk agar dapat dipilih pada catatan pemupukan atau penyemprotan.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <>
                <div
                  className="table-wrap territory-desktop-table"
                  tabIndex={0}
                  role="region"
                  aria-label="Daftar produk pertanian"
                  style={{ marginTop: 20 }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Nama Produk</th>
                        <th scope="col">Kategori</th>
                        <th scope="col">Merek / Bahan Aktif</th>
                        <th scope="col">Satuan</th>
                        <th scope="col">Status</th>
                        <th scope="col">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleProducts.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <button
                              type="button"
                              className="table-primary-link"
                              onClick={() => openProductDetail(p)}
                            >
                              {p.name}
                            </button>
                            {p.description && (
                              <div className="text-sm text-secondary">{p.description}</div>
                            )}
                          </td>
                          <td>{p.category?.name ?? 'Belum tersedia'}</td>
                          <td>
                            <div>{p.brand || 'Belum tercatat'}</div>
                            {p.active_ingredient && (
                              <div className="text-sm text-secondary">
                                Bahan aktif: {p.active_ingredient}
                              </div>
                            )}
                          </td>
                          <td>{p.unit || '—'}</td>
                          <td>
                            <span
                              className={
                                p.is_active !== false
                                  ? 'status-badge status-badge--success'
                                  : 'status-badge'
                              }
                            >
                              <span aria-hidden="true">{p.is_active !== false ? '✓' : '○'}</span>
                              <span>{p.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Selengkapnya Produk ${p.name}`}
                              onClick={() => openProductDetail(p)}
                            >
                              Selengkapnya
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="territory-mobile-list" style={{ marginTop: 16 }}>
                  {visibleProducts.map((p) => (
                    <article key={p.id} className="garden-mobile-card">
                      <div className="garden-mobile-head">
                        <div>
                          <h2 className="garden-mobile-title">{p.name}</h2>
                          <p className="text-sm text-secondary">
                            {p.category?.name ?? 'Tanpa kategori'}
                            {p.brand ? ` • ${p.brand}` : ''}
                          </p>
                        </div>
                        <span
                          className={
                            p.is_active !== false
                              ? 'status-badge status-badge--success'
                              : 'status-badge'
                          }
                        >
                          <span aria-hidden="true">{p.is_active !== false ? '✓' : '○'}</span>
                          <span>{p.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                        </span>
                      </div>
                      <p className="text-sm text-secondary">
                        Satuan: {p.unit || '—'}
                        {p.active_ingredient ? ` • Bahan aktif: ${p.active_ingredient}` : ''}
                      </p>
                      <div className="garden-mobile-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          aria-label={`Selengkapnya Produk ${p.name}`}
                          onClick={() => openProductDetail(p)}
                        >
                          Selengkapnya
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )
          ) : categories.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada kategori produk</strong>
              <p>Tambahkan kategori untuk mengelompokkan pupuk dan sarana pertanian.</p>
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Daftar kategori produk"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Kategori</th>
                    <th scope="col">Deskripsi</th>
                    <th scope="col">Jumlah Produk</th>
                    <th scope="col">Status</th>
                    {canManage && <th scope="col">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                      </td>
                      <td>{c.description || 'Belum tersedia'}</td>
                      <td>{formatNumberId(c.products_count ?? 0)} produk</td>
                      <td>
                        <span
                          className={
                            c.is_active !== false
                              ? 'status-badge status-badge--success'
                              : 'status-badge'
                          }
                        >
                          <span aria-hidden="true">{c.is_active !== false ? '✓' : '○'}</span>
                          <span>{c.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                        </span>
                      </td>
                      {canManage && (
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Edit Kategori ${c.name}`}
                              onClick={() => openEditCategory(c)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-compact"
                              aria-label={`Hapus Kategori ${c.name}`}
                              onClick={() => setDeletingCategoryTarget(c)}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ModalDialog
        open={showProductForm}
        titleId="prod-form-title"
        onClose={() => setShowProductForm(false)}
        busy={saving}
        wide
      >
        <h2 id="prod-form-title">
          {editingProduct ? 'Edit Produk Pertanian' : 'Tambah Produk Pertanian'}
        </h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">
              !
            </span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSaveProduct} className="auth-form">
          <div className="form-grid-2">
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="pf-name" className="field-label">
                  Nama Produk
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <input
                id="pf-name"
                type="text"
                className="field-input"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Contoh: NPK Mutiara 16-16-16"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="pf-cat" className="field-label">
                Kategori
              </label>
              <select
                id="pf-cat"
                className="field-input"
                value={prodCategoryId}
                onChange={(e) => setProdCategoryId(e.target.value)}
              >
                <option value="">-- Tanpa Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pf-brand" className="field-label">
                Merek (Opsional)
              </label>
              <input
                id="pf-brand"
                type="text"
                className="field-input"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pf-unit" className="field-label">
                Satuan Dosis
              </label>
              <input
                id="pf-unit"
                type="text"
                className="field-input"
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                placeholder="gram / kg / ml / liter"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="pf-ing" className="field-label">
              Bahan Aktif (Opsional)
            </label>
            <input
              id="pf-ing"
              type="text"
              className="field-input"
              value={prodIngredient}
              onChange={(e) => setProdIngredient(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pf-desc" className="field-label">
              Deskripsi (Opsional)
            </label>
            <input
              id="pf-desc"
              type="text"
              className="field-input"
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
            />
          </div>
          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={prodActive}
              onChange={(e) => setProdActive(e.target.checked)}
            />
            <span>Produk aktif (dapat dipilih untuk pencatatan baru)</span>
          </label>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowProductForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan produk'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showDeleteProduct && Boolean(activeProduct)}
        titleId="product-delete-title"
        onClose={() => setShowDeleteProduct(false)}
        busy={deletingProduct}
      >
        <h2 id="product-delete-title">Pindahkan Produk ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Produk <strong>{activeProduct?.name}</strong> akan dipindahkan ke Data Terhapus. Data
          dapat dipulihkan oleh Super Admin sesuai kebijakan sistem.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deletingProduct}
            onClick={() => setShowDeleteProduct(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deletingProduct}
            onClick={() => void handleConfirmDeleteProduct()}
          >
            {deletingProduct ? 'Memindahkan…' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={showCatForm}
        titleId="cat-form-title"
        onClose={() => setShowCatForm(false)}
        busy={saving}
      >
        <h2 id="cat-form-title">
          {editingCategory ? 'Edit Kategori Produk' : 'Tambah Kategori Produk'}
        </h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">
              !
            </span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSaveCategory} className="auth-form">
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="cf-name" className="field-label">
                Nama Kategori
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <input
              id="cf-name"
              type="text"
              className="field-input"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Contoh: Pupuk Makro"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="cf-desc" className="field-label">
              Deskripsi (Opsional)
            </label>
            <input
              id="cf-desc"
              type="text"
              className="field-input"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </div>
          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={catActive}
              onChange={(e) => setCatActive(e.target.checked)}
            />
            <span>Kategori aktif</span>
          </label>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowCatForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan kategori'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(deletingCategoryTarget)}
        titleId="category-delete-title"
        onClose={() => setDeletingCategoryTarget(null)}
        busy={deletingCategory}
      >
        <h2 id="category-delete-title">Pindahkan Kategori ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Kategori <strong>{deletingCategoryTarget?.name}</strong> akan dipindahkan ke Data
          Terhapus. Data dapat dipulihkan oleh Super Admin sesuai kebijakan sistem.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deletingCategory}
            onClick={() => setDeletingCategoryTarget(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deletingCategory}
            onClick={() => void handleConfirmDeleteCategory()}
          >
            {deletingCategory ? 'Memindahkan…' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
