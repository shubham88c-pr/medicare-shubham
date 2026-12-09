import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage, fieldErrors } from '../api/client.js';
import FormField from '../components/FormField.jsx';
import { validateEmail } from '../utils/validation.js';
import { DEMO_ACCOUNTS } from '../utils/demoAccounts.js';
import { ROLE_HOME, ROLE_LABEL } from '../utils/roles.js';

const ROLES = ['PATIENT', 'DOCTOR', 'ADMIN', 'PHARMACIST'];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', role: 'PATIENT' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: '' }));
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = {
      email: validateEmail(form.email),
      password: form.password ? '' : 'Password is required',
    };
    setErrors(found);
    if (found.email || found.password) return;

    setSubmitting(true);
    setFormError('');
    try {
      const user = await login(form.email.trim(), form.password, form.role);
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen md:grid-cols-[2fr,3fr]">
      <aside className="order-2 bg-brand px-8 py-10 text-white md:order-1 md:px-12 md:py-16">
        <p className="text-2xl font-semibold">+ MediCare</p>
        <h2 className="mt-10 text-3xl font-semibold leading-tight">Your health, organised.</h2>
        <p className="mt-3 max-w-sm text-teal-50">Appointments, prescriptions and medicines in one place.</p>

        <fieldset className="mt-10">
          <legend className="text-sm font-medium text-teal-50">I am signing in as</legend>
          <div className="mt-3 space-y-2">
            {ROLES.map((r) => (
              <label key={r} className={`flex cursor-pointer items-center justify-between rounded-md px-4 py-3 font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white ${form.role === r ? 'bg-white text-brand' : 'bg-black/20 hover:bg-black/30'}`}>
                <span>{ROLE_LABEL[r]}</span>
                <input type="radio" name="role-card" value={r} checked={form.role === r} onChange={set('role')} className="sr-only" />
                <span aria-hidden="true">{form.role === r ? '●' : '›'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </aside>

      <main className="order-1 flex items-center justify-center px-6 py-12 md:order-2">
        <form onSubmit={handleSubmit} noValidate className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Welcome back</h1>
          <p className="mt-1 text-ink-soft">Sign in to continue to MediCare.</p>

          {formError && (
            <div role="alert" className="mt-5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</div>
          )}

          <div className="mt-6 space-y-4">
            <FormField id="email" label="Email address" type="email" autoComplete="email" inputMode="email"
              placeholder="you@example.com" value={form.email} onChange={set('email')} error={errors.email} />
            <FormField id="password" label="Password" autoComplete="current-password"
              type={showPassword ? 'text' : 'password'} value={form.password} onChange={set('password')} error={errors.password}
              trailing={
                <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}
                  className="rounded px-2 py-1 text-sm font-medium text-brand hover:bg-brand-wash">
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              } />
            <p className="-mt-2 text-right text-sm"><Link to="/forgot-password" className="font-medium text-brand underline">Forgot password?</Link></p>
            <div>
              <label htmlFor="role" className="mb-1 block text-sm font-medium">Role</label>
              <select id="role" value={form.role} onChange={set('role')}
                className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5">
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </div>
          </div>

          <button type="submit" disabled={submitting}
            className="mt-6 w-full rounded-md bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <p className="mt-5 text-center text-sm text-ink-soft">
            New patient? <Link to="/register" className="font-medium text-brand underline">Create an account</Link>
          </p>

          <div className="mt-6 rounded-md border border-teal-200 bg-brand-wash/50 p-3">
            <p className="text-sm font-medium text-brand-dark">Demo accounts (seed data)</p>
            <ul className="mt-2 space-y-1.5">
              {DEMO_ACCOUNTS.map((a) => (
                <li key={a.role}>
                  <button type="button"
                    onClick={() => { setForm({ email: a.email, password: a.password, role: a.role }); setErrors({}); setFormError(''); }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-white">
                    <span className="font-medium">{ROLE_LABEL[a.role]}</span>
                    <span className="text-slate-800">{a.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </form>
      </main>
    </div>
  );
}
