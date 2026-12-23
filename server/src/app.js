const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const equipmentRouter = require('./routes/equipment');
const authRouter = require('./routes/auth');
const requireAuth = require('./middleware/requireAuth');

const app = express();

app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/equipment', requireAuth, equipmentRouter);

// The Docker image copies Vite's production build here. During API-only local
// development this directory may not exist, so Vite serves the UI instead.
const clientBuildPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
}

// Give malformed JSON a clear client error instead of an Express stack trace.
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  return next(error);
});

module.exports = app;
