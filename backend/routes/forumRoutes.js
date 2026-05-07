const express = require('express');
const router = express.Router();
const forumController = require('../controllers/forumController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');

router.use(authMiddleware);
router.use(roleMiddleware('student'));

router.get('/questions', forumController.getQuestions);
router.post('/questions', forumController.postQuestion);
router.get('/questions/:questionId', forumController.getQuestionDetails);
router.get('/questions/:questionId/answers', forumController.getAnswers);
router.post('/questions/:questionId/answers', forumController.postAnswer);
router.post('/answers/:answerId/upvote', forumController.upvoteAnswer);

module.exports = router;