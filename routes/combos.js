// ==========================================
// COMBOS ROUTES
// ==========================================

const express = require('express');
const router = express.Router();

function getDB() {
  return require('../db/database').db();
}

/**
 * Parse items JSON string to array for a combo object.
 */
function parseComboItems(combo) {
  if (!combo) return combo;
  try {
    combo.items = JSON.parse(combo.items || '[]');
  } catch {
    combo.items = [];
  }
  return combo;
}

/**
 * GET /api/combos
 * Returns all combos with items parsed from JSON string to array.
 */
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const combos = db.prepare('SELECT * FROM combos').all();
    const parsed = combos.map(parseComboItems);
    res.json(parsed);
  } catch (err) {
    console.error('Combos fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch combos.' });
  }
});

module.exports = router;
