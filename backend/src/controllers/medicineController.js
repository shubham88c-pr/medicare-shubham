'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/medicineService');

const list = asyncHandler(async (req, res) => res.json(await service.list(req.user, req.valid.query)));
const categories = asyncHandler(async (req, res) => res.json({ data: await service.categories() }));

const create = asyncHandler(async (req, res) => res.status(201).json({ medicine: await service.create(req.body) }));
const update = asyncHandler(async (req, res) => res.json({ medicine: await service.update(req.valid.params.id, req.body) }));
const remove = asyncHandler(async (req, res) => { await service.remove(req.valid.params.id); res.status(204).end(); });
const restock = asyncHandler(async (req, res) => res.json({ medicine: await service.restock(req.valid.params.id, req.body.quantity) }));

module.exports = { list, categories, create, update, remove, restock };
