const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { pool, initializeDatabase } = require('./config/db');
const linksRouter = require('./routes/links');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());

// Health check endpoint
app.get('/healthz', (req, res) => {
  res.status(200).json({
    ok: true,
    version: '1.0',
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use('/api/links', linksRouter);

// Redirect route - COMPLETELY FIXED VERSION
app.get('/:code', async (req, res) => {
  const { code } = req.params;

  // Skip special routes
  if (code === 'api' || code === 'healthz' || code === 'code') {
    return res.status(404).json({ error: 'Not found' });
  }

  console.log(`\n${'='.repeat(50)}`);
  console.log(`🔗 Redirect for: ${code}`);
  console.log(`${'='.repeat(50)}`);

  let connection;

  try {
    // Get a dedicated connection for this transaction
    connection = await pool.getConnection();

    // Begin transaction
    await connection.beginTransaction();
    console.log('✅ Transaction started');

    // Lock the row and get current data
    const [rows] = await connection.execute(
      'SELECT id, code, url, clicks FROM links WHERE code = ? FOR UPDATE',
      [code]
    );

    if (!rows || rows.length === 0) {
      await connection.rollback();
      console.log('❌ Link not found');
      return res.status(404).send(`
        <!DOCTYPE html>
        <html>
          <head><title>Link Not Found</title></head>
          <body style="font-family: Arial; text-align: center; padding: 50px;">
            <h1>404 - Link Not Found</h1>
            <p>The short link "${code}" does not exist.</p>
          </body>
        </html>
      `);
    }

    const link = rows[0];
    const currentClicks = link.clicks || 0;
    const newClicks = currentClicks + 1;

    console.log(`📊 Current clicks: ${currentClicks}`);
    console.log(`📊 New clicks will be: ${newClicks}`);

    // Update with explicit new value
    const [updateResult] = await connection.execute(
      'UPDATE links SET clicks = ?, last_clicked = NOW() WHERE id = ?',
      [newClicks, link.id]
    );

    console.log(`✅ Update executed - affected rows: ${updateResult.affectedRows}`);

    // Verify the update before committing
    const [verifyRows] = await connection.execute(
      'SELECT clicks, last_clicked FROM links WHERE id = ?',
      [link.id]
    );

    console.log(`✅ Verified - clicks in DB: ${verifyRows[0].clicks}`);
    console.log(`✅ Last clicked: ${verifyRows[0].last_clicked}`);

    // Commit the transaction
    await connection.commit();
    console.log('✅ Transaction committed');
    console.log(`➡️  Redirecting to: ${link.url}`);
    console.log(`${'='.repeat(50)}\n`);

    // Redirect to target URL
    return res.redirect(302, link.url);

  } catch (error) {
    console.error('\n❌❌❌ REDIRECT ERROR ❌❌❌');
    console.error('Code:', code);
    console.error('Error:', error.message);
    console.error('Stack:', error.stack);
    console.error(`${'='.repeat(50)}\n`);

    // Rollback on error
    if (connection) {
      try {
        await connection.rollback();
        console.log('⚠️  Transaction rolled back');
      } catch (rollbackError) {
        console.error('❌ Rollback failed:', rollbackError);
      }
    }

    return res.status(500).send(`
      <!DOCTYPE html>
      <html>
        <head><title>Server Error</title></head>
        <body style="font-family: Arial; text-align: center; padding: 50px;">
          <h1>500 - Server Error</h1>
          <p>An error occurred while processing your request.</p>
        </body>
      </html>
    `);

  } finally {
    // Always release the connection back to pool
    if (connection) {
      connection.release();
      console.log('🔓 Connection released to pool');
    }
  }
});

// Initialize database and start server
initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Health check: http://localhost:${PORT}/healthz`);
      console.log(`API base: http://localhost:${PORT}/api`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  });