import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env';

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.',
  });
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5 MB size limit.'
        : `Upload error: ${err.message}`;
    res.status(400).json({
      success: false,
      message,
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
    });
    return;
  }

  const duplicate = err as Error & { code?: number };
  if (duplicate.code === 11000) {
    res.status(409).json({
      success: false,
      message: 'An account or registration request with this email already exists.',
    });
    return;
  }

  if (!env.isTest) {
    console.error('Unhandled backend error:', err.message);
  }

  res.status(500).json({
    success: false,
    message:
      err.message && err.message.startsWith('Invalid file')
        ? err.message
        : 'An unexpected server error occurred. Please try again.',
  });
}
