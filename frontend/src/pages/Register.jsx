import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage, fieldErrors } from '../api/client.js';
import FormField from '../components/FormField.jsx';
import { validateEmail, validateName, validateNewPassword, validatePhone } from '../utils/validation.js';
import { ROLE_HOME } from '../utils/roles.js';

const EMPTY = { name: '', email: '', phone: '', password: '' };

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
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
      name: validateName(form.name),
      email: validateEmail(form.email),
      phone: validatePhone(form.phone),
      password: validateNewPassword(form.password),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setSubmitting(true);
    setFormError('');
    try {
      const user = await register({
        name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password,
      });
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link to="/login" className="text-lg font-semibold text-brand">MediCare</Link>
      <h1 className="mt-6 text-2xl font-semibold">Create your patient account</h1>
      <p className="mt-1 text-ink-soft">Doctors and pharmacy staff are added by the hospital administrator.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-6">
        {formError && (
          <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {formError}
          </div>
        )}
        <div className="space-y-4">
          <FormField id="name" label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
          <FormField
            id="email" label="Email address" type="email" autoComplete="email" inputMode="email"
            value={form.email} onChange={set('email')} error={errors.email}
          />
          <FormField
            id="phone" label="Mobile number" type="tel" autoComplete="tel-national" inputMode="numeric" maxLength={10}
            hint="10 digits, for example 9876543210" value={form.phone} onChange={set('phone')} error={errors.phone}
          />
          <FormField
            id="password" label="Password" autoComplete="new-password"
            type={showPassword ? 'text' : 'password'} value={form.password} onChange={set('password')}
            error={errors.password} hint="At least 6 characters, with a letter and a number"
            trailing={
              <button
                type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword}
                className="rounded px-2 py-1 text-sm font-medium text-brand hover:bg-brand-wash"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            }
          />
        </div>

        <button
          type="submit" disabled={submitting}
          className="mt-6 w-full rounded-md bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
        <p className="mt-5 text-center text-sm text-ink-soft">
          Already registered? <Link to="/login" className="font-medium text-brand underline">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
