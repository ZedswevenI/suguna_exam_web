const TECHNICAL_PATTERN =
  /http failure|localhost:\d+|127\.0\.0\.1|https?:\/\/|timeout|time ?out|network ?error|failed to fetch|econnrefused|enotfound|cast to|objectid|mongoose|mongodb|syntaxerror|typeerror|referenceerror|e11000|status code|internal server error|bad request|unauthorized|forbidden|unprocessable|stack|json|undefined|\bnull\b|exception|\b[0-9a-f]{24}\b|\b(?:entiId|tenantId|regNo|batchId|examId|testId|subjectId|studentId|questionId|sectionId|admissionNo)\b|answers\[\]|^[A-Z_]{4,}$/i;

export function sanitizeApiMessage(message: unknown, fallback: string): string {
  const msg = typeof message === 'string' ? message.trim() : '';
  if (msg && msg.length <= 160 && !TECHNICAL_PATTERN.test(msg)) {
    return msg;
  }
  return fallback;
}

export function toUserErrorMessage(err: any, fallback: string): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'You appear to be offline. Please check your internet connection and try again.';
  }
  if (err?.name === 'TimeoutError' || err?.status === 0) {
    return 'Unable to connect right now. Please check your internet connection and try again.';
  }

  const serverMsg =
    typeof err?.error?.message === 'string'
      ? err.error.message
      : typeof err?.error === 'string'
      ? err.error
      : '';

  if (serverMsg && !serverMsg.trim().startsWith('<')) {
    const cleaned = sanitizeApiMessage(serverMsg, '');
    if (cleaned) return cleaned;
  }

  switch (err?.status) {
    case 401:
      return 'Your session has ended. Please sign in again.';
    case 403:
      return 'You do not have access to this right now.';
    case 409:
      return 'This has already been recorded. Please refresh the page to check.';
    case 429:
      return 'Too many attempts right now. Please wait a moment and try again.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Something went wrong on our side. Please try again in a moment.';
  }

  return fallback;
}
