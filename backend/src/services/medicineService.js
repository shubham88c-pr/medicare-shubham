'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/medicineRepository');
const { toMedicine } = require('./medicineView');
const { nowInClinic } = require('../utils/dates');

async function list(user, query) {
  const today = nowInClinic().date;
  const page = query.page || 1;
  const limit = query.limit || 12;
  const { rows, total } = await repo.list({
    q: query.q,
    category: query.category,
    ids: query.ids,
    stockFilter: query.stock,
    // only pharmacy staff and admins may see deactivated (soft-deleted) medicines
    includeInactive: ['PHARMACIST', 'ADMIN'].includes(user.role) && query.includeInactive === 'true',
    today, limit, offset: (page - 1) * limit,
  });
  return {
    data: rows.map((m) => toMedicine(m, today)),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

const categories = () => repo.categories();

const asView = async (id) => toMedicine(await repo.findOne(id), nowInClinic().date);

// "Two medicines with the same name" is a 409, whichever way we find out.
const dupe = (err) => (err.code === '23505' ? AppError.conflict('A medicine with this name already exists') : err);

async function create(body) {
  if (body.expiryDate < nowInClinic().date) throw AppError.badRequest('Expiry date must be today or later', [{ field: 'expiryDate', message: 'Expiry date must be today or later' }]);
  try {
    return await asView(await withTransaction((c) => repo.insert(c, body)));
  } catch (err) { throw dupe(err); }
}

async function update(id, body) {
  try {
    const ok = await withTransaction((c) => repo.update(c, id, body));
    if (!ok) throw AppError.notFound('Medicine not found');
  } catch (err) { throw dupe(err); }
  return asView(id);
}

async function remove(id) {
  if (!(await repo.deactivate(id))) throw AppError.notFound('Medicine not found');
}

async function restock(id, quantity) {
  if (!(await repo.addStock(id, quantity))) throw AppError.notFound('Medicine not found');
  return asView(id);
}


module.exports = { list, categories, create, update, remove, restock };
