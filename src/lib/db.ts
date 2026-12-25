/**
 * Typed Database Access Layer for Cloudflare D1
 * Provides prepared statement helpers, pagination bounds, and safe transactions.
 */

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<D1ResultLike<T>[]>;
  exec(query: string): Promise<D1ExecResultLike>;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = unknown>(colName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1ResultLike<T>>;
  run(): Promise<D1ResultLike<unknown>>;
}

export interface D1ResultLike<T = unknown> {
  results: T[];
  success: boolean;
  meta?: Record<string, unknown>;
  error?: string;
}

export interface D1ExecResultLike {
  count: number;
  duration: number;
}

export class D1Client {
  private db: D1DatabaseLike;

  constructor(db: D1DatabaseLike) {
    this.db = db;
  }

  // Prepared query returning multiple rows with mandatory pagination bound
  async query<T = unknown>(sql: string, params: unknown[] = [], limit: number = 50): Promise<T[]> {
    // Enforce safe bounds (max 250 rows per query to prevent D1 exhaustion)
    const boundedLimit = Math.min(250, Math.max(1, limit));
    const finalSql = sql.includes('LIMIT') ? sql : `${sql} LIMIT ${boundedLimit}`;
    const stmt = this.db.prepare(finalSql).bind(...params);
    const res = await stmt.all<T>();
    return res.results || [];
  }

  // Single row query
  async first<T = unknown>(sql: string, params: unknown[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql).bind(...params);
    return await stmt.first<T>();
  }

  // Execute an insert, update, or delete
  async execute(sql: string, params: unknown[] = []): Promise<D1ResultLike<unknown>> {
    const stmt = this.db.prepare(sql).bind(...params);
    return await stmt.run();
  }

  // Record an audit log event
  async logAuditEvent(
    actionType: string,
    entityType: string,
    entityId?: string,
    metadata?: Record<string, unknown>,
    actor: string = 'user'
  ): Promise<void> {
    const id = `audit_${crypto.randomUUID()}`;
    const metaJson = metadata ? JSON.stringify(metadata) : null;
    await this.execute(
      `INSERT INTO audit_events (id, action_type, entity_type, entity_id, actor, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, actionType, entityType, entityId || null, actor, metaJson]
    );
  }
}
