import type { ErrorRequestHandler, Response } from 'express';
import { ApiErrorSchema } from '@urban2053/shared';

export function apiError(res: Response, status: number, code: string, message_tr: string, details?: unknown): void {
  res.status(status).json(ApiErrorSchema.parse({ error: { code, message_tr, ...(details === undefined ? {} : { details }) } }));
}
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (error?.type === 'entity.parse.failed') {
    apiError(res, 400, 'INVALID_JSON', 'İstek gövdesi geçerli JSON olmalı.');
  } else if (error?.type === 'entity.too.large') {
    apiError(res, 413, 'PAYLOAD_TOO_LARGE', 'İstek gövdesi izin verilen boyutu aşıyor.');
  } else {
    apiError(res, 500, 'INTERNAL_ERROR', 'Sunucuda beklenmeyen bir hata oluştu.');
  }
};
