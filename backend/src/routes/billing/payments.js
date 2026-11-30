const router = require('express').Router();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { Op, where, fn, col } = require('sequelize');
const { lockStudio, problem, paymentTotals } = require('../../utils/studioIntegrity');
const { isFullSettlement } = require('../../utils/fullPayment');
const {expired}=require('../../utils/finalBookingPolicy');
const {terminalPaymentError}=require('../../utils/studioReliability');
const {paymentRows,sweepUnpaidBookings,getRollout}=require('../../services/unpaidBookingLifecycle');
const { sequelize, StudioSettings, Payment, Appointment, Package, User, Notification } = require('../../models');
const { authenticate, requireAdmin } = require('../../middleware/auth');
const { notifyAdmins } = require('../../utils/notifyAdmins');
const { dateKeyInTimeZone, isValidDateKey } = require('../../utils/dateTime');
const { logActivity } = require('../../utils/activityLog');
const { PROOFS_DIR, MAX_PROOF_BYTES, imageExtension, safeLocalFile, safeCloudKey, getCloudProofStore } = require('../../utils/paymentProof');

const SUBMISSION_STATUSES = ['payment_submitted', 'under_verification'];
const FINAL_STATUSES = ['verified', 'rejected'];

// Proof files are private local files, not huge base64 strings stored in MySQL.
// Keep backend/uploads when replacing/updating the project; it contains real receipts.
const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROOF_BYTES, files: 1, fields: 20, fieldSize: 20 * 1024 },
}).single('proof');

function multipartProof(req, res, next) {
  if (!req.is('multipart/form-data')) return next(); // legacy JSON requests
  return uploadProof(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        error: err.code === 'LIMIT_FILE_SIZE'
          ? 'Payment proof must be 5 MB or smaller.'
          : 'Invalid payment proof upload.',
      });
    }
    return next(err);
  });
}


const include = [
  {
    model: Appointment,
    as: 'appointment',
    attributes: ['id', 'tracking_number', 'date', 'time', 'total_price', 'down_payment', 'amount_paid', 'remaining_balance', 'status'],
    include: [{ model: Package, as: 'package', attributes: ['id', 'name'] }],
  },
  { model: User, as: 'client', attributes: ['id', 'name', 'email'] },
];

async function notifyClient(userId, title, message, paymentId) {
  try {
    await Notification.create({
      user_id: userId,
      title,
      message,
      type: 'payment',
      read: false,
      related_id: paymentId,
      related_type: 'payment',
    });
  } catch (err) {
    console.error('Payment notification failed:', err.message);
  }
}

async function recalculateAppointmentPayment(appt, transaction) {
  const verifiedTotal = Number(await Payment.sum('amount', {
    where: { appointment_id: appt.id, status: 'verified' }, transaction,
  })) || 0;
  const pending = await Payment.count({ where: { appointment_id: appt.id, status: { [Op.in]: SUBMISSION_STATUSES } }, transaction });
  await appt.update(paymentTotals(appt.total_price,verifiedTotal,pending), { transaction });
}

router.get('/', authenticate, async (req, res, next) => {
  try {
    const where = ['admin', 'staff'].includes(req.user.role) ? {} : { client_id: req.user.id };
    if (req.query.appointment_id) where.appointment_id = req.query.appointment_id;
    const payments = await Payment.findAll({ where, include, attributes: { exclude: ['proof_data'] }, order: [['created_at', 'DESC']] });
    res.json({ payments });
  } catch (err) { next(err); }
});

// Client submits a new proof. Admins should verify/reject via PATCH, not impersonate a client submission.
router.post('/', authenticate, multipartProof, async (req, res, next) => {
  try {
    if (req.user.role !== 'client') return res.status(403).json({ error: 'Client account required to submit a payment' });
    const { appointment_id, amount, reference_number, payment_date, notes } = req.body;
    // Reject invalid proof and obvious ownership failures before touching storage.
    await sweepUnpaidBookings();
    const rollout=await getRollout();
    const preliminary = await Appointment.findByPk(appointment_id);
    if (!preliminary) throw problem('Appointment not found',404);
    if (preliminary.client_id !== req.user.id) throw problem('Forbidden',403);
    if (['cancelled','rejected','no_show','completed','now_serving','waiting','checked_in'].includes(preliminary.status)) throw problem('This booking is no longer eligible for payment. If you already paid, contact the studio.',409);
    if (!isFullSettlement(amount, preliminary.remaining_balance)) throw problem('Pay the full outstanding amount in one transaction.',400);
    let localFile = null, localReference = null, cloudReference = null;
    let callbackFinished = false;
    let committed;
    try {
    if (!req.file) throw problem('Upload a JPG, PNG or WebP payment screenshot (maximum 5 MB).',400);
    const extension = imageExtension(req.file.buffer);
    if (!extension || !['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
      throw problem('Payment proof must be a valid JPG, PNG or WebP image.',400);
    }

    const type = 'full';

    if (req.file && process.env.STORAGE_DRIVER === 'supabase') {
      cloudReference = await getCloudProofStore().save(req.file.buffer);
    } else if (req.file) {
      await fs.promises.mkdir(PROOFS_DIR, { recursive: true });
      const name = `${crypto.randomUUID()}${extension}`;
      localFile = path.join(PROOFS_DIR, name);
      await fs.promises.writeFile(localFile, req.file.buffer, { flag: 'wx', mode: 0o600 });
      localReference = `local:${name}`;
    }

      committed = await sequelize.transaction(async transaction => {
      await lockStudio(StudioSettings,transaction);
    const appt = await Appointment.findByPk(appointment_id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!appt) throw problem('Appointment not found',404);
    if (appt.client_id !== req.user.id) throw problem('Forbidden',403);
    if (expired(appt,await paymentRows(appt.id,transaction),Date.now(),rollout)) throw problem('Payment proof deadline expired. Refresh your booking. If you already paid, contact the studio.',409);
    if (['cancelled', 'rejected', 'no_show', 'completed', 'now_serving', 'waiting', 'checked_in'].includes(appt.status)) throw problem('Payments are disabled for this appointment',409);

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) throw problem('Payment amount must be greater than zero',400);
    if (!isFullSettlement(numericAmount, appt.remaining_balance)) throw problem('Pay the full outstanding amount in one transaction.',400);

    const cleanReference = String(reference_number || '').trim();
    if(cleanReference.length>100)throw problem('Reference number is too long.',400);
    if (!cleanReference) throw problem('Reference number is required',400);
    const duplicateReference = await Payment.findOne({ where: { [Op.and]: [where(fn('LOWER',fn('TRIM',col('reference_number'))),cleanReference.toLowerCase())], [Op.or]: [{ appointment_id: { [Op.ne]: appt.id } }, { status: { [Op.ne]: 'rejected' } }] }, transaction });
    if (duplicateReference) throw problem('This payment reference number was already submitted',409);

    const pending = await Payment.findOne({ where: { appointment_id: appt.id, status: { [Op.in]: SUBMISSION_STATUSES } }, transaction });
    if (pending) throw problem('This appointment already has a payment awaiting verification',409);

    const cleanDate = payment_date || dateKeyInTimeZone();
    if (!isValidDateKey(cleanDate) || cleanDate > dateKeyInTimeZone()) throw problem('Invalid payment date',400);

    const payment = await Payment.create({
      appointment_id: appt.id,
      client_id: appt.client_id,
      amount: numericAmount,
      type,
      reference_number: cleanReference,
      payment_date: cleanDate,
      proof_url: cloudReference || localReference,
      proof_filename: String(req.file.originalname || '').trim().slice(0, 255) || null,
      proof_data: null,
      status: 'payment_submitted',
      notes: String(notes || '').trim().slice(0, 2000) || null,
      }, { transaction });
    await recalculateAppointmentPayment(appt, transaction);
    callbackFinished = true;
    return {appt,payment,numericAmount};
      });
    } catch (err) {
      // Cleanup on callback failure only; a lost COMMIT response may still have committed.
      if(!callbackFinished){
        if(localFile)await fs.promises.unlink(localFile).catch(()=>{});
        if(cloudReference)await getCloudProofStore().remove(cloudReference).catch(()=>console.error('Cloud receipt cleanup failed'));
      }
      throw err;
    }
    const {appt,payment,numericAmount}=committed;
    await notifyClient(appt.client_id, 'Payment Submitted', `Your payment of ₱${numericAmount.toLocaleString('en-PH')} for ${appt.tracking_number} is awaiting verification.`, payment.id);
    await notifyAdmins('New Payment Submitted', `${req.user.name || 'A client'} submitted ₱${numericAmount.toLocaleString('en-PH')} for ${appt.tracking_number}.`, 'payment', payment.id, 'payment');
    await logActivity(req, 'PAYMENT_UPLOAD', `Submitted ₱${numericAmount.toLocaleString('en-PH')} for ${appt.tracking_number}`, 'payment', payment.id);

    const result = await Payment.findByPk(payment.id, { include, attributes: { exclude: ['proof_data'] } });
    res.status(201).json({ payment: result });
  } catch (err) { next(err); }
});

// Authenticated image preview. Never publish payment receipts via /uploads static paths.
router.get('/:id/proof', authenticate, async (req, res, next) => {
  try {
    const payment = await Payment.findByPk(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment proof not found' });
    if (!['admin', 'staff'].includes(req.user.role) && payment.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (safeCloudKey(payment.proof_url)) {
      const receipt = await getCloudProofStore().get(payment.proof_url);

      if (!receipt) {
        return res.status(404).json({
          error: 'Payment receipt not found'
        });
      }

      return res.type(receipt.mime).send(receipt.buffer);
    }

    const localPath = safeLocalFile(payment.proof_url);
    if (localPath) {
      return res.sendFile(localPath, (err) => {
        if (err && !res.headersSent) next(err.status === 404 ? Object.assign(new Error('Receipt image not found on disk'), { status: 404 }) : err);
      });
    }
    // Read older receipts that were saved as base64 before the XAMPP upload fix.
    if (payment.proof_data) {
      const match = /^data:image\/(jpeg|jpg|png|webp);base64,([a-z0-9+/=]+)$/i.exec(String(payment.proof_data));
      if (!match) return res.status(404).json({ error: 'Payment proof format not available' });
      res.type(match[1] === 'jpg' ? 'jpeg' : match[1]);
      return res.send(Buffer.from(match[2], 'base64'));
    }
    return res.status(404).json({ error: 'No payment proof was uploaded' });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const status = req.body.status;
    const notes = String(req.body.notes || '').trim().slice(0, 2000) || null;
    const {payment,appt,result,changed}=await sequelize.transaction(async transaction=>{
    await lockStudio(StudioSettings,transaction);
    const payment = await Payment.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!payment) throw problem('Payment not found',404);

    if (!['under_verification', 'verified', 'rejected'].includes(status)) throw problem('Invalid payment status',400);
    // An identical approval retry is read-only; never re-record money or emit duplicate notices.
    if (payment.status === status) {
      const result = await Payment.findByPk(payment.id, { include, attributes: { exclude: ['proof_data'] }, transaction });
      if (!result) throw problem('Payment not found',404);
      return {payment,result,changed:false};
    }
    if (payment.status === 'verified') throw problem('Verified payments are final and cannot be changed',409);
    if (payment.status === 'rejected') throw problem('Rejected payments are final; ask the client to submit a new proof',409);

    const appt = await Appointment.findByPk(payment.appointment_id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!appt) throw problem('The related appointment no longer exists',409);
    const terminalError=terminalPaymentError(appt,status);if(terminalError)throw problem(terminalError);

    if (status === 'verified') {
      const reference = String(payment.reference_number || '').trim();

      if (!reference) {
        throw problem('Payment reference number is required before verification.', 409);
      }

      const duplicateVerified = await Payment.findOne({
        where: {
          id: { [Op.ne]: payment.id },
          status: 'verified',
          [Op.and]: [
            where(
              fn('LOWER', fn('TRIM', col('reference_number'))),
              reference.toLowerCase()
            )
          ]
        },
        transaction
      });

      if (duplicateVerified) {
        throw problem(
          'This reference number belongs to another verified payment. Review both receipts before approval.',
          409
        );
      }
      const otherVerified = Number(await Payment.sum('amount', {
        where: { appointment_id: appt.id, status: 'verified', id: { [Op.ne]: payment.id } }, transaction,
      })) || 0;
      if (Math.round(otherVerified*100) + Math.round(Number(payment.amount)*100) > Math.round(Number(appt.total_price)*100)) {
        throw problem('Verifying this payment would exceed the appointment total',409);
      }
    }

    await payment.update({
      status,
      notes,
      verified_by: FINAL_STATUSES.includes(status) ? req.user.id : null,
      verified_at: FINAL_STATUSES.includes(status) ? new Date() : null,
    }, { transaction });
    await recalculateAppointmentPayment(appt,transaction);
    // Read the response before commit so a failed read rolls back the primary update.
    const result = await Payment.findByPk(payment.id, { include, attributes: { exclude: ['proof_data'] }, transaction });
    if (!result) throw problem('Payment response unavailable',503);
    return {payment,appt,result,changed:true};
    });
    if (!changed) return res.json({payment:result});

    const messages = {
      under_verification: ['Payment Under Review', `Your payment of ₱${Number(payment.amount).toLocaleString('en-PH')} is being reviewed.`],
      verified: ['Payment Verified', `Your payment of ₱${Number(payment.amount).toLocaleString('en-PH')} has been verified.`],
      rejected: ['Payment Rejected', `Your payment was rejected.${notes ? ` ${notes}` : ''}`],
    };
    await notifyClient(payment.client_id, ...messages[status], payment.id);
    await logActivity(
      req,
      status === 'verified' ? 'VERIFY_PAYMENT' : status === 'rejected' ? 'REJECT_PAYMENT' : 'PAYMENT_REVIEW',
      `${status.replace(/_/g, ' ')} ₱${Number(payment.amount).toLocaleString('en-PH')} for ${appt.tracking_number}`,
      'payment',
      payment.id,
    );

    res.json({ payment: result });
  } catch (err) { next(err); }
});

module.exports = router;
