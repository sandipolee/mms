import type { SheetData } from 'write-excel-file/browser';

export type ExcelColumnType = 'string' | 'number';

export interface ExcelColumnSpec<T> {
  header: string;
  width: number;
  type: ExcelColumnType;
  value: (row: T) => string | number;
  totalValue?: string | number | null;
}

/**
 * Exports filtered report rows to an .xlsx workbook with column widths and an optional Totals footer row.
 */
export async function exportReportToExcel<T>(
  filename: string,
  sheetName: string,
  columns: ExcelColumnSpec<T>[],
  rows: T[],
  includeTotals = false
): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const headerRow: SheetData[number] = columns.map((col) => ({
    value: col.header,
    fontWeight: 'bold',
  }));

  const dataRows: SheetData = rows.map((row) =>
    columns.map((col) => {
      const raw = col.value(row);
      if (col.type === 'number') {
        const num = typeof raw === 'number' ? raw : Number(raw || 0);
        return { type: Number, value: Number.isFinite(num) ? num : 0 };
      }
      return { type: String, value: String(raw ?? '') };
    })
  );

  const sheetData: SheetData = [headerRow, ...dataRows];

  if (includeTotals && rows.length > 0) {
    const totalsRow: SheetData[number] = columns.map((col) => {
      if (col.totalValue === undefined || col.totalValue === null) {
        return { type: String, value: '' };
      }
      if (typeof col.totalValue === 'number') {
        return { type: Number, value: col.totalValue, fontWeight: 'bold' };
      }
      return { type: String, value: col.totalValue, fontWeight: 'bold' };
    });
    sheetData.push(totalsRow);
  }

  await writeXlsxFile(sheetData, {
    columns: columns.map((col) => ({ width: col.width })),
    sheet: sheetName.slice(0, 31),
  }).toFile(filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
