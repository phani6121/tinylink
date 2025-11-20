const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');

// Validate URL
function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

// Validate code format
function isValidCode(code) {
  return /^[A-Za-z0-9]{6,8}$/.test(code);
}

// Generate random short code
function generateShortCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 7; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// POST /api/links - Create a new link
router.post('/', async (req, res) => {
  try {
    const { url, customCode } = req.body;

    // Validate URL
    if (!url || !isValidUrl(url)) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    // Generate or use custom code
    let code = customCode || generateShortCode();

    // Validate code format
    if (!isValidCode(code)) {
      return res.status(400).json({ error: 'Code must be 6-8 alphanumeric characters' });
    }

    // Check if code already exists
    const [existing] = await pool.query('SELECT code FROM links WHERE code = ?', [code]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Code already exists' });
    }

    // Insert new link
    await pool.query(
      'INSERT INTO links (code, url, clicks, created_at) VALUES (?, ?, 0, NOW())',
      [code, url]
    );

    const [result] = await pool.query('SELECT * FROM links WHERE code = ?', [code]);
    res.status(201).json(result[0]);
  } catch (error) {
    console.error('Create link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/links - Get all links
router.get('/', async (req, res) => {
  try {
    const [links] = await pool.query(
      'SELECT code, url, clicks, created_at, last_clicked FROM links ORDER BY created_at DESC'
    );
    res.json(links);
  } catch (error) {
    console.error('Get links error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/links/:code - Get stats for a specific link
router.get('/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const [links] = await pool.query('SELECT * FROM links WHERE code = ?', [code]);
    
    if (links.length === 0) {
      return res.status(404).json({ error: 'Link not found' });
    }
    
    res.json(links[0]);
  } catch (error) {
    console.error('Get link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/links/:code - Delete a link
router.delete('/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const [result] = await pool.query('DELETE FROM links WHERE code = ?', [code]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Link not found' });
    }
    
    res.json({ message: 'Link deleted successfully' });
  } catch (error) {
    console.error('Delete link error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;