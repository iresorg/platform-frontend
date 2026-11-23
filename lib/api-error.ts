export class ApiError extends Error {
  status: number;
  // The backend's error.code, e.g. AI_ANALYSIS_ACTIVE, when it sent one.
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
