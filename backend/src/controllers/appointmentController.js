'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/appointmentService');
const dashboard = require('../services/patientDashboardService');

const create = asyncHandler(async (req, res) => {
  const appointment = await service.create(req.user, req.body);
  res.status(201).json({ appointment });
});
const listMine = asyncHandler(async (req, res) => res.json(await service.listMine(req.user, req.valid.query)));
const getOne = asyncHandler(async (req, res) => res.json({ appointment: await service.getOne(req.user, req.valid.params.id) }));
const cancel = asyncHandler(async (req, res) =>
  res.json({ appointment: await service.cancel(req.user, req.valid.params.id) }));
const reschedule = asyncHandler(async (req, res) =>
  res.json({ appointment: await service.reschedule(req.user, req.valid.params.id, req.body) }));
const patientDashboard = asyncHandler(async (req, res) => res.json(await dashboard.get(req.user)));

const queue = asyncHandler(async (req, res) => res.json(await service.queue(req.user, req.valid.query.date)));
const setOutcome = asyncHandler(async (req, res) =>
  res.json({ appointment: await service.setOutcome(req.user, req.valid.params.id, req.body.status) }));

const doctorStats = asyncHandler(async (req, res) => res.json(await service.doctorStats(req.user)));

module.exports = { doctorStats, queue, setOutcome, create, listMine, getOne, cancel, reschedule, patientDashboard };
