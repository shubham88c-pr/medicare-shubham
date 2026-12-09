'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/doctorService');

const list = asyncHandler(async (req, res) => res.json(await service.list(req.valid.query)));
const specializations = asyncHandler(async (req, res) => res.json({ data: await service.specializations() }));
const profile = asyncHandler(async (req, res) => res.json(await service.getProfile(req.valid.params.id)));
const slots = asyncHandler(async (req, res) =>
  res.json(await service.getSlots(req.valid.params.id, req.valid.query.date)));
const availability = asyncHandler(async (req, res) =>
  res.json(await service.getAvailability(req.valid.params.id, req.valid.query.from, req.valid.query.days)));

module.exports = { list, specializations, profile, slots, availability };
