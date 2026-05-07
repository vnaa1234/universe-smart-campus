const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const adminController = require('../controllers/adminController');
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
router.use(roleMiddleware('admin'));

router.get('/dashboard/stats', adminController.getDashboardStats);
router.get('/users', adminController.getAllUsers);
router.get('/students/:id', adminController.getStudentDetails);
router.get('/faculty/:id', adminController.getFacultyDetails);
router.get('/all-faculty', adminController.getAllFaculty);
router.delete('/users/:id', adminController.deleteUser);
router.get('/notices', adminController.getAllNotices);
router.post('/notices', adminController.postNotice);
router.delete('/notices/:id', adminController.deleteNotice);
router.get('/resources', adminController.getAllResources);
router.post('/resources/upload', upload.single('file'), adminController.uploadResource);
router.delete('/resources/:id', adminController.deleteResource);
router.get('/subjects', adminController.getAllSubjects);
router.post('/subjects', adminController.createSubject);
router.post('/subjects/assign-faculty', adminController.assignFacultyToSubject);
router.get('/timetable', adminController.getTimetable);
router.put('/timetable', adminController.updateTimetable);

module.exports = router;