export type LabelSizePreset = 'small' | 'medium' | 'large';

export interface LabelSizeSpec {
  id: LabelSizePreset;
  label: string;
  dimensionsText: string;
  cardWidthMm: number;
  qrSizeMm: number;
  codeFontPt: number;
  columns: number;
}

export const LABEL_SIZE_PRESETS: Record<LabelSizePreset, LabelSizeSpec> = {
  small: {
    id: 'small',
    label: 'Kecil (40 × 50 mm)',
    dimensionsText: '40 × 50 mm • 4 kolom',
    cardWidthMm: 40,
    qrSizeMm: 32,
    codeFontPt: 13,
    columns: 4,
  },
  medium: {
    id: 'medium',
    label: 'Standar (50 × 65 mm)',
    dimensionsText: '50 × 65 mm • 3 kolom',
    cardWidthMm: 50,
    qrSizeMm: 42,
    codeFontPt: 17,
    columns: 3,
  },
  large: {
    id: 'large',
    label: 'Besar (70 × 90 mm)',
    dimensionsText: '70 × 90 mm • 2 kolom',
    cardWidthMm: 70,
    qrSizeMm: 58,
    codeFontPt: 22,
    columns: 2,
  },
};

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
  size?: LabelSizePreset;
  autoPrint?: boolean;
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
 * Build standalone print-ready HTML for physical tree labels (TREE_PRINTED_LABEL_SPEC):
 * Each printed label contains ONLY the QR SVG and the short tree code (e.g. A001) —
 * never variety, tree name, garden name, age/planting date, status, URL, or raw QR token.
 */
export function buildQrLabelSheetHtml(
  items: PrintableQrLabelInput[],
  options: QrLabelSheetOptions = {},
): { html: string; prepared: PreparedQrLabels } {
  const size: LabelSizePreset = options.size ?? 'medium';
  const prepared = preparePrintableQrLabels(items);
  const { printable, skippedInactiveOrMissingQr, skippedMissingCode } = prepared;
  const isSingle = printable.length === 1;
  const totalSkipped = skippedInactiveOrMissingQr + skippedMissingCode;

  const cardsHtml = printable
    .map(
      (it) => `
      <article class="label-card">
        <div class="label-qr" role="img" aria-label="QR Code pohon ${escapeHtml(it.code)}">${it.svg}</div>
        <p class="label-code">${escapeHtml(it.code)}</p>
      </article>`,
    )
    .join('');

  const sizeOptionsHtml = (Object.values(LABEL_SIZE_PRESETS) as LabelSizeSpec[])
    .map(
      (preset) =>
        `<option value="${preset.id}"${preset.id === size ? ' selected' : ''}>${escapeHtml(preset.label)}</option>`,
    )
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

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Label Fisik Pohon (${printable.length} Label)</title>
  <style>
    @page {
      margin: 10mm;
    }

    * {
      box-sizing: border-box;
    }

    body {
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
      margin: 0;
      padding: 20px;
      background: #f7f6f2;
      color: #111;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .sheet-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px 16px;
      margin-bottom: 18px;
      padding: 14px 16px;
      background: #fff;
      border: 1px solid #d6d9d0;
      border-radius: 10px;
    }

    .sheet-head-meta {
      display: grid;
      gap: 4px;
    }

    .sheet-head-title {
      font-size: 1rem;
      font-weight: 700;
      margin: 0;
    }

    .sheet-head-sub {
      font-size: 0.875rem;
      color: #4a544c;
      margin: 0;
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

    .sheet-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    .size-field {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.875rem;
      font-weight: 600;
    }

    .size-select {
      min-height: 38px;
      padding: 6px 10px;
      border-radius: 6px;
      border: 1px solid #aeb8ad;
      background: #fff;
      color: #111;
      font: inherit;
      font-weight: 500;
    }

    .print-btn {
      min-height: 38px;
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

    .sheet-grid {
      --card-w: 50mm;
      --qr-size: 42mm;
      --code-size: 17pt;
      --card-pad: 3.5mm;
      --card-gap: 2.5mm;
      display: grid;
      grid-template-columns: repeat(auto-fill, var(--card-w));
      justify-content: center;
      gap: 6mm;
    }

    .sheet-grid[data-size="small"] {
      --card-w: 40mm;
      --qr-size: 32mm;
      --code-size: 13pt;
      --card-pad: 3mm;
      --card-gap: 2mm;
      gap: 4.5mm;
    }

    .sheet-grid[data-size="medium"] {
      --card-w: 50mm;
      --qr-size: 42mm;
      --code-size: 17pt;
      --card-pad: 3.5mm;
      --card-gap: 2.5mm;
      gap: 6mm;
    }

    .sheet-grid[data-size="large"] {
      --card-w: 70mm;
      --qr-size: 58mm;
      --code-size: 22pt;
      --card-pad: 4.5mm;
      --card-gap: 3mm;
      gap: 8mm;
    }

    .sheet-grid--single {
      grid-template-columns: var(--card-w);
    }

    .label-card {
      width: var(--card-w);
      padding: var(--card-pad);
      background: #ffffff;
      color: #000000;
      border: 0.4mm solid #111111;
      border-radius: 2mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--card-gap);
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .label-qr {
      width: var(--qr-size);
      height: var(--qr-size);
      padding: 1.5mm;
      background: #ffffff;
      display: grid;
      place-items: center;
    }

    .label-qr svg {
      width: 100%;
      height: 100%;
      aspect-ratio: 1 / 1;
      display: block;
      shape-rendering: crispEdges;
    }

    .label-code {
      margin: 0;
      padding: 0;
      color: #000000;
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--code-size);
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: 0.06em;
      font-variant-numeric: tabular-nums;
      word-break: keep-all;
    }

    @media print {
      body {
        padding: 0;
        background: #ffffff;
      }

      .sheet-head {
        display: none;
      }

      .sheet-grid {
        justify-content: start;
      }

      .sheet-grid--single {
        justify-content: start;
      }
    }
  </style>
</head>
<body>
  <header class="sheet-head">
    <div class="sheet-head-meta">
      <h1 class="sheet-head-title">Pratinjau Cetak Label Fisik Pohon (${printable.length} Label)</h1>
      <p class="sheet-head-sub">
        Setiap label hanya mencetak QR code dan kode singkat pohon (tanpa varietas, umur, atau metadata lain).
      </p>
      ${skippedNoticeHtml}
    </div>
    <div class="sheet-controls">
      <label class="size-field" for="label-size-select">
        <span>Ukuran label</span>
        <select id="label-size-select" class="size-select">
          ${sizeOptionsHtml}
        </select>
      </label>
      <button type="button" class="print-btn" onclick="window.print()">Cetak Sekarang</button>
    </div>
  </header>
  <main class="sheet-grid${isSingle ? ' sheet-grid--single' : ''}" id="label-sheet-grid" data-size="${size}">
    ${cardsHtml}
  </main>
  <script>
    (function () {
      var select = document.getElementById('label-size-select');
      var grid = document.getElementById('label-sheet-grid');
      if (select && grid) {
        select.addEventListener('change', function () {
          grid.setAttribute('data-size', select.value);
        });
      }
      ${options.autoPrint ? 'window.addEventListener("load", function () { window.print(); });' : ''}
    })();
  </script>
</body>
</html>`;

  return { html, prepared };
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

  if (prepared.printable.length === 0) {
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

  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) {
    return {
      error: 'Jendela cetak diblokir peramban. Izinkan pop-up untuk membuka lembar label QR.',
      printedCount: 0,
      skippedInactiveOrMissingQr: prepared.skippedInactiveOrMissingQr,
      skippedMissingCode: prepared.skippedMissingCode,
    };
  }

  win.document.write(html);
  win.document.close();

  return {
    error: null,
    printedCount: prepared.printable.length,
    skippedInactiveOrMissingQr: prepared.skippedInactiveOrMissingQr,
    skippedMissingCode: prepared.skippedMissingCode,
  };
}
