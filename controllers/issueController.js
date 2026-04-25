const db = require('../database/db');
require('dotenv').config();

const FINE_PER_DAY = parseFloat(process.env.FINE_PER_DAY) || 2;
const MAX_ISSUE_DAYS = parseInt(process.env.MAX_ISSUE_DAYS) || 14;

// POST /api/issues/issue
const issueBook = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { book_id } = req.body;
        const user_id = req.user.id;

        // Check if user already has this book
        const [existing] = await conn.query(
            `SELECT id FROM book_issues WHERE user_id=? AND book_id=? AND status='issued'`,
            [user_id, book_id]
        );
        if (existing.length > 0) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'You already have this book issued' });
        }

        // Check availability
        const [books] = await conn.query('SELECT * FROM books WHERE id = ? FOR UPDATE', [book_id]);
        if (books.length === 0) { await conn.rollback(); return res.status(404).json({ success: false, message: 'Book not found' }); }
        if (books[0].available_copies < 1) { await conn.rollback(); return res.status(400).json({ success: false, message: 'No copies available' }); }

        const issueDate = new Date();
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + MAX_ISSUE_DAYS);

        const formatDate = (d) => d.toISOString().split('T')[0];

        // Create issue record
        const [result] = await conn.query(
            `INSERT INTO book_issues (user_id, book_id, issue_date, due_date, status, issued_by) VALUES (?, ?, ?, ?, 'issued', ?)`,
            [user_id, book_id, formatDate(issueDate), formatDate(dueDate), req.user.id]
        );

        // Decrease available copies
        await conn.query('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?', [book_id]);

        // Create notification
        await conn.query(
            `INSERT INTO notifications (user_id, title, message, type, related_book_id, related_issue_id)
             VALUES (?, ?, ?, 'due_reminder', ?, ?)`,
            [user_id, 'Book Issued Successfully',
             `"${books[0].title}" is due on ${formatDate(dueDate)}. Please return it on time to avoid fines.`,
             book_id, result.insertId]
        );

        await conn.commit();
        res.status(201).json({
            success: true,
            message: 'Book issued successfully',
            issue: { id: result.insertId, issue_date: formatDate(issueDate), due_date: formatDate(dueDate) }
        });
    } catch (err) {
        await conn.rollback();
        console.error('Issue book error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        conn.release();
    }
};

// POST /api/issues/return
const returnBook = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { issue_id } = req.body;

        const [issues] = await conn.query(
            `SELECT bi.*, b.title, b.id AS book_id FROM book_issues bi
             JOIN books b ON bi.book_id = b.id
             WHERE bi.id = ? AND bi.status = 'issued'`,
            [issue_id]
        );
        if (issues.length === 0) { await conn.rollback(); return res.status(404).json({ success: false, message: 'Issue record not found or already returned' }); }

        const issue = issues[0];
        // Non-admins can only return their own books
        if (req.user.role !== 'admin' && issue.user_id !== req.user.id) {
            await conn.rollback(); return res.status(403).json({ success: false, message: 'Unauthorized' });
        }

        const returnDate = new Date();
        const dueDate = new Date(issue.due_date);
        const formatDate = (d) => d.toISOString().split('T')[0];

        let fine = 0;
        let daysLate = 0;
        if (returnDate > dueDate) {
            daysLate = Math.ceil((returnDate - dueDate) / (1000 * 60 * 60 * 24));
            fine = daysLate * FINE_PER_DAY;
        }

        // Update issue record
        await conn.query(
            `UPDATE book_issues SET return_date=?, fine_amount=?, status='returned', returned_to=? WHERE id=?`,
            [formatDate(returnDate), fine, req.user.id, issue_id]
        );

        // Increase available copies
        await conn.query('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?', [issue.book_id]);

        // Handle reservations — notify next user in queue
        const [reservations] = await conn.query(
            `SELECT r.*, u.name AS user_name FROM reservations r
             JOIN users u ON r.user_id = u.id
             WHERE r.book_id = ? AND r.status = 'pending'
             ORDER BY r.reservation_date ASC LIMIT 1`,
            [issue.book_id]
        );
        if (reservations.length > 0) {
            const res_record = reservations[0];
            await conn.query(
                `UPDATE reservations SET status='notified', notification_sent=1 WHERE id=?`,
                [res_record.id]
            );
            // Notify user
            await conn.query(
                `INSERT INTO notifications (user_id, title, message, type, related_book_id)
                 VALUES (?, ?, ?, 'reservation_ready', ?)`,
                [res_record.user_id, 'Reserved Book Now Available!',
                 `Great news! "${issue.title}" is now available. Please visit the library within 2 days to collect it.`,
                 issue.book_id]
            );
        }

        // Fine notification
        if (fine > 0) {
            await conn.query(
                `INSERT INTO notifications (user_id, title, message, type, related_book_id, related_issue_id)
                 VALUES (?, ?, ?, 'fine_alert', ?, ?)`,
                [issue.user_id, 'Late Return Fine Applied',
                 `"${issue.title}" was returned ${daysLate} day(s) late. A fine of ₹${fine.toFixed(2)} has been charged.`,
                 issue.book_id, issue_id]
            );
        }

        await conn.commit();
        res.json({
            success: true,
            message: fine > 0 ? `Book returned. Late fine: ₹${fine.toFixed(2)}` : 'Book returned successfully',
            fine, daysLate
        });
    } catch (err) {
        await conn.rollback();
        console.error('Return book error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        conn.release();
    }
};

// GET /api/issues/my
const getMyIssues = async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT bi.*, b.title, b.cover_image, a.name AS author_name, g.name AS genre_name
            FROM book_issues bi
            JOIN books b ON bi.book_id = b.id
            LEFT JOIN authors a ON b.author_id = a.id
            LEFT JOIN genres g ON b.genre_id = g.id
            WHERE bi.user_id = ?
        `;
        const params = [req.user.id];
        if (status) { query += ` AND bi.status = ?`; params.push(status); }
        query += ` ORDER BY bi.created_at DESC`;

        const [issues] = await db.query(query, params);

        // Calculate overdue status and days
        const today = new Date();
        issues.forEach(issue => {
            if (issue.status === 'issued') {
                const due = new Date(issue.due_date);
                if (today > due) {
                    issue.is_overdue = true;
                    issue.days_overdue = Math.ceil((today - due) / (1000 * 60 * 60 * 24));
                    issue.projected_fine = issue.days_overdue * FINE_PER_DAY;
                } else {
                    issue.is_overdue = false;
                    issue.days_remaining = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
                }
            }
        });

        res.json({ success: true, issues });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/issues/all (admin)
const getAllIssues = async (req, res) => {
    try {
        const { status, user_id, page = 1, limit = 20 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
            SELECT bi.*, b.title AS book_title, u.name AS user_name, u.email AS user_email,
                   a.name AS author_name
            FROM book_issues bi
            JOIN books b ON bi.book_id = b.id
            JOIN users u ON bi.user_id = u.id
            LEFT JOIN authors a ON b.author_id = a.id
            WHERE 1=1
        `;
        const params = [];
        if (status) { query += ` AND bi.status = ?`; params.push(status); }
        if (user_id) { query += ` AND bi.user_id = ?`; params.push(user_id); }
        query += ` ORDER BY bi.created_at DESC LIMIT ? OFFSET ?`;
        params.push(parseInt(limit), parseInt(offset));

        const [issues] = await db.query(query, params);
        res.json({ success: true, issues });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/issues/dashboard
const getDashboardStats = async (req, res) => {
    try {
        const user_id = req.user.id;

        const [[{ activeIssues }]] = await db.query(
            `SELECT COUNT(*) AS activeIssues FROM book_issues WHERE user_id=? AND status='issued'`, [user_id]
        );
        const [[{ totalBorrowed }]] = await db.query(
            `SELECT COUNT(*) AS totalBorrowed FROM book_issues WHERE user_id=?`, [user_id]
        );
        const [[{ pendingFines }]] = await db.query(
            `SELECT COALESCE(SUM(fine_amount),0) AS pendingFines FROM book_issues WHERE user_id=? AND fine_paid=0 AND fine_amount>0`, [user_id]
        );
        const [[{ reservations }]] = await db.query(
            `SELECT COUNT(*) AS reservations FROM reservations WHERE user_id=? AND status IN ('pending','notified')`, [user_id]
        );
        const [[{ overdueCount }]] = await db.query(
            `SELECT COUNT(*) AS overdueCount FROM book_issues WHERE user_id=? AND status='issued' AND due_date < CURDATE()`, [user_id]
        );

        const [recentActivity] = await db.query(
            `SELECT bi.*, b.title, b.cover_image, a.name AS author_name
             FROM book_issues bi
             JOIN books b ON bi.book_id = b.id
             LEFT JOIN authors a ON b.author_id = a.id
             WHERE bi.user_id = ?
             ORDER BY bi.created_at DESC LIMIT 5`,
            [user_id]
        );

        res.json({
            success: true,
            stats: { activeIssues, totalBorrowed, pendingFines: parseFloat(pendingFines), reservations, overdueCount },
            recentActivity
        });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { issueBook, returnBook, getMyIssues, getAllIssues, getDashboardStats };
