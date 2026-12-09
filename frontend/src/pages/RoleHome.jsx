import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_LABEL } from '../utils/roles.js';

// Landing screen for every role after sign-in. Phase 2 only: it shows the real account
// data returned by the API. Each role's working screens are added in later phases.
export default function RoleHome() {
  const { user } = useAuth();
  const firstName = user.name.replace(/^Dr\.\s*/, '').split(' ')[0];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Namaste, {firstName}</h1>
      <p className="mt-1 text-ink-soft">You are signed in as {ROLE_LABEL[user.role]}.</p>

      <section className="mt-6 max-w-md rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-medium text-ink-soft">Your account</h2>
        <dl className="mt-3 grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5">
          <dt className="text-ink-soft">Name</dt><dd>{user.name}</dd>
          <dt className="text-ink-soft">Email</dt><dd className="break-all">{user.email}</dd>
          <dt className="text-ink-soft">Phone</dt><dd>{user.phone || 'Not added'}</dd>
          <dt className="text-ink-soft">Role</dt><dd>{ROLE_LABEL[user.role]}</dd>
        </dl>
      </section>
    </div>
  );
}
