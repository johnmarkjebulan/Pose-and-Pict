const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { imageExtension, MAX_PROOF_BYTES } = require('./paymentProof');
const PROFILE_DIR = path.resolve(__dirname, '../../uploads/profile-pictures');
const MAX_PROFILE_BYTES = MAX_PROOF_BYTES;
const MIME = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function profilePath(id, dir = PROFILE_DIR) {
  if (typeof id !== 'string' || !UUID.test(id)) throw Object.assign(new Error('Invalid account ID'), { status: 400 });
  return path.join(dir, `${id.toLowerCase()}.image`);
}
// Validate actual container signatures and basic image structure, not just the supplied MIME.
// No active formats (SVG/HTML), filenames, or user-provided paths are accepted.
function profileMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_PROFILE_BYTES) return null;
  const ext = imageExtension(buffer);
  if (ext === '.png') {
    if (buffer.length < 45 || buffer.readUInt32BE(8) !== 13 || buffer.toString('ascii',12,16) !== 'IHDR' || !buffer.readUInt32BE(16) || !buffer.readUInt32BE(20) || buffer.toString('ascii',buffer.length-8,buffer.length-4) !== 'IEND') return null;
  } else if (ext === '.jpg') {
    if (buffer.length < 20 || buffer[buffer.length-2] !== 0xff || buffer[buffer.length-1] !== 0xd9) return null;
    // Locate a supported JPEG start-of-frame segment before compressed scan data.
    let pos = 2, found = false;
    while (pos + 4 < buffer.length && buffer[pos] === 0xff) {
      while (buffer[pos] === 0xff) pos++;
      const marker = buffer[pos++];
      if (marker === 0xda || marker === 0xd9 || pos + 2 > buffer.length) break;
      const length = buffer.readUInt16BE(pos);
      if (length < 2 || pos + length > buffer.length) break;
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
        found = length >= 8 && buffer.readUInt16BE(pos+3) > 0 && buffer.readUInt16BE(pos+5) > 0;
        break;
      }
      pos += length;
    }
    if (!found) return null;
  } else if (ext === '.webp') {
    if (buffer.length < 20 || buffer.readUInt32LE(4) + 8 !== buffer.length || !['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii',12,16)) || buffer.readUInt32LE(16) === 0 || buffer.readUInt32LE(16) > buffer.length - 20) return null;
  } else return null;
  return MIME[ext];
}

function createCloudProfileStore(bucket) {
  const {
    isMissingObject,
    storageError
  } = require('./cloudStorage');

  function objectKey(id) {
    profilePath(id);
    return 'profile-pictures/' +
      id.toLowerCase() + '.image';
  }

  return {
    async get(id) {
      const { data, error } = await bucket.download(
        objectKey(id)
      );

      if (error) {
        if (isMissingObject(error)) return null;
        throw storageError();
      }

      const buffer = Buffer.from(
        await data.arrayBuffer()
      );

      const mime = profileMime(buffer);

      if (!mime) {
        throw Object.assign(
          new Error('Stored profile picture is invalid.'),
          { status: 422 }
        );
      }

      return 'data:' + mime + ';base64,' +
        buffer.toString('base64');
    },

    async save(id, buffer, declaredMime) {
      if (
        Buffer.isBuffer(buffer) &&
        buffer.length > MAX_PROFILE_BYTES
      ) {
        throw Object.assign(
          new Error('Profile picture must be 5 MB or smaller.'),
          { status: 413 }
        );
      }

      const mime = profileMime(buffer);

      if (!mime || mime !== declaredMime) {
        throw Object.assign(
          new Error('Upload a valid JPG, PNG, or WebP picture.'),
          { status: 400 }
        );
      }

      const { error } = await bucket.upload(
        objectKey(id),
        buffer,
        {
          contentType: mime,
          upsert: true,
          cacheControl: '0'
        }
      );

      if (error) throw storageError();

      return 'data:' + mime + ';base64,' +
        buffer.toString('base64');
    },

    async remove(id) {
      const { error } = await bucket.remove([
        objectKey(id)
      ]);

      if (error && !isMissingObject(error)) {
        throw storageError();
      }
    }
  };
}

function createProfileStore(dir = PROFILE_DIR) {
  if (
    dir === PROFILE_DIR &&
    process.env.STORAGE_DRIVER === 'supabase'
  ) {
    const { getCloudBucket } = require('./cloudStorage');
    return createCloudProfileStore(getCloudBucket());
  }

  return {
    async get(id) {
      let buffer;
      try { buffer = await fs.readFile(profilePath(id, dir)); }
      catch (err) { if (err.code === 'ENOENT') return null; throw err; }
      const mime = profileMime(buffer);
      if (!mime) throw Object.assign(new Error('Stored profile picture is invalid. Replace or remove it.'), {status: 422});
      return `data:${mime};base64,${buffer.toString('base64')}`;
    },
    async save(id, buffer, declaredMime) {
      if (Buffer.isBuffer(buffer) && buffer.length > MAX_PROFILE_BYTES) throw Object.assign(new Error('Profile picture must be 5 MB or smaller.'), {status:413});
      const mime = profileMime(buffer);
      if (!mime || mime !== declaredMime) throw Object.assign(new Error('Upload a valid JPG, PNG, or WebP picture.'), {status:400});
      const target = profilePath(id, dir);
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      const temp = `${target}.${crypto.randomUUID()}.tmp`;
      try {
        await fs.writeFile(temp, buffer, { flag: 'wx', mode: 0o600 });
        await fs.rename(temp, target);
      } finally { await fs.unlink(temp).catch(err => { if (err.code !== 'ENOENT') throw err; }); }
      return `data:${mime};base64,${buffer.toString('base64')}`;
    },
    async remove(id) {
      await fs.unlink(profilePath(id, dir)).catch(err => { if (err.code !== 'ENOENT') throw err; });
    },
  };
}
module.exports = { PROFILE_DIR, MAX_PROFILE_BYTES, profilePath, profileMime, createProfileStore, createCloudProfileStore };
