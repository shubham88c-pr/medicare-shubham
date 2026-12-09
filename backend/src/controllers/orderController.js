'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/orderService');

const place = asyncHandler(async (req, res) => res.status(201).json({ order: await service.place(req.user, req.body) }));
const list = asyncHandler(async (req, res) => res.json(await service.list(req.user, req.valid.query)));
const getOne = asyncHandler(async (req, res) => res.json({ order: await service.getOne(req.user, req.valid.params.id) }));
const cancel = asyncHandler(async (req, res) => res.json({ order: await service.cancel(req.user, req.valid.params.id) }));
const fulfil = asyncHandler(async (req, res) => res.json({ order: await service.fulfil(req.user, req.valid.params.id) }));

module.exports = { place, list, getOne, cancel, fulfil };
