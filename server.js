// ==========================================
// SMART CANTEEN - MAIN EXPRESS SERVER
// ==========================================

const express = require('express');
const session = require('express-session');
const path = require('path');
const { initDB } = require('./db/database');

const app = express();
const PORT = 3000;

// Initialize database
const db = initDB();

// Session store setup
const SqliteStore = require('better-sqlite3-session-store')(session);
const sessionDb = require('better-sqlite3')('sessions.db');

app.use(express.json());
app.use(session({
  store: new SqliteStore({ client: sessionDb, expired: { clear: true, intervalMs: 900000 } }),
  secret: 'smartcanteen-secret-key-2026',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax' }
}));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// API routes
const { requireAuth } = require('./middleware/auth');
app.use('/api/auth', require('./routes/auth'));
app.use('/api/menu', requireAuth, require('./routes/menu'));
app.use('/api/combos', requireAuth, require('./routes/combos'));
app.use('/api/orders', requireAuth, require('./routes/orders'));
app.use('/api/polls', requireAuth, require('./routes/polls'));
app.use('/api/preferences', requireAuth, require('./routes/preferences'));

// Global Notification State
let currentNotification = null;

app.post('/api/notifications', requireAuth, (req, res) => {
  if (req.session.user.role !== 'staff') return res.status(403).json({ error: 'Unauthorized' });
  currentNotification = {
    title: req.body.title,
    message: req.body.message,
    timestamp: Date.now()
  };
  res.json({ success: true });
});

app.get('/api/notifications', (req, res) => {
  res.json(currentNotification || {});
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('\n==================================================');
  console.log('🚀 SmartCanteen Full-Stack Portal is running!');
  console.log(`👉 Access locally at: http://localhost:${PORT}`);
  console.log('==================================================\n');
});
