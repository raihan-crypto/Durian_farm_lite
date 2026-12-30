export const ID1_LABEL_SPEC = {
  label: 'Kartu ID-1 Landscape (85,60 × 53,98 mm)',
  widthMm: 85.6,
  heightMm: 53.98,
  qrSizeMm: 42,
  gapMm: 4,
  codeFontMm: 10.5,
  qrRenderSizePx: 320,
} as const;

/**
 * Scale label code font slightly below 10.5 mm only for longer custom prefixes
 * so short codes like A001 stay ~7.6 mm cap height while 8-letter prefixes stay single-line.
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
 * - ID-1 horizontal card: 85.60 x 53.98 mm
 * - Centered vertical group: short code directly above QR, nothing below QR
 * - Prints ONLY the short tree code (e.g. A003) and QR SVG — no metadata, URL, or token.
 */
export function buildQrLabelSheetHtml(
  items: PrintableQrLabelInput[],
  options: QrLabelSheetOptions = {},
): { html: string; prepared: PreparedQrLabels } {
  const prepared = preparePrintableQrLabels(items);
  const { printable, skippedInactiveOrMissingQr, skippedMissingCode } = prepared;
  const isSingle = printable.length === 1;
  const totalSkipped = skippedInactiveOrMissingQr + skippedMissingCode;

  const cardsHtml = printable
    .map(
      (it) => `
      <article class="label-card">
        <div class="label-group">
          <div class="label-qr" role="img" aria-label="QR Code pohon ${escapeHtml(it.code)}">${it.svg}</div>
          <p class="label-code" style="font-size: ${computeCodeFontSizeMm(it.code)}mm">${escapeHtml(it.code)}</p>
        </div>
      </article>`,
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

  const pageRule = isSingle
    ? `@page { size: ${ID1_LABEL_SPEC.widthMm}mm ${ID1_LABEL_SPEC.heightMm}mm; margin: 0; }`
    : '@page { size: A4 portrait; margin: 10mm; }';

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Label Fisik Pohon (${printable.length} Label)</title>
  <style>
    ${pageRule}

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

    .size-pill {
      display: inline-flex;
      align-items: center;
      padding: 6px 10px;
      border-radius: 6px;
      border: 1px solid #d6d9d0;
      background: #f7f6f2;
      color: #18201a;
      font-size: 0.8125rem;
      font-weight: 600;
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

    .sheet-scroll {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      padding-bottom: 8px;
    }

    .sheet-grid {
      --card-w: ${ID1_LABEL_SPEC.widthMm}mm;
      --card-h: ${ID1_LABEL_SPEC.heightMm}mm;
      --qr-size: ${ID1_LABEL_SPEC.qrSizeMm}mm;
      --group-gap: ${ID1_LABEL_SPEC.gapMm}mm;
      display: grid;
      grid-template-columns: repeat(2, var(--card-w));
      width: max-content;
      margin-inline: auto;
      gap: 6mm;
    }

    .sheet-grid--single {
      grid-template-columns: var(--card-w);
    }

    .label-card {
      width: var(--card-w);
      height: var(--card-h);
      padding: 0 5mm;
      background: #ffffff;
      color: #000000;
      border: 0.3mm solid #111111;
      border-radius: 2mm;
      display: flex;
      align-items: center;
      justify-content: center;
      break-inside: avoid;
      page-break-inside: avoid;
      overflow: hidden;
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
      color: #000000;
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
      line-height: 1;
      letter-spacing: 0.04em;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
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
      shape-rendering: crispEdges;
    }

    @media screen and (max-width: 760px) {
      body {
        padding: 12px;
      }

      .sheet-head {
        flex-direction: column;
        align-items: stretch;
        padding: 12px;
      }

      .sheet-controls {
        width: 100%;
        justify-content: space-between;
      }

      .sheet-grid {
        grid-template-columns: var(--card-w);
        gap: 4.5mm;
      }
    }

    @media print {
      body {
        padding: 0;
        background: #ffffff;
      }

      .sheet-head {
        display: none;
      }

      .sheet-scroll {
        overflow: visible;
        padding: 0;
      }

      .sheet-grid {
        margin-inline: 0;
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
        Kartu ID-1 landscape (85,60 × 53,98 mm). Setiap label hanya mencetak QR code di kiri dan kode singkat di kanan (tanpa varietas, umur, atau metadata lain).
      </p>
      ${skippedNoticeHtml}
    </div>
    <div class="sheet-controls">
      <span class="size-pill">${escapeHtml(ID1_LABEL_SPEC.label)}</span>
      <button type="button" class="print-btn" onclick="window.print()">Cetak Sekarang (Skala 100%)</button>
    </div>
  </header>
  <div class="sheet-scroll">
    <main class="sheet-grid${isSingle ? ' sheet-grid--single' : ''}" id="label-sheet-grid" data-format="id1-landscape">
      ${cardsHtml}
    </main>
  </div>
  <script>
    (function () {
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
