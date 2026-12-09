import { useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client.js';

// Public page at /status: live API + database health, handy for checking a deployment.
export default function StatusPage() {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    client
      .get('/health')
      .then((res) => !cancelled && setState({ status: 'ok', data: res.data }))
      .catch((err) => !cancelled && setState({ status: 'error', message: errorMessage(err) }));
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-12">
      <h1 className="text-3xl font-semibold text-brand">MediCare</h1>
      <p className="mt-1 text-ink-soft">System status</p>
      <section aria-live="polite" className="mt-8 rounded-lg border border-slate-200 bg-white p-5">
        {state.status === 'loading' && <p>Checking the server…</p>}
        {state.status === 'error' && <p role="alert" className="font-medium text-red-700">{state.message}</p>}
        {state.status === 'ok' && (
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1">
            <dt className="text-ink-soft">API</dt><dd className="font-medium text-brand">Running</dd>
            <dt className="text-ink-soft">Database</dt><dd className="font-medium text-brand">Connected ({state.data.databaseName})</dd>
            <dt className="text-ink-soft">Server time</dt><dd>{new Date(state.data.serverTime).toLocaleString()}</dd>
          </dl>
        )}
      </section>
    </main>
  );
}
