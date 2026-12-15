import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildQrLabelSheetHtml,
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

test('buildQrLabelSheetHtml prints ONLY QR SVG and short code inside .label-card across sizes', () => {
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
      print_label_code: 'A002',
      is_active: true,
      svg: SAMPLE_SVG,
    },
  ];

  const { html, prepared } = buildQrLabelSheetHtml(inputs, { size: 'large' });
  assert.equal(prepared.printable.length, 2);
  assert.match(html, /data-size="large"/);
  assert.match(html, /<p class="label-code">A001<\/p>/);
  assert.match(html, /<p class="label-code">A002<\/p>/);

  // Forbidden metadata must not appear anywhere in the generated print sheet
  assert.equal(html.includes('Kebun Rahasia Utara'), false);
  assert.equal(html.includes('Pohon Musang King Inti 1'), false);
  assert.equal(html.includes('Musang King'), false);
  assert.equal(html.includes('06.05-01-001-MK'), false);
  assert.equal(html.includes('SECRETTOKEN1234567890'), false);

  // Single-label sheet adds single-label grid class
  const single = buildQrLabelSheetHtml([inputs[0]!], { size: 'small' });
  assert.match(single.html, /sheet-grid--single/);
  assert.match(single.html, /data-size="small"/);
});
