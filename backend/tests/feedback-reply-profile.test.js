const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const {sessionBinding}=require('../src/utils/sessionBinding');
const { User, Feedback } = require('../src/models');
const { createProfilePictureRouter } = require('../src/routes/identity/profile-picture');
const feedbackRouter = require('../src/routes/engagement/feedback');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const id = n => `${String(n).padStart(8,'0')}-1111-4111-a111-111111111111`;

test('feedback replies expose actual authors and scoped pictures, not the whole account directory', async t => {
  const users = ['admin','staff','client','client'].map((role,i)=>({id:id(i+1),name:`Test ${role} ${i}`,role,is_active:true,password_hash:`reply-test-hash-${i}`}));
  const rows = [
    {id:id(10),client_id:id(3),replied_by:id(1),staff_reply:'Admin reply'},
    {id:id(11),client_id:id(3),replied_by:id(2),staff_reply:'Staff reply'},
    {id:id(12),client_id:id(4),replied_by:id(1),staff_reply:'Other client reply'},
    {id:id(13),client_id:id(3),staff_reply:'Legacy reply',replied_by:null},
    {id:id(14),client_id:id(3),staff_reply:'Missing author',replied_by:id(9)},
    {id:id(15),client_id:id(3),staff_reply:null,replied_by:id(1)},
  ];
  const old = {findByPk:User.findByPk,findOne:Feedback.findOne,findAll:Feedback.findAll,secret:process.env.JWT_SECRET};
  process.env.JWT_SECRET='test-only-reply-profile-secret-long-enough';
  User.findByPk=async key=>users.find(u=>u.id===key)||null;
  const matches=(row,where)=>Object.entries(where).every(([key,value])=>row[key]===value);
  Feedback.findOne=async ({where})=>rows.find(row=>matches(row,where))||null;
  Feedback.findAll=async ({where,include})=>{
    const author=include.find(item=>item.as==='reply_author');
    assert.deepEqual(author.attributes,['id','name','role']);
    assert.equal(author.required,false);
    return rows.filter(row=>matches(row,where)).map(row=>({...row,reply_author:users.find(u=>u.id===row.replied_by)||null}));
  };
  assert.equal(Feedback.associations.reply_author.foreignKey,'replied_by');
  const store={get:async key=>`picture-for-${key}`};
  const app=express(); app.use('/picture',createProfilePictureRouter({store})); app.use('/feedback',feedbackRouter);
  app.use((error,req,res,next)=>res.status(error.status||500).json({error:error.message}));
  const server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));User.findByPk=old.findByPk;Feedback.findOne=old.findOne;Feedback.findAll=old.findAll;if(old.secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=old.secret;});
  const url=`http://127.0.0.1:${server.address().port}`;
  const get=(route,viewer)=>fetch(url+route,{headers:viewer?{Authorization:`Bearer ${jwt.sign({id:id(viewer),session_binding:sessionBinding(users.find(u=>u.id===id(viewer)).password_hash)},process.env.JWT_SECRET)}`}:{}});
  const picture=(row,viewer)=>get(`/picture/feedback-reply/${id(row)}`,viewer);
  assert.equal((await picture(10)).status,401);
  assert.deepEqual(await (await picture(10,3)).json(),{accountId:id(1),image:`picture-for-${id(1)}`});
  assert.deepEqual(await (await picture(11,3)).json(),{accountId:id(2),image:`picture-for-${id(2)}`});
  assert.equal((await picture(12,3)).status,404);
  assert.equal((await picture(10,4)).status,404);
  assert.equal((await get(`/picture/view/${id(1)}`,3)).status,403);
  assert.equal((await get(`/picture/view/${id(1)}`,2)).status,404);
  assert.equal((await picture(10,2)).status,200);
  assert.equal((await picture(11,1)).status,200);
  for(const row of [13,14,15])assert.deepEqual(await (await picture(row,3)).json(),{image:null});
  assert.equal((await get('/picture/feedback-reply/invalid',3)).status,400);
  const list=await (await get('/feedback',3)).json();
  assert.equal(list.feedback.length,5);
  assert.equal(list.feedback.find(row=>row.id===id(10)).reply_author.role,'admin');
  assert.equal(list.feedback.find(row=>row.id===id(11)).reply_author.role,'staff');
  assert.equal(list.feedback.find(row=>row.id===id(13)).reply_author,null);
});

test('shared feedback card renders reply author, scoped avatar and Philippine reply timestamp',async()=>{
  const root=path.resolve(__dirname,'../../frontend/src');
  const card=fs.readFileSync(path.join(root,'components/common/FeedbackCard.jsx'),'utf8');
  assert.match(card,/author\.id === f\.replied_by/);
  assert.match(card,/replyFeedbackId=\{f\.id\}/);
  assert.match(card,/identifiedAuthor \? author\.name/);
  assert.match(card,/feedbackReplyTime\(f\)/);
  const {feedbackReplyTime,notificationTime}=await import(pathToFileURL(path.join(root,'utils/date.js')).href);
  const iso='2026-11-28T18:45:00.000Z';
  assert.equal(feedbackReplyTime({replied_at:iso}),notificationTime(iso));
  assert.equal(feedbackReplyTime({repliedAt:iso}),notificationTime(iso));
  assert.equal(feedbackReplyTime({replied_at:'invalid',repliedAt:iso}),notificationTime(iso));
  assert.equal(feedbackReplyTime({}), 'Date unavailable');
});
