'use strict';
// Validates req.query and/or req.params with zod and exposes the cleaned values as req.valid.
// (Express 5 makes req.query read-only, so we cannot overwrite it like validate.js does for the body.)
module.exports = ({ query, params }) => (req, res, next) => {
  try {
    req.valid = {
      query: query ? query.parse(req.query) : undefined,
      params: params ? params.parse(req.params) : undefined,
    };
    next();
  } catch (err) {
    next(err); // ZodError -> 400 in errorHandler
  }
};
