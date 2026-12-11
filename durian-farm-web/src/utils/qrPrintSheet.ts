import type { BatchQrResponse } from '../types/api';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type PrintableQrItem = BatchQrResponse['items'][number];

/**
 * Open a standardized print-ready QR label sheet window matching the Admin QR panel template.
 * Returns null if opened successfully, or an Indonesian error message if blocked/empty.
 */
export function openQrLabelPrintWindow(items: PrintableQrItem[]): string | null {
  const printableItems = items.filter((it) => it.svg && it.is_active !== false);
  if (printableItems.length === 0) {
    return 'Tidak ada QR aktif yang dapat dicetak pada pilihan ini.';
  }

  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) {
    return 'Jendela cetak diblokir peramban. Izinkan pop-up untuk membuka lembar label QR.';
  }

  const cardsHtml = printableItems
    .map(
      (it) => `
      <article class="label-card">
        <p class="label-garden">${escapeHtml(it.garden_name || 'Durian Farm')}</p>
        <div class="label-qr">${it.svg}</div>
        <h2 class="label-title">${escapeHtml(it.tree_name || it.tree_identity_number || it.tree_code || 'Pohon')}</h2>
        ${it.variety_name ? `<p class="label-sub">${escapeHtml(it.variety_name)}</p>` : ''}
        <p class="label-code">${escapeHtml(it.tree_identity_number || it.tree_code || 'Kode belum tersedia')}</p>
      </article>`,
    )
    .join('');

  win.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Lembar Cetak Label QR Pohon (${printableItems.length} Pohon)</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 20px; background: #fff; color: #111; }
    .sheet-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #ccc; }
    .sheet-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    .label-card { border: 1.5px solid #222; border-radius: 10px; padding: 14px 10px; text-align: center; page-break-inside: avoid; break-inside: avoid; }
    .label-garden { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #2b593f; margin: 0 0 6px; }
    .label-qr { background: #fff; padding: 8px; display: inline-block; }
    .label-qr svg { width: 148px; height: 148px; display: block; }
    .label-title { font-size: 14px; font-weight: 700; margin: 6px 0 2px; }
    .label-sub { font-size: 12px; color: #444; margin: 0 0 4px; }
    .label-code { font-family: ui-monospace, monospace; font-size: 11px; margin: 0; padding: 2px 6px; background: #f3f5f1; border-radius: 4px; display: inline-block; }
    .print-btn { padding: 8px 16px; font-weight: 600; background: #2b593f; color: #fff; border: none; border-radius: 6px; cursor: pointer; }
    @media print { .sheet-head { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet-head">
    <div>
      <strong>Lembar Cetak Label QR Pohon Durian</strong>
      <div style="font-size:13px;color:#555;">Total ${printableItems.length} label aktif siap cetak dengan ruang pemindaian kontras tinggi.</div>
    </div>
    <button class="print-btn" onclick="window.print()">Cetak Sekarang</button>
  </div>
  <div class="sheet-grid">${cardsHtml}</div>
</body>
</html>`);
  win.document.close();
  return null;
}
