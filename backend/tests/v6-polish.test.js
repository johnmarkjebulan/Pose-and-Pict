const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const express = require('express');
const jwt = require('jsonwebtoken');
const {sessionBinding}=require('../src/utils/sessionBinding');
const {User} = require('../src/models');
const {createProfilePictureRouter} = require('../src/routes/identity/profile-picture');
const {createProfileStore, profileMime, profilePath, MAX_PROFILE_BYTES} = require('../src/utils/profilePicture');
const root = path.resolve(__dirname,'../../frontend/src');
const read = name => fs.readFile(path.join(root,name),'utf8');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsiApgYGBgYmBgYGBgAAAN6gEmV21AgwAAAABJRU5ErkJggg==','base64');
const webp = Buffer.from('UklGRjAAAABXRUJQVlA4ICQAAABQAQCdASoCAAIAAUAmJQBOgCgAAP7u096qp6/G71K366KIAAA=','base64');
const ids = ['11111111-1111-4111-a111-111111111111','22222222-2222-4222-a222-222222222222','33333333-3333-4333-a333-333333333333'];

test('profile validation accepts real PNG/JPEG/WebP and rejects spoofed, truncated or oversized data', async()=>{
  assert.equal(profileMime(png),'image/png'); assert.equal(profileMime(webp),'image/webp');
  const jpg=await fs.readFile(path.resolve(root,'../public/studio-media/hero-main.jpg'));
  assert.equal(profileMime(jpg),'image/jpeg');
  for(const bytes of [Buffer.from('<svg onload="alert(1)"/>'),png.subarray(0,20),jpg.subarray(0,30),webp.subarray(0,20),Buffer.alloc(MAX_PROFILE_BYTES+1)])assert.equal(profileMime(bytes),null);
  assert.throws(()=>profilePath('../.env'),/Invalid account ID/);
});

test('authenticated profile picture HTTP routes support all roles, isolated ownership, replacement and persistence', async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pose-profile-test-'));
  const oldSecret=process.env.JWT_SECRET; const oldFind=User.findByPk;
  process.env.JWT_SECRET='isolated-test-secret-only-not-for-production-0123456';
  const users=ids.map((id,i)=>({id,name:'Test',email:'test@example.invalid',role:['admin','staff','client'][i],is_active:true,password_hash:`profile-test-hash-${i}`}));
  User.findByPk=async id=>users.find(u=>u.id===id)||null;
  const issueToken=u=>jwt.sign({id:u.id,session_binding:sessionBinding(u.password_hash)},process.env.JWT_SECRET);
  const tokens=users.map(issueToken);
  const app=express();app.use('/picture',createProfilePictureRouter({store:createProfileStore(dir)}));
  app.use((err,req,res,next)=>res.status(err.status||500).json({error:err.message}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve)); User.findByPk=oldFind;if(oldSecret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=oldSecret;await fs.rm(dir,{recursive:true,force:true});});
  const url=`http://127.0.0.1:${server.address().port}/picture`;
  const headers=i=>({Authorization:`Bearer ${tokens[i]}`});
  const request=(method,i,body,query='')=>fetch(url+query,{method,headers:headers(i),body});
  const upload=(bytes,type='image/png')=>{const body=new FormData();body.append('picture',new Blob([bytes],{type}),'picture.png');return body;};
  assert.equal((await fetch(url)).status,401);
  assert.equal((await request('GET',0)).headers.get('cache-control'),'private, no-store');
  for(let i=0;i<3;i++){
    assert.equal((await (await request('GET',i)).json()).image,null);
    const res=await request('POST',i,upload(png));assert.equal(res.status,200,await res.clone().text());
    assert.equal((await res.json()).image,`data:image/png;base64,${png.toString('base64')}`);
    assert.equal(await createProfileStore(dir).get(ids[i]),`data:image/png;base64,${png.toString('base64')}`);
  }
  const view=(viewer,target)=>request('GET',viewer,undefined,`/view/${target}`);
  assert.equal((await fetch(`${url}/view/${ids[2]}`)).status,401);
  for(const target of ids) assert.match((await (await view(0,target)).json()).image,/^data:image\/png/);
  assert.match((await (await view(1,ids[2])).json()).image,/^data:image\/png/);
  assert.equal((await view(1,ids[0])).status,404);
  assert.equal((await view(2,ids[0])).status,403);
  assert.equal((await view(2,ids[1])).status,403);
  assert.match((await (await view(2,ids[2])).json()).image,/^data:image\/png/);
  assert.equal((await view(0,'not-a-uuid')).status,400);
  assert.equal((await request('POST',0,upload(png),`/view/${ids[2]}`)).status,404);
  assert.equal((await request('DELETE',0,undefined,`/view/${ids[2]}`)).status,404);
  const replaced=await request('POST',2,upload(webp,'image/webp'),`?user_id=${ids[0]}`);assert.equal(replaced.status,200);
  assert.match((await (await request('GET',2)).json()).image,/^data:image\/webp/);
  assert.match((await (await request('GET',0)).json()).image,/^data:image\/png/);
  assert.equal((await request('POST',2,upload(png,'image/jpeg'))).status,400);
  assert.equal((await request('POST',2,upload(Buffer.alloc(MAX_PROFILE_BYTES+1)))).status,413);
  assert.equal((await request('DELETE',2,undefined,`?user_id=${ids[0]}`)).status,200);
  assert.equal((await (await request('GET',2)).json()).image,null);
  assert.equal((await (await view(0,ids[2])).json()).image,null);
  assert.match((await (await request('GET',0)).json()).image,/^data:image\/png/);
  // The same real middleware must reject legacy tokens and invalidate changed passwords.
  const legacy=jwt.sign({id:users[2].id},process.env.JWT_SECRET);
  assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+legacy}})).status,401);
  users[2].password_hash='profile-test-changed-hash';
  assert.equal((await request('GET',2)).status,401);
  tokens[2]=issueToken(users[2]);
  assert.equal((await request('GET',2)).status,200);
  users[1].is_active=false;assert.equal((await request('GET',1)).status,401);
});

test('seven appointment filters cover every existing status exactly once excluding All',async()=>{
  const { APPOINTMENT_FILTERS, matchesAppointmentFilter }=await import('../../frontend/src/utils/appointmentFilters.mjs');
  const expected={pending:'pending',confirmed:'upcoming',rescheduled:'upcoming',checked_in:'in-progress',waiting:'in-progress',now_serving:'in-progress',completed:'completed',cancellation_requested:'requests',reschedule_requested:'requests',cancelled:'cancelled',rejected:'cancelled',no_show:'cancelled'};
  assert.equal(APPOINTMENT_FILTERS.length,7);
  for(const [status,key] of Object.entries(expected)){
    assert.equal(matchesAppointmentFilter(status,'all'),true);
    assert.deepEqual(APPOINTMENT_FILTERS.filter(f=>f.key!=='all'&&matchesAppointmentFilter(status,f.key)).map(f=>f.key),[key]);
  }
  assert.equal(matchesAppointmentFilter('confirmed','unknown'),false);
});

test('polished layouts retain Settings, QR controls and approved actions without redundant inputs', async()=>{
  for(const role of ['Admin','Staff','Client']){
    const layout=await read(`components/layout/${role}Layout.jsx`);
    assert.match(layout,new RegExp(`<AccountBadge role="${role.toLowerCase()}"`));assert.doesNotMatch(layout,/user\.name/);
    assert.match(layout,/overflow-y-auto[\s\S]*<\/nav>[\s\S]*shrink-0 border-t/);
    assert.match(layout,/NotificationBell role=/);
    if(role==='Staff')assert.match(layout,/<StaffQrButton/);
  }
  const clients=await read('pages/admin/Clients.jsx');assert.doesNotMatch(clients,/Search by name/);assert.match(clients,/clients\.slice/);
  const appts=await read('pages/admin/Appointments.jsx');assert.doesNotMatch(appts,/Search by tracking/);assert.match(appts,/matchesAppointmentFilter/);assert.match(appts,/StaffAssignment/);
  const queue=await read('pages/admin/Queue.jsx');assert.doesNotMatch(queue,/Search by tracking/);assert.match(queue,/<BookingScanner/);assert.match(queue,/StaffAssignment/);
  const schedules=await read('pages/admin/Schedules.jsx');assert.doesNotMatch(schedules,/Generated automatically from Settings\./);assert.match(schedules,/resetOverride/);
  const packages=await read('pages/admin/Packages.jsx');assert.doesNotMatch(packages,/All Status|statusFilter|pkg\.active/);assert.doesNotMatch(packages,/Search packages|setSearch/);assert.match(packages,/packages\.map/);assert.match(packages,/confirmDelete/);
  const payments=await read('pages/admin/Payments.jsx');assert.doesNotMatch(payments,/Search by tracking|setSearch/);assert.match(payments,/filter === "all" \|\| p.status === filter/);assert.match(payments,/updatePaymentStatus/);
  assert.match(await read('pages/admin/Settings.jsx'),/<ClientProfile embedded/);
  assert.match(await read('pages/client/Profile.jsx'),/<ProfilePicture/);
});

 test('shared account badge loads authenticated profile picture and updates on save or removal', async()=>{
  const badge=await read('components/common/AccountBadge.jsx');
  const settings=await read('components/common/ProfilePicture.jsx');
  assert.match(badge,/authApi\.getProfilePicture/);
  assert.match(badge,/pp-role-indicator/);
  assert.match(badge,/photo\?\.accountId === accountId/);
  assert.match(badge,/sp:profile-picture-changed/);
  assert.match(badge,/event\.detail\?\.accountId !== accountId/);
  assert.match(settings,/announce\(result\.image\)/);
  assert.match(settings,/announce\(null\)/);
 });

 test('authorized directories and appointment views render real uploaded photos through the shared avatar',async()=>{
  const avatar=await read('components/common/PersonAvatar.jsx');
  assert.match(avatar,/authApi\.viewProfilePicture/);
  assert.match(avatar,/photo\?\.id === id && photo\?\.viewerId === viewerId/);
  assert.match(avatar,/IntersectionObserver/);
  for(const file of ['admin/Clients','admin/Staff','admin/Appointments','admin/Queue','admin/Payments','staff/Clients','staff/Appointments','staff/Dashboard']) assert.match(await read(`pages/${file}.jsx`),/<PersonAvatar/);
 });
