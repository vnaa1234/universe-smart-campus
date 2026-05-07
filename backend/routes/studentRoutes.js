const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const studentController = require('../controllers/studentController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/assignments/'),
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, unique + path.extname(file.originalname));
    }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.use(authMiddleware);
router.use(roleMiddleware('student'));

router.get('/dashboard', studentController.getDashboard);
router.get('/resources', studentController.getResources);
router.post('/assignments/upload', upload.single('file'), studentController.uploadAssignment);
router.get('/profile', studentController.getProfile);
router.put('/profile', studentController.updateProfile);
router.get('/leaderboard', studentController.getLeaderboard);

module.exports = router;