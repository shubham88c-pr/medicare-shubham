'use strict';
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/labService');

module.exports = {
  tests: asyncHandler(async (req, res) => res.json(await service.listTests(req.valid.query))),
  book: asyncHandler(async (req, res) => res.status(201).json({ booking: await service.book(req.user, req.body) })),
  list: asyncHandler(async (req, res) => res.json(await service.list(req.user, req.valid.query))),
  advance: asyncHandler(async (req, res) => res.json({ booking: await service.advance(req.valid.params.id, req.body.status) })),
  report: asyncHandler(async (req, res) => {
    const { pdf, filename } = await service.report(req.user, req.valid.params.id);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"` });
    res.send(pdf);
  }),
};
