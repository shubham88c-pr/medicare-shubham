import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_HOME } from '../utils/roles.js';

export default function Forbidden() {
  const { user } = useAuth();
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">You do not have access to this page</h1>
      <p className="mt-2 text-ink-soft">Your account type cannot open this screen.</p>
      <Link to={user ? ROLE_HOME[user.role] : '/login'} className="mt-4 inline-block font-medium text-brand underline">
        Go to your dashboard
      </Link>
    </div>
  );
}
