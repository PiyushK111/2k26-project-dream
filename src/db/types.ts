export type BindValue = string | number | null;

/**
 * The part of the expo-sqlite database API the app uses. Feature code depends
 * on this instead of expo-sqlite, so the same code runs against Node's SQLite
 * in tests.
 */
export interface Db {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: BindValue[]): Promise<unknown>;
  getFirstAsync<T>(source: string, params: BindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params: BindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Reads a JSON list column, tolerating anything unexpected. */
export function parseList(text: string | null): string[] {
  if (!text) return [];
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}
