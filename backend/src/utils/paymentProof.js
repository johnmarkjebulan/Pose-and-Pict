const path = require('node:path');

const PROOFS_DIR = path.resolve(__dirname, '../../uploads/payment-proofs');
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function imageExtension(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

function safeLocalFile(value) {
  const match = /^local:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/i.exec(String(value || ''));
  return match ? path.join(PROOFS_DIR, match[1]) : null;
}


const RECEIPT_MIME = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

function safeCloudKey(value) {
  const match = /^cloud:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/i.exec(String(value || ''));

  return match
    ? 'payment-proofs/' + match[1]
    : null;
}

function createCloudProofStore(bucket) {
  const {
    isMissingObject,
    storageError
  } = require('./cloudStorage');

  function requireKey(reference) {
    const key = safeCloudKey(reference);

    if (!key) {
      throw Object.assign(
        new Error('Invalid receipt reference'),
        { status: 400 }
      );
    }

    return key;
  }

  return {
    async save(buffer) {
      const extension = imageExtension(buffer);

      if (!extension) {
        throw Object.assign(
          new Error('Invalid payment proof image'),
          { status: 400 }
        );
      }

      if (buffer.length > MAX_PROOF_BYTES) {
        throw Object.assign(
          new Error('Payment proof must be 5 MB or smaller'),
          { status: 413 }
        );
      }

      const name = require('node:crypto').randomUUID() + extension;
      const reference = 'cloud:' + name;

      const { error } = await bucket.upload(
        requireKey(reference),
        buffer,
        {
          contentType: RECEIPT_MIME[extension],
          upsert: false,
          cacheControl: '0'
        }
      );

      if (error) throw storageError();

      return reference;
    },

    async get(reference) {
      const key = requireKey(reference);

      const { data, error } = await bucket.download(key);

      if (error) {
        if (isMissingObject(error)) return null;
        throw storageError();
      }

      const buffer = Buffer.from(
        await data.arrayBuffer()
      );

      const extension = imageExtension(buffer);

      if (
        !extension ||
        !key.endsWith(extension) ||
        buffer.length > MAX_PROOF_BYTES
      ) {
        throw Object.assign(
          new Error('Stored receipt is invalid'),
          { status: 422 }
        );
      }

      return {
        buffer,
        mime: RECEIPT_MIME[extension]
      };
    },

    async remove(reference) {
      const { error } = await bucket.remove([
        requireKey(reference)
      ]);

      if (error && !isMissingObject(error)) {
        throw storageError();
      }
    }
  };
}

function getCloudProofStore() {
  const { getCloudBucket } = require('./cloudStorage');

  return createCloudProofStore(
    getCloudBucket()
  );
}

module.exports = { PROOFS_DIR, MAX_PROOF_BYTES, imageExtension, safeLocalFile, safeCloudKey, createCloudProofStore, getCloudProofStore };
