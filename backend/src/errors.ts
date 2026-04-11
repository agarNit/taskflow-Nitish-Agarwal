// Central error hierarchy. Services throw these; app.ts maps them to HTTP responses.

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'bad request', fields?: Record<string, string>) {
    super(400, message, fields);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'unauthorized') {
    super(401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'forbidden') {
    super(403, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'not found') {
    super(404, message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'conflict') {
    super(409, message);
  }
}
