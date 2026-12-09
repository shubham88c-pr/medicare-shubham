'use strict';
// Business thresholds in one place so the rules read the same everywhere.
module.exports = {
  LOW_STOCK_THRESHOLD: 10, // "low stock" means fewer than this many units (task rule: stock < 10)
};
