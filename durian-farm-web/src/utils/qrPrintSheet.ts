export const ID1_LABEL_SPEC = {
  label: 'Kartu ID-1 Landscape (85,60 × 53,98 mm)',
  widthMm: 85.6,
  heightMm: 53.98,
  qrSizeMm: 43,
  gapMm: 1.2,
  codeFontMm: 11.5,
  qrRenderSizePx: 320,
} as const;

export type PaperSizeKey = 'A3' | 'A3_PLUS' | 'A4' | 'A5';

export type PageOrientation = 'portrait' | 'landscape';

export interface PaperSizeSpec {
  key: PaperSizeKey;
  name: string;
  label: string;
  widthMm: number;
  heightMm: number;
  dimensionsLabel: string;
  note?: string;
}

export const PAPER_SIZE_SPECS: Record<PaperSizeKey, PaperSizeSpec> = {
  A3: {
    key: 'A3',
    name: 'A3',
    label: 'A3 (297 × 420 mm)',
    widthMm: 297,
    heightMm: 420,
    dimensionsLabel: '297 × 420 mm',
  },
  A3_PLUS: {
    key: 'A3_PLUS',
    name: 'A3+',
    label: 'A3+ / Super A3 (329 × 483 mm)',
    widthMm: 329,
    heightMm: 483,
    dimensionsLabel: '329 × 483 mm',
    note: 'Ukuran A3+ bawaan aplikasi adalah 329 × 483 mm. Jika driver printer memakai ukuran A3+ berbeda, pilih ukuran khusus yang sesuai pada driver sebelum mencetak.',
  },
  A4: {
    key: 'A4',
    name: 'A4',
    label: 'A4 (210 × 297 mm)',
    widthMm: 210,
    heightMm: 297,
    dimensionsLabel: '210 × 297 mm',
  },
  A5: {
    key: 'A5',
    name: 'A5',
    label: 'A5 (148 × 210 mm)',
    widthMm: 148,
    heightMm: 210,
    dimensionsLabel: '148 × 210 mm',
  },
};

export const PAPER_SIZE_OPTIONS: PaperSizeSpec[] = [
  PAPER_SIZE_SPECS.A3,
  PAPER_SIZE_SPECS.A3_PLUS,
  PAPER_SIZE_SPECS.A4,
  PAPER_SIZE_SPECS.A5,
];

export const DEFAULT_PAPER_SIZE: PaperSizeKey = 'A4';
export const SAFE_EDGE_MARGIN_MM = 5;
export const DEFAULT_EDGE_MARGIN_MM = SAFE_EDGE_MARGIN_MM;

export interface ComputedPaperLayout {
  paper: PaperSizeSpec;
  orientation: PageOrientation;
  orientationLabel: 'Potret' | 'Lanskap';
  pageWidthMm: number;
  pageHeightMm: number;
  edgeMarginMm: number;
  usableWidthMm: number;
  usableHeightMm: number;
  columns: number;
  rows: number;
  perPage: number;
  totalLabels: number;
  totalPages: number;
  lastPageCount: number;
}

/**
 * Compute optimal sheet orientation and 0-mm-gap grid capacity for ID-1 landscape cards.
 * Tie-breaker: portrait wins when portrait and landscape hold the same label count.
 */
export function computePaperLayout(
  paperSize: PaperSizeKey = DEFAULT_PAPER_SIZE,
  totalLabels = 0,
  edgeMarginMm = DEFAULT_EDGE_MARGIN_MM,
): ComputedPaperLayout {
  const paper = PAPER_SIZE_SPECS[paperSize] ?? PAPER_SIZE_SPECS[DEFAULT_PAPER_SIZE];
  const margin = Number.isFinite(edgeMarginMm) ? Math.max(0, edgeMarginMm) : DEFAULT_EDGE_MARGIN_MM;
  const eps = 1e-6;

  const evalOrientation = (orientation: PageOrientation, pageW: number, pageH: number) => {
    const usableW = Math.max(0, Number((pageW - margin * 2).toFixed(2)));
    const usableH = Math.max(0, Number((pageH - margin * 2).toFixed(2)));
    const columns = Math.floor((usableW + eps) / ID1_LABEL_SPEC.widthMm);
    const rows = Math.floor((usableH + eps) / ID1_LABEL_SPEC.heightMm);
    return {
      orientation,
      pageWidthMm: pageW,
      pageHeightMm: pageH,
      usableWidthMm: usableW,
      usableHeightMm: usableH,
      columns,
      rows,
      perPage: columns * rows,
    };
  };

  const portrait = evalOrientation('portrait', paper.widthMm, paper.heightMm);
  const landscape = evalOrientation('landscape', paper.heightMm, paper.widthMm);
  const chosen = landscape.perPage > portrait.perPage ? landscape : portrait;
  const count = Math.max(0, Math.floor(totalLabels));
  const totalPages = count > 0 && chosen.perPage > 0 ? Math.ceil(count / chosen.perPage) : 0;
  const lastPageCount =
    count > 0 && chosen.perPage > 0 ? ((count - 1) % chosen.perPage) + 1 : 0;

  return {
    paper,
    orientation: chosen.orientation,
    orientationLabel: chosen.orientation === 'landscape' ? 'Lanskap' : 'Potret',
    pageWidthMm: chosen.pageWidthMm,
    pageHeightMm: chosen.pageHeightMm,
    edgeMarginMm: margin,
    usableWidthMm: chosen.usableWidthMm,
    usableHeightMm: chosen.usableHeightMm,
    columns: chosen.columns,
    rows: chosen.rows,
    perPage: chosen.perPage,
    totalLabels: count,
    totalPages,
    lastPageCount,
  };
}

export interface SplitPrintLabelCode {
  full: string;
  prefix: string;
  number: string;
}

/**
 * Split combined label short code (e.g. "VVV55" or "P07") into garden prefix + 2-digit sequence.
 * Combined value remains separator-free without spaces or newlines.
 */
export function splitPrintLabelCode(rawCode: string): SplitPrintLabelCode {
  const normalized = rawCode.trim().toUpperCase();
  const match = /^([A-Z]{1,8})(\d{2,})$/.exec(normalized);
  if (!match) {
    return { full: normalized, prefix: '', number: normalized };
  }
  return {
    full: normalized,
    prefix: match[1] ?? '',
    number: match[2] ?? '',
  };
}

/**
 * Physical mm typography sizes for two-line stacked label code on ID-1 card (85.60 x 53.98 mm):
 * - Top line: 1-3 uppercase garden prefix letters (single-line, scaled down slightly for 3 letters)
 * - Bottom line: 2-digit sequence (01-99) as dominant focal weight
 */
export function computeStackedCodeTypographyMm(prefix: string): { prefixMm: number; numberMm: number } {
  const len = Math.max(prefix.trim().length, 1);
  const prefixMm =
    len === 1 ? 11.5 : len === 2 ? 10.2 : len === 3 ? 8.4 : Math.max(5.0, Number((25.2 / len).toFixed(2)));
  return { prefixMm, numberMm: 15.6 };
}

export function computeStackedCodeTypographyCqw(prefix: string): { prefixCqw: number; numberCqw: number } {
  const { prefixMm, numberMm } = computeStackedCodeTypographyMm(prefix);
  return {
    prefixCqw: Number(((prefixMm / ID1_LABEL_SPEC.widthMm) * 100).toFixed(2)),
    numberCqw: Number(((numberMm / ID1_LABEL_SPEC.widthMm) * 100).toFixed(2)),
  };
}

/**
 * Scale single-line label code font when a non-stacked string is rendered directly.
 */
export function computeCodeFontSizeMm(code: string): number {
  const len = Math.max(code.trim().length, 4);
  return Math.min(ID1_LABEL_SPEC.codeFontMm, Number((44 / len).toFixed(2)));
}

export function computeCodePreviewFontCqw(code: string): number {
  return Number(((computeCodeFontSizeMm(code) / ID1_LABEL_SPEC.widthMm) * 100).toFixed(2));
}

export interface PrintableQrLabelInput {
  tree_id?: string;
  print_label_code?: string | null;
  is_active?: boolean;
  svg?: string | null;
}

export interface ValidatedPrintableLabel {
  code: string;
  svg: string;
}

export interface PreparedQrLabels {
  printable: ValidatedPrintableLabel[];
  skippedInactiveOrMissingQr: number;
  skippedMissingCode: number;
}

export interface QrLabelSheetOptions {
  paperSize?: PaperSizeKey;
  edgeMarginMm?: number;
  autoPrint?: boolean;
  targetWindow?: Window | null;
}

export interface QrPrintSheetOutcome {
  error: string | null;
  printedCount: number;
  skippedInactiveOrMissingQr: number;
  skippedMissingCode: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderStackedCodeHtml(rawCode: string): string {
  const { full, prefix, number } = splitPrintLabelCode(rawCode);
  if (prefix && number) {
    const { prefixMm, numberMm } = computeStackedCodeTypographyMm(prefix);
    return `<div class="label-code" aria-label="Kode label ${escapeHtml(full)}"><span class="label-code-prefix" style="font-size: ${prefixMm}mm">${escapeHtml(prefix)}</span><span class="label-code-num" style="font-size: ${numberMm}mm">${escapeHtml(number)}</span></div>`;
  }
  return `<div class="label-code" style="font-size: ${computeCodeFontSizeMm(full)}mm" aria-label="Kode label ${escapeHtml(full)}">${escapeHtml(full)}</div>`;
}

function paginateItems<T>(items: T[], perPage: number): T[][] {
  if (items.length === 0 || perPage <= 0) return [];
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }
  return pages;
}

/**
 * Filter items eligible for physical tree label printing (TREE_PRINTED_LABEL_SPEC).
 * Never fabricates a fallback short code when print_label_code is absent.
 */
export function preparePrintableQrLabels(items: PrintableQrLabelInput[]): PreparedQrLabels {
  const printable: ValidatedPrintableLabel[] = [];
  let skippedInactiveOrMissingQr = 0;
  let skippedMissingCode = 0;

  for (const item of items) {
    const svg = typeof item.svg === 'string' ? item.svg.trim() : '';
    const hasActiveQr = item.is_active !== false && svg.includes('<svg');
    if (!hasActiveQr) {
      skippedInactiveOrMissingQr += 1;
      continue;
    }

    const shortCode = typeof item.print_label_code === 'string' ? item.print_label_code.trim() : '';
    if (!shortCode) {
      skippedMissingCode += 1;
      continue;
    }

    printable.push({
      code: shortCode,
      svg,
    });
  }

  return {
    printable,
    skippedInactiveOrMissingQr,
    skippedMissingCode,
  };
}

/**
 * Build an HTML print sheet strictly matching TREE_PRINTED_LABEL_SPEC:
 * - ID-1 horizontal card: 85.60 x 53.98 mm (constant across all paper sizes)
 * - Paper sizes: A3, A3+ (329x483 mm), A4, A5 with automatic max-capacity orientation (portrait tie-breaker)
 * - 0 mm horizontal/vertical inter-label gap with single thin shared cut lines (0.2 mm)
 * - Prints ONLY the short tree code and QR SVG — no metadata, URL, or token.
 */
export function buildQrLabelSheetHtml(
  items: PrintableQrLabelInput[],
  options: QrLabelSheetOptions = {},
): { html: string; prepared: PreparedQrLabels; layout: ComputedPaperLayout } {
  const prepared = preparePrintableQrLabels(items);
  const { printable, skippedInactiveOrMissingQr, skippedMissingCode } = prepared;
  const paperSize: PaperSizeKey =
    options.paperSize && PAPER_SIZE_SPECS[options.paperSize] ? options.paperSize : DEFAULT_PAPER_SIZE;
  const edgeMarginMm =
    typeof options.edgeMarginMm === 'number' && Number.isFinite(options.edgeMarginMm)
      ? Math.max(0, options.edgeMarginMm)
      : DEFAULT_EDGE_MARGIN_MM;

  const layout = computePaperLayout(paperSize, printable.length, edgeMarginMm);
  const pages = paginateItems(printable, layout.perPage);
  const totalSkipped = skippedInactiveOrMissingQr + skippedMissingCode;

  const pagesHtml = pages
    .map((pageItems, pageIdx) => {
      const pageNum = pageIdx + 1;
      const isLast = pageNum === pages.length;
      const pageStatusText = isLast && pageItems.length < layout.perPage
        ? `${pageItems.length} dari ${layout.perPage} slot terisi (sisa halaman terakhir)`
        : `${pageItems.length} label (${layout.columns} kolom × ${layout.rows} baris)`;

      const cardsHtml = pageItems
        .map((it, idx) => {
          const col = idx % layout.columns;
          const row = Math.floor(idx / layout.columns);
          const classes = [
            'label-card',
            col === 0 ? 'has-left-cut' : '',
            row === 0 ? 'has-top-cut' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return `
            <article class="${classes}">
              <div class="label-group">
                <div class="label-qr" role="img" aria-label="QR Code pohon ${escapeHtml(it.code)}">${it.svg}</div>
                ${renderStackedCodeHtml(it.code)}
              </div>
            </article>`;
        })
        .join('');

      return `
      <section class="paper-page" data-page="${pageNum}" data-page-count="${pageItems.length}" aria-label="Halaman ${pageNum} dari ${pages.length}">
        <div class="paper-page-meta">
          <span><strong>Halaman ${pageNum} dari ${pages.length}</strong> · ${escapeHtml(pageStatusText)}</span>
          <span>${escapeHtml(layout.paper.name)} ${escapeHtml(layout.orientationLabel)} (${layout.pageWidthMm} × ${layout.pageHeightMm} mm)</span>
        </div>
        <div class="paper-grid" style="grid-template-columns: repeat(${layout.columns}, ${ID1_LABEL_SPEC.widthMm}mm); width: ${Number((layout.columns * ID1_LABEL_SPEC.widthMm).toFixed(2))}mm;">
          ${cardsHtml}
        </div>
      </section>`;
    })
    .join('');

  const skippedParts: string[] = [];
  if (skippedInactiveOrMissingQr > 0) {
    skippedParts.push(`${skippedInactiveOrMissingQr} QR nonaktif/belum tersedia`);
  }
  if (skippedMissingCode > 0) {
    skippedParts.push(`${skippedMissingCode} kode singkat belum tersedia`);
  }

  const skippedNoticeHtml =
    totalSkipped > 0
      ? `<p class="sheet-warning" role="status">${escapeHtml(
          `${totalSkipped} pohon dilewati (${skippedParts.join(', ')}). Label hanya dicetak untuk pohon dengan QR aktif dan kode singkat yang valid.`,
        )}</p>`
      : '';

  const paperOptionsHtml = PAPER_SIZE_OPTIONS.map(
    (spec) =>
      `<option value="${spec.key}"${spec.key === layout.paper.key ? ' selected' : ''}>${escapeHtml(spec.label)}</option>`,
  ).join('');

  const arrangementText =
    layout.totalPages === 0
      ? 'Belum ada label'
      : layout.lastPageCount === layout.perPage
        ? `Kiri ke kanan, atas ke bawah (${layout.totalPages} halaman penuh)`
        : `Kiri ke kanan, atas ke bawah · Halaman terakhir ${layout.lastPageCount}/${layout.perPage} slot`;

  const marginNoteText =
    layout.edgeMarginMm === 0
      ? 'Mode tanpa tepi (0 mm) membutuhkan dukungan borderless di driver printer. Jika printer tidak mendukung borderless, sebagian tepi halaman dapat terpotong.'
      : `Margin tepi halaman aman ${layout.edgeMarginMm} mm (area non-cetak printer tetap bergantung pada driver). Jarak antarlabel tetap 0 mm tanpa memperkecil kartu.`;

  const clientSpecsJson = JSON.stringify(
    PAPER_SIZE_OPTIONS.map((spec) => ({
      key: spec.key,
      name: spec.name,
      label: spec.label,
      widthMm: spec.widthMm,
      heightMm: spec.heightMm,
      dimensionsLabel: spec.dimensionsLabel,
      note: spec.note ?? '',
    })),
  );

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Label Fisik Pohon (${printable.length} Label · ${escapeHtml(layout.paper.name)})</title>
  <style id="dynamic-page-style">
    @page { size: ${layout.pageWidthMm}mm ${layout.pageHeightMm}mm; margin: ${layout.edgeMarginMm}mm; }
  </style>
  <style>
    * {
      box-sizing: border-box;
    }

    body {
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
      margin: 0;
      padding: 20px;
      background: #efefe9;
      color: #18201a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .sheet-head {
      max-width: 1120px;
      margin: 0 auto 18px;
      display: grid;
      gap: 14px;
      padding: 16px 18px;
      background: #ffffff;
      border: 1px solid #d6d9d0;
      border-radius: 10px;
    }

    .sheet-head-top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px 16px;
    }

    .sheet-head-meta {
      display: grid;
      gap: 4px;
      max-width: 680px;
    }

    .sheet-head-title {
      font-size: 1.05rem;
      font-weight: 700;
      margin: 0;
    }

    .sheet-head-sub {
      font-size: 0.875rem;
      color: #4a544c;
      margin: 0;
      line-height: 1.45;
    }

    .sheet-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 10px;
    }

    .control-field {
      display: grid;
      gap: 4px;
      font-size: 0.75rem;
      font-weight: 600;
      color: #4a544c;
    }

    .control-select {
      min-height: 40px;
      padding: 6px 10px;
      border: 1px solid #b8c0b6;
      border-radius: 6px;
      background: #ffffff;
      color: #18201a;
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
    }

    .print-btn {
      min-height: 40px;
      padding: 8px 18px;
      font: inherit;
      font-size: 0.875rem;
      font-weight: 600;
      background: #2b593f;
      color: #fff;
      border: none;
      border-radius: 6px;
      cursor: pointer;
    }

    .print-btn:hover {
      background: #204530;
    }

    .sheet-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 8px;
    }

    .summary-cell {
      padding: 8px 10px;
      background: #f7f6f2;
      border: 1px solid #e2e4dc;
      border-radius: 6px;
      display: grid;
      gap: 2px;
    }

    .summary-cell-label {
      font-size: 0.75rem;
      color: #4a544c;
    }

    .summary-cell-val {
      font-size: 0.875rem;
      font-weight: 700;
      color: #18201a;
    }

    .sheet-instructions {
      padding: 10px 12px;
      border-radius: 8px;
      background: #f7f6f2;
      border: 1px solid #d6d9d0;
      font-size: 0.8125rem;
      color: #2f3831;
      display: grid;
      gap: 4px;
      line-height: 1.45;
    }

    .sheet-instructions strong {
      color: #18201a;
    }

    .sheet-warning {
      margin: 4px 0 0;
      font-size: 0.8125rem;
      color: #785312;
      background: #f8f0dc;
      border: 1px solid #d4b472;
      border-radius: 6px;
      padding: 6px 10px;
    }

    .sheet-scroll {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 12px;
    }

    .sheet-pages {
      --card-w: ${ID1_LABEL_SPEC.widthMm}mm;
      --card-h: ${ID1_LABEL_SPEC.heightMm}mm;
      --qr-size: ${ID1_LABEL_SPEC.qrSizeMm}mm;
      --group-gap: ${ID1_LABEL_SPEC.gapMm}mm;
      --page-w: ${layout.pageWidthMm}mm;
      --page-h: ${layout.pageHeightMm}mm;
      --edge-margin: ${layout.edgeMarginMm}mm;
      display: grid;
      justify-items: center;
      gap: 20px;
      min-width: max-content;
      margin-inline: auto;
    }

    .paper-page {
      width: var(--page-w);
      min-height: var(--page-h);
      padding: var(--edge-margin);
      background: #ffffff;
      border: 1px solid #c6cbc3;
      box-shadow: 0 6px 20px rgba(24, 32, 26, 0.08);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      position: relative;
    }

    .paper-page-meta {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 6px 12px;
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1px solid #e2e4dc;
      font-size: 0.75rem;
      color: #4a544c;
    }

    .paper-grid {
      display: grid;
      grid-auto-rows: var(--card-h);
      gap: 0;
      margin: 0;
      padding: 0;
    }

    .label-card {
      width: var(--card-w);
      height: var(--card-h);
      padding: 0 3.5mm;
      margin: 0;
      background: #ffffff;
      color: #000000;
      border: none;
      border-right: 0.2mm dashed #7c857e;
      border-bottom: 0.2mm dashed #7c857e;
      border-radius: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      break-inside: avoid;
      page-break-inside: avoid;
      overflow: hidden;
    }

    .label-card.has-left-cut {
      border-left: 0.2mm dashed #7c857e;
    }

    .label-card.has-top-cut {
      border-top: 0.2mm dashed #7c857e;
    }

    .label-group {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      gap: var(--group-gap);
      max-width: 100%;
    }

    .label-code {
      margin: 0;
      padding: 0;
      min-width: 15mm;
      max-width: 30mm;
      color: #000000;
      font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
      font-weight: 800;
      line-height: 0.84;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 0.5mm;
      flex-shrink: 0;
    }

    .label-code-prefix {
      display: block;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }

    .label-code-num {
      display: block;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .label-qr {
      width: var(--qr-size);
      height: var(--qr-size);
      flex: 0 0 var(--qr-size);
      background: #ffffff;
      display: grid;
      place-items: center;
    }

    .label-qr svg {
      width: 100%;
      height: 100%;
      aspect-ratio: 1 / 1;
      display: block;
    }

    @media screen and (max-width: 760px) {
      body {
        padding: 12px;
      }

      .sheet-head {
        padding: 12px;
      }

      .sheet-controls,
      .control-field,
      .print-btn {
        width: 100%;
      }
    }

    @media print {
      body {
        padding: 0;
        background: #ffffff;
      }

      .sheet-head,
      .paper-page-meta {
        display: none;
      }

      .sheet-scroll {
        overflow: visible;
        padding: 0;
      }

      .sheet-pages {
        display: block;
        min-width: 0;
        margin: 0;
      }

      .paper-page {
        width: auto;
        min-height: 0;
        padding: 0;
        margin: 0;
        border: none;
        box-shadow: none;
        background: transparent;
        display: block;
      }

      .paper-page:not(:last-child) {
        break-after: page;
        page-break-after: always;
      }
    }
  </style>
</head>
<body>
  <header class="sheet-head">
    <div class="sheet-head-top">
      <div class="sheet-head-meta">
        <h1 class="sheet-head-title">Pratinjau Cetak Label Fisik Pohon (${printable.length} Label)</h1>
        <p class="sheet-head-sub">
          Setiap label berukuran tetap <strong>85,60 × 53,98 mm</strong> (ID-1 lanskap) dengan jarak antarlabel <strong>0 mm</strong> dan satu garis potong tipis bersama. Hanya QR di kiri dan kode singkat di kanan.
        </p>
        ${skippedNoticeHtml}
      </div>
      <div class="sheet-controls">
        <label class="control-field" for="paper-size-select">
          <span>Ukuran kertas</span>
          <select id="paper-size-select" class="control-select">${paperOptionsHtml}</select>
        </label>
        <label class="control-field" for="edge-margin-select">
          <span>Area tepi printer</span>
          <select id="edge-margin-select" class="control-select">
            <option value="5"${layout.edgeMarginMm > 0 ? ' selected' : ''}>Margin aman printer (5 mm)</option>
            <option value="0"${layout.edgeMarginMm === 0 ? ' selected' : ''}>Tanpa tepi / Borderless (0 mm)</option>
          </select>
        </label>
        <button type="button" class="print-btn" onclick="window.print()">Cetak Sekarang (Skala 100%)</button>
      </div>
    </div>

    <div class="sheet-summary-grid" id="sheet-summary-grid" aria-live="polite">
      <div class="summary-cell">
        <span class="summary-cell-label">Ukuran Kertas</span>
        <span class="summary-cell-val" id="sum-paper">${escapeHtml(layout.paper.label)}</span>
      </div>
      <div class="summary-cell">
        <span class="summary-cell-label">Orientasi &amp; Dimensi</span>
        <span class="summary-cell-val" id="sum-orient">${escapeHtml(layout.orientationLabel)} (${layout.pageWidthMm} × ${layout.pageHeightMm} mm)</span>
      </div>
      <div class="summary-cell">
        <span class="summary-cell-label">Kapasitas / Halaman</span>
        <span class="summary-cell-val" id="sum-cap">${layout.perPage} label (${layout.columns} × ${layout.rows})</span>
      </div>
      <div class="summary-cell">
        <span class="summary-cell-label">Total &amp; Halaman</span>
        <span class="summary-cell-val" id="sum-pages">${layout.totalLabels} label · ${layout.totalPages} halaman</span>
      </div>
      <div class="summary-cell">
        <span class="summary-cell-label">Susunan Halaman</span>
        <span class="summary-cell-val" id="sum-arr">${escapeHtml(arrangementText)}</span>
      </div>
      <div class="summary-cell">
        <span class="summary-cell-label">Ukuran Label &amp; Jarak</span>
        <span class="summary-cell-val">85,60 × 53,98 mm · Jarak 0 mm</span>
      </div>
    </div>

    <div class="sheet-instructions">
      <div><strong>Panduan Dialog Cetak Browser:</strong> Pilih ukuran kertas dan orientasi yang sama dengan pratinjau di atas, aktifkan skala <strong>100% / Ukuran sebenarnya</strong> (jangan pilih <em>Fit to page / Sesuaikan ke halaman</em>), lalu matikan <strong>Header dan footer</strong> peramban.</div>
      <div id="sum-margin-note">${escapeHtml(marginNoteText)}</div>
      <div id="sum-paper-note"${layout.paper.note ? '' : ' hidden'}>${escapeHtml(layout.paper.note ?? '')}</div>
    </div>
  </header>

  <div class="sheet-scroll">
    <main class="sheet-pages" id="label-sheet-grid" data-format="id1-landscape" data-paper="${layout.paper.key}" data-orientation="${layout.orientation}" data-edge-margin-mm="${layout.edgeMarginMm}">
      ${pagesHtml}
    </main>
  </div>

  <script>
    (function () {
      var CARD_W = ${ID1_LABEL_SPEC.widthMm};
      var CARD_H = ${ID1_LABEL_SPEC.heightMm};
      var SPECS = ${clientSpecsJson};
      var container = document.getElementById('label-sheet-grid');
      var paperSelect = document.getElementById('paper-size-select');
      var marginSelect = document.getElementById('edge-margin-select');
      var dynamicPageStyle = document.getElementById('dynamic-page-style');
      if (!container || !paperSelect || !marginSelect || !dynamicPageStyle) return;

      var allCards = Array.prototype.slice.call(container.querySelectorAll('.label-card'));

      function computeLayout(key, total, margin) {
        var spec = SPECS.find(function (s) { return s.key === key; }) || SPECS[2];
        var eps = 1e-6;
        function evalOrient(orient, pw, ph) {
          var uw = Math.max(0, pw - margin * 2);
          var uh = Math.max(0, ph - margin * 2);
          var cols = Math.floor((uw + eps) / CARD_W);
          var rows = Math.floor((uh + eps) / CARD_H);
          return { orientation: orient, pageWidthMm: pw, pageHeightMm: ph, columns: cols, rows: rows, perPage: cols * rows };
        }
        var p = evalOrient('portrait', spec.widthMm, spec.heightMm);
        var l = evalOrient('landscape', spec.heightMm, spec.widthMm);
        var chosen = l.perPage > p.perPage ? l : p;
        var totalPages = total > 0 && chosen.perPage > 0 ? Math.ceil(total / chosen.perPage) : 0;
        var lastPageCount = total > 0 && chosen.perPage > 0 ? ((total - 1) % chosen.perPage) + 1 : 0;
        return {
          spec: spec,
          orientation: chosen.orientation,
          orientationLabel: chosen.orientation === 'landscape' ? 'Lanskap' : 'Potret',
          pageWidthMm: chosen.pageWidthMm,
          pageHeightMm: chosen.pageHeightMm,
          edgeMarginMm: margin,
          columns: chosen.columns,
          rows: chosen.rows,
          perPage: chosen.perPage,
          totalLabels: total,
          totalPages: totalPages,
          lastPageCount: lastPageCount
        };
      }

      function rerenderSheet() {
        var margin = Number(marginSelect.value);
        if (!Number.isFinite(margin) || margin < 0) margin = 5;
        var layout = computeLayout(paperSelect.value, allCards.length, margin);

        dynamicPageStyle.textContent = '@page { size: ' + layout.pageWidthMm + 'mm ' + layout.pageHeightMm + 'mm; margin: ' + layout.edgeMarginMm + 'mm; }';
        container.style.setProperty('--page-w', layout.pageWidthMm + 'mm');
        container.style.setProperty('--page-h', layout.pageHeightMm + 'mm');
        container.style.setProperty('--edge-margin', layout.edgeMarginMm + 'mm');
        container.setAttribute('data-paper', layout.spec.key);
        container.setAttribute('data-orientation', layout.orientation);
        container.setAttribute('data-edge-margin-mm', String(layout.edgeMarginMm));
        document.title = 'Label Fisik Pohon (' + layout.totalLabels + ' Label · ' + layout.spec.name + ')';

        document.getElementById('sum-paper').textContent = layout.spec.label;
        document.getElementById('sum-orient').textContent = layout.orientationLabel + ' (' + layout.pageWidthMm + ' × ' + layout.pageHeightMm + ' mm)';
        document.getElementById('sum-cap').textContent = layout.perPage + ' label (' + layout.columns + ' × ' + layout.rows + ')';
        document.getElementById('sum-pages').textContent = layout.totalLabels + ' label · ' + layout.totalPages + ' halaman';
        document.getElementById('sum-arr').textContent = layout.totalPages === 0
          ? 'Belum ada label'
          : layout.lastPageCount === layout.perPage
            ? 'Kiri ke kanan, atas ke bawah (' + layout.totalPages + ' halaman penuh)'
            : 'Kiri ke kanan, atas ke bawah · Halaman terakhir ' + layout.lastPageCount + '/' + layout.perPage + ' slot';

        document.getElementById('sum-margin-note').textContent = layout.edgeMarginMm === 0
          ? 'Mode tanpa tepi (0 mm) membutuhkan dukungan borderless di driver printer. Jika printer tidak mendukung borderless, sebagian tepi halaman dapat terpotong.'
          : 'Margin tepi halaman aman ' + layout.edgeMarginMm + ' mm (area non-cetak printer tetap bergantung pada driver). Jarak antarlabel tetap 0 mm tanpa memperkecil kartu.';

        var noteEl = document.getElementById('sum-paper-note');
        if (layout.spec.note) {
          noteEl.textContent = layout.spec.note;
          noteEl.hidden = false;
        } else {
          noteEl.textContent = '';
          noteEl.hidden = true;
        }

        container.innerHTML = '';
        for (var p = 0; p < layout.totalPages; p++) {
          var start = p * layout.perPage;
          var slice = allCards.slice(start, start + layout.perPage);
          var pageEl = document.createElement('section');
          pageEl.className = 'paper-page';
          pageEl.setAttribute('data-page', String(p + 1));
          pageEl.setAttribute('data-page-count', String(slice.length));
          pageEl.setAttribute('aria-label', 'Halaman ' + (p + 1) + ' dari ' + layout.totalPages);

          var metaEl = document.createElement('div');
          metaEl.className = 'paper-page-meta';
          var statusText = (p === layout.totalPages - 1 && slice.length < layout.perPage)
            ? slice.length + ' dari ' + layout.perPage + ' slot terisi (sisa halaman terakhir)'
            : slice.length + ' label (' + layout.columns + ' kolom × ' + layout.rows + ' baris)';
          var leftSpan = document.createElement('span');
          leftSpan.innerHTML = '<strong>Halaman ' + (p + 1) + ' dari ' + layout.totalPages + '</strong> · ' + statusText;
          var rightSpan = document.createElement('span');
          rightSpan.textContent = layout.spec.name + ' ' + layout.orientationLabel + ' (' + layout.pageWidthMm + ' × ' + layout.pageHeightMm + ' mm)';
          metaEl.appendChild(leftSpan);
          metaEl.appendChild(rightSpan);
          pageEl.appendChild(metaEl);

          var gridEl = document.createElement('div');
          gridEl.className = 'paper-grid';
          gridEl.style.gridTemplateColumns = 'repeat(' + layout.columns + ', ' + CARD_W + 'mm)';
          gridEl.style.width = Number((layout.columns * CARD_W).toFixed(2)) + 'mm';

          slice.forEach(function (card, idx) {
            var col = idx % layout.columns;
            var row = Math.floor(idx / layout.columns);
            card.classList.toggle('has-left-cut', col === 0);
            card.classList.toggle('has-top-cut', row === 0);
            gridEl.appendChild(card);
          });

          pageEl.appendChild(gridEl);
          container.appendChild(pageEl);
        }
      }

      paperSelect.addEventListener('change', rerenderSheet);
      marginSelect.addEventListener('change', rerenderSheet);
      ${options.autoPrint ? 'window.addEventListener("load", function () { window.print(); });' : ''}
    })();
  </script>
</body>
</html>`;

  return { html, prepared, layout };
}

/**
 * Pre-open the print sheet window synchronously inside a click handler before async API work,
 * preventing async popup blocking or blank tabs in strict browsers.
 */
export function preOpenQrPrintWindow(): Window | null {
  const win = window.open('', '_blank', 'width=1024,height=860');
  if (!win) return null;
  try {
    win.document.open();
    win.document.write(
      '<!doctype html><html lang="id"><head><meta charset="utf-8" /><title>Menyiapkan Lembar Label QR…</title></head><body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#18201a;background:#efefe9;"><p style="margin:0;font-weight:600;">Menyiapkan lembar cetak label QR…</p></body></html>',
    );
    win.document.close();
  } catch {
    // Ignore transient write errors on initial stub; final write handles rendering.
  }
  return win;
}

/**
 * Open a standardized print-ready physical tree label sheet window used by both
 * Super Admin (single & batch) and Petani (per-garden & single tree).
 */
export function openQrLabelPrintWindow(
  items: PrintableQrLabelInput[],
  options: QrLabelSheetOptions = {},
): QrPrintSheetOutcome {
  const { html, prepared } = buildQrLabelSheetHtml(items, options);
  const preOpened = options.targetWindow && !options.targetWindow.closed ? options.targetWindow : null;

  if (prepared.printable.length === 0) {
    if (preOpened) {
      try {
        preOpened.close();
      } catch {
        // Ignore popup close failure.
      }
    }
    let error = 'Tidak ada QR aktif yang dapat dicetak pada pilihan ini.';
    if (prepared.skippedMissingCode > 0 && prepared.skippedInactiveOrMissingQr === 0) {
      error =
        'Kode label singkat belum tersedia untuk pohon yang dipilih. Label fisik tidak dapat dicetak tanpa kode singkat.';
    } else if (prepared.skippedMissingCode > 0 && prepared.skippedInactiveOrMissingQr > 0) {
      error =
        'Tidak ada pohon yang memiliki QR aktif sekaligus kode label singkat pada pilihan ini.';
    }
    return {
      error,
      printedCount: 0,
      skippedInactiveOrMissingQr: prepared.skippedInactiveOrMissingQr,
      skippedMissingCode: prepared.skippedMissingCode,
    };
  }

  const win = preOpened ?? window.open('', '_blank', 'width=1024,height=860');
  if (!win) {
    return {
      error: 'Jendela cetak diblokir peramban. Izinkan pop-up untuk membuka lembar label QR.',
      printedCount: 0,
      skippedInactiveOrMissingQr: prepared.skippedInactiveOrMissingQr,
      skippedMissingCode: prepared.skippedMissingCode,
    };
  }

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } catch {
    const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    win.location.replace(blobUrl);
  }

  if (typeof win.focus === 'function') {
    win.focus();
  }

  return {
    error: null,
    printedCount: prepared.printable.length,
    skippedInactiveOrMissingQr: prepared.skippedInactiveOrMissingQr,
    skippedMissingCode: prepared.skippedMissingCode,
  };
}
