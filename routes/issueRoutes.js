const express = require('express');
const router = express.Router();
const { issueBook, returnBook, getMyIssues, getAllIssues, getDashboardStats } = require('../controllers/issueController');
const { authenticateToken, isAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.post('/issue', issueBook);
router.post('/return', returnBook);
router.get('/my', getMyIssues);
router.get('/dashboard', getDashboardStats);
router.get('/all', isAdmin, getAllIssues);

module.exports = router;
