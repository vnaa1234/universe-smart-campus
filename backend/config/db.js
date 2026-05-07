const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'finaluniverse',
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    timezone: '+00:00'
});

async function testConnection() {
    try {
        const conn = await pool.getConnection();
        console.log('✅ MySQL connected to database:', process.env.DB_NAME || 'finaluniverse');
        conn.release();
    } catch (err) {
        console.error('❌ MySQL connection failed:', err.message);

        // DO NOT STOP SERVER
        // process.exit(1);
    }
}

module.exports = pool;
module.exports.testConnection = testConnection;