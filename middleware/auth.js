// ==========================================
// AUTH MIDDLEWARE
// ==========================================

/**
 * Requires the user to be authenticated (session must contain user data).
 * Returns 401 Unauthorized if no active session.
 */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  next();
}

/**
 * Requires the authenticated user to have the 'staff' role.
 * Must be used after requireAuth.
 * Returns 403 Forbidden if the user is not staff.
 */
function requireStaff(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  if (req.session.user.role !== 'staff') {
    return res.status(403).json({ error: 'Forbidden. Staff access required.' });
  }
  next();
}

module.exports = { requireAuth, requireStaff };
