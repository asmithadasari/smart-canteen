// ==========================================
// PREFERENCES ROUTES
// ==========================================

const express = require('express');
const router = express.Router();

function getDB() {
  return require('../db/database').db();
}

/**
 * Parse preferences allergens from JSON string to array.
 */
function parsePreferences(prefs) {
  if (!prefs) return prefs;
  try {
    prefs.allergens = JSON.parse(prefs.allergens || '[]');
  } catch {
    prefs.allergens = [];
  }
  // Convert integer flags to booleans for JSON response
  prefs.notify_publish = Boolean(prefs.notify_publish);
  prefs.notify_favourite = Boolean(prefs.notify_favourite);
  return prefs;
}

/**
 * GET /api/preferences
 * Returns the current user's preferences. Creates defaults if none exist.
 */
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;

    let prefs = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(user.id);

    // Create default preferences if none exist
    if (!prefs) {
      db.prepare(
        'INSERT INTO user_preferences (user_id, dietary, allergens, notify_publish, notify_favourite) VALUES (?, ?, ?, ?, ?)'
      ).run(user.id, 'all', JSON.stringify([]), 1, 1);

      prefs = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(user.id);
    }

    res.json(parsePreferences(prefs));
  } catch (err) {
    console.error('Preferences fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch preferences.' });
  }
});

/**
 * PUT /api/preferences
 * Body: { dietary, allergens (array), notify_publish (bool), notify_favourite (bool) }
 * Upserts user preferences.
 */
router.put('/', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const { dietary, allergens, notify_publish, notify_favourite } = req.body;

    // Input validation
    const validDietary = ['all', 'veg', 'nonveg', 'vegan'];
    if (dietary && !validDietary.includes(dietary)) {
      return res.status(400).json({ error: 'Invalid dietary preference. Must be one of: all, veg, nonveg, vegan.' });
    }

    const allergensStr = Array.isArray(allergens) ? JSON.stringify(allergens) : JSON.stringify([]);
    const notifyPublish = notify_publish !== undefined ? (notify_publish ? 1 : 0) : 1;
    const notifyFavourite = notify_favourite !== undefined ? (notify_favourite ? 1 : 0) : 1;
    const dietaryValue = dietary || 'all';

    // Upsert: insert or update on conflict
    db.prepare(`
      INSERT INTO user_preferences (user_id, dietary, allergens, notify_publish, notify_favourite)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id)
      DO UPDATE SET dietary = excluded.dietary, allergens = excluded.allergens,
                    notify_publish = excluded.notify_publish, notify_favourite = excluded.notify_favourite
    `).run(user.id, dietaryValue, allergensStr, notifyPublish, notifyFavourite);

    const updated = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(user.id);
    res.json(parsePreferences(updated));
  } catch (err) {
    console.error('Preferences update error:', err.message);
    res.status(500).json({ error: 'Failed to update preferences.' });
  }
});

module.exports = router;
