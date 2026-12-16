// Runs a query, logging and falling back instead of throwing, so one failed
// query doesn't take the whole page down. The flag says whether it worked.
export async function safe<T>(
  promise: Promise<T>,
  fallback: T,
): Promise<[T, boolean]> {
  try {
    return [await promise, true];
  } catch (error) {
    console.error("Query failed", error);
    return [fallback, false];
  }
}
