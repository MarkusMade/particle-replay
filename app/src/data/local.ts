export async function localJSON(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, {
    signal, mode: 'same-origin', credentials: 'omit', redirect: 'error',
  });
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
  return response.json();
}
