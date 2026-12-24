import type { SupabaseClient } from '@supabase/supabase-js';

import { RowsRefusedError, type Remote, type RemoteRow } from '@/db/sync';

/** Postgres error classes 22 and 23: the data itself was refused. */
const isRefusal = (code: string | undefined) => /^(22|23)/.test(code ?? '');

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async pull(table, columns, after, limit) {
      let query = client.from(table).select(columns.join(',')).order('synced_at').order('id').limit(limit);
      if (after) query = query.or(`synced_at.gt."${after.syncedAt}",and(synced_at.eq."${after.syncedAt}",id.gt.${after.id})`);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return data as unknown as RemoteRow[];
    },
    async push(table, rows) {
      const { data, error } = await client.from(table).upsert(rows, { onConflict: 'id' }).select('id, updated_at');
      if (error) throw isRefusal(error.code) ? new RowsRefusedError(error.message) : new Error(error.message);
      return (data as { id: string; updated_at: string }[]).map((row) => ({ id: row.id, updatedAt: row.updated_at }));
    },
  };
}
