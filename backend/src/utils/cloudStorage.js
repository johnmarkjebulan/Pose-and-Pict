const { createClient } = require('@supabase/supabase-js');

let client;

function getCloudBucket() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET;

  if (!url || !key || !bucket) {
    throw new Error('Missing cloud storage configuration');
  }

  if (!client) {
    client = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }

  return client.storage.from(bucket);
}

function isMissingObject(error) {
  return (
    error?.code === 'NoSuchKey' ||
    error?.error === 'NoSuchKey' ||
    /^object not found\.?$/i.test(error?.message || '')
  );
}

function storageError() {
  return Object.assign(
    new Error('Cloud storage operation failed'),
    { status: 502 }
  );
}

module.exports = {
  getCloudBucket,
  isMissingObject,
  storageError
};
