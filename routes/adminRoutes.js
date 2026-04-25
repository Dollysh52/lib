const express = require('express');
const router = express.Router();
const { getAdminStats, getAllUsers, toggleUserStatus, markFinePaid, notifyOverdueUsers } = require('../controllers/adminController');
const { authenticateToken, isAdmin } = require('../middleware/auth');

router.use(authenticateToken, isAdmin);

router.get('/stats', getAdminStats);
router.get('/users', getAllUsers);
router.put('/users/:id/toggle', toggleUserStatus);
router.put('/issues/:id/pay-fine', markFinePaid);
router.post('/notify-overdue', notifyOverdueUsers);

module.exports = router;
