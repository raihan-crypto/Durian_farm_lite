import {
  computePaperLayout,
  ID1_LABEL_SPEC,
  PAPER_SIZE_OPTIONS,
  type PaperSizeKey,
  SAFE_EDGE_MARGIN_MM,
} from '../utils/qrPrintSheet';

interface QrPaperSettingsProps {
  paperSize: PaperSizeKey;
  onPaperSizeChange: (paperSize: PaperSizeKey) => void;
  edgeMarginMm: number;
  onEdgeMarginChange: (edgeMarginMm: number) => void;
  totalLabels: number;
  idPrefix: string;
  compact?: boolean;
}

export function QrPaperSettings({
  paperSize,
  onPaperSizeChange,
  edgeMarginMm,
  onEdgeMarginChange,
  totalLabels,
  idPrefix,
  compact = false,
}: QrPaperSettingsProps) {
  const layout = computePaperLayout(paperSize, totalLabels, edgeMarginMm);
  const paperSelectId = `${idPrefix}-paper-size`;
  const marginSelectId = `${idPrefix}-edge-margin`;

  const remainderText =
    layout.totalPages === 0
      ? 'Belum ada label siap cetak'
      : layout.lastPageCount === layout.perPage
        ? `${layout.totalPages} halaman penuh (${layout.perPage}/halaman)`
        : `Halaman terakhir terisi ${layout.lastPageCount} dari ${layout.perPage} slot`;

  return (
    <div className={compact ? 'qr-paper-settings is-compact' : 'qr-paper-settings'}>
      <div className="qr-paper-controls">
        <div className="qr-paper-field">
          <label htmlFor={paperSelectId} className="qr-paper-field-label">
            Ukuran Kertas
          </label>
          <select
            id={paperSelectId}
            className="field-input field-select"
            value={paperSize}
            onChange={(e) => onPaperSizeChange(e.target.value as PaperSizeKey)}
          >
            {PAPER_SIZE_OPTIONS.map((spec) => (
              <option key={spec.key} value={spec.key}>
                {spec.label}
              </option>
            ))}
          </select>
        </div>

        <div className="qr-paper-field">
          <label htmlFor={marginSelectId} className="qr-paper-field-label">
            Area Tepi Printer
          </label>
          <select
            id={marginSelectId}
            className="field-input field-select"
            value={String(edgeMarginMm)}
            onChange={(e) => onEdgeMarginChange(Number(e.target.value))}
          >
            <option value={String(SAFE_EDGE_MARGIN_MM)}>Margin aman printer (5 mm)</option>
            <option value="0">Tanpa tepi / Borderless (0 mm)</option>
          </select>
        </div>
      </div>

      <div className="qr-paper-summary" aria-live="polite">
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Kertas &amp; Dimensi</span>
          <strong>
            {layout.paper.name} · {layout.pageWidthMm} × {layout.pageHeightMm} mm
          </strong>
        </div>
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Orientasi</span>
          <strong>
            {layout.orientationLabel} ({layout.columns} × {layout.rows})
          </strong>
        </div>
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Kapasitas / Halaman</span>
          <strong>{layout.perPage} label</strong>
        </div>
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Total &amp; Halaman</span>
          <strong>
            {layout.totalLabels} label · {layout.totalPages} halaman
          </strong>
        </div>
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Susunan Halaman</span>
          <strong>{remainderText}</strong>
        </div>
        <div className="qr-paper-summary-item">
          <span className="qr-paper-summary-label">Kartu &amp; Jarak</span>
          <strong>
            {ID1_LABEL_SPEC.widthMm.toFixed(2).replace('.', ',')} ×{' '}
            {ID1_LABEL_SPEC.heightMm.toFixed(2).replace('.', ',')} mm · Jarak 0 mm
          </strong>
        </div>
      </div>

      <p className="qr-paper-note">
        Cetak pada skala <strong>100% (ukuran sebenarnya)</strong>, pilih ukuran kertas yang sama di
        dialog cetak, nonaktifkan <em>Fit to page</em> serta header/footer peramban.
        {layout.edgeMarginMm === 0
          ? ' Mode tanpa tepi (0 mm) memerlukan dukungan borderless printer; jika tidak mendukung, tepi halaman dapat terpotong.'
          : ' Sebagian tepi halaman bergantung pada batas area cetak printer.'}
        {layout.paper.note ? ` ${layout.paper.note}` : ''}
      </p>
    </div>
  );
}
