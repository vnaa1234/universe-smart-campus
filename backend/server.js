require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');

const pool = require('./config/db');
const { testConnection } = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const forumRoutes = require('./routes/forumRoutes');

const app = express();
const server = http.createServer(app);

// ── Socket.IO ──
const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
});
const connectedUsers = new Map();
io.on('connection', (socket) => {
    socket.on('register', (userId) => {
        connectedUsers.set(String(userId), socket.id);
        socket.userId = String(userId);
    });
    socket.on('disconnect', () => {
        if (socket.userId) connectedUsers.delete(socket.userId);
    });
});
app.set('io', io);
app.set('connectedUsers', connectedUsers);

// ── Middleware ──
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Upload dirs ──
['uploads/assignments', 'uploads/resources', 'uploads/profiles'].forEach(d => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Static files ──
app.use(express.static(path.join(__dirname, '../frontend/public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ── API Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/faculty', facultyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/forum', forumRoutes);

// ── Health check ──
app.get('/api/health', (req, res) =>
    res.json({ status: 'ok', project: 'UniVerse', timestamp: new Date().toISOString() })
);

// ── Debug: test DB connection + show tables ──
app.get('/api/debug', async (req, res) => {
    try {
        const [tables] = await pool.query('SHOW TABLES');
        const [userCount] = await pool.query('SELECT COUNT(*) as c FROM users');
        const [studentCount] = await pool.query('SELECT COUNT(*) as c FROM students');
        res.json({
            status: 'DB connected',
            tables: tables.map(t => Object.values(t)[0]),
            userCount: userCount[0].c,
            studentCount: studentCount[0].c
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── Frontend HTML Routes ──
const fp = f => path.join(__dirname, '../frontend/public', f);

app.get('/', (req, res) => res.sendFile(fp('index.html')));
app.get('/login', (req, res) => res.sendFile(fp('login.html')));
app.get('/signup', (req, res) => res.sendFile(fp('signup.html')));
app.get('/student-dashboard', (req, res) => res.sendFile(fp('student-dashboard.html')));
app.get('/faculty-dashboard', (req, res) => res.sendFile(fp('faculty-dashboard.html')));
app.get('/admin-dashboard', (req, res) => res.sendFile(fp('admin-dashboard.html')));
app.get('/forum', (req, res) => res.sendFile(fp('forum.html')));
app.get('/profile', (req, res) => res.sendFile(fp('profile.html')));

// ── 404 handler ──
app.use((req, res) => {
    res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` });
});

// ── Global error handler ──
app.use((err, req, res, next) => {
    console.error('\n❌ GLOBAL ERROR:');
    console.error('   Route:', req.method, req.path);
    console.error('   Message:', err.message);
    console.error('   Stack:', err.stack);
    res.status(500).json({
        success: false,
        message: 'Internal server error: ' + err.message
    });
});

// ── Start ──
const PORT = process.env.PORT || 5000;

// Start server first
server.listen(PORT, () => {
    console.log(`\n🚀 UniVerse running on port ${PORT}`);
    console.log(`   Health: /api/health`);
    console.log(`   Debug:  /api/debug\n`);
});

// Test database separately
testConnection()
    .then(() => {
        console.log("✅ Database connected successfully");
    })
    .catch((err) => {
        console.log("❌ Database connection failed:");
        console.log(err.message);
    });

module.exports = { app, io };