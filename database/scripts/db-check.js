const { Client } = require('pg');

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgres://aios:aios@localhost:5432/aios'
  });

  try {
    await client.connect();
    const res = await client.query('SELECT NOW()');
    console.log('Database OK:', res.rows[0].now);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Database check failed:', error.message);
  process.exitCode = 1;
});
