const db = require('../database/db');

// GET /api/admin/stats
const getAdminStats = async (req, res) => {
    try {
        const [[{ totalBooks }]] = await db.query('SELECT COUNT(*) AS totalBooks FROM books');
        const [[{ totalUsers }]] = await db.query(`SELECT COUNT(*) AS totalUsers FROM users WHERE role='user'`);
        const [[{ activeIssues }]] = await db.query(`SELECT COUNT(*) AS activeIssues FROM book_issues WHERE status='issued'`);
        const [[{ overdueIssues }]] = await db.query(`SELECT COUNT(*) AS overdueIssues FROM book_issues WHERE status='issued' AND due_date < CURDATE()`);
        const [[{ pendingReservations }]] = await db.query(`SELECT COUNT(*) AS pendingReservations FROM reservations WHERE status='pending'`);
        const [[{ totalFines }]] = await db.query(`SELECT COALESCE(SUM(fine_amount),0) AS totalFines FROM book_issues`);
        const [[{ unpaidFines }]] = await db.query(`SELECT COALESCE(SUM(fine_amount),0) AS unpaidFines FROM book_issues WHERE fine_paid=0 AND fine_amount>0`);
        const [[{ availableBooks }]] = await db.query('SELECT SUM(available_copies) AS availableBooks FROM books');

        const [recentIssues] = await db.query(
            `SELECT bi.*, b.title AS book_title, u.name AS user_name
             FROM book_issues bi
             JOIN books b ON bi.book_id = b.id
             JOIN users u ON bi.user_id = u.id
             ORDER BY bi.created_at DESC LIMIT 10`
        );

        

        res.json({
            success: true,
            stats: { totalBooks, totalUsers, activeIssues, overdueIssues, pendingReservations,
                     totalFines: parseFloat(totalFines), unpaidFines: parseFloat(unpaidFines), availableBooks },
            recentIssues
        });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/admin/users
const getAllUsers = async (req, res) => {
    try {
        const { search, page = 1, limit = 20 } = req.query;
        const offset = (page - 1) * limit;
        let query = `SELECT u.id, u.name, u.email, u.role, u.phone, u.is_active, u.created_at,
                     COUNT(DISTINCT bi.id) AS total_borrowed,
                     SUM(CASE WHEN bi.status='issued' THEN 1 ELSE 0 END) AS currently_borrowed,
                     COALESCE(SUM(CASE WHEN bi.fine_paid=0 THEN bi.fine_amount ELSE 0 END),0) AS pending_fines
                     FROM users u
                     LEFT JOIN book_issues bi ON u.id = bi.user_id
                     WHERE 1=1`;
        const params = [];
        if (search) { query += ` AND (u.name LIKE ? OR u.email LIKE ?)`; params.push(`%${search}%`, `%${search}%`); }
        query += ` GROUP BY u.id ORDER BY u.created_at DESC LIMIT ? OFFSET ?`;
        params.push(parseInt(limit), parseInt(offset));

        const [users] = await db.query(query, params);
        res.json({ success: true, users });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// PUT /api/admin/users/:id/toggle
const toggleUserStatus = async (req, res) => {
    try {
        const [users] = await db.query('SELECT is_active FROM users WHERE id = ?', [req.params.id]);
        if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        const newStatus = !users[0].is_active;
        await db.query('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, req.params.id]);
        res.json({ success: true, message: `User ${newStatus ? 'activated' : 'deactivated'}` });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// PUT /api/admin/issues/:id/pay-fine
const markFinePaid = async (req, res) => {
    try {
        await db.query('UPDATE book_issues SET fine_paid = 1 WHERE id = ?', [req.params.id]);
        res.json({ success: true, message: 'Fine marked as paid' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// POST /api/admin/notify-overdue
const notifyOverdueUsers = async (req, res) => {
    try {
        const [overdueIssues] = await db.query(
            `SELECT bi.id, bi.user_id, bi.book_id, bi.due_date, b.title,
                    DATEDIFF(CURDATE(), bi.due_date) AS days_overdue,
                    DATEDIFF(CURDATE(), bi.due_date) * 2 AS projected_fine
             FROM book_issues bi
             JOIN books b ON bi.book_id = b.id
             WHERE bi.status = 'issued' AND bi.due_date < CURDATE()`
        );

        for (const issue of overdueIssues) {
            await db.query(
                `INSERT INTO notifications (user_id, title, message, type, related_book_id, related_issue_id)
                 VALUES (?, ?, ?, 'overdue', ?, ?)
                 ON DUPLICATE KEY UPDATE created_at = created_at`,
                [issue.user_id, 'Overdue Book Alert!',
                 `"${issue.title}" is ${issue.days_overdue} day(s) overdue. Current fine: ₹${issue.projected_fine}. Please return immediately.`,
                 issue.book_id, issue.id]
            );
        }

        res.json({ success: true, message: `Notified ${overdueIssues.length} overdue issue(s)` });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { getAdminStats, getAllUsers, toggleUserStatus, markFinePaid, notifyOverdueUsers };
