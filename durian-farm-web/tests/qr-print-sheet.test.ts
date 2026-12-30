import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildQrLabelSheetHtml,
  ID1_LABEL_SPEC,
  preparePrintableQrLabels,
  type PrintableQrLabelInput,
} from '../src/utils/qrPrintSheet';

const SAMPLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

test('preparePrintableQrLabels excludes inactive QR and missing print_label_code without fabricating codes', () => {
  const inputs: PrintableQrLabelInput[] = [
    { tree_id: '1', print_label_code: 'A001', is_active: true, svg: SAMPLE_SVG },
    { tree_id: '2', print_label_code: '  ', is_active: true, svg: SAMPLE_SVG },
    { tree_id: '3', print_label_code: null, is_active: true, svg: SAMPLE_SVG },
    { tree_id: '4', print_label_code: 'A004', is_active: false, svg: SAMPLE_SVG },
    { tree_id: '5', print_label_code: 'A005', is_active: true, svg: null },
  ];

  const prepared = preparePrintableQrLabels(inputs);
  assert.equal(prepared.printable.length, 1);
  assert.equal(prepared.printable[0]?.code, 'A001');
  assert.equal(prepared.skippedMissingCode, 2);
  assert.equal(prepared.skippedInactiveOrMissingQr, 2);
});

test('buildQrLabelSheetHtml renders ID-1 landscape 85.60 x 53.98 mm cards with QR on left, code centered on right, and no metadata', () => {
  const inputs = [
    {
      tree_id: 't-1',
      print_label_code: 'A001',
      is_active: true,
      svg: SAMPLE_SVG,
      // Extra metadata fields that MUST NEVER leak into printed label cards
      garden_name: 'Kebun Rahasia Utara',
      tree_name: 'Pohon Musang King Inti 1',
      variety_name: 'Musang King',
      tree_identity_number: '06.05-01-001-MK',
      public_url: 'https://durian.example/t/SECRETTOKEN1234567890',
    } as PrintableQrLabelInput,
    {
      tree_id: 't-2',
      print_label_code: 'KEBUNA002',
      is_active: true,
      svg: SAMPLE_SVG,
    },
  ];

  const { html, prepared } = buildQrLabelSheetHtml(inputs);
  assert.equal(prepared.printable.length, 2);
  assert.equal(ID1_LABEL_SPEC.widthMm, 85.6);
  assert.equal(ID1_LABEL_SPEC.heightMm, 53.98);
  assert.equal(ID1_LABEL_SPEC.qrSizeMm, 42);
  assert.equal(ID1_LABEL_SPEC.gapMm, 4);
  assert.match(html, /data-format="id1-landscape"/);
  assert.match(html, /--card-w:\s*85\.6mm/);
  assert.match(html, /--card-h:\s*53\.98mm/);
  assert.match(html, /--qr-size:\s*42mm/);
  assert.match(html, /--group-gap:\s*4mm/);
  assert.match(html, /flex-direction:\s*row/);
  assert.match(html, /align-items:\s*center/);
  assert.match(html, /break-inside:\s*avoid/);
  assert.match(html, /@media screen and \(max-width:\s*760px\)/);
  assert.match(html, /\.sheet-scroll/);
  assert.match(
    html,
    /<div class="label-qr"[^>]*>.*?<\/div>\s*<p class="label-code" style="font-size: 10\.5mm">A001<\/p>/s,
  );
  assert.match(
    html,
    /<div class="label-qr"[^>]*>.*?<\/div>\s*<p class="label-code" style="font-size: 4\.89mm">KEBUNA002<\/p>/s,
  );

  // Forbidden metadata must not appear anywhere in the generated print sheet
  assert.equal(html.includes('Kebun Rahasia Utara'), false);
  assert.equal(html.includes('Pohon Musang King Inti 1'), false);
  assert.equal(html.includes('Musang King'), false);
  assert.equal(html.includes('06.05-01-001-MK'), false);
  assert.equal(html.includes('SECRETTOKEN1234567890'), false);

  // Single-label sheet enforces ID-1 page dimensions and single-label grid class
  const single = buildQrLabelSheetHtml([inputs[0]!]);
  assert.match(single.html, /sheet-grid--single/);
  assert.match(single.html, /@page\s*\{\s*size:\s*85\.6mm 53\.98mm;\s*margin:\s*0;\s*\}/);
});
