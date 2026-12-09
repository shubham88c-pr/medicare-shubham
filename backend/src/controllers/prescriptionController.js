'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/prescriptionService');

const create = asyncHandler(async (req, res) => res.status(201).json({ prescription: await service.create(req.user, req.body) }));
const update = asyncHandler(async (req, res) =>
  res.json({ prescription: await service.update(req.user, req.valid.params.id, req.body) }));
const list = asyncHandler(async (req, res) => res.json(await service.list(req.user, req.valid.query)));
const getOne = asyncHandler(async (req, res) =>
  res.json({ prescription: await service.getOne(req.user, req.valid.params.id) }));

module.exports = { create, update, list, getOne };
