const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,       // 30 seconds
  connectionTimeoutMillis: 30000, // 30 seconds (taake Neon cold start par timeout na ho!)
  keepAlive: true
});

// Agar Neon idle connection reset kare toh server error na de
pool.on('error', (err) => {
  console.log('DB idle connection reset (auto-recovering):', err.message);
});
async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      room TEXT,
      category TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number TEXT');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT');
  // Do log ek hi username na rakh sakein (capital/small ka farq nahi)
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users (LOWER(username))');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS complaints (
      id SERIAL PRIMARY KEY,
      resident_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal',
      visit_time TEXT,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      rating INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notices (
      id SERIAL PRIMARY KEY,
      text TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      is_read BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  // AI log: resident ne AI suggestion se problem solve ki ya nahi (admin ko count dikhane ke liye)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_log (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      solved BOOLEAN NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  // Complaint history: har step (Submitted, Assigned, In Progress, Resolved) time ke saath
  await pool.query(`
    CREATE TABLE IF NOT EXISTS complaint_history (
      id SERIAL PRIMARY KEY,
      complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  // Chatbot ke sawal aur jawab
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_log (
      id SERIAL PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      source TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS contacts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      room TEXT,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
}

module.exports = { pool, init };