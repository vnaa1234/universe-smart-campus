// Run this to fix admin password: node fix-admin.js
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function fixAdmin() {
    const pool = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'finaluniverse',
    });

    try {
        console.log('\n🔧 Fixing admin account...\n');

        const newPassword = 'Admin@123';
        const hash = await bcrypt.hash(newPassword, 10);

        // Check if admin exists
        const [existing] = await pool.query('SELECT * FROM users WHERE email = ?', ['admin@universe.edu']);

        if (existing.length) {
            // UPDATE existing admin password
            await pool.query(
                'UPDATE users SET password = ?, name = ?, is_verified = TRUE WHERE email = ?',
                [hash, 'Administrator', 'admin@universe.edu']
            );
            console.log('✅ Admin password UPDATED successfully');
        } else {
            // CREATE admin
            await pool.query(
                'INSERT INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
                ['Administrator', 'admin@universe.edu', hash, 'admin', true]
            );
            console.log('✅ Admin account CREATED successfully');
        }

        console.log('\n═══════════════════════════════════');
        console.log('  Admin Login Credentials');
        console.log('═══════════════════════════════════');
        console.log('  Email:    admin@universe.edu');
        console.log('  Password: Admin@123');
        console.log('═══════════════════════════════════\n');

        await pool.end();
    } catch (err) {
        console.error('❌ Error:', err.message);
        await pool.end();
        process.exit(1);
    }
}

fixAdmin();