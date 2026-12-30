import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildQrLabelSheetHtml,
  computePaperLayout,
  computeStackedCodeTypographyMm,
  ID1_LABEL_SPEC,
  PAPER_SIZE_SPECS,
  preparePrintableQrLabels,
  splitPrintLabelCode,
  type PrintableQrLabelInput,
} from '../src/utils/qrPrintSheet';

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

function makeSampleItems(count: number): PrintableQrLabelInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    tree_id: `t-${idx + 1}`,
    print_label_code: `A${String(idx + 1).padStart(2, '0')}`,
    is_active: true,
    svg: SAMPLE_SVG,
  }));
}

test('splitPrintLabelCode and preparePrintableQrLabels preserve combined codes while splitting 1-3 letter prefixes', () => {
  assert.deepEqual(splitPrintLabelCode('v55'), { full: 'V55', prefix: 'V', number: '55' });
  assert.deepEqual(splitPrintLabelCode('VV55'), { full: 'VV55', prefix: 'VV', number: '55' });
  assert.deepEqual(splitPrintLabelCode('vvv07'), { full: 'VVV07', prefix: 'VVV', number: '07' });

  const one = computeStackedCodeTypographyMm('V');
  const two = computeStackedCodeTypographyMm('VV');
  const three = computeStackedCodeTypographyMm('VVV');
  assert.ok(one.prefixMm >= two.prefixMm && two.prefixMm > three.prefixMm);
  assert.ok(three.numberMm > one.prefixMm);

  const inputs: PrintableQrLabelInput[] = [
    { tree_id: '1', print_label_code: 'P07', is_active: true, svg: SAMPLE_SVG },
    { tree_id: '2', print_label_code: '  ', is_active: true, svg: SAMPLE_SVG },
    { tree_id: '3', print_label_code: null, is_active: true, svg: SAMPLE_SVG },
    { tree_id: '4', print_label_code: 'A04', is_active: false, svg: SAMPLE_SVG },
    { tree_id: '5', print_label_code: 'A05', is_active: true, svg: null },
  ];

  const prepared = preparePrintableQrLabels(inputs);
  assert.equal(prepared.printable.length, 1);
  assert.equal(prepared.printable[0]?.code, 'P07');
  assert.equal(prepared.skippedMissingCode, 2);
  assert.equal(prepared.skippedInactiveOrMissingQr, 2);
});

test('computePaperLayout selects optimal orientation and exact capacities for A3, A3+, A4, and A5', () => {
  // Borderless (0 mm margin): matches theoretical geometric maximums in TREE_PRINTED_LABEL_SPEC
  const a3Zero = computePaperLayout('A3', 25, 0);
  assert.equal(a3Zero.orientation, 'portrait');
  assert.equal(a3Zero.columns, 3);
  assert.equal(a3Zero.rows, 7);
  assert.equal(a3Zero.perPage, 21);
  assert.equal(a3Zero.totalPages, 2);
  assert.equal(a3Zero.lastPageCount, 4);

  const a3PlusZero = computePaperLayout('A3_PLUS', 31, 0);
  assert.equal(PAPER_SIZE_SPECS.A3_PLUS.widthMm, 329);
  assert.equal(PAPER_SIZE_SPECS.A3_PLUS.heightMm, 483);
  assert.equal(a3PlusZero.orientation, 'landscape');
  assert.equal(a3PlusZero.pageWidthMm, 483);
  assert.equal(a3PlusZero.pageHeightMm, 329);
  assert.equal(a3PlusZero.columns, 5);
  assert.equal(a3PlusZero.rows, 6);
  assert.equal(a3PlusZero.perPage, 30);
  assert.equal(a3PlusZero.totalPages, 2);
  assert.equal(a3PlusZero.lastPageCount, 1);

  const a4Zero = computePaperLayout('A4', 10, 0);
  assert.equal(a4Zero.orientation, 'portrait');
  assert.equal(a4Zero.columns, 2);
  assert.equal(a4Zero.rows, 5);
  assert.equal(a4Zero.perPage, 10);

  const a5Zero = computePaperLayout('A5', 5, 0);
  assert.equal(a5Zero.orientation, 'landscape');
  assert.equal(a5Zero.columns, 2);
  assert.equal(a5Zero.rows, 2);
  assert.equal(a5Zero.perPage, 4);
  assert.equal(a5Zero.totalPages, 2);
  assert.equal(a5Zero.lastPageCount, 1);

  // Default 5 mm printer safe edge margin shrinks usable sheet area without shrinking cards
  const a3PlusSafe = computePaperLayout('A3_PLUS', 26, 5);
  assert.equal(a3PlusSafe.orientation, 'landscape');
  assert.equal(a3PlusSafe.columns, 5);
  assert.equal(a3PlusSafe.rows, 5);
  assert.equal(a3PlusSafe.perPage, 25);
  assert.equal(a3PlusSafe.totalPages, 2);
  assert.equal(a3PlusSafe.lastPageCount, 1);
});

test('buildQrLabelSheetHtml packs 0 mm gap with stacked 2-line codes, single shared cut lines, multi-page breaks, and zero metadata', () => {
  const inputs = [
    {
      tree_id: 't-1',
      print_label_code: 'P07',
      is_active: true,
      svg: SAMPLE_SVG,
      garden_name: 'Kebun Rahasia Utara',
      tree_name: 'Pohon Musang King Inti 1',
      variety_name: 'Musang King',
      tree_identity_number: '06.05-01-001-MK',
      public_url: 'https://durian.example/t/SECRETTOKEN1234567890',
    } as PrintableQrLabelInput,
    {
      tree_id: 't-2',
      print_label_code: 'VVV55',
      is_active: true,
      svg: SAMPLE_SVG,
    },
    ...makeSampleItems(11).slice(2),
  ];

  // 11 items on A4 portrait (2 x 5 = 10/page) -> 2 pages (10 + 1)
  const { html, prepared, layout } = buildQrLabelSheetHtml(inputs, { paperSize: 'A4', edgeMarginMm: 5 });
  assert.equal(prepared.printable.length, 11);
  assert.equal(layout.totalPages, 2);
  assert.equal(layout.lastPageCount, 1);

  assert.equal(ID1_LABEL_SPEC.widthMm, 85.6);
  assert.equal(ID1_LABEL_SPEC.heightMm, 53.98);
  assert.match(html, /@page\s*\{\s*size:\s*210mm 297mm;\s*margin:\s*5mm;\s*\}/);
  assert.match(html, /data-format="id1-landscape"/);
  assert.match(html, /data-paper="A4"/);
  assert.match(html, /--card-w:\s*85\.6mm/);
  assert.match(html, /--card-h:\s*53\.98mm/);
  assert.match(html, /\.paper-grid\s*\{[^}]*gap:\s*0;/s);
  assert.match(html, /border-right:\s*0\.2mm dashed #7c857e/);
  assert.match(html, /border-bottom:\s*0\.2mm dashed #7c857e/);
  assert.match(html, /class="label-card has-left-cut has-top-cut"/);
  assert.match(html, /data-page="1" data-page-count="10"/);
  assert.match(html, /data-page="2" data-page-count="1"/);
  assert.match(html, /<option value="A3">/);
  assert.match(html, /<option value="A3_PLUS">/);
  assert.match(html, /<option value="A4" selected>/);
  assert.match(html, /<option value="A5">/);
  assert.match(
    html,
    /<div class="label-qr"[^>]*>.*?<\/div>\s*<div class="label-code" aria-label="Kode label P07"><span class="label-code-prefix" style="font-size: 11\.5mm">P<\/span><span class="label-code-num" style="font-size: 15\.6mm">07<\/span><\/div>/s,
  );
  assert.match(
    html,
    /<div class="label-qr"[^>]*>.*?<\/div>\s*<div class="label-code" aria-label="Kode label VVV55"><span class="label-code-prefix" style="font-size: 8\.4mm">VVV<\/span><span class="label-code-num" style="font-size: 15\.6mm">55<\/span><\/div>/s,
  );

  // Forbidden metadata must not appear anywhere in the generated print sheet
  assert.equal(html.includes('Kebun Rahasia Utara'), false);
  assert.equal(html.includes('Pohon Musang King Inti 1'), false);
  assert.equal(html.includes('Musang King'), false);
  assert.equal(html.includes('06.05-01-001-MK'), false);
  assert.equal(html.includes('SECRETTOKEN1234567890'), false);

  // Changing paperSize to A3+ borderless keeps card dimensions 85.60 x 53.98 mm while fitting 30/page (1 page for 11 items)
  const a3Plus = buildQrLabelSheetHtml(inputs, { paperSize: 'A3_PLUS', edgeMarginMm: 0 });
  assert.equal(a3Plus.layout.totalPages, 1);
  assert.match(a3Plus.html, /@page\s*\{\s*size:\s*483mm 329mm;\s*margin:\s*0mm;\s*\}/);
  assert.match(a3Plus.html, /--card-w:\s*85\.6mm/);
  assert.match(a3Plus.html, /--card-h:\s*53\.98mm/);
});
