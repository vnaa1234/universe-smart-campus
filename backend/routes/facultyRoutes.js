const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const facultyController = require('../controllers/facultyController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/resources/'),
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

router.use(authMiddleware);
router.use(roleMiddleware('faculty'));

router.get('/dashboard', facultyController.getDashboard);
router.post('/attendance/mark', facultyController.markAttendance);
router.get('/students', facultyController.getStudents);
router.post('/notices', facultyController.postNotice);
router.post('/resources/upload', upload.single('file'), facultyController.uploadResource);
router.post('/assignments/create-deadline', facultyController.createAssignmentDeadline);
router.put('/profile', facultyController.updateProfile);

module.exports = router;