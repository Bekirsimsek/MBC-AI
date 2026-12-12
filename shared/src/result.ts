import type { ErrorDetail } from './schemas.js';

/** S2 result type: user errors come back as data, never as a thrown exception. */
export type Result<T> = { ok: true; value: T; warnings: string[] } | { ok: false; errors: ErrorDetail[] };
