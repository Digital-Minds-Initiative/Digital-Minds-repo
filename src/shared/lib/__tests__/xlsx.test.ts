import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { workbookBytes } from '@tests/utils/import-file';

import { isZip, readXlsxRows } from '../xlsx';

/*
 * Reading an uploaded workbook. The refusals matter as much as the reading: the sheet is built as
 * a dense grid, so a few bytes naming a far row or column would take the server's memory with it.
 */

/** A real workbook with its first sheet's XML rewritten. */
async function withSheet(change: (xml: string) => string): Promise<Uint8Array> {
  const files = unzipSync(await workbookBytes([['a', 'b']]));
  const path = 'xl/worksheets/sheet1.xml';
  const sheet = files[path];
  if (!sheet) throw new Error('no sheet in the workbook');
  files[path] = strToU8(change(strFromU8(sheet)));
  return zipSync(files);
}

const addRows = (rows: string) =>
  withSheet((xml) => xml.replace('</sheetData>', `${rows}</sheetData>`));

const problem = (bytes: Uint8Array) =>
  readXlsxRows(bytes).then(
    () => null,
    (error: unknown) => (error as { problem: string }).problem,
  );

const cell = (position: string) => `<c r="${position}" t="str"><v>x</v></c>`;

describe('isZip', () => {
  it('tells a workbook from text', async () => {
    expect(isZip(await workbookBytes([['a']]))).toBe(true);
    expect(isZip(strToU8('الاسم,البريد'))).toBe(false);
  });
});

describe('readXlsxRows', () => {
  it('reads the cells as text, keeping every row at its own number', async () => {
    const rows = await readXlsxRows(
      await workbookBytes([
        ['name', 'phone'],
        [null, null],
        ['أحمد', 501234567],
      ]),
    );
    expect(rows).toEqual([
      ['name', 'phone'],
      ['', ''],
      ['أحمد', '501234567'],
    ]);
  });

  it('ignores formatting left far below the data', async () => {
    const rows = await readXlsxRows(
      await addRows(
        '<row r="1048575"><c r="A1048575" s="0"/><c r="XFD1048575"/></row><row r="1048576"/>',
      ),
    );
    expect(rows).toEqual([['a', 'b']]);
  });

  it('refuses a cell too far down to be read', async () => {
    expect(await problem(await addRows(`<row r="10001">${cell('A10001')}</row>`))).toBe(
      'too_many_rows',
    );
    expect(await problem(await addRows(`<row r="900000000000">${cell('A2')}</row>`))).toBe(
      'too_many_rows',
    );
    expect(await problem(await addRows(`<row>${cell('A900000000000')}</row>`))).toBe(
      'too_many_rows',
    );
  });

  it('refuses a column beyond ZZ, and a position it cannot read', async () => {
    expect(await problem(await addRows(`<row r="2">${cell('ZZZZZZ2')}</row>`))).toBe('unreadable');
    expect(await problem(await addRows(`<row r="2">${cell('&#65;2')}</row>`))).toBe('unreadable');
    // A `>` inside an earlier attribute does not hide the position that follows it.
    expect(
      await problem(await addRows(`<row spans=">" r="900000000000">${cell('A2')}</row>`)),
    ).toBe('too_many_rows');
  });

  it('refuses a workbook that unpacks beyond the limit', async () => {
    const bomb = await withSheet((xml) => `${xml}<!--${' '.repeat(21_000_000)}-->`);
    expect(bomb.byteLength).toBeLessThan(1_000_000);
    expect(await problem(bomb)).toBe('too_large');
  });

  it('refuses a zip with no sheet in it', async () => {
    expect(await problem(zipSync({ 'hello.txt': strToU8('hi') }))).toBe('unreadable');
  });
});
