'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/adminService');

const h = (fn) => asyncHandler(async (req, res) => fn(req, res));

module.exports = {
  dashboard: h(async (req, res) => res.json(await service.dashboard())),
  listUsers: h(async (req, res) => res.json(await service.listUsers(req.valid.query))),
  createDoctor: h(async (req, res) => res.status(201).json({ user: await service.createDoctor(req.body) })),
  createPatient: h(async (req, res) => res.status(201).json({ user: await service.createPatient(req.body) })),
  createStaff: h(async (req, res) => res.status(201).json({ user: await service.createStaff(req.body) })),
  updateDoctor: h(async (req, res) => res.json({ user: await service.updateDoctor(req.valid.params.id, req.body) })),
  updatePatient: h(async (req, res) => res.json({ user: await service.updatePatient(req.valid.params.id, req.body) })),
  setActive: h(async (req, res) => res.json(await service.setActive(req.user, req.valid.params.id, req.body.active))),
  search: h(async (req, res) => res.json(await service.search(req.valid.query.q))),
  exportCsv: h(async (req, res) => {
    const type = req.valid.params.type;
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="medicare-${type}.csv"` });
    res.send(await service.exportCsv(type));
  }),
};
