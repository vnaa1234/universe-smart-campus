const db = require('../config/db');

exports.getDashboard = async (req, res) => {
    try {
        const userId = req.user.id;
        const [faculty] = await db.query('SELECT * FROM faculty WHERE user_id = ?', [userId]);
        if (!faculty.length) return res.status(404).json({ success: false, message: 'Faculty not found' });
        const f = faculty[0];

        const [subjects] = await db.query(
            `SELECT s.*,
             (SELECT COUNT(DISTINCT st.id) FROM students st WHERE st.course = s.course AND (st.branch = s.branch OR s.branch IS NULL)) as student_count
             FROM subjects s JOIN faculty_subjects fs ON s.id = fs.subject_id WHERE fs.faculty_id = ?`,
            [f.id]
        );

        const [lowAttendance] = await db.query(
            `SELECT DISTINCT st.id, st.name, st.student_id, st.course, st.branch,
             s.name as subject_name,
             COUNT(a.id) as total_classes,
             SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) as present_count,
             ROUND((SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END)/COUNT(a.id))*100,2) as attendance_percentage
             FROM students st
             JOIN attendance a ON st.id = a.student_id
             JOIN subjects s ON a.subject_id = s.id
             JOIN faculty_subjects fs ON s.id = fs.subject_id
             WHERE fs.faculty_id = ?
             GROUP BY st.id, s.id HAVING attendance_percentage < 75 ORDER BY attendance_percentage ASC`,
            [f.id]
        );

        const [timetable] = await db.query(
            `SELECT t.*, s.name as subject_name, s.code as subject_code
             FROM timetable t LEFT JOIN subjects s ON t.subject_id = s.id WHERE t.faculty_id = ?
             ORDER BY FIELD(t.day,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.time_slot`,
            [f.id]
        );

        const [notices] = await db.query(
            `SELECT * FROM notices WHERE posted_by = ? OR posted_by_role = 'admin' ORDER BY created_at DESC LIMIT 10`,
            [userId]
        );

        const [resourceCount] = await db.query('SELECT COUNT(*) as c FROM resources WHERE uploaded_by = ?', [userId]);

        res.json({
            success: true,
            faculty: f,
            subjects,
            lowAttendanceStudents: lowAttendance,
            timetable,
            notices,
            resourceCount: resourceCount[0].c
        });
    } catch (err) {
        console.error('getDashboard (faculty) error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.markAttendance = async (req, res) => {
    try {
        const userId = req.user.id;
        const { subject_id, date, attendance_data } = req.body;

        if (!subject_id || !date || !attendance_data?.length) {
            return res.status(400).json({ success: false, message: 'Subject, date, and attendance data required' });
        }

        const [faculty] = await db.query('SELECT * FROM faculty WHERE user_id = ?', [userId]);
        if (!faculty.length) return res.status(404).json({ success: false, message: 'Faculty not found' });
        const f = faculty[0];

        const [check] = await db.query('SELECT id FROM faculty_subjects WHERE faculty_id = ? AND subject_id = ?', [f.id, subject_id]);
        if (!check.length) return res.status(403).json({ success: false, message: 'You do not teach this subject' });

        for (const record of attendance_data) {
            await db.query(
                `INSERT INTO attendance (student_id, subject_id, date, status, marked_by) VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE status = ?, marked_by = ?`,
                [record.student_id, subject_id, date, record.status, f.id, record.status, f.id]
            );
            if (record.status === 'present') {
                await db.query('UPDATE students SET points = points + 1 WHERE id = ?', [record.student_id]);
            }
        }

        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Attendance marked', `Subject ID: ${subject_id}, Date: ${date}`]);

        res.json({ success: true, message: 'Attendance marked successfully' });
    } catch (err) {
        console.error('markAttendance error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getStudents = async (req, res) => {
    try {
        const userId = req.user.id;
        const { subject_id } = req.query;

        const [faculty] = await db.query('SELECT * FROM faculty WHERE user_id = ?', [userId]);
        if (!faculty.length) return res.status(404).json({ success: false, message: 'Faculty not found' });
        const f = faculty[0];

        let query = `SELECT DISTINCT st.*
                     FROM students st
                     JOIN subjects s ON st.course = s.course AND (st.branch = s.branch OR s.branch IS NULL)
                     JOIN faculty_subjects fs ON s.id = fs.subject_id
                     WHERE fs.faculty_id = ?`;
        const params = [f.id];

        if (subject_id) {
            query += ' AND s.id = ?';
            params.push(subject_id);
        }

        const [students] = await db.query(query, params);
        res.json({ success: true, students });
    } catch (err) {
        console.error('getStudents error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.postNotice = async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, content, course, branch } = req.body;

        if (!title || !content || !course) {
            return res.status(400).json({ success: false, message: 'Title, content, and course are required' });
        }

        const [result] = await db.query(
            'INSERT INTO notices (posted_by, posted_by_role, title, content, course, branch) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'faculty', title, content, course, branch || null]
        );

        // Notify students
        const [students] = await db.query(
            'SELECT user_id FROM students WHERE course = ? AND (branch = ? OR ? IS NULL OR branch IS NULL)',
            [course, branch, branch]
        );
        for (const s of students) {
            await db.query('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)',
                [s.user_id, `New notice: ${title}`, 'notice']);
        }

        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Notice posted', `Title: ${title}`]);

        res.json({ success: true, message: 'Notice posted successfully', noticeId: result.insertId });
    } catch (err) {
        console.error('postNotice error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.uploadResource = async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, description, course, branch } = req.body;

        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        if (!title || !course) return res.status(400).json({ success: false, message: 'Title and course required' });

        const filePath = `/uploads/resources/${req.file.filename}`;

        const [result] = await db.query(
            'INSERT INTO resources (uploaded_by, uploaded_by_role, title, description, file_path, file_name, file_type, course, branch) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [userId, 'faculty', title, description || null, filePath, req.file.originalname, req.file.mimetype, course, branch || null]
        );

        const [students] = await db.query(
            'SELECT user_id FROM students WHERE course = ? AND (branch = ? OR ? IS NULL OR branch IS NULL)',
            [course, branch, branch]
        );
        for (const s of students) {
            await db.query('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)',
                [s.user_id, `New resource uploaded: ${title}`, 'resource']);
        }

        await db.query('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)',
            [userId, 'Resource uploaded', `Title: ${title}`]);

        res.json({ success: true, message: 'Resource uploaded successfully', resourceId: result.insertId });
    } catch (err) {
        console.error('uploadResource error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.createAssignmentDeadline = async (req, res) => {
    try {
        const userId = req.user.id;
        const { subject_id, title, description, deadline } = req.body;

        if (!subject_id || !title || !deadline) {
            return res.status(400).json({ success: false, message: 'Subject, title, and deadline required' });
        }

        const [faculty] = await db.query('SELECT * FROM faculty WHERE user_id = ?', [userId]);
        if (!faculty.length) return res.status(404).json({ success: false, message: 'Faculty not found' });
        const f = faculty[0];

        const [check] = await db.query('SELECT id FROM faculty_subjects WHERE faculty_id = ? AND subject_id = ?', [f.id, subject_id]);
        if (!check.length) return res.status(403).json({ success: false, message: 'You do not teach this subject' });

        const [result] = await db.query(
            'INSERT INTO assignment_deadlines (subject_id, title, description, deadline, created_by) VALUES (?, ?, ?, ?, ?)',
            [subject_id, title, description || null, deadline, userId]
        );

        const [subjects] = await db.query('SELECT course, branch FROM subjects WHERE id = ?', [subject_id]);
        if (subjects.length) {
            const sub = subjects[0];
            const [students] = await db.query(
                'SELECT user_id FROM students WHERE course = ? AND (branch = ? OR ? IS NULL OR branch IS NULL)',
                [sub.course, sub.branch, sub.branch]
            );
            for (const s of students) {
                await db.query('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)',
                    [s.user_id, `New assignment deadline: ${title} - Due: ${new Date(deadline).toLocaleDateString()}`, 'assignment']);
            }
        }

        res.json({ success: true, message: 'Assignment deadline created', deadlineId: result.insertId });
    } catch (err) {
        console.error('createAssignmentDeadline error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const userId = req.user.id;
        const { name } = req.body;
        if (!name) return res.status(400).json({ success: false, message: 'Name required' });

        await db.query('UPDATE users SET name = ? WHERE id = ?', [name, userId]);
        await db.query('UPDATE faculty SET name = ? WHERE user_id = ?', [name, userId]);
        await db.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [userId, 'Profile updated']);

        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err) {
        console.error('updateProfile (faculty) error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};