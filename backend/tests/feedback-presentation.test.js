const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../../frontend/src');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('feedback date supports both Sequelize timestamp names and Philippine time', async () => {
  const { feedbackTime } = await import(pathToFileURL(path.join(root, 'utils/date.js')).href);
  const iso = '2026-11-28T18:45:00.000Z';
  const expected = new Intl.DateTimeFormat('en-PH', { timeZone:'Asia/Manila', year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true }).format(new Date(iso)) + ' PHT';
  assert.equal(feedbackTime({createdAt:iso}), expected);
  assert.equal(feedbackTime({created_at:iso}), expected);
  assert.equal(feedbackTime({created_at:'invalid',createdAt:iso}), expected);
  assert.match(expected, /29/);
  for (const row of [{}, {created_at:null}, {createdAt:'invalid'}, {created_at:''}]) assert.equal(feedbackTime(row), 'Date unavailable');
});

test('feedback cards share authorized portraits, date handling and studio reply styling across roles', () => {
  const card = read('components/common/FeedbackCard.jsx');
  assert.match(card, /<PersonAvatar id=\{id\}/);
  assert.match(card, /feedbackTime\(f\)/);
  assert.match(card, /f\.staff_reply/);
  assert.match(card, /pp-feedback-reply/);
  assert.doesNotMatch(card, /bg-emerald/);
  assert.match(read('pages/admin/Feedback.jsx'), /<FeedbackCard/);
  assert.match(read('pages/admin/Feedback.jsx'), /feedbackApi\.reply/);
  assert.match(read('pages/staff/Feedback.jsx'), /admin\/Feedback/);
  assert.match(read('pages/client/Feedback.jsx'), /<FeedbackCard.*currentUser=\{user\}/);
  assert.match(read('pages/client/Feedback.jsx'), /feedbackApi\.create/);
  assert.doesNotMatch(read('pages/client/Feedback.jsx'), /feedbackApi\.reply/);
});
