import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';

// The cart only remembers WHICH medicines and HOW MANY. Names, prices and stock are always fetched
// fresh from the API when the cart is shown, so a price change in the database is never hidden by old data.
const CartContext = createContext(null);
const keyFor = (user) => `medicare.cart.${user.id}`;

function load(user) {
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(user)));
    if (saved && Array.isArray(saved.items)) return saved;
  } catch { /* storage unavailable or corrupt: start with an empty cart */ }
  return { items: [], prescriptionId: null };
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState({ items: [], prescriptionId: null });

  useEffect(() => { setCart(user && user.role === 'PATIENT' ? load(user) : { items: [], prescriptionId: null }); }, [user]);
  useEffect(() => {
    if (!user || user.role !== 'PATIENT') return;
    try { localStorage.setItem(keyFor(user), JSON.stringify(cart)); } catch { /* ignore */ }
  }, [cart, user]);

  const add = useCallback((medicineId, quantity = 1, prescriptionId) => setCart((c) => {
    const found = c.items.find((i) => i.medicineId === medicineId);
    const items = found
      ? c.items.map((i) => (i.medicineId === medicineId ? { ...i, quantity: Math.min(100, i.quantity + quantity) } : i))
      : [...c.items, { medicineId, quantity: Math.min(100, quantity) }];
    return { items, prescriptionId: prescriptionId ?? c.prescriptionId };
  }), []);
  const setQuantity = useCallback((medicineId, quantity) => setCart((c) => ({
    ...c, items: c.items.map((i) => (i.medicineId === medicineId ? { ...i, quantity: Math.max(1, Math.min(100, quantity)) } : i)),
  })), []);
  const remove = useCallback((medicineId) => setCart((c) => ({ ...c, items: c.items.filter((i) => i.medicineId !== medicineId) })), []);
  const clear = useCallback(() => setCart({ items: [], prescriptionId: null }), []);

  const value = useMemo(() => ({
    items: cart.items, prescriptionId: cart.prescriptionId,
    count: cart.items.reduce((n, i) => n + i.quantity, 0),
    add, setQuantity, remove, clear,
  }), [cart, add, setQuantity, remove, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
};
