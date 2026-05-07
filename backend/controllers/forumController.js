const db = require('../config/db');

exports.getQuestions = async (req, res) => {
    try {
        const userId = req.user.id;
        const { search } = req.query;

        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        let query = `SELECT fq.*, s.name as student_name, s.student_id,
                     (SELECT COUNT(*) FROM forum_answers WHERE question_id = fq.id) as answer_count
                     FROM forum_questions fq JOIN students s ON fq.student_id = s.id
                     WHERE fq.course = ? AND (fq.branch IS NULL OR fq.branch = ?)`;
        const params = [student.course, student.branch];

        if (search) { query += ' AND fq.question LIKE ?'; params.push(`%${search}%`); }
        query += ' ORDER BY fq.created_at DESC';

        const [questions] = await db.query(query, params);
        res.json({ success: true, questions });
    } catch (err) {
        console.error('getQuestions error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.postQuestion = async (req, res) => {
    try {
        const userId = req.user.id;
        const { question } = req.body;
        if (!question) return res.status(400).json({ success: false, message: 'Question text required' });

        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const [result] = await db.query(
            'INSERT INTO forum_questions (student_id, course, branch, question) VALUES (?, ?, ?, ?)',
            [student.id, student.course, student.branch, question]
        );

        await db.query('UPDATE students SET points = points + 2 WHERE id = ?', [student.id]);
        await db.query('INSERT INTO activity_log (user_id, action) VALUES (?, ?)', [userId, 'Forum question posted']);

        res.json({ success: true, message: 'Question posted! +2 points', questionId: result.insertId, pointsAwarded: 2 });
    } catch (err) {
        console.error('postQuestion error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getQuestionDetails = async (req, res) => {
    try {
        const { questionId } = req.params;
        const [questions] = await db.query(
            `SELECT fq.*, s.name as student_name, s.student_id FROM forum_questions fq JOIN students s ON fq.student_id = s.id WHERE fq.id = ?`,
            [questionId]
        );
        if (!questions.length) return res.status(404).json({ success: false, message: 'Question not found' });
        res.json({ success: true, question: questions[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getAnswers = async (req, res) => {
    try {
        const { questionId } = req.params;
        const [answers] = await db.query(
            `SELECT fa.*, s.name as student_name, s.student_id FROM forum_answers fa JOIN students s ON fa.student_id = s.id
             WHERE fa.question_id = ? ORDER BY fa.upvotes DESC, fa.created_at DESC`,
            [questionId]
        );
        res.json({ success: true, answers });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.postAnswer = async (req, res) => {
    try {
        const userId = req.user.id;
        const { questionId } = req.params;
        const { answer } = req.body;
        if (!answer) return res.status(400).json({ success: false, message: 'Answer text required' });

        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const [result] = await db.query(
            'INSERT INTO forum_answers (question_id, student_id, answer) VALUES (?, ?, ?)',
            [questionId, student.id, answer]
        );

        await db.query('UPDATE students SET points = points + 3 WHERE id = ?', [student.id]);

        const [questions] = await db.query('SELECT student_id FROM forum_questions WHERE id = ?', [questionId]);
        if (questions.length) {
            const [author] = await db.query('SELECT user_id FROM students WHERE id = ?', [questions[0].student_id]);
            if (author.length && author[0].user_id !== userId) {
                await db.query('INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)',
                    [author[0].user_id, 'Someone answered your forum question', 'forum']);
            }
        }

        res.json({ success: true, message: 'Answer posted! +3 points', answerId: result.insertId, pointsAwarded: 3 });
    } catch (err) {
        console.error('postAnswer error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.upvoteAnswer = async (req, res) => {
    try {
        const userId = req.user.id;
        const { answerId } = req.params;

        const [students] = await db.query('SELECT * FROM students WHERE user_id = ?', [userId]);
        if (!students.length) return res.status(404).json({ success: false, message: 'Student not found' });
        const student = students[0];

        const [existing] = await db.query(
            'SELECT id FROM forum_upvotes WHERE answer_id = ? AND student_id = ?',
            [answerId, student.id]
        );

        if (existing.length) {
            await db.query('DELETE FROM forum_upvotes WHERE answer_id = ? AND student_id = ?', [answerId, student.id]);
            await db.query('UPDATE forum_answers SET upvotes = upvotes - 1 WHERE id = ?', [answerId]);
            return res.json({ success: true, message: 'Upvote removed' });
        }

        await db.query('INSERT INTO forum_upvotes (answer_id, student_id) VALUES (?, ?)', [answerId, student.id]);
        await db.query('UPDATE forum_answers SET upvotes = upvotes + 1 WHERE id = ?', [answerId]);

        const [answers] = await db.query('SELECT student_id FROM forum_answers WHERE id = ?', [answerId]);
        if (answers.length) {
            await db.query('UPDATE students SET points = points + 1 WHERE id = ?', [answers[0].student_id]);
        }

        res.json({ success: true, message: 'Answer upvoted' });
    } catch (err) {
        console.error('upvoteAnswer error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};