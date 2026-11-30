const router = require('express').Router();
const { sequelize, Package, Appointment, Addon, StudioSettings } = require('../../models');
const { authenticate, requireAdmin } = require('../../middleware/auth');
const { logActivity } = require('../../utils/activityLog');
const {Op}=require('sequelize');
const {lockStudio,problem,LIVE_STATUSES}=require('../../utils/studioIntegrity');

const PACKAGE_FIELDS = ['name', 'description', 'price', 'duration', 'max_people', 'printed_photos', 'services', 'image_url', 'image_data'];
const ADDON_FIELDS = ['name', 'description', 'price', 'active'];

function pick(body, fields) {
  const result = {};
  for (const field of fields) if (body[field] !== undefined) result[field] = body[field];
  return result;
}

function validatePackageImage(data) {
  if (data.image_data === undefined) return;
  const imageData = String(data.image_data || '');
  if (imageData && !imageData.startsWith('data:image/')) {
    const err = new Error('Please choose a valid package image.');
    err.status = 400;
    throw err;
  }
  if (imageData.length > 7_000_000) {
    const err = new Error('Package image is too large. Please use an image under about 5 MB.');
    err.status = 413;
    throw err;
  }
  data.image_data = imageData || null;
}

function validatePackage(data, { partial = false } = {}) {
  if (!partial || data.name !== undefined) {
    if (!String(data.name || '').trim()) return 'Package name is required';
    data.name = String(data.name).trim().slice(0, 150);
  }
  for (const field of ['price', 'duration', 'max_people']) {
    if (!partial || data[field] !== undefined) {
      const value = Number(data[field]);
      if (!Number.isFinite(value) || value <= 0) return `${field.replace(/_/g, ' ')} must be greater than zero`;
      data[field] = field === 'price' ? value : Math.trunc(value);
    }
  }
  for (const field of ['printed_photos']) {
    if (data[field] !== undefined) data[field] = Math.max(0, Math.trunc(Number(data[field]) || 0));
  }
  if (data.description !== undefined) data.description = String(data.description || '').trim().slice(0, 3000);
  if (data.services !== undefined) {
    if (!Array.isArray(data.services)) return 'services must be an array';
    data.services = data.services.map((item) => String(item).trim()).filter(Boolean).slice(0, 30);
  }
  if (data.image_url !== undefined) data.image_url = String(data.image_url || '').trim().slice(0, 500) || null;
  if (data.active !== undefined) data.active = Boolean(data.active);
  return null;
}

function validateAddon(data, { partial = false } = {}) {
  if (!partial || data.name !== undefined) {
    if (!String(data.name || '').trim()) return 'Add-on name is required';
    data.name = String(data.name).trim().slice(0, 150);
  }
  if (!partial || data.price !== undefined) {
    const price = Number(data.price);
    if (!Number.isFinite(price) || price < 0) return 'Add-on price must be zero or greater';
    data.price = price;
  }
  if (data.description !== undefined) data.description = String(data.description || '').trim().slice(0, 3000);
  if (data.image_url !== undefined) data.image_url = String(data.image_url || '').trim().slice(0, 500) || null;
  if (data.active !== undefined) data.active = Boolean(data.active);
  return null;
}

// Public package catalog — active items only.
router.get('/', async (req, res, next) => {
  try {
    const packages = await Package.findAll({ where: { active: true }, order: [['price', 'ASC']] });
    res.json({ packages });
  } catch (err) { next(err); }
});

// Admin package catalog — includes inactive items.
router.get('/admin/all', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const packages = await Package.findAll({ order: [['price', 'ASC']] });
    res.json({ packages });
  } catch (err) { next(err); }
});

// Add-on routes MUST remain above /:id or Express will treat "addons" as a package id.
router.get('/addons/list', async (req, res, next) => {
  try {
    const addons = await Addon.findAll({ where: { active: true }, order: [['price', 'ASC']] });
    res.json({ addons });
  } catch (err) { next(err); }
});

router.get('/addons/all', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const addons = await Addon.findAll({ order: [['price', 'ASC']] });
    res.json({ addons });
  } catch (err) { next(err); }
});

router.post('/addons', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const data = pick(req.body, ADDON_FIELDS);
    const error = validateAddon(data);
    if (error) return res.status(400).json({ error });
    const addon = await Addon.create(data);
    await logActivity(req, 'ADDON_CREATE', `Created add-on ${addon.name}`, 'addon', addon.id);
    res.status(201).json({ addon });
  } catch (err) { next(err); }
});

router.patch('/addons/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const addon = await Addon.findByPk(req.params.id);
    if (!addon) return res.status(404).json({ error: 'Add-on not found' });
    const data = pick(req.body, ADDON_FIELDS);
    const error = validateAddon(data, { partial: true });
    if (error) return res.status(400).json({ error });
    if (!Object.keys(data).length) return res.status(400).json({ error: 'No valid fields supplied' });
    await addon.update(data);
    await logActivity(req, 'ADDON_UPDATE', `Updated add-on ${addon.name}`, 'addon', addon.id);
    res.json({ addon });
  } catch (err) { next(err); }
});

router.delete('/addons/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const addon = await Addon.findByPk(req.params.id);
    if (!addon) return res.status(404).json({ error: 'Add-on not found' });
    const appointments = await Appointment.findAll({ attributes: ['addon_ids'] });
    const used = appointments.some((appt) => {
      const ids = Array.isArray(appt.addon_ids) ? appt.addon_ids : [];
      return ids.includes(addon.id);
    });
    if (used) return res.status(409).json({ error: 'Add-on is used by an existing booking — deactivate it instead' });
    const addonName = addon.name;
    await addon.destroy();
    await logActivity(req, 'ADDON_DELETE', `Deleted add-on ${addonName}`, 'addon', req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const pkg = await Package.findOne({ where: { id: req.params.id, active: true } });
    if (!pkg) return res.status(404).json({ error: 'Package not found' });
    res.json({ package: pkg });
  } catch (err) { next(err); }
});

router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const data = pick(req.body, PACKAGE_FIELDS);
    const error = validatePackage(data);
    if (error) return res.status(400).json({ error });
    validatePackageImage(data);
    const pkg = await Package.create({ ...data, active: true });
    await logActivity(req, 'PACKAGE_CREATE', `Created package ${pkg.name}`, 'package', pkg.id);
    res.status(201).json({ package: pkg });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const pkg=await sequelize.transaction(async transaction=>{
    await lockStudio(StudioSettings,transaction);
    const pkg = await Package.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!pkg) throw problem('Package not found',404);
    const data = pick(req.body, PACKAGE_FIELDS);
    const error = validatePackage(data, { partial: true });
    if (error) throw problem(error,400);
    validatePackageImage(data);
    if (!Object.keys(data).length) throw problem('No valid fields supplied',400);
    if(data.duration!==undefined&&Number(data.duration)!==Number(pkg.duration)){
      const count=await Appointment.count({where:{package_id:pkg.id,status:{[Op.in]:LIVE_STATUSES}},transaction});
      if(count)throw problem('Existing reservations use this duration. Create a new package for the new duration instead.');
    }
    await pkg.update(data,{transaction});
    return pkg;
    });
    await logActivity(req, 'PACKAGE_UPDATE', `Updated package ${pkg.name}`, 'package', pkg.id);
    res.json({ package: pkg });
  } catch (err) { next(err); }
});

router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const result = await sequelize.transaction(async transaction => {
      const pkg = await Package.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!pkg) return { missing: true };
      const count = await Appointment.count({ where: { package_id: pkg.id }, transaction });
      if (count > 0) return { count };
      const name = pkg.name;
      await pkg.destroy({ transaction });
      return { name };
    });
    if (result.missing) return res.status(404).json({ error: 'Package not found' });
    if (result.count) return res.status(409).json({ error: 'Cannot delete this package because existing bookings reference it. Booking and payment history must be preserved.', bookings: result.count });
    const pkgName = result.name;
    await logActivity(req, 'PACKAGE_DELETE', `Deleted package ${pkgName}`, 'package', req.params.id);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
