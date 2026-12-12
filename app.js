const KEY='kps_data_v1';
const cacheKey=uid=>`${KEY}_${uid}`;
let pendingRegistrationSchool='';
const CATS=['Pentadbiran','Kurikulum','Hal Ehwal Murid (HEM)','Kokurikulum','Prasekolah','PIBG','Program Sekolah','Cuti / Perayaan','Lain-lain'];
const COLORS={'Pentadbiran':'#781b38','Kurikulum':'#2878b8','Hal Ehwal Murid (HEM)':'#23956b','Kokurikulum':'#9a62b5','Prasekolah':'#df8a32','PIBG':'#b58b20','Program Sekolah':'#d45b76','Cuti / Perayaan':'#64748b','Lain-lain':'#777777'};
let data={school:'SEKOLAH BAHARU',logo:'',preparerName:'',preparerPosition:'',events:[]};
let current=new Date(2027,0,1),selectedDate='2027-01-01';
const $=id=>document.getElementById(id),pad=n=>String(n).padStart(2,'0'),iso=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`,dateObj=s=>new Date(s+'T00:00:00'),fmt=s=>dateObj(s).toLocaleDateString('ms-MY',{day:'numeric',month:'long',year:'numeric'});
let currentUser=null,cloudReady=false,syncTimer=null;
function persist(){if(currentUser)localStorage.setItem(cacheKey(currentUser.uid),JSON.stringify(data));if(currentUser&&cloudReady){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncToCloud().catch(e=>console.error('Penyegerakan gagal',e)),700)}}
async function syncToCloud(){if(!currentUser||!cloudReady)return;const uid=currentUser.uid,root=db.collection('schools').doc(uid),batch=db.batch();batch.set(root,{school:data.school,logo:data.logo||'',preparerName:data.preparerName||'',preparerPosition:data.preparerPosition||'',ownerUid:uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});const col=root.collection('events');const old=await col.get();const keep=new Set(data.events.map(e=>String(e.id)));old.forEach(d=>{if(!keep.has(d.id))batch.delete(d.ref)});data.events.forEach(e=>batch.set(col.doc(String(e.id)),e));await batch.commit();}
async function loadFromCloud(user){
 const ref=db.collection('schools').doc(user.uid),snap=await ref.get();
 if(!snap.exists){
   const schoolName=(pendingRegistrationSchool||$('authSchool').value.trim()||'SEKOLAH BAHARU').trim();
   const profile={school:schoolName,logo:'',preparerName:'',preparerPosition:'',ownerUid:user.uid,createdAt:firebase.firestore.FieldValue.serverTimestamp()};
   await ref.set(profile);
   data={school:schoolName,logo:'',preparerName:'',preparerPosition:'',events:[]};
 }else{
   const p=snap.data(),eventsRef=ref.collection('events');
   let eventsSnap=await eventsRef.get();
   // Pembetulan khusus akaun Warisan: arkibkan rekod yang mungkin tersalin
   // daripada akaun SKBJ sebelum memulakan kalendar Warisan yang kosong.
   const isWarisanAccount=(user.email||'').toLowerCase()==='gbzul.skpn@gmail.com';
   const looksLikeSKBJ=(p.school||'').toUpperCase().includes('BUKIT JEROK');
   if(isWarisanAccount && looksLikeSKBJ){
     const docs=eventsSnap.docs;
     for(let i=0;i<docs.length;i+=200){
       const batch=db.batch();
       docs.slice(i,i+200).forEach(d=>{
         batch.set(ref.collection('migration_backup_events').doc(d.id),{...d.data(),originalEventId:d.id,archivedAt:firebase.firestore.FieldValue.serverTimestamp()});
         batch.delete(d.ref);
       });
       await batch.commit();
     }
     await ref.set({school:'SEKOLAH KEBANGSAAN WARISAN',updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
     data={school:'SEKOLAH KEBANGSAAN WARISAN',logo:'',preparerName:'',preparerPosition:'',events:[]};
   }else{
     data={school:p.school||'SEKOLAH',logo:p.logo||'',preparerName:p.preparerName||'',preparerPosition:p.preparerPosition||'',events:eventsSnap.docs.map(d=>d.data())};
   }
 }
 localStorage.setItem(cacheKey(user.uid),JSON.stringify(data));
 pendingRegistrationSchool='';
}
const auth=firebase.auth(),db=firebase.firestore();
function authMessage(msg){$('authStatus').textContent=msg}
async function registerSchool(){const school=$('authSchool').value.trim(),email=$('authEmail').value.trim(),password=$('authPassword').value;if(!school||!email||password.length<6){authMessage('Sila isi nama sekolah, e-mel dan kata laluan sekurang-kurangnya 6 aksara.');return}try{authMessage('Mendaftarkan akaun...');pendingRegistrationSchool=school;await auth.createUserWithEmailAndPassword(email,password);authMessage('Pendaftaran berjaya. Memuatkan ruang data sekolah...');}catch(e){authMessage(firebaseError(e))}}
async function loginSchool(){const email=$('authEmail').value.trim(),password=$('authPassword').value;if(!email||!password){authMessage('Sila masukkan e-mel dan kata laluan.');return}try{authMessage('Sedang log masuk...');await auth.signInWithEmailAndPassword(email,password)}catch(e){authMessage(firebaseError(e))}}
async function logoutSchool(){try{await auth.signOut()}catch(e){alert(firebaseError(e))}}
function firebaseError(e){const map={'auth/email-already-in-use':'E-mel ini telah didaftarkan.','auth/invalid-email':'Format e-mel tidak sah.','auth/weak-password':'Kata laluan terlalu lemah. Gunakan sekurang-kurangnya 6 aksara.','auth/user-not-found':'Akaun tidak ditemui.','auth/wrong-password':'Kata laluan tidak tepat.','auth/invalid-credential':'E-mel atau kata laluan tidak tepat.','auth/too-many-requests':'Terlalu banyak percubaan. Cuba sebentar lagi.'};return map[e.code]||('Ralat: '+e.message)}
auth.onAuthStateChanged(async user=>{currentUser=user;cloudReady=false;if(!user){cloudReady=false;data={school:'SEKOLAH BAHARU',logo:'',preparerName:'',preparerPosition:'',events:[]};$('authGate').style.display='flex';document.querySelector('main.app').style.display='none';$('signedInLabel').textContent='';return}try{await loadFromCloud(user);cloudReady=true;$('authGate').style.display='none';document.querySelector('main.app').style.display='';$('signedInLabel').textContent='Log masuk: '+user.email+' • '+data.school;init();await syncToCloud()}catch(e){authMessage('Tidak dapat memuatkan data awan: '+e.message);await auth.signOut()}});
function init(){ $('schoolNameInput').value=data.school;$('preparerNameInput').value=data.preparerName;$('preparerPositionInput').value=data.preparerPosition;$('schoolLabel').textContent=data.school;$('schoolLogo').src=data.logo||'';$('schoolLogo').style.display=data.logo?'block':'none';$('eventCategory').innerHTML=CATS.map(c=>`<option>${esc(c)}</option>`).join('');$('filterCategory').innerHTML='<option value="">Semua kategori</option>'+CATS.map(c=>`<option>${esc(c)}</option>`).join('');$('yearInput').value=current.getFullYear();$('reportYear').value=current.getFullYear();$('listYear').value='';renderCalendar();renderList();renderReport();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});checkReminders();}
function showView(v){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===v));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.view===v));if(v==='list')renderList();if(v==='report')renderReport();}
function moveMonth(n){current.setMonth(current.getMonth()+n);$('yearInput').value=current.getFullYear();renderCalendar()}
function changeYear(y){y=Number(y);if(y<1900||y>2200)return;current.setFullYear(y);renderCalendar()}
function goToday(){let d=new Date();current=new Date(d.getFullYear(),d.getMonth(),1);selectedDate=iso(d.getFullYear(),d.getMonth(),d.getDate());$('yearInput').value=d.getFullYear();renderCalendar()}
function renderCalendar(){let y=current.getFullYear(),m=current.getMonth();$('monthTitle').textContent=current.toLocaleDateString('ms-MY',{month:'long',year:'numeric'});let first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),prev=new Date(y,m,0).getDate(),html='';let today=new Date(),todayS=iso(today.getFullYear(),today.getMonth(),today.getDate());for(let i=0;i<42;i++){let d,mm=m,yy=y,muted=false;if(i<first){d=prev-first+i+1;mm=m-1;muted=true}else if(i>=first+days){d=i-first-days+1;mm=m+1;muted=true}else d=i-first+1;if(mm<0){mm=11;yy--}if(mm>11){mm=0;yy++}let s=iso(yy,mm,d),ev=data.events.filter(e=>e.date===s),cats=[...new Set(ev.map(e=>e.category))];html+=`<button class="day ${muted?'muted':''} ${s===todayS?'today':''} ${s===selectedDate?'selected':''}" onclick="selectDay('${s}')"><span class="num">${d}</span>${cats.length?`<span class="event-dots">${cats.slice(0,5).map(c=>`<i class="dot" style="background:${COLORS[c]||COLORS['Lain-lain']}"></i>`).join('')}</span><span class="count">${ev.length} aktiviti</span>`:''}</button>`} $('calendarDays').innerHTML=html;let monthEvents=data.events.filter(e=>e.date.startsWith(`${y}-${pad(m+1)}`));$('monthCount').textContent=monthEvents.length;$('yearCount').textContent=data.events.filter(e=>e.date.startsWith(y+'-')).length;let todayKey=todayS;$('upcomingCount').textContent=data.events.filter(e=>e.date>=todayKey).length;$('categoryLegend').innerHTML=CATS.map(c=>`<span><i style="background:${COLORS[c]}"></i>${esc(c)}</span>`).join('');renderDayEvents()}
function selectDay(s){selectedDate=s;renderCalendar()}
function renderDayEvents(){ $('selectedTitle').textContent=fmt(selectedDate);let ev=data.events.filter(e=>e.date===selectedDate).sort((a,b)=>(a.time||'').localeCompare(b.time||''));$('dayEvents').innerHTML=ev.length?ev.map(eventCard).join(''):'<div class="empty">Tiada aktiviti direkodkan pada tarikh ini.</div>'}
function eventCard(e){let color=COLORS[e.category]||COLORS['Lain-lain'];return `<article class="event" style="border-left-color:${color}"><h4>${esc(e.name)}</h4><div class="meta">${e.time?e.time+' • ':''}<span class="category-tag" style="background:${color}18;color:${color}">${esc(e.category||'')}</span><br>${e.place?esc(e.place)+'<br>':''}${e.owner?'Anjuran: '+esc(e.owner):''}</div>${e.notes?`<p class="meta">${esc(e.notes)}</p>`:''}<div class="event-actions"><button class="btn soft small" onclick="editEvent('${e.id}')">Edit</button><button class="btn soft small" onclick="deleteEvent('${e.id}')">Padam</button></div></article>`}
function openEvent(date=selectedDate){$('eventId').value='';$('modalTitle').textContent='Catat Aktiviti Baharu';['eventName','eventTime','eventPlace','eventOwner','eventNotes','repeatUntil'].forEach(id=>$(id).value='');$('eventDate').value=date||selectedDate;$('eventCategory').value=CATS[0];$('repeatRule').value='none';$('eventModal').classList.add('show')}
function closeEvent(){$('eventModal').classList.remove('show')}
function saveEvent(){let name=$('eventName').value.trim(),date=$('eventDate').value;if(!name||!date){alert('Sila isi nama aktiviti dan tarikh.');return}let existingId=$('eventId').value,repeat=$('repeatRule').value,until=$('repeatUntil').value;if(repeat!=='none'&&(!until||until<date)){alert('Sila pilih tarikh akhir ulangan yang sama atau selepas tarikh mula.');return}let base={name,date,time:$('eventTime').value,category:$('eventCategory').value,place:$('eventPlace').value.trim(),owner:$('eventOwner').value.trim(),notes:$('eventNotes').value.trim()};if(existingId){let i=data.events.findIndex(x=>x.id===existingId);if(i>=0)data.events[i]={...data.events[i],...base};}else{let dates=[date];if(repeat!=='none'){let cursor=dateObj(date),end=dateObj(until),guard=0;while(guard++<520){if(repeat==='weekly')cursor.setDate(cursor.getDate()+7);else{let day=cursor.getDate(),next=new Date(cursor.getFullYear(),cursor.getMonth()+1,1);next.setDate(Math.min(day,new Date(next.getFullYear(),next.getMonth()+1,0).getDate()));cursor=next}if(cursor>end)break;dates.push(iso(cursor.getFullYear(),cursor.getMonth(),cursor.getDate()))}}let seriesId=crypto.randomUUID();dates.forEach((d,i)=>data.events.push({id:crypto.randomUUID(),seriesId,...base,date:d,repeat:repeat==='none'?'':repeat,occurrence:i+1}))}persist();selectedDate=date;current=new Date(dateObj(date).getFullYear(),dateObj(date).getMonth(),1);$('yearInput').value=current.getFullYear();closeEvent();renderCalendar();renderList();renderReport();}
function editEvent(id){let e=data.events.find(x=>x.id===id);if(!e)return;$('eventId').value=e.id;$('modalTitle').textContent='Kemaskini Aktiviti';$('eventName').value=e.name;$('eventDate').value=e.date;$('eventTime').value=e.time||'';$('eventCategory').value=e.category||CATS[0];$('eventPlace').value=e.place||'';$('eventOwner').value=e.owner||'';$('eventNotes').value=e.notes||'';$('repeatRule').value='none';$('repeatUntil').value='';$('eventModal').classList.add('show')}
function deleteEvent(id){if(!confirm('Padam rekod aktiviti ini?'))return;data.events=data.events.filter(e=>e.id!==id);persist();renderCalendar();renderList();renderReport()}
function renderList(){let cat=$('filterCategory').value||'',q=($('searchText').value||'').toLowerCase(),yr=$('listYear').value;let arr=[...data.events].filter(e=>(!cat||e.category===cat)&&(!yr||e.date.startsWith(yr+'-'))&&(!q||[e.name,e.place,e.owner,e.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));$('allEvents').innerHTML=arr.length?arr.map(e=>`<div class="event"><div class="meta">${fmt(e.date)} ${e.time?' • '+e.time:''}</div>${eventCard(e).replace(/^<article[^>]*>/,'').replace(/<\/article>$/,'')}</div>`).join(''):'<div class="empty">Tiada rekod yang sepadan.</div>'}
function renderReport(){
 let y=Number($('reportYear').value)||current.getFullYear(),m=$('reportMonth').value;
 let ev=data.events.filter(e=>e.date.startsWith(y+'-')&&(!m||Number(e.date.slice(5,7))===Number(m))).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
 let by=CATS.map(c=>({c,n:ev.filter(e=>e.category===c).length})).filter(x=>x.n);
 let scope=m?new Date(y,Number(m)-1,1).toLocaleDateString('ms-MY',{month:'long',year:'numeric'}):'1 Januari hingga 31 Disember '+y;
 let logo=data.logo?`<img src="${data.logo}" alt="Logo sekolah">`:'';
 $('reportContent').innerHTML=`
 <div class="report-letterhead">${logo}<div><div class="ministry">KEMENTERIAN PENDIDIKAN MALAYSIA</div><h2>${esc(data.school)}</h2><div class="place">JERTEH, BESUT, TERENGGANU</div></div></div>
 <div class="report-title"><h3>LAPORAN PERANCANGAN DAN PELAKSANAAN AKTIVITI SEKOLAH</h3><p>Tahun ${y} • Tempoh: ${esc(scope)}</p></div>
 <div class="stats"><div class="stat"><strong>${ev.length}</strong><span>Jumlah aktiviti</span></div><div class="stat"><strong>${new Set(ev.map(e=>e.date.slice(0,7))).size}</strong><span>Bulan aktif</span></div><div class="stat"><strong>${new Set(ev.map(e=>e.category)).size}</strong><span>Kategori terlibat</span></div></div>
 <h4>Aktiviti Mengikut Kategori</h4>${by.length?by.map(x=>`<div class="report-row"><span><i class="event-color" style="background:${COLORS[x.c]}"></i>${esc(x.c)}</span><b>${x.n}</b></div>`).join(''):'<p class="hint">Belum ada aktiviti bagi pilihan ini.</p>'}
 <h4>Senarai Aktiviti</h4>${ev.length?ev.map((e,i)=>`<div class="report-event"><strong>${i+1}. ${esc(e.name)}</strong><div class="meta">${fmt(e.date)}${e.time?' • '+esc(e.time):''} • ${esc(e.category||'')}</div>${e.place?`<div class="meta">Tempat: ${esc(e.place)}</div>`:''}${e.owner?`<div class="meta">Anjuran / PIC: ${esc(e.owner)}</div>`:''}${e.notes?`<div class="meta">Catatan: ${esc(e.notes)}</div>`:''}</div>`).join(''):'<p class="hint">Tiada aktiviti direkodkan bagi tempoh ini.</p>'}
 <div class="report-signatures">
  <div class="report-sign-block"><div>Disediakan oleh,</div><div class="signline"></div><strong>Nama:</strong> ${esc(data.preparerName||'................................................')}<br><strong>Jawatan:</strong> ${esc(data.preparerPosition||'............................................')}<br><div class="sign-date">Tarikh: ................................................</div></div>
  <div class="report-sign-block"><div>Disahkan oleh,</div><div class="signline"></div><strong>GURU BESAR</strong><br>${esc(data.school)}<br><div class="sign-date">Tarikh: ................................................</div><div class="stamp-space">(Cop Rasmi Sekolah)</div></div>
 </div><div class="report-footnote">Dijana melalui Kalendar Planner Sekolah • Versi 2.3</div>`;
}
function printReport(){document.body.classList.remove('print-annual');document.body.classList.add('print-report');window.print();setTimeout(()=>document.body.classList.remove('print-report'),800)}
function printAnnualCalendar(){let y=Number($('reportYear').value)||current.getFullYear(),logo=data.logo?`<img src="${data.logo}" alt="Logo sekolah">`: '',months=['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'],html=`<div class="annual-head">${logo}<strong>${esc(data.school)}</strong><h1>TAKWIM AKTIVITI SEKOLAH ${y}</h1><p>Kalendar Planner Sekolah • Paparan tahunan</p></div><div class="annual-grid">`;for(let m=0;m<12;m++){let first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),events=data.events.filter(e=>Number(e.date.slice(0,4))===y&&Number(e.date.slice(5,7))===m+1).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')),eventDays=new Set(events.map(e=>Number(e.date.slice(8,10))));let cells=['A','I','S','R','K','J','S'].map(d=>`<span class="dow">${d}</span>`).join('');for(let i=0;i<first;i++)cells+='<span></span>';for(let d=1;d<=days;d++)cells+=`<span class="${eventDays.has(d)?'has-event':''}">${d}</span>`;html+=`<article class="annual-month"><h3>${months[m]} ${y}</h3><div class="mini-cal">${cells}</div><div class="month-event-list">${events.length?events.map(e=>`<div><b>${Number(e.date.slice(8,10))}.</b> ${esc(e.name)}${e.time?' ('+esc(e.time)+')':''}</div>`).join(''):'<div>Tiada aktiviti direkodkan</div>'}</div></article>`}html+='</div><div class="annual-legend">Tarikh berlatar marun menandakan hari yang mempunyai aktiviti.</div>'; $('annualPrint').innerHTML=html;document.body.classList.remove('print-report');document.body.classList.add('print-annual');window.print();setTimeout(()=>document.body.classList.remove('print-annual'),800)}

function saveSchool(){data.school=$('schoolNameInput').value.trim()||'SEKOLAH BAHARU';persist();$('schoolLabel').textContent=data.school;renderReport();alert('Identiti sekolah disimpan.')}
function savePreparer(){data.preparerName=$('preparerNameInput').value.trim();data.preparerPosition=$('preparerPositionInput').value.trim();persist();renderReport();alert('Maklumat penyedia laporan berjaya disimpan. Maklumat ini akan dipaparkan pada laporan rasmi.')}
$('logoInput').addEventListener('change',e=>{let f=e.target.files[0];if(!f)return;if(f.size>1500000){alert('Sila pilih logo bersaiz kurang 1.5 MB.');return}let r=new FileReader();r.onload=()=>{data.logo=r.result;persist();$('schoolLogo').src=data.logo};r.readAsDataURL(f)});
function backupObject(){return {app:'Kalendar Planner Sekolah',version:2,exportedAt:new Date().toISOString(),...data}}
function downloadBackup(){let blob=new Blob([JSON.stringify(backupObject(),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sandaran-kalendar-planner-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
async function importBackup(ev) {
  const file = ev.target.files[0];
  if (!file) return;

  try {
    if (!currentUser || !cloudReady) {
      throw new Error('Sila log masuk dahulu.');
    }

    const x = JSON.parse(await file.text());
    if (!Array.isArray(x.events)) {
      throw new Error('Fail sandaran tidak sah.');
    }

    if ((x.school || '').trim().toUpperCase() !==
        data.school.trim().toUpperCase()) {
      throw new Error('Nama sekolah tidak sepadan.');
    }

    if (!confirm(
      'Salin rekod yang belum wujud ke Firebase? Rekod sedia ada tidak akan dipadam.'
    )) return;

    const uid = currentUser.uid;
    const col = db.collection('schools').doc(uid).collection('events');
    const existing = await col.get();
    const ids = new Set(existing.docs.map(d => d.id));

    let added = 0;
    for (const e of x.events) {
      if (!e.id || !e.name || !e.date) continue;
      if (ids.has(String(e.id))) continue;

      await col.doc(String(e.id)).set(e);
      ids.add(String(e.id));
      added++;
    }

    await loadFromCloud(currentUser);
    init();

    alert(
      'Import selesai. ' + added +
      ' rekod baharu disimpan dalam Firebase.'
    );
  } catch (error) {
    alert('Import gagal: ' + error.message);
  } finally {
    ev.target.value = '';
  }
}
function enableNotifications(){if(!('Notification'in window)){$('notifyStatus').textContent='Pelayar ini tidak menyokong notifikasi.';return}Notification.requestPermission().then(p=>{$('notifyStatus').textContent=p==='granted'?'Peringatan dibenarkan. Buka aplikasi untuk semakan aktiviti akan datang.':'Kebenaran notifikasi tidak diberikan.';if(p==='granted')checkReminders()})}
function checkReminders(){if(!('Notification'in window)||Notification.permission!=='granted')return;let now=new Date(),today=iso(now.getFullYear(),now.getMonth(),now.getDate()),key='kps_notified_'+today,done=JSON.parse(sessionStorage.getItem(key)||'[]');data.events.filter(e=>e.date===today&&e.time).forEach(e=>{let [h,m]=e.time.split(':').map(Number),mins=h*60+m,nowM=now.getHours()*60+now.getMinutes();if(nowM>=mins-15&&nowM<=mins+2&&!done.includes(e.id)){new Notification('Peringatan aktiviti sekolah',{body:`${e.name} • ${e.time}`});done.push(e.id)}});sessionStorage.setItem(key,JSON.stringify(done))}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
setInterval(()=>{if(currentUser)checkReminders()},60000);
