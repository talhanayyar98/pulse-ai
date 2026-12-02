/** An error that maps directly to an HTTP response status. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/** MongoDB's error code for a write that breaks a unique index. */
const DUPLICATE_KEY = 11000;

/** Whether a MongoDB write failed because a unique index already holds its key. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === DUPLICATE_KEY
  );
}
