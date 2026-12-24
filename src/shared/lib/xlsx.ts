import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { readSheet, type CellValue } from 'read-excel-file/universal';

/*
 * Reading an uploaded workbook (docs/adr/0021-csv-member-import.md): the first sheet, as text.
 *
 * An .xlsx is a zip of XML, and the reader builds the sheet as a dense grid: every row up to the
 * highest row number the file names, every column up to the furthest cell. So a file of a few
 * hundred bytes can ask for billions of cells, and one of a megabyte can inflate to a gigabyte.
 * This unpacks the archive under a size limit, refuses positions no filled-in sheet has, and packs
 * what it checked into a fresh archive, so the reader only ever sees checked bytes.
 */

/** The XML of a workbook, unpacked. A 1000-row sheet is well under a tenth of this. */
const MAX_XML_BYTES = 20_000_000;
/** As many lines as a CSV may hold before it is refused unread. */
const MAX_ROW = 10_000;
/** Columns `A` to `ZZ`. */
const MAX_COLUMN_LETTERS = 2;

export type XlsxArchiveProblem = 'unreadable' | 'too_large' | 'too_many_rows';

export class XlsxArchiveError extends Error {
  constructor(readonly problem: XlsxArchiveProblem) {
    super(problem);
  }
}

/**
 * The first sheet as text cells: index 0 is row 1, and an empty row in between stays in its place,
 * so the numbers match what the spreadsheet shows.
 */
export async function readXlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const checked = checkXlsxArchive(bytes);
  try {
    // A copy, so the reader gets exactly these bytes and not the buffer they may be a view into.
    const rows = await readSheet(new Uint8Array(checked).buffer);
    return rows.map((row) => row.map(cellText));
  } catch {
    throw new XlsxArchiveError('unreadable');
  }
}

/** Numbers come as numbers: a phone typed into a number cell has lost its leading zero. */
function cellText(value: CellValue | null): string {
  if (value === null) return '';
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
}

/** A zip's first bytes, which is what an .xlsx starts with and a CSV never does. */
export function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

function checkXlsxArchive(bytes: Uint8Array): Uint8Array {
  const files = unpack(bytes);
  const checked: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    checked[path] = strToU8(checkPositions(dropEmptyCells(strFromU8(content))));
  }
  return zipSync(checked, { level: 0 });
}

function unpack(bytes: Uint8Array): Record<string, Uint8Array> {
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      // The declared size is also all the space an entry is given, so it cannot be understated.
      filter: (file) => {
        if (!file.name.endsWith('.xml') && !file.name.endsWith('.xml.rels')) return false;
        total += file.originalSize;
        return total <= MAX_XML_BYTES;
      },
    });
  } catch {
    throw new XlsxArchiveError('unreadable');
  }
  if (total > MAX_XML_BYTES) throw new XlsxArchiveError('too_large');
  return files;
}

/**
 * A cell that was only formatted (`<c r="B7" s="3"/>`) holds nothing, and neither does a row left
 * with none. Spreadsheets write them far below the last filled row, so they go before the row
 * limit is applied.
 */
function dropEmptyCells(xml: string): string {
  return xml
    .replace(/<(?:[\w-]+:)?c(?=[\s/])[^<>]*\/>/g, '')
    .replace(/<(?:[\w-]+:)?row(?=[\s/])[^<>]*\/>/g, '')
    .replace(/<((?:[\w-]+:)?row)(?=[\s>])[^<>]*>\s*<\/\1>/g, '');
}

/** A start tag of a row or a cell, whatever its attributes hold. */
const ROW_OR_CELL = /<(?:[\w-]+:)?(?:row|c)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const POSITION = /^([A-Z]*)([0-9]+)$/;

function checkPositions(xml: string): string {
  for (const [tag] of xml.matchAll(ROW_OR_CELL)) {
    for (const [, name, double, single] of tag.matchAll(ATTRIBUTE)) {
      if (name !== 'r') continue;
      // Anything but plain letters and digits is refused: the reader must not see a position
      // this did not understand.
      const position = POSITION.exec(double ?? single ?? '');
      if (!position) throw new XlsxArchiveError('unreadable');
      const [, column = '', row = ''] = position;
      if (column.length > MAX_COLUMN_LETTERS) throw new XlsxArchiveError('unreadable');
      if (Number(row) > MAX_ROW) throw new XlsxArchiveError('too_many_rows');
    }
  }
  return xml;
}
