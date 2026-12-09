import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_LABEL } from '../utils/roles.js';
import { NAV } from '../utils/nav.js';

// Sidebar on desktop, slide-over menu on phones.
export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = NAV[user.role] || [];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) =>
    `block rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`;

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col bg-slate-900 p-4">
      <p className="px-3 py-2 text-lg font-semibold text-white">+ MediCare</p>
      <ul className="mt-4 flex-1 space-y-1">
        {links.map((l) => (
          <li key={l.to}>
            <NavLink to={l.to} end={l.end} className={linkClass} onClick={() => setOpen(false)}>{l.label}</NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-slate-700 pt-4">
        <p className="px-3 text-sm font-medium text-white">{user.name}</p>
        <p className="px-3 text-xs text-slate-400">{ROLE_LABEL[user.role]}</p>
        <button type="button" onClick={handleLogout} className="mt-3 w-full rounded-md border border-slate-600 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">
          Log out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[14rem,1fr] print:block">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>

      <aside className="hidden md:block md:sticky md:top-0 md:h-screen print:hidden">{sidebar}</aside>

      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden print:hidden">
        <span className="text-lg font-semibold text-brand">+ MediCare</span>
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium">Menu</button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/50" />
          <div className="absolute inset-y-0 left-0 w-64">{sidebar}</div>
        </div>
      )}

      <main id="content" className="min-w-0 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
