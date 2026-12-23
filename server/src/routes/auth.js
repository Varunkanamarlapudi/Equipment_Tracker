const express = require('express');
const jwt = require('jsonwebtoken');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  if (!process.env.AUTH_USERNAME || !process.env.AUTH_PASSWORD || !process.env.JWT_SECRET) {
    return res.status(500).json({ error: 'Login is not configured on the server.' });
  }
  if (username !== process.env.AUTH_USERNAME || password !== process.env.AUTH_PASSWORD) {
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }

  const token = jwt.sign({ username }, process.env.JWT_SECRET, { expiresIn: '8h' });
  return res.json({ token, user: { username } });
});

module.exports = router;
