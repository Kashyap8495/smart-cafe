export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = 'BAD_REQUEST',
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Record') => new AppError(`${what} not found`, 404, 'NOT_FOUND');
export const forbidden = (message = 'You do not have permission to do this') => new AppError(message, 403, 'FORBIDDEN');
export const unauthorized = (message = 'Please sign in to continue') => new AppError(message, 401, 'UNAUTHORIZED');
export const conflict = (message: string, code = 'CONFLICT') => new AppError(message, 409, code);
