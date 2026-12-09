'use strict';
/** Parse req.body with a zod schema. On success req.body becomes the cleaned data. */
module.exports = (schema) => (req, res, next) => {
  try {
    req.body = schema.parse(req.body ?? {});
    next();
  } catch (err) {
    next(err); // ZodError -> 400 with field-level messages in errorHandler
  }
};
