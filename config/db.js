const mysql = require('mysql2');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const promisePool = pool.promise();

// Initialize database and table with retry logic
async function initializeDatabase() {
  let retries = 5;
  while (retries) {
    try {
      const connection = await promisePool.getConnection();
      console.log('✅ Connected to MySQL database');
      
      // Check if table exists, create if not
      const [tables] = await connection.query(`
        SELECT TABLE_NAME 
        FROM information_schema.TABLES 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'links'
      `, [process.env.DB_NAME]);
      
      if (tables.length === 0) {
        console.log('📊 Creating links table...');
        await connection.query(`
          CREATE TABLE links (
            id INT AUTO_INCREMENT PRIMARY KEY,
            code VARCHAR(8) UNIQUE NOT NULL,
            url TEXT NOT NULL,
            clicks INT DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_clicked TIMESTAMP NULL,
            INDEX idx_code (code)
          )
        `);
        console.log('✅ Links table created successfully');
      } else {
        console.log('✅ Links table already exists');
      }
      
      connection.release();
      break;
    } catch (error) {
      console.error(`❌ Database connection failed (${retries} retries left):`, error.message);
      retries -= 1;
      
      if (retries === 0) {
        console.error('💥 Failed to connect to database after all retries');
        throw error;
      }
      
      // Wait 5 seconds before retrying
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

module.exports = { pool: promisePool, initializeDatabase };