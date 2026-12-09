'use strict';
// How a medicine row is shown to API clients. Shared by the catalogue, prescriptions and (later) orders.
const { LOW_STOCK_THRESHOLD } = require('../config/constants');

function stockStatus(stock) {
  if (stock <= 0) return 'OUT_OF_STOCK';
  if (stock < LOW_STOCK_THRESHOLD) return 'LOW_STOCK';
  return 'IN_STOCK';
}

function toMedicine(m, today) {
  const expired = m.expiry_date < today;
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    description: m.description,
    price: m.price,
    stock: m.stock,
    expiryDate: m.expiry_date,
    isActive: m.is_active,
    isExpired: expired,
    stockStatus: stockStatus(m.stock),
    // what a patient is allowed to put in the cart (the order endpoint re-checks all of this)
    orderable: m.is_active && !expired && m.stock > 0,
  };
}

module.exports = { toMedicine, stockStatus };
