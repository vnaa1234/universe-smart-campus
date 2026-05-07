const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.post('/student/signup/send-otp', authController.sendStudentOTP);
router.post('/student/signup/verify-otp', authController.verifyStudentOTP);
router.post('/faculty/signup/send-otp', authController.sendFacultyOTP);
router.post('/faculty/signup/verify-otp', authController.verifyFacultyOTP);
router.post('/login', authController.login);
router.post('/forgot-password/send-otp', authController.forgotPasswordSendOTP);
router.post('/forgot-password/reset', authController.forgotPasswordReset);
router.get('/me', authMiddleware, authController.getMe);

module.exports = router;