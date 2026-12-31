/**
 * Error handling utility
 * Provides structured error types and user-friendly message mapping
 */

export type ErrorCategory =
  "API" | "Auth" | "Validation" | "Network" | "Unknown";

export interface AppErrorContext {
  category: ErrorCategory;
  statusCode?: number;
  originalError?: unknown;
  userFriendlyMessage: string;
  technicalDetails?: string;
}

/**
 * Custom error class for application errors
 * Extends native Error with structured context
 */
export class AppError extends Error {
  public readonly context: AppErrorContext;

  constructor(message: string, context: Partial<AppErrorContext> = {}) {
    super(message);
    this.name = "AppError";

    this.context = {
      category: "Unknown",
      userFriendlyMessage: "Une erreur est survenue",
      ...context,
    };

    // Maintain proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, AppError.prototype);
  }

  /**
   * Get user-friendly error message
   */
  getUserMessage(): string {
    return this.context.userFriendlyMessage;
  }

  /**
   * Get technical error details (for logging)
   */
  getTechnicalDetails(): string {
    return (
      this.context.technicalDetails || this.message || "Unknown error occurred"
    );
  }
}

/**
 * Map HTTP status codes to user-friendly messages
 */
const HTTP_ERROR_MESSAGES: Record<number, string> = {
  400: "Requête invalide. Veuillez vérifier vos données.",
  401: "Authentification requise. Connectez-vous.",
  403: "Accès refusé.",
  404: "Ressource non trouvée.",
  409: "Conflit détecté. Actualisez et réessayez.",
  429: "Trop de requêtes. Attendez avant de réessayer.",
  500: "Erreur serveur. Veuillez réessayer.",
  502: "Service indisponible. Réessayez dans quelques instants.",
  503: "Service en maintenance. Réessayez plus tard.",
  504: "Délai d'attente dépassé. Réessayez.",
};

/**
 * Parse error from axios response and create AppError
 */
export function parseApiError(error: unknown): AppError {
  // Axios error
  if (
    error &&
    typeof error === "object" &&
    "response" in error &&
    "config" in error
  ) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const axiosError = error as any;
    const status = axiosError.response?.status as number | undefined;
    const data = axiosError.response?.data as unknown;

    // Extract error message from response
    const rawMessage =
      (typeof data === "object" && data !== null
        ? (data as Record<string, unknown>).message ||
          (data as Record<string, unknown>).error
        : null) || "API error";
    // ValidationPipe renvoie un tableau de messages
    const errorMessage =
      typeof rawMessage === "string"
        ? rawMessage
        : Array.isArray(rawMessage) &&
            rawMessage.length > 0 &&
            rawMessage.every((m) => typeof m === "string")
          ? rawMessage.join(", ")
          : "API error";

    const userMessage =
      (status && HTTP_ERROR_MESSAGES[status]) || "Une erreur est survenue";

    return new AppError(errorMessage as string, {
      category: status === 401 ? "Auth" : "API",
      statusCode: status,
      userFriendlyMessage: userMessage,
      technicalDetails: `API Error: ${status} - ${errorMessage}`,
      originalError: error,
    });
  }

  // Network error (no response)
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    error.message === "Network Error"
  ) {
    return new AppError("Network error", {
      category: "Network",
      userFriendlyMessage:
        "Erreur de connexion. Vérifiez votre connexion internet.",
      technicalDetails: "Network request failed",
      originalError: error,
    });
  }

  // Timeout error
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "ECONNABORTED"
  ) {
    return new AppError("Request timeout", {
      category: "Network",
      userFriendlyMessage: "Délai d'attente dépassé. Réessayez.",
      technicalDetails: "Request timeout after 10s",
      originalError: error,
    });
  }

  // Unknown error
  if (error instanceof Error) {
    return new AppError(error.message, {
      category: "Unknown",
      userFriendlyMessage: "Une erreur inattendue est survenue",
      technicalDetails: error.stack,
      originalError: error,
    });
  }

  // Fallback
  return new AppError("Unknown error", {
    category: "Unknown",
    userFriendlyMessage: "Une erreur inattendue est survenue",
    originalError: error,
  });
}

/**
 * Log error safely (for monitoring/debugging)
 */
export function logError(error: AppError | Error): void {
  // In development, log to console
  if (import.meta.env.DEV) {
    console.error(
      `[${error instanceof AppError ? error.context.category : "Error"}]`,
      error,
    );
  }

  // In production, send to error tracking service (e.g., Sentry)
  // Example: window.Sentry?.captureException(error);
}

/**
 * Is user-facing error (safe to show in UI)
 */
export function isUserFacingError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Message renvoyé par le serveur quand parseApiError n'en trouve aucun. */
const NO_SERVER_MESSAGE = "API error";

/**
 * Message d'erreur envoyé par l'API, qu'on ait une AppError (rejet de
 * l'intercepteur axios) ou une erreur axios brute. undefined s'il n'y en a pas.
 */
export function apiErrorMessage(error: unknown): string | undefined {
  const parsed = error instanceof AppError ? error : parseApiError(error);
  if (parsed.context.category !== "API" && parsed.context.category !== "Auth")
    return undefined;
  return parsed.message && parsed.message !== NO_SERVER_MESSAGE
    ? parsed.message
    : undefined;
}

/**
 * Champ visé par l'erreur, quand l'API le précise (`field` dans la réponse, ex.
 * le 409 de l'inscription). undefined sinon.
 */
export function apiErrorField(error: unknown): string | undefined {
  const parsed = error instanceof AppError ? error : parseApiError(error);
  const original = parsed.context.originalError as
    { response?: { data?: { field?: unknown } } } | undefined;
  const field = original?.response?.data?.field;
  return typeof field === "string" ? field : undefined;
}

/** Statut HTTP d'une erreur d'API (AppError ou erreur axios brute). */
export function apiErrorStatus(error: unknown): number | undefined {
  const parsed = error instanceof AppError ? error : parseApiError(error);
  return parsed.context.statusCode;
}
