import client from '../api/client.js';

/** Downloads a file from an authenticated API endpoint (a plain link would not send the JWT). */
export async function downloadFile(path, filename) {
  const res = await client.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
