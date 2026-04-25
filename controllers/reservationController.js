const db = require('../database/db');

// POST /api/reservations/reserve
const reserveBook = async (req, res) => {
    try {
        const { book_id } = req.body;
        const user_id = req.user.id;

        // Check book exists
        const [books] = await db.query('SELECT * FROM books WHERE id = ?', [book_id]);
        if (books.length === 0) return res.status(404).json({ success: false, message: 'Book not found' });

        // If book is available, just tell user to issue it
        if (books[0].available_copies > 0)
            return res.status(400).json({ success: false, message: 'Book is available. Please issue it directly.' });

        // Check for duplicate reservation
        const [existing] = await db.query(
            `SELECT id FROM reservations WHERE user_id=? AND book_id=? AND status IN ('pending','notified')`,
            [user_id, book_id]
        );
        if (existing.length > 0)
            return res.status(409).json({ success: false, message: 'You already have a reservation for this book' });

        // Check user doesn't have this book issued
        const [issued] = await db.query(
            `SELECT id FROM book_issues WHERE user_id=? AND book_id=? AND status='issued'`,
            [user_id, book_id]
        );
        if (issued.length > 0)
            return res.status(400).json({ success: false, message: 'You already have this book issued' });

        // Create reservation (expiry: 30 days)
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 30);

        const [result] = await db.query(
            `INSERT INTO reservations (user_id, book_id, expiry_date, status) VALUES (?, ?, ?, 'pending')`,
            [user_id, book_id, expiryDate]
        );

        // Notify user of reservation
        await db.query(
            `INSERT INTO notifications (user_id, title, message, type, related_book_id)
             VALUES (?, ?, ?, 'general', ?)`,
            [user_id, 'Reservation Confirmed',
             `You have been added to the waitlist for "${books[0].title}". We will notify you when it becomes available.`,
             book_id]
        );

        res.status(201).json({ success: true, message: 'Book reserved successfully', reservationId: result.insertId });
    } catch (err) {
        console.error('Reserve error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/reservations/my
const getMyReservations = async (req, res) => {
    try {
        const [reservations] = await db.query(
            `SELECT r.*, b.title, b.cover_image, a.name AS author_name, g.name AS genre_name, b.available_copies
             FROM reservations r
             JOIN books b ON r.book_id = b.id
             LEFT JOIN authors a ON b.author_id = a.id
             LEFT JOIN genres g ON b.genre_id = g.id
             WHERE r.user_id = ?
             ORDER BY r.reservation_date DESC`,
            [req.user.id]
        );
        res.json({ success: true, reservations });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// DELETE /api/reservations/:id
const cancelReservation = async (req, res) => {
    try {
        const [reservations] = await db.query('SELECT * FROM reservations WHERE id = ?', [req.params.id]);
        if (reservations.length === 0)
            return res.status(404).json({ success: false, message: 'Reservation not found' });
        if (req.user.role !== 'admin' && reservations[0].user_id !== req.user.id)
            return res.status(403).json({ success: false, message: 'Unauthorized' });

        await db.query(`UPDATE reservations SET status='cancelled' WHERE id=?`, [req.params.id]);
        res.json({ success: true, message: 'Reservation cancelled' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/reservations/all (admin)
const getAllReservations = async (req, res) => {
    try {
        const [reservations] = await db.query(
            `SELECT r.*, b.title AS book_title, u.name AS user_name, u.email AS user_email
             FROM reservations r
             JOIN books b ON r.book_id = b.id
             JOIN users u ON r.user_id = u.id
             ORDER BY r.reservation_date DESC`
        );
        res.json({ success: true, reservations });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { reserveBook, getMyReservations, cancelReservation, getAllReservations };
