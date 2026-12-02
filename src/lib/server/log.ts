/** A timestamped log line for a long-running process: "[web] 2026-12-02T09:00:00.000Z ready". */
export function createLog(tag: string): (message: string) => void {
  return (message) => console.log(`[${tag}] ${new Date().toISOString()} ${message}`);
}
