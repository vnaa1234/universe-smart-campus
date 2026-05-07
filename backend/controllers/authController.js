const pool = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { sendOTPEmail } = require('../utils/emailService');

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// ─────────────────────────────────────────────────────────────
// KEY FIX: Generate expiry as UTC string so MySQL UTC_TIMESTAMP() matches
// Problem was: new Date() returns IST (UTC+5:30), but MySQL NOW() is UTC
// when db.js has timezone:'+00:00' — making OTP appear expired instantly
// Solution: always store and compare in UTC
// ─────────────────────────────────────────────────────────────
function getUTCExpiryString(minutesFromNow = 5) {
    const d = new Date(Date.now() + minutesFromNow * 60 * 1000);
    return d.toISOString().slice(0, 19).replace('T', ' '); // 'YYYY-MM-DD HH:MM:SS' UTC
}

// ── STUDENT SIGNUP Step 1: Send OTP ──
exports.sendStudentOTP = async (req, res) => {
    const { name, email, student_id, course, branch } = req.body;
    if (!name || !email || !student_id || !course)
        return res.status(400).json({ success: false, message: 'All fields are required' });
    if (course === 'BTech' && !branch)
        return res.status(400).json({ success: false, message: 'Branch is required for BTech' });
    try {
        const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (existing.length)
            return res.status(400).json({ success: false, message: 'Email already registered' });
        const [existingId] = await pool.query('SELECT id FROM students WHERE student_id = ?', [student_id]);
        if (existingId.length)
            return res.status(400).json({ success: false, message: 'Student ID already registered' });

        const otp = generateOTP();
        const expiresAt = getUTCExpiryString(5);
        await pool.query('DELETE FROM otp_store WHERE email = ? AND purpose = ?', [email, 'signup']);
        await pool.query(
            'INSERT INTO otp_store (email, otp, purpose, expires_at) VALUES (?, ?, ?, ?)',
            [email, otp, 'signup', expiresAt]
        );
        await sendOTPEmail(email, otp, 'signup');
        console.log(`\n📧 OTP for ${email}: ${otp} | UTC expiry: ${expiresAt}\n`);
        res.json({ success: true, message: `OTP sent to ${email}. Check your inbox.` });
    } catch (err) {
        console.error('sendStudentOTP error:', err);
        res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
};

// ── STUDENT SIGNUP Step 2: Verify OTP ──
exports.verifyStudentOTP = async (req, res) => {
    const { name, email, student_id, course, branch, otp, password } = req.body;
    if (!otp || !password)
        return res.status(400).json({ success: false, message: 'OTP and password are required' });
    if (password.length < 6)
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    try {
        const [rows] = await pool.query(
            'SELECT * FROM otp_store WHERE email = ? AND otp = ? AND purpose = ? AND verified = FALSE AND expires_at > UTC_TIMESTAMP()',
            [email, otp, 'signup']
        );
        if (!rows.length) {
            const [dbg] = await pool.query(
                'SELECT otp, expires_at, verified, UTC_TIMESTAMP() as now_utc FROM otp_store WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1',
                [email, 'signup']
            );
            if (dbg.length) console.log('OTP Debug:', dbg[0]);
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP. Please request a new one.' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const [userResult] = await pool.query(
            'INSERT INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
            [name, email, hashedPassword, 'student', true]
        );
        await pool.query(
            'INSERT INTO students (user_id, student_id, name, course, branch) VALUES (?, ?, ?, ?, ?)',
            [userResult.insertId, student_id, name, course, branch || null]
        );
        await pool.query('UPDATE otp_store SET verified = TRUE WHERE email = ? AND otp = ?', [email, otp]);
        res.json({ success: true, message: 'Account created successfully! You can now login.' });
    } catch (err) {
        console.error('verifyStudentOTP error:', err);
        if (err.code === 'ER_DUP_ENTRY')
            return res.status(400).json({ success: false, message: 'Email or Student ID already exists.' });
        res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
};

// ── FACULTY SIGNUP Step 1: Send OTP ──
exports.sendFacultyOTP = async (req, res) => {
    const { name, email, faculty_id } = req.body;
    if (!name || !email || !faculty_id)
        return res.status(400).json({ success: false, message: 'All fields are required' });
    try {
        const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (existing.length)
            return res.status(400).json({ success: false, message: 'Email already registered' });
        const [existingId] = await pool.query('SELECT id FROM faculty WHERE faculty_id = ?', [faculty_id]);
        if (existingId.length)
            return res.status(400).json({ success: false, message: 'Faculty ID already registered' });

        const otp = generateOTP();
        const expiresAt = getUTCExpiryString(5);
        await pool.query('DELETE FROM otp_store WHERE email = ? AND purpose = ?', [email, 'signup']);
        await pool.query(
            'INSERT INTO otp_store (email, otp, purpose, expires_at) VALUES (?, ?, ?, ?)',
            [email, otp, 'signup', expiresAt]
        );
        await sendOTPEmail(email, otp, 'signup');
        console.log(`\n📧 OTP for ${email}: ${otp} | UTC expiry: ${expiresAt}\n`);
        res.json({ success: true, message: `OTP sent to ${email}. Check your inbox.` });
    } catch (err) {
        console.error('sendFacultyOTP error:', err);
        res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
};

// ── FACULTY SIGNUP Step 2: Verify OTP ──
exports.verifyFacultyOTP = async (req, res) => {
    const { name, email, faculty_id, otp, password } = req.body;
    if (!otp || !password)
        return res.status(400).json({ success: false, message: 'OTP and password are required' });
    if (password.length < 6)
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    try {
        const [rows] = await pool.query(
            'SELECT * FROM otp_store WHERE email = ? AND otp = ? AND purpose = ? AND verified = FALSE AND expires_at > UTC_TIMESTAMP()',
            [email, otp, 'signup']
        );
        if (!rows.length) {
            const [dbg] = await pool.query(
                'SELECT otp, expires_at, verified, UTC_TIMESTAMP() as now_utc FROM otp_store WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1',
                [email, 'signup']
            );
            if (dbg.length) console.log('OTP Debug:', dbg[0]);
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP. Please request a new one.' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const [userResult] = await pool.query(
            'INSERT INTO users (name, email, password, role, is_verified) VALUES (?, ?, ?, ?, ?)',
            [name, email, hashedPassword, 'faculty', true]
        );
        await pool.query(
            'INSERT INTO faculty (user_id, faculty_id, name) VALUES (?, ?, ?)',
            [userResult.insertId, faculty_id, name]
        );
        await pool.query('UPDATE otp_store SET verified = TRUE WHERE email = ? AND otp = ?', [email, otp]);
        res.json({ success: true, message: 'Faculty account created successfully! You can now login.' });
    } catch (err) {
        console.error('verifyFacultyOTP error:', err);
        if (err.code === 'ER_DUP_ENTRY')
            return res.status(400).json({ success: false, message: 'Email or Faculty ID already exists.' });
        res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
};

// ── LOGIN ──
exports.login = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password)
        return res.status(400).json({ success: false, message: 'Email and password are required' });
    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        if (!rows.length)
            return res.status(400).json({ success: false, message: 'Invalid email or password' });
        const user = rows[0];
        if (!user.is_verified)
            return res.status(400).json({ success: false, message: 'Email not verified. Please complete signup.' });
        const match = await bcrypt.compare(password, user.password);
        if (!match)
            return res.status(400).json({ success: false, message: 'Invalid email or password' });
        const token = jwt.sign(
            { id: user.id, role: user.role, email: user.email },
            process.env.JWT_SECRET || 'UniVerse_Secret',
            { expiresIn: '24h' }
        );
        await pool.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [user.id, 'User logged in']);
        res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    } catch (err) {
        console.error('login error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── FORGOT PASSWORD Step 1: Send OTP ──
exports.forgotPasswordSendOTP = async (req, res) => {
    const { email } = req.body;
    if (!email)
        return res.status(400).json({ success: false, message: 'Email is required' });
    try {
        const [users] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (!users.length)
            return res.status(400).json({ success: false, message: 'Email not registered' });
        const otp = generateOTP();
        const expiresAt = getUTCExpiryString(5);
        await pool.query('DELETE FROM otp_store WHERE email = ? AND purpose = ?', [email, 'forgot_password']);
        await pool.query(
            'INSERT INTO otp_store (email, otp, purpose, expires_at) VALUES (?, ?, ?, ?)',
            [email, otp, 'forgot_password', expiresAt]
        );
        await sendOTPEmail(email, otp, 'forgot_password');
        console.log(`\n📧 Forgot Password OTP for ${email}: ${otp} | UTC expiry: ${expiresAt}\n`);
        res.json({ success: true, message: `OTP sent to ${email}. Check your inbox.` });
    } catch (err) {
        console.error('forgotPasswordSendOTP error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── FORGOT PASSWORD Step 2: Reset ──
exports.forgotPasswordReset = async (req, res) => {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword)
        return res.status(400).json({ success: false, message: 'All fields are required' });
    if (newPassword.length < 6)
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    try {
        const [rows] = await pool.query(
            'SELECT * FROM otp_store WHERE email = ? AND otp = ? AND purpose = ? AND verified = FALSE AND expires_at > UTC_TIMESTAMP()',
            [email, otp, 'forgot_password']
        );
        if (!rows.length) {
            const [dbg] = await pool.query(
                'SELECT otp, expires_at, verified, UTC_TIMESTAMP() as now_utc FROM otp_store WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1',
                [email, 'forgot_password']
            );
            if (dbg.length) console.log('OTP Debug:', dbg[0]);
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE users SET password = ? WHERE email = ?', [hashedPassword, email]);
        await pool.query('UPDATE otp_store SET verified = TRUE WHERE email = ? AND otp = ?', [email, otp]);
        res.json({ success: true, message: 'Password reset successful! You can now login with your new password.' });
    } catch (err) {
        console.error('forgotPasswordReset error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── GET ME ──
exports.getMe = async (req, res) => {
    try {
        const userId = req.user.id;
        const [users] = await pool.query('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [userId]);
        if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });
        const user = users[0];
        if (user.role === 'student') {
            const [students] = await pool.query('SELECT * FROM students WHERE user_id = ?', [userId]);
            if (students.length) return res.json({ success: true, ...user, ...students[0] });
        } else if (user.role === 'faculty') {
            const [faculty] = await pool.query('SELECT * FROM faculty WHERE user_id = ?', [userId]);
            if (faculty.length) return res.json({ success: true, ...user, ...faculty[0] });
        }
        res.json({ success: true, ...user });
    } catch (err) {
        console.error('getMe error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ── UPDATE ME ──
exports.updateMe = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name } = req.body;
        if (!name || !name.trim())
            return res.status(400).json({ success: false, message: 'Name is required' });
        await pool.query('UPDATE users SET name = ? WHERE id = ?', [name.trim(), userId]);
        if (req.user.role === 'student')
            await pool.query('UPDATE students SET name = ? WHERE user_id = ?', [name.trim(), userId]);
        else if (req.user.role === 'faculty')
            await pool.query('UPDATE faculty SET name = ? WHERE user_id = ?', [name.trim(), userId]);
        await pool.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [userId, 'Profile updated']);
        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err) {
        console.error('updateMe error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};