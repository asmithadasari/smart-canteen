// ==========================================
// POLLS ROUTES
// ==========================================

const express = require('express');
const router = express.Router();

function getDB() {
  return require('../db/database').db();
}

/**
 * GET /api/polls
 * Returns all poll options with vote counts and the current user's voted option.
 */
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;

    const options = db.prepare('SELECT * FROM polls ORDER BY votes DESC').all();

    // Check if the current user has voted
    const userVote = db.prepare('SELECT poll_option_key FROM user_votes WHERE user_id = ?').get(user.id);

    res.json({
      options,
      userVotedOption: userVote ? userVote.poll_option_key : null
    });
  } catch (err) {
    console.error('Polls fetch error:', err.message);
    res.status(500).json({ error: 'Failed to fetch polls.' });
  }
});

/**
 * POST /api/polls/vote
 * Body: { option_key }
 * Casts or changes a vote. Uses a transaction for atomicity.
 */
router.post('/vote', (req, res) => {
  try {
    const db = getDB();
    const user = req.session.user;
    const { option_key } = req.body;

    if (!option_key) {
      return res.status(400).json({ error: 'option_key is required.' });
    }

    // Verify the option exists
    const option = db.prepare('SELECT * FROM polls WHERE option_key = ?').get(option_key);
    if (!option) {
      return res.status(404).json({ error: 'Poll option not found.' });
    }

    // Use a transaction for atomic vote change
    const castVote = db.transaction(() => {
      const existingVote = db.prepare('SELECT poll_option_key FROM user_votes WHERE user_id = ?').get(user.id);

      if (existingVote) {
        // Decrement the old option's votes
        db.prepare('UPDATE polls SET votes = MAX(0, votes - 1) WHERE option_key = ?').run(existingVote.poll_option_key);

        // Update user's vote to new option
        db.prepare('UPDATE user_votes SET poll_option_key = ? WHERE user_id = ?').run(option_key, user.id);
      } else {
        // First time voting
        db.prepare('INSERT INTO user_votes (user_id, poll_option_key) VALUES (?, ?)').run(user.id, option_key);
      }

      // Increment the new option's votes
      db.prepare('UPDATE polls SET votes = votes + 1 WHERE option_key = ?').run(option_key);
    });

    castVote();

    // Return updated poll data
    const updatedOptions = db.prepare('SELECT * FROM polls ORDER BY votes DESC').all();
    res.json({
      message: 'Vote recorded successfully.',
      options: updatedOptions,
      userVotedOption: option_key
    });
  } catch (err) {
    console.error('Vote error:', err.message);
    res.status(500).json({ error: 'Failed to record vote.' });
  }
});

module.exports = router;
