// ==========================================
// MENU ROUTES
// ==========================================

const express = require('express');
const router = express.Router();
const { requireStaff } = require('../middleware/auth');

function getDB() {
  return require('../db/database').db();
}

/**
 * Parse allergens JSON string to array for a dish object.
 */
function parseDishAllergens(dish) {
  if (!dish) return dish;
  try {
    dish.allergens = JSON.parse(dish.allergens || '[]');
  } catch {
    dish.allergens = [];
  }
  return dish;
}

/**
 * GET /api/menu
 * Query params: ?day=Monday (optional)
 * Returns all dishes, optionally filtered by day.
 */
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const { day } = req.query;

    let dishes;
    if (day) {
      dishes = db.prepare('SELECT * FROM dishes WHERE day = ?').all(day);
    } else {
      dishes = db.prepare('SELECT * FROM dishes').all();
    }

    const parsed = dishes.map(parseDishAllergens);
    res.json(parsed);
  } catch (err) {
    console.error('Menu fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch menu.' });
  }
});

/**
 * GET /api/menu/reviews/recent
 * Returns the 5 most recent reviews globally
 */
router.get('/reviews/recent', (req, res) => {
  try {
    const db = getDB();
    const reviews = db.prepare(`
      SELECT reviews.*, users.name AS student_name, dishes.name AS dish_name 
      FROM reviews 
      JOIN users ON reviews.user_id = users.id 
      JOIN dishes ON reviews.dish_id = dishes.id
      WHERE reviews.comment IS NOT NULL AND TRIM(reviews.comment) != ''
      ORDER BY reviews.created_at DESC 
      LIMIT 5
    `).all();
    res.json(reviews);
  } catch (err) {
    console.error('Recent reviews fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch recent reviews.' });
  }
});

/**
 * DELETE /api/menu/reviews/:id
 * Staff only: deletes a review by ID.
 */
router.delete('/reviews/:id', requireStaff, (req, res) => {
  try {
    const db = getDB();
    const reviewId = req.params.id;
    
    // Get dish_id before deleting so we can recalculate rating
    const review = db.prepare('SELECT dish_id FROM reviews WHERE id = ?').get(reviewId);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);

    // Recalculate rating
    const avgResult = db.prepare('SELECT AVG(rating) as avg_rating FROM reviews WHERE dish_id = ?').get(review.dish_id);
    const newRating = avgResult.avg_rating ? parseFloat(avgResult.avg_rating.toFixed(1)) : 0;
    db.prepare('UPDATE dishes SET rating = ? WHERE id = ?').run(newRating, review.dish_id);

    res.json({ message: 'Review deleted', newRating });
  } catch (err) {
    console.error('Delete review error:', err.message);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

/**
 * GET /api/menu/:id
 * Returns a single dish by ID.
 */
router.get('/:id', (req, res) => {
  try {
    const db = getDB();
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid dish ID.' });
    }

    const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);

    if (!dish) {
      return res.status(404).json({ error: 'Dish not found.' });
    }

    res.json(parseDishAllergens(dish));
  } catch (err) {
    console.error('Dish fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch dish.' });
  }
});

/**
 * POST /api/menu
 * Body: { day, name, price, calories, dietary, allergens, description, rating, image }
 * Staff only. Creates a new dish.
 */
router.post('/', requireStaff, (req, res) => {
  try {
    const db = getDB();
    const { day, name, price, calories, dietary, allergens, description, rating, image } = req.body;

    // Input validation
    if (!day || !name || price == null) {
      return res.status(400).json({ error: 'day, name, and price are required.' });
    }

    if (typeof price !== 'number' || price < 0) {
      return res.status(400).json({ error: 'Price must be a non-negative number.' });
    }

    const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    if (!validDays.includes(day)) {
      return res.status(400).json({ error: 'Invalid day. Must be a valid weekday name.' });
    }

    const allergensStr = Array.isArray(allergens) ? JSON.stringify(allergens) : JSON.stringify([]);

    const result = db.prepare(
      'INSERT INTO dishes (day, name, price, calories, dietary, allergens, description, rating, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(day, name, price, calories || null, dietary || null, allergensStr, description || null, rating || 0, image || null);

    const newDish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(parseDishAllergens(newDish));
  } catch (err) {
    console.error('Dish create error:', err.message);
    res.status(500).json({ error: 'Failed to create dish.' });
  }
});

/**
 * DELETE /api/menu/:id
 * Staff only. Deletes a dish by ID.
 */
router.delete('/:id', requireStaff, (req, res) => {
  try {
    const db = getDB();
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid dish ID.' });
    }

    const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
    if (!dish) {
      return res.status(404).json({ error: 'Dish not found.' });
    }

    db.prepare('DELETE FROM dishes WHERE id = ?').run(id);
    res.json({ message: 'Dish deleted successfully.', id });
  } catch (err) {
    console.error('Dish delete error:', err.message);
    res.status(500).json({ error: 'Failed to delete dish.' });
  }
});

/**
 * GET /api/menu/:id/reviews
 * Returns all reviews for a specific dish
 */
router.get('/:id/reviews', (req, res) => {
  try {
    const db = getDB();
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid dish ID.' });
    }

    const reviews = db.prepare(`
      SELECT reviews.*, users.name AS student_name 
      FROM reviews 
      JOIN users ON reviews.user_id = users.id 
      WHERE reviews.dish_id = ? 
      ORDER BY reviews.created_at DESC
    `).all(id);

    res.json(reviews);
  } catch (err) {
    console.error('Reviews fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch reviews.' });
  }
});

/**
 * POST /api/menu/:id/reviews
 * Body: { rating, comment }
 * Creates a new review for a dish
 */
router.post('/:id/reviews', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const dish_id = parseInt(req.params.id, 10);
    const { rating, comment } = req.body;

    if (isNaN(dish_id) || !rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Invalid dish ID or rating.' });
    }

    // Insert the review
    db.prepare(
      'INSERT INTO reviews (dish_id, user_id, rating, comment) VALUES (?, ?, ?, ?)'
    ).run(dish_id, user.id, rating, comment || null);

    // Recalculate average rating
    const avgResult = db.prepare('SELECT AVG(rating) as avg_rating FROM reviews WHERE dish_id = ?').get(dish_id);
    const newRating = avgResult.avg_rating ? parseFloat(avgResult.avg_rating.toFixed(1)) : 0;

    // Update dish rating
    db.prepare('UPDATE dishes SET rating = ? WHERE id = ?').run(newRating, dish_id);

    res.status(201).json({ message: 'Review added successfully.', newRating });
  } catch (err) {
    console.error('Review create error:', err.message);
    res.status(500).json({ error: 'Failed to create review.' });
  }
});

module.exports = router;
