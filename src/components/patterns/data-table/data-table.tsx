'use client';

import {
  useTable,
  type ColumnVisibilityState,
  type OnChangeFn,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, type ReactNode } from 'react';

import { cn } from '@/client/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { ColumnVisibilityMenu } from './column-visibility-menu';
import { dataTableFeatures, type DataTableColumn } from './features';
import { DataTablePagination } from './pagination';

const EMPTY_SELECTION: RowSelectionState = {};
const EMPTY_VISIBILITY: ColumnVisibilityState = {};
const SELECT_COLUMN_ID = '__select';

/**
 * A row on a phone is a slip, not a table row: its own bordered card with the member's name on top
 * (the select box and the actions sit in its corners), the chips under a dashed rule, and the
 * numbers as small tiles in two columns. Rows are separated by space, never by a shared line.
 */
const CARD_ROW = [
  'max-sm:relative max-sm:grid max-sm:grid-cols-2 max-sm:content-start max-sm:gap-2 max-sm:p-3',
  'max-sm:rounded-xl max-sm:border! max-sm:border-border max-sm:bg-surface',
  'max-sm:hover:bg-surface max-sm:data-[state=selected]:border-primary max-sm:data-[state=selected]:bg-primary-subtle',
].join(' ');

/** Every cell on a phone spans the slip unless it says otherwise. */
const CARD_CELL = 'max-sm:col-span-2 max-sm:min-w-0 max-sm:p-0';

/** `chips`: the cell's own badges, no label, under the name. */
const CARD_CHIPS = 'max-sm:order-1';

/** `tile`: label above, value below, two to a line, on a sunken ground. */
const CARD_TILE = [
  'max-sm:order-2 max-sm:col-span-1 max-sm:flex max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:gap-1',
  'max-sm:rounded-lg max-sm:bg-surface-2 max-sm:px-3 max-sm:py-2 max-sm:text-sm max-sm:font-semibold max-sm:break-words',
].join(' ');

interface DataTableProps<TData extends RowData> {
  /** Stable (module-level or memoised) column definitions. Build them with createDataTableColumnHelper. */
  columns: ReadonlyArray<DataTableColumn<TData>>;
  /** The current page of rows, exactly as the API returned it. */
  data: TData[];
  getRowId: (row: TData) => string;
  /** Total number of rows on the server, across all pages. */
  rowCount: number;

  pagination: PaginationState;
  onPaginationChange: OnChangeFn<PaginationState>;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;

  /** Passing these enables the checkbox column and bulk actions. */
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  /** Passing these enables the column-visibility menu. */
  columnVisibility?: ColumnVisibilityState;
  onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>;

  /** First load: shows skeleton rows. */
  isLoading?: boolean;
  /** Background refetch (e.g. after a page change): dims the rows. */
  isFetching?: boolean;
  /** Shown when there are no rows. Defaults to a short message. */
  emptyState?: ReactNode;
  /** Filters and actions shown above the table. */
  toolbar?: ReactNode;
  /** Actions at the end of the toolbar, beside the column-visibility menu. */
  toolbarEnd?: ReactNode;
  /** Shown above the table while rows are selected. */
  bulkActions?: (selection: { ids: string[]; clear: () => void }) => ReactNode;
  /** Accessible name of the table. */
  label: string;
  pageSizeOptions?: readonly number[];
}

/**
 * Server-side data table: pagination, sorting and filtering happen in the API; this component
 * renders a page and reports state changes. Keep its state in the URL (see useMembersQueryState
 * for the pattern) so pages are shareable and the back button works.
 */
export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  rowCount,
  pagination,
  onPaginationChange,
  sorting,
  onSortingChange,
  rowSelection,
  onRowSelectionChange,
  columnVisibility,
  onColumnVisibilityChange,
  isLoading = false,
  isFetching = false,
  emptyState,
  toolbar,
  toolbarEnd,
  bulkActions,
  label,
  pageSizeOptions,
}: DataTableProps<TData>) {
  const t = useTranslations('ui.dataTable');
  const selectable = onRowSelectionChange !== undefined;

  const allColumns = useMemo<ReadonlyArray<DataTableColumn<TData>>>(() => {
    if (!selectable) return columns;
    const selectColumn: DataTableColumn<TData> = {
      id: SELECT_COLUMN_ID,
      enableSorting: false,
      enableHiding: false,
      meta: {
        headerClassName: 'w-10 max-sm:w-auto',
        // On a phone the box sits in the slip's start corner, level with the avatar.
        cellClassName: 'w-10 max-sm:absolute max-sm:start-3 max-sm:top-5 max-sm:w-auto',
        plain: true,
      },
      header: ({ table }) => (
        <label className="flex items-center gap-2">
          <Checkbox
            aria-label={t('selectAll')}
            checked={
              table.getIsAllPageRowsSelected()
                ? true
                : table.getIsSomePageRowsSelected()
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(value === true)}
          />
          <span className="text-xs font-medium text-fg-muted sm:hidden">{t('selectAllShort')}</span>
        </label>
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={t('selectRow')}
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(value === true)}
        />
      ),
    };
    return [selectColumn, ...columns];
  }, [columns, selectable, t]);

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns as Array<DataTableColumn<TData>>,
    data,
    getRowId: (row) => getRowId(row),
    rowCount,
    manualPagination: true,
    manualSorting: true,
    enableMultiSort: false,
    // Sorting is server-side, so columns opt in (`enableSorting: true`) only for fields the API sorts by.
    defaultColumn: { enableSorting: false },
    enableRowSelection: selectable,
    state: {
      pagination,
      sorting,
      rowSelection: rowSelection ?? EMPTY_SELECTION,
      columnVisibility: columnVisibility ?? EMPTY_VISIBILITY,
    },
    onPaginationChange,
    onSortingChange,
    ...(onRowSelectionChange ? { onRowSelectionChange } : {}),
    ...(onColumnVisibilityChange ? { onColumnVisibilityChange } : {}),
  });

  const selectedIds = Object.keys(rowSelection ?? EMPTY_SELECTION).filter(
    (id) => rowSelection?.[id],
  );
  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const rows = table.getRowModel().rows;

  return (
    <div className="flex flex-col gap-3">
      {toolbar || toolbarEnd || onColumnVisibilityChange ? (
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface-1 p-3">
          <div className="flex min-w-0 basis-full flex-wrap items-center gap-2 sm:flex-1 sm:basis-0">
            {toolbar}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {toolbarEnd}
            {onColumnVisibilityChange ? <ColumnVisibilityMenu table={table} /> : null}
          </div>
        </div>
      ) : null}

      {selectable && selectedIds.length > 0 ? (
        <div
          role="region"
          aria-label={t('bulkActions')}
          className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary-subtle px-3 py-2 text-sm text-primary-subtle-fg"
        >
          <span className="font-medium">{t('selected', { count: selectedIds.length })}</span>
          <div className="flex flex-wrap items-center gap-2">
            {bulkActions?.({ ids: selectedIds, clear: () => table.resetRowSelection(true) })}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="ms-auto"
            onClick={() => table.resetRowSelection(true)}
          >
            {t('clearSelection')}
          </Button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-surface-1 max-sm:overflow-visible max-sm:border-0 max-sm:bg-transparent">
        {/*
          Below the `sm` breakpoint the table is drawn as a list of slips: every row is a card, its
          cells either chips or labelled tiles (the label comes from the column's `meta.label`), and
          the header row becomes the sort chips. From `sm` up it is the ordinary table.
        */}
        <Table
          aria-label={label}
          aria-busy={isLoading || isFetching || undefined}
          className="max-sm:block"
        >
          <TableHeader className="max-sm:mb-3 max-sm:block max-sm:rounded-xl max-sm:border max-sm:border-border max-sm:bg-surface">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                key={headerGroup.id}
                className="hover:bg-transparent max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-2 max-sm:border-0 max-sm:px-3 max-sm:py-2.5"
              >
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta;
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        meta?.headerClassName,
                        'max-sm:h-auto max-sm:p-0',
                        // On a phone only the columns that sort, and the select-all box, keep a header.
                        !canSort && header.column.id !== SELECT_COLUMN_ID && 'max-sm:hidden',
                      )}
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : canSort
                              ? 'none'
                              : undefined
                      }
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            '-mx-2 inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-surface-3 hover:text-fg max-sm:mx-0 max-sm:min-h-9 max-sm:border max-sm:border-border max-sm:bg-surface-1 max-sm:px-3',
                            'outline-none focus-visible:outline-2 focus-visible:outline-ring',
                            sorted && 'text-fg',
                          )}
                        >
                          {meta?.icon ? (
                            <meta.icon className="size-3.5 shrink-0 text-fg-subtle" aria-hidden />
                          ) : null}
                          <table.FlexRender header={header} />
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ChevronsUpDown className="size-3.5 opacity-50" aria-hidden />
                          )}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          {meta?.icon ? (
                            <meta.icon className="size-3.5 shrink-0 text-fg-subtle" aria-hidden />
                          ) : null}
                          <table.FlexRender header={header} />
                        </span>
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody
            className={cn(
              'max-sm:grid max-sm:gap-3',
              isFetching && !isLoading && 'opacity-60 transition-opacity',
            )}
          >
            {isLoading ? (
              Array.from({ length: Math.min(pagination.pageSize, 8) }, (_, index) => (
                <TableRow
                  key={`skeleton-${index}`}
                  className={cn('hover:bg-transparent', CARD_ROW)}
                >
                  {Array.from({ length: visibleColumnCount }, (_, cellIndex) => (
                    <TableCell key={cellIndex} className="max-sm:col-span-2">
                      <Skeleton className="h-4 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent max-sm:block max-sm:rounded-xl max-sm:border max-sm:border-border max-sm:bg-surface">
                <TableCell
                  colSpan={visibleColumnCount}
                  className="py-10 text-center text-fg-muted max-sm:block"
                >
                  {emptyState ?? t('noResults')}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                  className={CARD_ROW}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    const role = meta?.plain ? 'plain' : (meta?.mobile ?? 'tile');
                    const Icon = meta?.icon;
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          CARD_CELL,
                          role === 'chips' && CARD_CHIPS,
                          role === 'tile' && CARD_TILE,
                          meta?.cellClassName,
                        )}
                      >
                        {role === 'tile' && meta?.label ? (
                          <span className="flex items-center gap-1.5 text-[11px] font-normal text-fg-muted sm:hidden">
                            {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
                            {meta.label}
                          </span>
                        ) : null}
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination table={table} pageSizeOptions={pageSizeOptions} isLoading={isLoading} />
    </div>
  );
}
