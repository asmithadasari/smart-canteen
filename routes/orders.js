// ==========================================
// ORDERS ROUTES
// ==========================================

const express = require('express');
const router = express.Router();

function getDB() {
  return require('../db/database').db();
}

/**
 * GET /api/orders
 * Staff: returns ALL orders with student info.
 * Student: returns only their own orders.
 */
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;

    let orders;
    if (user.role === 'staff') {
      orders = db.prepare(`
        SELECT orders.*, users.name AS student_name, users.username AS student_username
        FROM orders
        JOIN users ON orders.user_id = users.id
        ORDER BY orders.id DESC
      `).all();
    } else {
      orders = db.prepare(`
        SELECT orders.*, users.name AS student_name, users.username AS student_username
        FROM orders
        JOIN users ON orders.user_id = users.id
        WHERE orders.user_id = ?
        ORDER BY orders.id DESC
      `).all(user.id);
    }

    res.json(orders);
  } catch (err) {
    console.error('Orders fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch orders.' });
  }
});

/**
 * POST /api/orders
 * Body: { item_type, item_name, price, pickup_time }
 * Creates a new order for the authenticated user.
 */
router.post('/', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const { item_type, item_name, price, pickup_time } = req.body;

    // Input validation
    if (!item_name || price == null) {
      return res.status(400).json({ error: 'item_name and price are required.' });
    }

    if (typeof price !== 'number' || price < 0) {
      return res.status(400).json({ error: 'Price must be a non-negative number.' });
    }

    const date = new Date().toLocaleDateString('en-IN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });

    const result = db.prepare(
      'INSERT INTO orders (user_id, item_type, item_name, price, pickup_time, date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(user.id, item_type || 'Single Dish', item_name, price, pickup_time || null, date, 'Confirmed');

    const newOrder = db.prepare(`
      SELECT orders.*, users.name AS student_name, users.username AS student_username
      FROM orders
      JOIN users ON orders.user_id = users.id
      WHERE orders.id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json(newOrder);
  } catch (err) {
    console.error('Order create error:', err.message);
    res.status(500).json({ error: 'Failed to create order.' });
  }
});

/**
 * DELETE /api/orders/:id
 * Deletes an order. Students can only delete their own orders.
 */
router.delete('/:id', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const id = parseInt(req.params.id, 10);

    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Students can only delete their own orders
    if (user.role !== 'staff' && order.user_id !== user.id) {
      return res.status(403).json({ error: 'You can only cancel your own orders.' });
    }

    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    res.json({ message: 'Order cancelled successfully.', id });
  } catch (err) {
    console.error('Order delete error:', err.message);
    res.status(500).json({ error: 'Failed to delete order.' });
  }
});

/**
 * PUT /api/orders/:id/status
 * Updates the status of an order (e.g., 'Picked Up').
 */
router.put('/:id/status', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const id = parseInt(req.params.id, 10);
    const { status } = req.body;

    if (isNaN(id) || !status) {
      return res.status(400).json({ error: 'Invalid order ID or missing status.' });
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Students can only update their own orders
    if (user.role !== 'staff' && order.user_id !== user.id) {
      return res.status(403).json({ error: 'You can only update your own orders.' });
    }

    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
    res.json({ message: 'Order status updated.', id, status });
  } catch (err) {
    console.error('Order update error:', err.message);
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

module.exports = router;
