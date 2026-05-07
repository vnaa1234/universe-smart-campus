// Run: node seed.js
// This creates admin, faculty, and student accounts with known passwords

const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'finaluniverse',
    waitForConnections: true,
    connectionLimit: 10,
});

async function seed() {
    console.log('\n🌱 Seeding database...\n');

    try {
        // Hash passwords
        const adminPass = await bcrypt.hash('Admin@123', 10);
        const facultyPass = await bcrypt.hash('Faculty@123', 10);
        const studentPass = await bcrypt.hash('Student@123', 10);

        // ── ADMIN ──
        const [adminResult] = await pool.query(
            'INSERT IGNORE INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
            ['Administrator', 'admin@universe.edu', adminPass, 'admin', true]
        );
        console.log('✅ Admin created: admin@universe.edu / Admin@123');

        // ── FACULTY 1 ──
        const [f1Result] = await pool.query(
            'INSERT IGNORE INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
            ['Dr. Rajesh Kumar', 'rajesh.kumar@universe.edu', facultyPass, 'faculty', true]
        );
        if (f1Result.insertId) {
            await pool.query(
                'INSERT IGNORE INTO faculty (user_id, faculty_id, name, department) VALUES (?, ?, ?, ?)',
                [f1Result.insertId, 'FAC001', 'Dr. Rajesh Kumar', 'Computer Science']
            );
            // Assign subjects 1-6 (BTech CS)
            const [fRow] = await pool.query('SELECT id FROM faculty WHERE user_id = ?', [f1Result.insertId]);
            if (fRow.length) {
                for (let subId = 1; subId <= 6; subId++) {
                    await pool.query('INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)', [fRow[0].id, subId]);
                }
                // Update timetable faculty_id
                await pool.query('UPDATE timetable SET faculty_id = ? WHERE course = ? AND branch = ?', [fRow[0].id, 'BTech', 'Computer Science']);
            }
        }
        console.log('✅ Faculty created: rajesh.kumar@universe.edu / Faculty@123');

        // ── FACULTY 2 ──
        const [f2Result] = await pool.query(
            'INSERT IGNORE INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
            ['Prof. Sunita Sharma', 'sunita.sharma@universe.edu', facultyPass, 'faculty', true]
        );
        if (f2Result.insertId) {
            await pool.query(
                'INSERT IGNORE INTO faculty (user_id, faculty_id, name, department) VALUES (?, ?, ?, ?)',
                [f2Result.insertId, 'FAC002', 'Prof. Sunita Sharma', 'BCA']
            );
            const [fRow2] = await pool.query('SELECT id FROM faculty WHERE user_id = ?', [f2Result.insertId]);
            if (fRow2.length) {
                for (let subId = 11; subId <= 14; subId++) {
                    await pool.query('INSERT IGNORE INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?)', [fRow2[0].id, subId]);
                }
                await pool.query('UPDATE timetable SET faculty_id = ? WHERE course = ? AND branch IS NULL', [fRow2[0].id, 'BCA']);
            }
        }
        console.log('✅ Faculty created: sunita.sharma@universe.edu / Faculty@123');

        // ── STUDENTS ──
        const studentsData = [
            { name: 'Arjun Singh', email: 'arjun.singh@student.edu', sid: 'STU2024001', course: 'BTech', branch: 'Computer Science' },
            { name: 'Priya Patel', email: 'priya.patel@student.edu', sid: 'STU2024002', course: 'BTech', branch: 'Computer Science' },
            { name: 'Rohit Verma', email: 'rohit.verma@student.edu', sid: 'STU2024003', course: 'BCA', branch: null },
            { name: 'Neha Gupta', email: 'neha.gupta@student.edu', sid: 'STU2024004', course: 'BBA', branch: null },
        ];

        for (const s of studentsData) {
            const [sResult] = await pool.query(
                'INSERT IGNORE INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
                [s.name, s.email, studentPass, 'student', true]
            );
            if (sResult.insertId) {
                await pool.query(
                    'INSERT IGNORE INTO students (user_id, student_id, name, course, branch, points) VALUES (?, ?, ?, ?, ?, ?)',
                    [sResult.insertId, s.sid, s.name, s.course, s.branch, Math.floor(Math.random() * 200) + 50]
                );
                console.log(`✅ Student created: ${s.email} / Student@123`);

                // Seed attendance for BTech CS students
                if (s.course === 'BTech' && s.branch === 'Computer Science') {
                    const [stRow] = await pool.query('SELECT id FROM students WHERE user_id = ?', [sResult.insertId]);
                    if (stRow.length) {
                        const today = new Date();
                        for (let subId = 1; subId <= 6; subId++) {
                            for (let d = 30; d >= 1; d--) {
                                const date = new Date(today);
                                date.setDate(date.getDate() - d);
                                const status = Math.random() > 0.2 ? 'present' : 'absent';
                                const dateStr = date.toISOString().split('T')[0];
                                await pool.query(
                                    'INSERT IGNORE INTO attendance (student_id, subject_id, date, status) VALUES (?, ?, ?, ?)',
                                    [stRow[0].id, subId, dateStr, status]
                                );
                            }
                        }
                    }
                }
                // Seed attendance for BCA students
                if (s.course === 'BCA') {
                    const [stRow] = await pool.query('SELECT id FROM students WHERE user_id = ?', [sResult.insertId]);
                    if (stRow.length) {
                        const today = new Date();
                        for (let subId = 11; subId <= 14; subId++) {
                            for (let d = 30; d >= 1; d--) {
                                const date = new Date(today);
                                date.setDate(date.getDate() - d);
                                const status = Math.random() > 0.3 ? 'present' : 'absent';
                                const dateStr = date.toISOString().split('T')[0];
                                await pool.query(
                                    'INSERT IGNORE INTO attendance (student_id, subject_id, date, status) VALUES (?, ?, ?, ?)',
                                    [stRow[0].id, subId, dateStr, status]
                                );
                            }
                        }
                    }
                }
            }
        }

        // ── NOTICES ──
        const [adminUser] = await pool.query('SELECT id FROM users WHERE email = ?', ['admin@universe.edu']);
        if (adminUser.length) {
            await pool.query(
                'INSERT INTO notices (posted_by, posted_by_role, title, content, course, branch) VALUES (?, ?, ?, ?, ?, ?)',
                [adminUser[0].id, 'admin', 'Welcome to UniVerse!', 'Welcome to the new academic session. Please check your timetable and resources regularly.', null, null]
            );
            await pool.query(
                'INSERT INTO notices (posted_by, posted_by_role, title, content, course, branch) VALUES (?, ?, ?, ?, ?, ?)',
                [adminUser[0].id, 'admin', 'Mid-Term Examination Schedule', 'Mid-term examinations will be held from next month. Detailed schedule will be posted soon.', null, null]
            );
            await pool.query(
                'INSERT INTO notices (posted_by, posted_by_role, title, content, course, branch) VALUES (?, ?, ?, ?, ?, ?)',
                [adminUser[0].id, 'admin', 'BTech CS Lab Assignment', 'All BTech CS students must submit their DBMS lab assignments by end of this week.', 'BTech', 'Computer Science']
            );
        }

        console.log('\n🎉 Database seeded successfully!\n');
        console.log('═══════════════════════════════════════════');
        console.log('          LOGIN CREDENTIALS');
        console.log('═══════════════════════════════════════════');
        console.log('ADMIN:');
        console.log('  Email:    admin@universe.edu');
        console.log('  Password: Admin@123');
        console.log('');
        console.log('FACULTY:');
        console.log('  Email:    rajesh.kumar@universe.edu');
        console.log('  Password: Faculty@123');
        console.log('  Email:    sunita.sharma@universe.edu');
        console.log('  Password: Faculty@123');
        console.log('');
        console.log('STUDENTS:');
        console.log('  Email:    arjun.singh@student.edu');
        console.log('  Password: Student@123');
        console.log('  Email:    priya.patel@student.edu');
        console.log('  Password: Student@123');
        console.log('  Email:    rohit.verma@student.edu');
        console.log('  Password: Student@123');
        console.log('═══════════════════════════════════════════\n');

        await pool.end();
    } catch (err) {
        console.error('❌ Seed error:', err.message);
        await pool.end();
        process.exit(1);
    }
}

seed();