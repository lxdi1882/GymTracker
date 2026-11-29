export type BindValue = string | number | null;

export type Sqlite = {
  exec(sql: string): Promise<void>;
  run(sql: string, ...params: BindValue[]): Promise<{ changes: number }>;
  first<T>(sql: string, ...params: BindValue[]): Promise<T | null>;
  all<T>(sql: string, ...params: BindValue[]): Promise<T[]>;
};

export async function inTransaction<T>(db: Sqlite, action: () => Promise<T>): Promise<T> {
  await db.exec('BEGIN IMMEDIATE');
  try {
    const result = await action();
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    await db.exec('ROLLBACK').catch(() => {});
    throw error;
  }
}
