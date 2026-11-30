const crypto=require('node:crypto');
// Bind JWTs to the current password without placing password hashes in tokens.
function sessionBinding(hash,secret=process.env.JWT_SECRET){
 if(typeof hash!=='string'||!hash||!secret)throw new Error('Session binding unavailable');
 return crypto.createHmac('sha256',secret).update('pose-session-v1\0'+hash).digest('hex');
}
function validSessionBinding(value,hash,secret){
 if(typeof value!=='string'||! /^[a-f0-9]{64}$/.test(value))return false;
 return crypto.timingSafeEqual(Buffer.from(value,'hex'),Buffer.from(sessionBinding(hash,secret),'hex'));
}
module.exports={sessionBinding,validSessionBinding};
