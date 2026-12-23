const express = require('express');
const db = require('../db');

const router = express.Router();
const VALID_STATUSES = ['available', 'in_use', 'maintenance', 'retired'];

function validateEquipment(input) {
  const errors = {};

  if (typeof input.name !== 'string' || input.name.trim() === '') {
    errors.name = 'Name is required and must be a non-empty string.';
  }
  if (typeof input.type !== 'string' || input.type.trim() === '') {
    errors.type = 'Type is required and must be a non-empty string.';
  }
  if (!VALID_STATUSES.includes(input.status)) {
    errors.status = `Status must be one of: ${VALID_STATUSES.join(', ')}.`;
  }

  return errors;
}

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function findEquipment(id) {
  return db.prepare('SELECT id, name, type, status, created_at, updated_at FROM equipment WHERE id = ?').get(id);
}

function announceChange(req, action, equipment) {
  const io = req.app.get('io');
  if (io) io.emit('equipment:changed', { action, equipment });
}

// List all equipment.
router.get('/', (req, res) => {
  const equipment = db.prepare(
    'SELECT id, name, type, status, created_at, updated_at FROM equipment ORDER BY id'
  ).all();
  res.json(equipment);
});

// Read one item; this is useful for clients that need a single record.
router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer.' });

  const equipment = findEquipment(id);
  if (!equipment) return res.status(404).json({ error: 'Equipment not found.' });
  return res.json(equipment);
});

// Create an equipment record.
router.post('/', (req, res) => {
  const errors = validateEquipment(req.body || {});
  if (Object.keys(errors).length > 0) return res.status(400).json({ errors });

  const result = db.prepare(
    'INSERT INTO equipment (name, type, status) VALUES (?, ?, ?)'
  ).run(req.body.name.trim(), req.body.type.trim(), req.body.status);

  const equipment = findEquipment(Number(result.lastInsertRowid));
  announceChange(req, 'created', equipment);
  return res.status(201).json(equipment);
});

// Replace the editable fields on an existing item.
router.put('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer.' });

  const errors = validateEquipment(req.body || {});
  if (Object.keys(errors).length > 0) return res.status(400).json({ errors });
  if (!findEquipment(id)) return res.status(404).json({ error: 'Equipment not found.' });

  db.prepare(`
    UPDATE equipment
    SET name = ?, type = ?, status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.body.name.trim(), req.body.type.trim(), req.body.status, id);

  const equipment = findEquipment(id);
  announceChange(req, 'updated', equipment);
  return res.json(equipment);
});

// Delete an existing item.
router.delete('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'id must be a positive integer.' });

  const result = db.prepare('DELETE FROM equipment WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Equipment not found.' });
  announceChange(req, 'deleted', { id });
  return res.status(204).end();
});

module.exports = router;
