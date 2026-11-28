const { Router } = require('express');
const multer = require('multer');
const { User, Feedback } = require('../../models');
const { authenticate } = require('../../middleware/auth');
const { createProfileStore, MAX_PROFILE_BYTES } = require('../../utils/profilePicture');

function createProfilePictureRouter({ store = createProfileStore(), auth = authenticate } = {}) {
  const router = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PROFILE_BYTES, files: 1, fields: 0, parts: 2 } }).single('picture');
  router.use(auth);
  router.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  // Identity always comes from the verified session; request data never selects an account.
  router.get('/', async (req,res,next) => {
    try { res.json({ image: await store.get(req.user.id) }); } catch (err) { next(err); }
  });
  // Read-only portraits for existing operational directories. Clients cannot browse other accounts.
  router.get('/view/:id', async (req,res,next) => {
    try {
      const id = req.params.id;
      if (id === req.user.id) return res.json({image: await store.get(id)});
      if (!['admin', 'staff'].includes(req.user.role)) return res.status(403).json({error:'Forbidden'});
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({error:'Invalid account ID'});
      const target = await User.findByPk(id, {attributes:['id','role']});
      if (!target || (req.user.role === 'staff' && !['client','staff'].includes(target.role))) return res.status(404).json({error:'Profile not available'});
      res.json({image: await store.get(target.id)});
    } catch (error) { next(error); }
  });
  // A client may see the actual responder's portrait only on their own feedback.
  // The target account is resolved from the saved reply, never from a supplied user ID.
  router.get('/feedback-reply/:id', async (req,res,next) => {
    try {
      const id = req.params.id;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return res.status(400).json({error:'Invalid feedback ID'});
      const role = req.user.role;
      if (!['admin','staff','client'].includes(role)) return res.status(403).json({error:'Forbidden'});
      const where = role === 'client' ? {id, client_id: req.user.id} : {id};
      const feedback = await Feedback.findOne({where, attributes:['id','replied_by','staff_reply']});
      if (!feedback) return res.status(404).json({error:'Feedback not available'});
      if (!feedback.staff_reply || !feedback.replied_by) return res.json({image:null});
      const target = await User.findByPk(feedback.replied_by, {attributes:['id','role']});
      if (!target || !['admin','staff'].includes(target.role)) return res.json({image:null});
      res.json({accountId:target.id, image:await store.get(target.id)});
    } catch (error) { next(error); }
  });
  router.post('/', (req,res,next) => upload(req,res,async err => {
    if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({error: err.code === 'LIMIT_FILE_SIZE' ? 'Profile picture must be 5 MB or smaller.' : 'Invalid picture upload.'});
    try {
      if (!req.file) return res.status(400).json({error:'Choose a profile picture.'});
      res.json({image: await store.save(req.user.id, req.file.buffer, req.file.mimetype)});
    } catch (error) { next(error); }
  }));
  router.delete('/', async (req,res,next) => {
    try { await store.remove(req.user.id); res.json({image:null}); } catch (err) { next(err); }
  });
  return router;
}
module.exports = { createProfilePictureRouter };
