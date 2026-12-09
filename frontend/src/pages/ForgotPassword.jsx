import { Link } from 'react-router-dom';

// Self-service reset needs email delivery, which is outside this project's scope (see the README).
export default function ForgotPassword() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8">
        <h1 className="text-2xl font-semibold">Forgot your password?</h1>
        <p className="mt-3 text-ink-soft">
          Password reset by email is not enabled in this demo. If you are already signed in you can change your password
          under <strong>Profile</strong>. Otherwise please ask a hospital administrator to help.
        </p>
        <Link to="/login" className="mt-6 inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">Back to sign in</Link>
      </div>
    </main>
  );
}
