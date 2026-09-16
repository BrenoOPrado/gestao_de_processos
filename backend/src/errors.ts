/** Erro com status HTTP para ser traduzido pela camada de rotas. */
export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export function badRequest(message: string): HttpError {
  return new HttpError(400, message);
}

export function unauthorized(message: string): HttpError {
  return new HttpError(401, message);
}

export function forbidden(message: string): HttpError {
  return new HttpError(403, message);
}

export function notFound(message: string): HttpError {
  return new HttpError(404, message);
}

export function conflict(message: string): HttpError {
  return new HttpError(409, message);
}

export function tooManyRequests(message: string): HttpError {
  return new HttpError(429, message);
}

export function serviceUnavailable(message: string): HttpError {
  return new HttpError(503, message);
}
