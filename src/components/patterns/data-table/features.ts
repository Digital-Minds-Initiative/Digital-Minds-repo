import {
  columnVisibilityFeature,
  createColumnHelper,
  metaHelper,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import type { LucideIcon } from 'lucide-react';

/** Extra per-column settings understood by DataTable. */
interface DataTableColumnMeta {
  /** Label in the column-visibility menu (needed when the header is not plain text). */
  label?: string;
  headerClassName?: string;
  cellClassName?: string;
  /**
   * On a phone each row is a slip. A `plain` cell (the row's name, its actions) is drawn without
   * its label and is placed by its own classes.
   */
  plain?: boolean;
  /**
   * How a cell is drawn on a phone when it is not `plain`: `tile` (the default) is a small
   * labelled box, two to a line; `chips` is the cell's own badges, with no label, under the name.
   */
  mobile?: 'chips' | 'tile';
  /** A small icon beside the column's header and, on a phone, beside the label of its tile. */
  icon?: LucideIcon;
}

/**
 * The table features every DataTable uses. Processing is server-side (manual), so no client row
 * models are registered — the API returns rows already filtered, sorted and paginated.
 */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

export type DataTableFeatures = typeof dataTableFeatures;

/*
 * Columns of one table have different value types (string, number, …). TanStack Table itself
 * types a column list as ColumnDef<…, any>; `unknown` would reject typed accessor columns because
 * ColumnDef is invariant in its value type.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
export type DataTableColumn<TData extends RowData> = ColumnDef<DataTableFeatures, TData, any>;

/** Column helper bound to DataTable's features: `const column = createDataTableColumnHelper<Member>()`. */
export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}
