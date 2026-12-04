const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
});

const createTables = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS riders (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      phone VARCHAR(30) NOT NULL,
      vehicle_type VARCHAR(50) NOT NULL,
      is_available BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS deliveries (
      order_id BIGINT PRIMARY KEY,
      rider_id INTEGER REFERENCES riders(id) ON DELETE SET NULL,
      delivery_address TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
          'PENDING',
          'ASSIGNED',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'CANCELLED'
        )),
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS deliveries_status_created_idx
    ON deliveries(status, created_at)
  `);
};

const connectDB = async () => {
  const requiredVariables = [
    "DB_HOST",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD"
  ];
  const missingVariables = requiredVariables.filter(
    (name) => !process.env[name]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database configuration: ${missingVariables.join(", ")}`
    );
  }

  await pool.query("SELECT NOW()");
  await createTables();
  console.log("Rider Service PostgreSQL tables ready");
};

module.exports = {
  pool,
  connectDB
};
