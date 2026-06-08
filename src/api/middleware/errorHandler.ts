/**
 * 统一错误处理中间件
 * BloodTrace-Clue API错误处理
 */

import { Request, Response, NextFunction } from 'express';

/**
 * 错误类型
 */
export interface ApiError extends Error {
  statusCode?: number;
  details?: unknown;
}

/**
 * 统一错误处理中间件
 */
export function errorHandler(
  err: ApiError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error('[Error]', err.message);

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err.details,
    path: req.path,
    timestamp: new Date().toISOString(),
  });
}

/**
 * 创建带状态码的错误
 */
export function createError(message: string, statusCode: number): ApiError {
  const error: ApiError = new Error(message);
  error.statusCode = statusCode;
  return error;
}

/**
 * 400 错误 - 参数错误
 */
export function badRequest(message: string): ApiError {
  return createError(message, 400);
}

/**
 * 404 错误 - 未找到
 */
export function notFound(message: string): ApiError {
  return createError(message, 404);
}

/**
 * 500 错误 - 服务器内部错误
 */
export function internalError(message: string, details?: unknown): ApiError {
  const error = createError(message, 500);
  error.details = details;
  return error;
}
