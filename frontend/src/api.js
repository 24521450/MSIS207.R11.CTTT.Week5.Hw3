export async function apiRequest(path, getToken, { method = 'GET', body, signal } = {}) {
  const token = await getToken();
  const response = await fetch(path, {
    method, body, signal,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body instanceof URLSearchParams ? {} : body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu.');
  return data;
}
