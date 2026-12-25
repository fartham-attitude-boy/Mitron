export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  if (!contentType.includes('application/json')) {
    if (text.toLowerCase().includes('starting server') || text.trim().startsWith('<!doctype')) {
      throw new Error('Server is warming up—please tap retry in a second.');
    }
    throw new Error(`Unexpected response (${res.status}). Please try again.`);
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Could not read server response. Please try again.');
  }

  if (!res.ok) {
    const errObj = data as { error?: string };
    throw new Error(errObj?.error || `Request failed (${res.status})`);
  }

  return data as T;
}
