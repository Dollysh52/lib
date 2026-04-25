const express = require('express');
const router = express.Router();
const { reserveBook, getMyReservations, cancelReservation, getAllReservations } = require('../controllers/reservationController');
const { authenticateToken, isAdmin } = require('../middleware/auth');

router.use(authenticateToken);

router.post('/reserve', reserveBook);
router.get('/my', getMyReservations);
router.delete('/:id', cancelReservation);
router.get('/all', isAdmin, getAllReservations);

module.exports = router;
