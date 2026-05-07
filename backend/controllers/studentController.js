const db = require('../config/db');

// Helper: safely parse badges - MySQL JSON column returns object, not string
function parseBadges(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val;           // already parsed by mysql2
    if (typeof val === 'object') return val;       // already an object
    try { return JSON.parse(val); } catch { return []; }
}

exports.getDashboard = async (req, res) => {
    try {
        const userId = req.user.id;
        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const [subjects] = await db.query(
            'SELECT * FROM subjects WHERE course = ? AND (branch = ? OR branch IS NULL)',
            [student.course, student.branch]
        );

        const subjectsWithAttendance = await Promise.all(subjects.map(async (subject) => {
            const [att] = await db.query(
                `SELECT COUNT(*) as total, SUM(CASE WHEN status='present' THEN 1 ELSE 0 END) as present
                 FROM attendance WHERE student_id = ? AND subject_id = ?`,
                [student.id, subject.id]
            );
            const total = Number(att[0].total) || 0;
            const present = Number(att[0].present) || 0;
            const pct = total > 0 ? parseFloat(((present / total) * 100).toFixed(2)) : 0;
            return { ...subject, totalClasses: total, presentCount: present, attendancePercentage: pct };
        }));

        const totalAll = subjectsWithAttendance.reduce((s, x) => s + x.totalClasses, 0);
        const presentAll = subjectsWithAttendance.reduce((s, x) => s + x.presentCount, 0);
        const overallAttendance = totalAll > 0 ? parseFloat(((presentAll / totalAll) * 100).toFixed(2)) : 0;
        const lowAttendanceSubjects = subjectsWithAttendance.filter(s => s.attendancePercentage < 75 && s.totalClasses > 0);

        const [notices] = await db.query(
            `SELECT n.*, u.name as posted_by_name, u.role as posted_by_role
             FROM notices n JOIN users u ON n.posted_by = u.id
             WHERE (n.course IS NULL OR n.course = ?) AND (n.branch IS NULL OR n.branch = ?)
             ORDER BY n.created_at DESC LIMIT 10`,
            [student.course, student.branch]
        );

        const [timetable] = await db.query(
            `SELECT t.*, s.name as subject_name, s.code as subject_code, f.name as faculty_name
             FROM timetable t
             LEFT JOIN subjects s ON t.subject_id = s.id
             LEFT JOIN faculty f ON t.faculty_id = f.id
             WHERE t.course = ? AND (t.branch = ? OR t.branch IS NULL)
             ORDER BY FIELD(t.day,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.time_slot`,
            [student.course, student.branch]
        );

        const [deadlines] = await db.query(
            `SELECT ad.*, s.name as subject_name
             FROM assignment_deadlines ad
             JOIN subjects s ON ad.subject_id = s.id
             WHERE ad.deadline > NOW() AND s.course = ? AND (s.branch = ? OR s.branch IS NULL)
             ORDER BY ad.deadline ASC LIMIT 5`,
            [student.course, student.branch]
        );

        res.json({
            success: true,
            student: {
                id: student.id,
                name: student.name,
                student_id: student.student_id,
                course: student.course,
                branch: student.branch,
                points: student.points || 0,
                badges: parseBadges(student.badges)
            },
            subjects: subjectsWithAttendance,
            overallAttendance,
            lowAttendanceSubjects,
            notices,
            timetable,
            upcomingDeadlines: deadlines
        });
    } catch (err) {
        console.error('getDashboard error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getResources = async (req, res) => {
    try {
        const userId = req.user.id;
        const { search } = req.query;
        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        let query = `SELECT r.*, u.name as uploaded_by_name, u.role as uploader_role
                     FROM resources r JOIN users u ON r.uploaded_by = u.id
                     WHERE (r.course IS NULL OR r.course = ?) AND (r.branch IS NULL OR r.branch = ?)`;
        const params = [student.course, student.branch];

        if (search) {
            query += ' AND (r.title LIKE ? OR r.description LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
        }
        query += ' ORDER BY r.created_at DESC';

        const [resources] = await db.query(query, params);
        res.json({ success: true, resources });
    } catch (err) {
        console.error('getResources error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.uploadAssignment = async (req, res) => {
    try {
        const userId = req.user.id;
        const { subject_id, title, deadline_id } = req.body;

        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        if (!subject_id || !title) return res.status(400).json({ success: false, message: 'Subject and title required' });

        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const filePath = `/uploads/assignments/${req.file.filename}`;
        let status = 'submitted';

        if (deadline_id) {
            const [dl] = await db.query('SELECT deadline FROM assignment_deadlines WHERE id = ?', [deadline_id]);
            if (dl.length && new Date() > new Date(dl[0].deadline)) status = 'late';
        }

        const [result] = await db.query(
            'INSERT INTO assignments (student_id, subject_id, title, file_path, file_name, status) VALUES (?, ?, ?, ?, ?, ?)',
            [student.id, subject_id, title, filePath, req.file.originalname, status]
        );

        await db.query('UPDATE students SET points = points + 10 WHERE id = ?', [student.id]);
        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Assignment submitted', `Title: ${title}`]);

        res.json({ success: true, message: 'Assignment submitted! +10 points', assignmentId: result.insertId, pointsAwarded: 10 });
    } catch (err) {
        console.error('uploadAssignment error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const [users] = await db.query('SELECT id, name, email, created_at FROM users WHERE id = ?', [userId]);
        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });

        const [activities] = await db.query(
            'SELECT * FROM activity_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
            [userId]
        );

        res.json({
            success: true,
            user: users[0],
            profile: students[0],
            badges: parseBadges(students[0].badges),
            recentActivity: activities
        });
    } catch (err) {
        console.error('getProfile error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name } = req.body;
        if (!name) return res.status(400).json({ success: false, message: 'Name required' });

        await db.query('UPDATE users SET name = ? WHERE id = ?', [name, userId]);
        await db.query('UPDATE students SET name = ? WHERE user_id = ?', [name, userId]);
        await db.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [userId, 'Profile updated']);

        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err) {
        console.error('updateProfile error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getLeaderboard = async (req, res) => {
    try {
        const userId = req.user.id;
        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const [leaderboard] = await db.query(
            `SELECT name, student_id, points, course, branch,
             RANK() OVER (ORDER BY points DESC) as \`rank\`
             FROM students WHERE course = ?
             ORDER BY points DESC LIMIT 20`,
            [student.course]
        );

        res.json({ success: true, leaderboard });
    } catch (err) {
        console.error('getLeaderboard error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};