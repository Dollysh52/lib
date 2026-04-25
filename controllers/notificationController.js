const db = require('../database/db');

// GET /api/notifications
const getNotifications = async (req, res) => {
    try {
        const [notifications] = await db.query(
            `SELECT n.*, b.title AS book_title FROM notifications n
             LEFT JOIN books b ON n.related_book_id = b.id
             WHERE n.user_id = ?
             ORDER BY n.created_at DESC LIMIT 50`,
            [req.user.id]
        );
        const [[{ unread }]] = await db.query(
            `SELECT COUNT(*) AS unread FROM notifications WHERE user_id=? AND is_read=0`, [req.user.id]
        );
        res.json({ success: true, notifications, unread });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// PUT /api/notifications/read-all
const markAllRead = async (req, res) => {
    try {
        await db.query('UPDATE notifications SET is_read=1 WHERE user_id=?', [req.user.id]);
        res.json({ success: true, message: 'All notifications marked as read' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// PUT /api/notifications/:id/read
const markRead = async (req, res) => {
    try {
        await db.query('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { getNotifications, markAllRead, markRead };
