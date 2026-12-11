import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import type { AgriculturalProductItem, ProductCategoryItem } from '../types/api';
import { formatNumberId } from '../utils/format';

interface ProductsPageProps {
  onNavigate: (path: string) => void;
}

/**
 * Kategori & Produk Pertanian per PRD_SISTEM_DURIAN_FARM §4.5 & PRODUCT_DESIGN_SPEC §6:
 * - Tab terpisah untuk Produk Pertanian & Kategori Produk agar tidak membingungkan.
 * - Menampilkan nama, kategori, merek, bahan aktif, satuan, dan status aktif/nonaktif.
 * - Mematuhi dependency guard saat hapus (menyarankan nonaktifkan bila sudah terpakai).
 */
export function ProductsPage({ onNavigate }: ProductsPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('products.manage');

  const [tab, setTab] = useState<'products' | 'categories'>('products');
  const [products, setProducts] = useState<AgriculturalProductItem[]>([]);
  const [categories, setCategories] = useState<ProductCategoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [filterActive, setFilterActive] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Product modal
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AgriculturalProductItem | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodIngredient, setProdIngredient] = useState('');
  const [prodUnit, setProdUnit] = useState('gram');
  const [prodDesc, setProdDesc] = useState('');
  const [prodActive, setProdActive] = useState(true);

  // Category modal
  const [showCatForm, setShowCatForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ProductCategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catActive, setCatActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [catRes, prodRes] = await Promise.all([
          apiClient.productCategories({ search: tab === 'categories' ? search.trim() || undefined : undefined, per_page: 100 }, signal),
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
          setError(err instanceof ApiError ? err.message : 'Gagal memuat katalog produk pertanian.');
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
        await apiClient.updateProduct(editingProduct.id, payload);
        setFeedback(`Produk "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createProduct(payload);
        setFeedback(`Produk "${payload.name}" berhasil ditambahkan.`);
      }
      setShowProductForm(false);
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan produk pertanian.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(item: AgriculturalProductItem) {
    setError(null);
    try {
      await apiClient.deleteProduct(item.id);
      setFeedback(`Produk "${item.name}" berhasil dihapus.`);
      void loadData();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Produk sudah dipakai pada riwayat aktivitas. Ubah status menjadi Nonaktif sebagai gantinya.',
      );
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

  async function handleDeleteCategory(item: ProductCategoryItem) {
    setError(null);
    try {
      await apiClient.deleteProductCategory(item.id);
      setFeedback(`Kategori "${item.name}" berhasil dihapus.`);
      void loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Kategori masih memiliki produk terdaftar.');
    }
  }

  return (
    <AdminLayout
      activePage="products"
      breadcrumbTitle="Produk Pertanian"
      onNavigate={onNavigate}
    >
      <section className="card">
        <div className="page-header-row">
          <div>
            <h1 className="page-title">Produk Pertanian</h1>
            <p className="text-body text-secondary">
              Master pupuk, pestisida, dan sarana perawatan yang dipakai pada pencatatan aktivitas kebun.
            </p>
          </div>
          <div className="page-header-actions">
            <input
              type="search"
              aria-label="Cari produk atau kategori"
              className="field-input search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'products' ? 'Cari nama, merek, bahan aktif…' : 'Cari kategori…'}
            />
            {tab === 'products' && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{filterActive ? ' (1)' : ''}
              </button>
            )}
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
        </div>

        {tab === 'products' && showFilters && (
          <div className="filter-panel" aria-label="Filter produk pertanian">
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
            <div className="field" style={{ alignSelf: 'end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!filterActive}
                onClick={() => setFilterActive('')}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {tab === 'products' && filterActive && (
          <div className="active-chips-row">
            <button
              type="button"
              className="filter-chip"
              onClick={() => setFilterActive('')}
            >
              <span>Status: {filterActive === 'true' ? 'Aktif' : 'Nonaktif'}</span>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )}

        <div className="tab-strip" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'products'}
            className={tab === 'products' ? 'tab-btn is-active' : 'tab-btn'}
            onClick={() => setTab('products')}
          >
            Produk Pertanian ({formatNumberId(products.length)})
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
            Memuat katalog…
          </p>
        ) : tab === 'products' ? (
          products.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada produk pertanian</strong>
              <p>Tambahkan produk agar dapat dipilih pada catatan pemupukan atau penyemprotan.</p>
            </div>
          ) : (
            <div className="table-wrap" style={{ marginTop: 20 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nama Produk</th>
                    <th>Kategori</th>
                    <th>Merek / Bahan Aktif</th>
                    <th>Satuan</th>
                    <th>Status</th>
                    {canManage && <th>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        {p.description && <div className="text-sm text-secondary">{p.description}</div>}
                      </td>
                      <td>{p.category?.name ?? 'Belum tersedia'}</td>
                      <td>
                        <div>{p.brand || 'Belum tercatat'}</div>
                        {p.active_ingredient && (
                          <div className="text-sm text-secondary">Bahan aktif: {p.active_ingredient}</div>
                        )}
                      </td>
                      <td>{p.unit || '-'}</td>
                      <td>
                        <span
                          className={
                            p.is_active !== false ? 'status-badge status-badge--success' : 'status-badge'
                          }
                        >
                          <span>{p.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                        </span>
                      </td>
                      {canManage && (
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              onClick={() => openEditProduct(p)}
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-compact"
                              onClick={() => void handleDeleteProduct(p)}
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
          )
        ) : categories.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Belum ada kategori produk</strong>
            <p>Tambahkan kategori untuk mengelompokkan pupuk dan sarana pertanian.</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 20 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Kategori</th>
                  <th>Deskripsi</th>
                  <th>Jumlah Produk</th>
                  <th>Status</th>
                  {canManage && <th>Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.description || 'Belum tersedia'}</td>
                    <td>{formatNumberId(c.products_count ?? 0)} produk</td>
                    <td>
                      <span
                        className={
                          c.is_active !== false ? 'status-badge status-badge--success' : 'status-badge'
                        }
                      >
                        <span>{c.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                      </span>
                    </td>
                    {canManage && (
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            onClick={() => openEditCategory(c)}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-compact"
                            onClick={() => void handleDeleteCategory(c)}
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

      {showProductForm && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="prod-form-title">
          <div className="modal-card modal-card--wide">
            <h2 id="prod-form-title">{editingProduct ? 'Ubah Produk Pertanian' : 'Tambah Produk Pertanian'}</h2>
            {formError && (
              <div className="alert-box alert-box--error" role="alert">
                <span className="alert-icon" aria-hidden="true">!</span>
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={handleSaveProduct} className="auth-form">
              <div className="form-grid-2">
                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="pf-name" className="field-label">Nama Produk</label>
                    <span className="field-required">Wajib</span>
                  </div>
                  <input
                    id="pf-name"
                    type="text"
                    className="field-input"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Contoh: NPK Mutiara 16-16-16"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-cat" className="field-label">Kategori</label>
                  <select
                    id="pf-cat"
                    className="field-input"
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                  >
                    <option value="">-- Tanpa Kategori --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="pf-brand" className="field-label">Merek (Opsional)</label>
                  <input
                    id="pf-brand"
                    type="text"
                    className="field-input"
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-unit" className="field-label">Satuan Dosis</label>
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
                <label htmlFor="pf-ing" className="field-label">Bahan Aktif (Opsional)</label>
                <input
                  id="pf-ing"
                  type="text"
                  className="field-input"
                  value={prodIngredient}
                  onChange={(e) => setProdIngredient(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="pf-desc" className="field-label">Deskripsi (Opsional)</label>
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
          </div>
        </div>
      )}

      {showCatForm && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cat-form-title">
          <div className="modal-card">
            <h2 id="cat-form-title">{editingCategory ? 'Ubah Kategori' : 'Tambah Kategori Produk'}</h2>
            {formError && (
              <div className="alert-box alert-box--error" role="alert">
                <span className="alert-icon" aria-hidden="true">!</span>
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={handleSaveCategory} className="auth-form">
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="cf-name" className="field-label">Nama Kategori</label>
                  <span className="field-required">Wajib</span>
                </div>
                <input
                  id="cf-name"
                  type="text"
                  className="field-input"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Contoh: Pupuk Makro"
                />
              </div>
              <div className="field">
                <label htmlFor="cf-desc" className="field-label">Deskripsi (Opsional)</label>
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
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
