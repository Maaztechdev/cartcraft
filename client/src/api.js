let token = localStorage.getItem('token') || '';
let role = localStorage.getItem('role') || 'customer';

export const setToken = (t, userRole = 'customer') => {
  token = t;
  role = t ? userRole : 'customer';
  if (t) {
    localStorage.setItem('token', t);
    localStorage.setItem('role', role);
  } else {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
  }
};
export const hasToken = () => Boolean(token);
export const getRole = () => role;

export async function api(method, path, body, headers = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}
