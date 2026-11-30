const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { imageExtension } = require('./paymentProof');
const QR_DIR = path.resolve(__dirname, '../../uploads/studio');
const STEM = 'official-payment-qr';
const ALLOWED = ['.jpg', '.png', '.webp'];


const QR_OBJECT_KEY = 'payment-qr/official-payment-qr.image';

const QR_MIME = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

function createCloudQrStore(bucket) {
  const {
    isMissingObject,
    storageError
  } = require('./cloudStorage');

  return {
    async get() {
      const { data, error } = await bucket.download(
        QR_OBJECT_KEY
      );

      if (error) {
        if (isMissingObject(error)) return null;
        throw storageError();
      }

      const buffer = Buffer.from(
        await data.arrayBuffer()
      );

      const mime = QR_MIME[imageExtension(buffer)];

      if (!mime || buffer.length > 5 * 1024 * 1024) {
        throw Object.assign(
          new Error('Stored payment QR is invalid.'),
          { status: 422 }
        );
      }

      return { buffer, mime };
    },

    async save(buffer) {
      const mime = QR_MIME[imageExtension(buffer)];

      if (!mime) {
        throw Object.assign(
          new Error('Invalid QR image.'),
          { status: 400 }
        );
      }

      if (buffer.length > 5 * 1024 * 1024) {
        throw Object.assign(
          new Error('Payment QR image must be 5 MB or smaller.'),
          { status: 413 }
        );
      }

      const { error } = await bucket.upload(
        QR_OBJECT_KEY,
        buffer,
        {
          contentType: mime,
          upsert: true,
          cacheControl: '0'
        }
      );

      if (error) throw storageError();

      return QR_OBJECT_KEY;
    }
  };
}

async function getCloudOfficialQr() {
  const { getCloudBucket } = require('./cloudStorage');

  return createCloudQrStore(
    getCloudBucket()
  ).get();
}

function getCurrentQrPath(directory = QR_DIR) {
  for (const ext of ALLOWED) {
    const filename = path.join(directory, STEM + ext);
    if (fs.existsSync(filename)) return filename;
  }
  return null;
}
async function saveOfficialQr(buffer, directory = QR_DIR) {
  if (
    directory === QR_DIR &&
    process.env.STORAGE_DRIVER === 'supabase'
  ) {
    const { getCloudBucket } = require('./cloudStorage');

    return createCloudQrStore(
      getCloudBucket()
    ).save(buffer);
  }

  const ext = imageExtension(buffer);
  if (!ext) { const error = new Error('Invalid QR image. Use a real JPG, PNG or WebP file.'); error.status = 400; throw error; }
  await fs.promises.mkdir(directory, { recursive: true });
  const staging = path.join(directory, `.${STEM}-${crypto.randomUUID()}${ext}`);
  const final = path.join(directory, STEM + ext);
  try {
    await fs.promises.writeFile(staging, buffer, { flag: 'wx', mode: 0o600 });
    await fs.promises.rename(staging, final);
    for (const other of ALLOWED) {
      if (other !== ext) await fs.promises.unlink(path.join(directory, STEM + other)).catch((err) => { if (err.code !== 'ENOENT') throw err; });
    }
  } finally {
    await fs.promises.unlink(staging).catch(() => {});
  }
  return final;
}
module.exports = { QR_DIR, getCurrentQrPath, saveOfficialQr, createCloudQrStore, getCloudOfficialQr };
