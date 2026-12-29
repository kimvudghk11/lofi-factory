export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(reply.error);
  return reply as T;
}
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
