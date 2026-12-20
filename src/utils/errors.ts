export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: Record<string, string>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends HttpError {
  constructor(message = 'Requête invalide.') {
    super(400, message);
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = 'Vous devez être connecté pour accéder à cette ressource.') {
    super(401, message);
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = "Vous n'avez pas les droits nécessaires pour cette action.") {
    super(403, message);
  }
}

export class NotFoundError extends HttpError {
  constructor(message = 'Ressource introuvable.') {
    super(404, message);
  }
}

export class ConflictError extends HttpError {
  constructor(message = 'Cette action est en conflit avec l’état actuel des données.') {
    super(409, message);
  }
}

export class ValidationError extends HttpError {
  constructor(
    public readonly fields: Record<string, string>,
    message = 'Certaines données sont invalides.',
  ) {
    super(422, message, fields);
  }
}
