import { useMemo } from 'react';
import { viewColumns } from '@simple-modelisation/model/sql/views.ts';

/** A View's columns as far as a scan of its query can tell (ADR 0012). */
export const useViewColumns = (sql: string) => useMemo(() => viewColumns(sql), [sql]);
