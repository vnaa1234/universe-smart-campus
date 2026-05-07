const db = require('../config/db');

exports.getDashboardStats = async (req, res) => {
    try {
        const [[{ count: totalStudents }]] = await db.query('SELECT COUNT(*) as count FROM students');
        const [[{ count: totalFaculty }]] = await db.query('SELECT COUNT(*) as count FROM faculty');
        const [[{ count: totalNotices }]] = await db.query('SELECT COUNT(*) as count FROM notices');
        const [[{ count: totalResources }]] = await db.query('SELECT COUNT(*) as count FROM resources');

        const [recentActivity] = await db.query(
            `SELECT al.*, u.name, u.email FROM activity_log al JOIN users u ON al.user_id = u.id
             ORDER BY al.created_at DESC LIMIT 20`
        );

        const [lowAttendanceStudents] = await db.query(
            `SELECT st.id, st.name, st.student_id, st.course, st.branch,
             COUNT(a.id) as total_classes,
             SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
             ROUND((SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END)/COUNT(a.id))*100,2) as attendance_percentage
             FROM students st JOIN attendance a ON st.id = a.student_id
             GROUP BY st.id HAVING attendance_percentage < 75
             ORDER BY attendance_percentage ASC LIMIT 20`
        );

        res.json({
            success: true,
            stats: { totalStudents, totalFaculty, totalNotices, totalResources },
            recentActivity,
            lowAttendanceStudents
        });
    } catch (err) {
        console.error('getDashboardStats error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAllUsers = async (req, res) => {
    try {
        const { role, search } = req.query;
        let query = 'SELECT u.id, u.name, u.email, u.role, u.is_verified, u.created_at FROM users u WHERE u.role != "admin"';
        const params = [];

        if (role) { query += ' AND u.role = ?'; params.push(role); }
        if (search) { query += ' AND (u.email LIKE ? OR u.name LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
        query += ' ORDER BY u.created_at DESC';

        const [users] = await db.query(query, params);
        res.json({ success: true, users });
    } catch (err) {
        console.error('getAllUsers error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getStudentDetails = async (req, res) => {
    try {
        const { id } = req.params;
        const [students] = await db.query(
            `SELECT s.*, u.email, u.created_at as registered_at FROM students s JOIN users u ON s.user_id = u.id WHERE s.id = ?`,
            [id]
        );
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });

        const [attendance] = await db.query(
            `SELECT sub.name as subject_name, COUNT(a.id) as total_classes,
             SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
             ROUND((SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END)/COUNT(a.id))*100,2) as attendance_percentage
             FROM attendance a JOIN subjects sub ON a.subject_id = sub.id
             WHERE a.student_id = ? GROUP BY sub.id`,
            [id]
        );

        res.json({ success: true, student: students[0], attendanceSummary: attendance });
    } catch (err) {
        console.error('getStudentDetails error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getFacultyDetails = async (req, res) => {
    try {
        const { id } = req.params;
        const [faculty] = await db.query(
            `SELECT f.*, u.email, u.created_at as registered_at FROM faculty f JOIN users u ON f.user_id = u.id WHERE f.id = ?`,
            [id]
        );
        if (!faculty.length) return res.status(404).json({ success: false, message: 'Faculty not found' });

        const [subjects] = await db.query(
            `SELECT s.* FROM subjects s JOIN faculty_subjects fs ON s.id = fs.subject_id WHERE fs.faculty_id = ?`,
            [id]
        );

        res.json({ success: true, faculty: faculty[0], subjects });
    } catch (err) {
        console.error('getFacultyDetails error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;
        const [check] = await db.query('SELECT role FROM users WHERE id = ?', [id]);
        if (!check.length) return res.status(404).json({ success: false, message: 'User not found' });
        if (check[0].role === 'admin') return res.status(403).json({ success: false, message: 'Cannot delete admin' });

        await db.query('DELETE FROM users WHERE id = ?', [id]);
        res.json({ success: true, message: 'User deleted successfully' });
    } catch (err) {
        console.error('deleteUser error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.postNotice = async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, content, course, branch } = req.body;
        if (!title || !content) return res.status(400).json({ success: false, message: 'Title and content required' });

        const [result] = await db.query(
            'INSERT INTO notices (posted_by, posted_by_role, title, content, course, branch) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'admin', title, content, course || null, branch || null]
        );

        let studentsQuery = 'SELECT user_id FROM students';
        const params = [];
        if (course) {
            studentsQuery += ' WHERE course = ?';
            params.push(course);
            if (branch) { studentsQuery += ' AND (branch = ? OR branch IS NULL)'; params.push(branch); }
        }
        const [students] = await db.query(studentsQuery, params);
        for (const s of students) {
            await db.query('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)',
                [s.user_id, `New notice from admin: ${title}`, 'notice']);
        }

        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Notice posted', `Title: ${title}`]);

        res.json({ success: true, message: 'Notice posted successfully', noticeId: result.insertId });
    } catch (err) {
        console.error('postNotice (admin) error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAllNotices = async (req, res) => {
    try {
        const [notices] = await db.query(
            `SELECT n.*, u.name as posted_by_name FROM notices n JOIN users u ON n.posted_by = u.id ORDER BY n.created_at DESC`
        );
        res.json({ success: true, notices });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteNotice = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        await db.query('DELETE FROM notices WHERE id = ?', [id]);
        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Notice deleted', `ID: ${id}`]);
        res.json({ success: true, message: 'Notice deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.uploadResource = async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, description, course, branch } = req.body;
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        if (!title) return res.status(400).json({ success: false, message: 'Title required' });

        const filePath = `/uploads/resources/${req.file.filename}`;
        const [result] = await db.query(
            'INSERT INTO resources (uploaded_by, uploaded_by_role, title, description, file_path, file_name, file_type, course, branch) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [userId, 'admin', title, description || null, filePath, req.file.originalname, req.file.mimetype, course || null, branch || null]
        );

        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Resource uploaded', `Title: ${title}`]);

        res.json({ success: true, message: 'Resource uploaded', resourceId: result.insertId });
    } catch (err) {
        console.error('uploadResource (admin) error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAllResources = async (req, res) => {
    try {
        const [resources] = await db.query(
            `SELECT r.*, u.name as uploaded_by_name FROM resources r JOIN users u ON r.uploaded_by = u.id ORDER BY r.created_at DESC`
        );
        res.json({ success: true, resources });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.deleteResource = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        await db.query('DELETE FROM resources WHERE id = ?', [id]);
        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Resource deleted', `ID: ${id}`]);
        res.json({ success: true, message: 'Resource deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.createSubject = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, code, course, branch, credits } = req.body;
        if (!name || !course) return res.status(400).json({ success: false, message: 'Name and course required' });

        const [result] = await db.query(
            'INSERT INTO subjects (name, code, course, branch, credits) VALUES (?, ?, ?, ?, ?)',
            [name, code || null, course, branch || null, credits || 3]
        );
        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Subject created', `Name: ${name}`]);

        res.json({ success: true, message: 'Subject created', subjectId: result.insertId });
    } catch (err) {
        console.error('createSubject error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAllSubjects = async (req, res) => {
    try {
        const [subjects] = await db.query('SELECT * FROM subjects ORDER BY course, name');
        res.json({ success: true, subjects });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAllFaculty = async (req, res) => {
    try {
        const [faculty] = await db.query(`SELECT f.*, u.email FROM faculty f JOIN users u ON f.user_id = u.id ORDER BY f.name`);
        res.json({ success: true, faculty });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.assignFacultyToSubject = async (req, res) => {
    try {
        const userId = req.user.id;
        const { faculty_id, subject_id } = req.body;

        await db.query(
            'INSERT INTO faculty_subjects (faculty_id, subject_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE faculty_id = faculty_id',
            [faculty_id, subject_id]
        );
        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Faculty assigned to subject', `Faculty ID: ${faculty_id}, Subject ID: ${subject_id}`]);

        res.json({ success: true, message: 'Faculty assigned to subject' });
    } catch (err) {
        console.error('assignFacultyToSubject error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateTimetable = async (req, res) => {
    try {
        const userId = req.user.id;
        const { timetable } = req.body;
        if (!Array.isArray(timetable)) return res.status(400).json({ success: false, message: 'Timetable must be array' });

        for (const entry of timetable) {
            if (entry.id) {
                await db.query(
                    'UPDATE timetable SET course=?, branch=?, day=?, time_slot=?, subject_id=?, faculty_id=?, room=? WHERE id=?',
                    [entry.course, entry.branch || null, entry.day, entry.time_slot, entry.subject_id || null, entry.faculty_id || null, entry.room || null, entry.id]
                );
            } else {
                await db.query(
                    'INSERT INTO timetable (course, branch, day, time_slot, subject_id, faculty_id, room) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [entry.course, entry.branch || null, entry.day, entry.time_slot, entry.subject_id || null, entry.faculty_id || null, entry.room || null]
                );
            }
        }

        await db.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [userId, 'Timetable updated']);
        res.json({ success: true, message: 'Timetable updated' });
    } catch (err) {
        console.error('updateTimetable error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getTimetable = async (req, res) => {
    try {
        const { course, branch } = req.query;
        let query = `SELECT t.*, s.name as subject_name, f.name as faculty_name
                     FROM timetable t
                     LEFT JOIN subjects s ON t.subject_id = s.id
                     LEFT JOIN faculty f ON t.faculty_id = f.id WHERE 1=1`;
        const params = [];
        if (course) { query += ' AND t.course = ?'; params.push(course); }
        if (branch) { query += ' AND (t.branch = ? OR t.branch IS NULL)'; params.push(branch); }
        query += ' ORDER BY FIELD(t.day,"Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"), t.time_slot';

        const [timetable] = await db.query(query, params);
        res.json({ success: true, timetable });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};