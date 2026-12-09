'use strict';
const medRepo = require('../repositories/medicineRepository');
const orderRepo = require('../repositories/orderRepository');
const db = require('../config/db');
const { toMedicine } = require('./medicineView');
const { nowInClinic } = require('../utils/dates');

/** Everything the pharmacist dashboard shows, straight from the database. */
async function dashboard() {
  const today = nowInClinic().date;
  const { counts, alerts, expired } = await medRepo.pharmacyOverview(today);
  const orders = await db.query(
    `SELECT COUNT(*) FILTER (WHERE status = 'PENDING') AS pending,
            COUNT(*) FILTER (WHERE status = 'DELIVERED' AND updated_at::date = $1::date) AS delivered_today
     FROM orders`, [today]);
  const pending = await orderRepo.list({}, { status: 'PENDING', limit: 5, offset: 0 });
  return {
    kpis: {
      activeMedicines: counts.total,
      lowStock: counts.low,
      outOfStock: counts.out,
      expired: counts.expired,
      pendingOrders: orders.rows[0].pending,
      deliveredToday: orders.rows[0].delivered_today,
    },
    stockAlerts: alerts.map((m) => toMedicine(m, today)),
    expiredMedicines: expired.map((m) => toMedicine(m, today)),
    pendingOrders: pending.rows.map((o) => ({
      id: o.id, total: o.total_amount, itemCount: o.item_count, createdAt: o.created_at, patient: { id: o.patient_id, name: o.patient_name },
    })),
  };
}

module.exports = { dashboard };
