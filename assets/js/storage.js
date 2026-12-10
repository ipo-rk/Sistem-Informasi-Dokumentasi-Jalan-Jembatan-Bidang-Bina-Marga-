const KEYS=['pekerjaan','dokumentasi','monitoring','ref_distrik','ref_kampung','ref_jenis','ref_tahun','ref_sumber_dana','ref_status'];
const formatJobCode=(year,sequence)=>`JJ-${year}-${String(sequence).padStart(3,'0')}`;
const reconcileJobCodes=jobs=>{
const hasMismatchedCodeYear=job=>{
if(!job||typeof job!=='object')return false;
const codeYear=/^JJ-(\d{4})-/i.exec(String(job.kode??'').trim()),year=String(job.tahun_anggaran??'').trim();
return Boolean(codeYear&&/^\d{4}$/.test(year)&&codeYear[1]!==year)
};
const consistentCodes=new Set(jobs.filter(job=>!hasMismatchedCodeYear(job)).map(job=>String(job.kode||'').trim().toLocaleLowerCase()));
let changed=false;
const result=jobs.map(job=>{
if(!hasMismatchedCodeYear(job))return job;
const year=String(job.tahun_anggaran).trim();
let sequence=1,code;
do{code=formatJobCode(year,sequence++)}while(consistentCodes.has(code.toLocaleLowerCase()));
consistentCodes.add(code.toLocaleLowerCase());changed=true;
return{...job,kode:code}
});
return changed?result:jobs
};
const validISODate=value=>{
const date=String(value??'');
if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
const parsed=new Date(`${date}T00:00:00Z`);
return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date
};
const reconcileWorkDates=data=>{
const legacyDates=new Map();
data.monitoring.forEach(row=>{const jobId=String(row.pekerjaan_id??'');if(jobId&&!legacyDates.has(jobId))legacyDates.set(jobId,row)});
const jobs=data.pekerjaan.map(job=>{
const legacy=legacyDates.get(String(job.id));
const start=String(job.tgl_mulai??(legacy&&legacy.tgl_mulai)??'');
const end=String(job.tgl_selesai??(legacy&&legacy.tgl_selesai)??'');
return String(job.tgl_mulai??'')===start&&String(job.tgl_selesai??'')===end?job:{...job,tgl_mulai:start,tgl_selesai:end}
});
const jobsById=new Map(jobs.map(job=>[String(job.id),job]));
const monitoring=data.monitoring.map(row=>{
const job=jobsById.get(String(row.pekerjaan_id??''));
if(!job)return row;
const start=String(job.tgl_mulai??''),end=String(job.tgl_selesai??'');
return String(row.tgl_mulai??'')===start&&String(row.tgl_selesai??'')===end?row:{...row,tgl_mulai:start,tgl_selesai:end}
});
return{...data,pekerjaan:jobs,monitoring}
};
const isQuotaExceededError=error=>Boolean(error&&(error.name==='QuotaExceededError'||error.code===22||error.code===1014));
const storageQuotaMessage='Penyimpanan browser penuh. Ekspor backup dari Pengaturan, lalu kosongkan ruang penyimpanan browser sebelum menyimpan data lagi.';
const DB={get(k,d=[]){try{return JSON.parse(localStorage.getItem('sidok_'+k))??d}catch{return d}},
set(k,v){try{localStorage.setItem('sidok_'+k,JSON.stringify(v))}catch(error){if(isQuotaExceededError(error)){const failure=new Error(storageQuotaMessage);failure.name='QuotaExceededError';throw failure}throw error}if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('sidok:data-change',{detail:{key:k}}))},uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}};
let storageInitializationBlocked=false;
const initializeStorage=initialize=>{
if(storageInitializationBlocked)return;
try{initialize()}catch(error){
if(!isQuotaExceededError(error))throw error;
storageInitializationBlocked=true;
console.error(storageQuotaMessage,error);
if(typeof Swal!=='undefined')Swal.fire('Penyimpanan browser penuh',storageQuotaMessage,'warning')
}};
if(typeof window!=='undefined')window.addEventListener('storage',e=>{if(e.key===null||e.key.indexOf('sidok_')===0)window.dispatchEvent(new CustomEvent('sidok:data-change',{detail:{key:e.key===null?'*':e.key.slice(6)}}))});
const DataIntegrity={validate(data){
const errors=[],rows=k=>data[k],norm=v=>String(v??'').trim().toLocaleLowerCase(),dateTimestamp=value=>{
if(typeof value==='number')return Number.isFinite(value)&&value>=0&&value<=2958465?(value-25569)*86400000:null;
const timestamp=Date.parse(value);return Number.isNaN(timestamp)?null:timestamp};
KEYS.forEach(k=>{if(!Array.isArray(rows(k)))errors.push(`Data ${k} harus berupa daftar.`)});
if(errors.length)return errors;
KEYS.forEach(k=>{const ids=new Set();rows(k).forEach((r,i)=>{const id=String(r&&r.id||'');
if(!r||typeof r!=='object'||Array.isArray(r))errors.push(`Baris ${i+1} pada ${k} tidak valid.`);
else if(!id)errors.push(`Baris ${i+1} pada ${k} belum memiliki ID.`);
else if(ids.has(id))errors.push(`ID duplikat pada data ${k}.`);else ids.add(id)})});
if(errors.length)return errors;
const uniqueNames=(key,getName)=>{const names=new Set();for(const r of rows(key)){const name=norm(getName(r));if(!name)continue;if(names.has(name))errors.push(`Nama duplikat pada data ${key}.`);names.add(name)}};
for(const key of KEYS.filter(k=>k.startsWith('ref_'))){
for(const [index,row] of rows(key).entries()){
if(!String(row.nama??'').trim())errors.push(`Baris ${index+1} pada ${key} harus memiliki nama.`);
if(key==='ref_kampung'&&!String(row.distrik??'').trim())errors.push(`Baris ${index+1} pada ${key} harus memiliki distrik.`);
if(key==='ref_tahun'&&!/^\d{4}$/.test(String(row.nama??'').trim()))errors.push(`Tahun anggaran pada baris ${index+1} harus terdiri dari empat angka.`);
}
}
['ref_distrik','ref_jenis','ref_tahun','ref_sumber_dana','ref_status'].forEach(k=>uniqueNames(k,r=>r.nama));
uniqueNames('ref_kampung',r=>`${norm(r.distrik)}|${norm(r.nama)}`);
uniqueNames('pekerjaan',r=>r.kode);
const districts=new Set(rows('ref_distrik').map(r=>norm(r.nama))),villages=new Set(rows('ref_kampung').map(r=>`${norm(r.distrik)}|${norm(r.nama)}`));
const kinds=new Set(rows('ref_jenis').map(r=>norm(r.nama))),years=new Set(rows('ref_tahun').map(r=>norm(r.nama)));
const funds=new Set(rows('ref_sumber_dana').map(r=>norm(r.nama))),statuses=new Set(rows('ref_status').map(r=>norm(r.nama)));
const jobs=rows('pekerjaan'),jobIds=new Set(jobs.map(r=>String(r.id)));
for(const job of jobs){
if(!job.kode||!job.nama||!job.jenis||!job.tahun_anggaran)errors.push('Setiap pekerjaan harus memiliki kode, nama, jenis, dan tahun anggaran.');
const codeYear=/^JJ-(\d{4})-/i.exec(String(job.kode??'').trim());
if(codeYear&&codeYear[1]!==String(job.tahun_anggaran??'').trim())errors.push(`Tahun pada kode pekerjaan "${job.kode}" tidak sesuai dengan tahun anggaran.`);
for(const field of ['tgl_mulai','tgl_selesai'])if(job[field]!==undefined&&job[field]!==null&&job[field]!==''&&!validISODate(job[field]))errors.push(`Tanggal ${field==='tgl_mulai'?'mulai':'selesai'} pada pekerjaan "${job.kode}" tidak valid.`);
if(validISODate(job.tgl_mulai)&&validISODate(job.tgl_selesai)&&job.tgl_selesai<job.tgl_mulai)errors.push(`Tanggal selesai pekerjaan "${job.kode}" tidak boleh lebih awal dari tanggal mulai.`);
if(job.jenis&&!kinds.has(norm(job.jenis)))errors.push(`Jenis pekerjaan "${job.jenis}" belum terdaftar.`);
if(job.tahun_anggaran&&!years.has(norm(job.tahun_anggaran)))errors.push(`Tahun anggaran "${job.tahun_anggaran}" belum terdaftar.`);
if(job.distrik&&!districts.has(norm(job.distrik)))errors.push(`Distrik "${job.distrik}" pada pekerjaan belum terdaftar.`);
if(job.kampung&&!villages.has(`${norm(job.distrik)}|${norm(job.kampung)}`))errors.push(`Kampung "${job.kampung}" tidak sesuai dengan distrik pekerjaannya.`);
if(job.sumber_dana&&!funds.has(norm(job.sumber_dana)))errors.push(`Sumber dana "${job.sumber_dana}" belum terdaftar.`);
if(job.nilai_kontrak!==undefined&&job.nilai_kontrak!==''&&(!Number.isFinite(Number(job.nilai_kontrak))||Number(job.nilai_kontrak)<0))errors.push('Nilai kontrak harus berupa angka nol atau lebih.');
}
for(const village of rows('ref_kampung'))if(!districts.has(norm(village.distrik)))errors.push(`Distrik pada kampung "${village.nama}" belum terdaftar.`);
const monitored=new Set();
for(const item of rows('monitoring')){
const jobId=String(item.pekerjaan_id??'');
if(!jobIds.has(jobId))errors.push('Data monitoring mengacu ke pekerjaan yang tidak tersedia.');
const job=jobs.find(row=>String(row.id)===jobId);
if(job&&String(item.tgl_mulai??'')!==String(job.tgl_mulai??''))errors.push(`Tanggal mulai monitoring untuk pekerjaan "${job.kode}" tidak sesuai dengan data pekerjaan.`);
if(job&&String(item.tgl_selesai??'')!==String(job.tgl_selesai??''))errors.push(`Tanggal selesai monitoring untuk pekerjaan "${job.kode}" tidak sesuai dengan data pekerjaan.`);
if(!String(item.status??'').trim()||!statuses.has(norm(item.status)))errors.push(`Status monitoring "${item.status}" belum terdaftar.`);
if(monitored.has(jobId))errors.push('Satu pekerjaan tidak boleh memiliki lebih dari satu data monitoring.');
if(item.progres!==undefined&&item.progres!==''&&(!Number.isFinite(Number(item.progres))||Number(item.progres)<0||Number(item.progres)>100))errors.push('Progres monitoring harus berada di antara 0 dan 100 persen.');
const hasStart=item.tgl_mulai!==undefined&&item.tgl_mulai!==null&&item.tgl_mulai!=='',hasEnd=item.tgl_selesai!==undefined&&item.tgl_selesai!==null&&item.tgl_selesai!=='';
const start=hasStart?dateTimestamp(item.tgl_mulai):null,end=hasEnd?dateTimestamp(item.tgl_selesai):null;
if(hasStart&&start===null)errors.push('Tanggal mulai monitoring tidak valid.');
if(hasEnd&&end===null)errors.push('Tanggal selesai monitoring tidak valid.');
if(start!==null&&end!==null&&end<start)errors.push('Tanggal selesai monitoring tidak boleh lebih awal dari tanggal mulai.');
monitored.add(jobId);
}
for(const item of rows('dokumentasi')){
if(!jobIds.has(String(item.pekerjaan_id??'')))errors.push('Dokumentasi mengacu ke pekerjaan yang tidak tersedia.');
if(!['sebelum','setelah'].includes(norm(item.tahap)))errors.push('Tahap dokumentasi harus Sebelum atau Setelah.');
if(!validISODate(item.tanggal))errors.push('Tanggal dokumentasi tidak valid.');
}
return errors
}};
initializeStorage(function seed(){if(localStorage.getItem('sidok_seeded'))return;const L=a=>a.map(n=>({id:DB.uid(),nama:n}));
const defaults={ref_distrik:['Tigi','Tigi Barat','Tigi Timur','Bowobado','Kapiraya'],ref_jenis:['Jalan','Jembatan'],
ref_tahun:['2024','2025','2026','2027'],ref_sumber_dana:['APBD','DAK','Otsus','APBN'],ref_status:['Perencanaan','Berjalan','Selesai']};
Object.entries(defaults).forEach(([key,names])=>{if(localStorage.getItem('sidok_'+key)===null)DB.set(key,L(names))});
localStorage.setItem('sidok_seeded','1')});
initializeStorage(function markCompletedStatus(){
const statuses=DB.get('ref_status',[]);
if(statuses.some(r=>r.key==='completed'))return;
const completed=statuses.find(r=>String(r.nama||'').trim().toLocaleLowerCase()==='selesai');
if(completed)DB.set('ref_status',statuses.map(r=>r.id===completed.id?{...r,key:'completed'}:r));
});
initializeStorage(function seedSamples(){
const marker='sidok_sample_data_v1';
const legacySampleCodes=new Map(Array.from({length:5},(_,index)=>{
const sequence=index+1,suffix=String(sequence).padStart(3,'0');
return [`contoh-2026-${suffix}`,formatJobCode('2026',sequence)]
}));
const existingJobs=DB.get('pekerjaan',[]),legacyCodes=new Set(legacySampleCodes.keys());
const usedCodes=new Set(existingJobs
.filter(job=>!legacyCodes.has(String(job.kode||'').trim().toLocaleLowerCase()))
.map(job=>String(job.kode||'').trim().toLocaleLowerCase()));
let migrated=false;
let migratedJobs=existingJobs.map(job=>{
let code=legacySampleCodes.get(String(job.kode||'').trim().toLocaleLowerCase());
if(!code)return job;
if(usedCodes.has(code.toLocaleLowerCase())){
let sequence=1;
do{code=formatJobCode('2026',sequence++)}while(usedCodes.has(code.toLocaleLowerCase()))
}
usedCodes.add(code.toLocaleLowerCase());migrated=true;
return{...job,kode:code}
});
const reconciledJobs=reconcileJobCodes(migratedJobs);
if(reconciledJobs!==migratedJobs){migratedJobs=reconciledJobs;migrated=true}
if(migrated)DB.set('pekerjaan',migratedJobs);
if(localStorage.getItem(marker))return;
const villages=[
{nama:'Amago',distrik:'Tigi'},{nama:'Atouda',distrik:'Tigi'},{nama:'Bamou II',distrik:'Tigi'},{nama:'Bomau I',distrik:'Tigi'},{nama:'Bomou III',distrik:'Tigi'},
{nama:'Ayatei',distrik:'Tigi Barat'},{nama:'Demago',distrik:'Tigi Barat'},{nama:'Digibagata',distrik:'Tigi Barat'},{nama:'Digikotu',distrik:'Tigi Barat'},{nama:'Diyai',distrik:'Tigi Barat'},
{nama:'Bagou',distrik:'Tigi Timur'},{nama:'Bagou II',distrik:'Tigi Timur'},{nama:'Bagumoma',distrik:'Tigi Timur'},{nama:'Dagokebo',distrik:'Tigi Timur'},{nama:'Dakebo',distrik:'Tigi Timur'},
{nama:'Diita',distrik:'Bowobado'},{nama:'Kopai Dua (II)',distrik:'Bowobado'},{nama:'Kopai Satu (I)',distrik:'Bowobado'},{nama:'Mudetadi',distrik:'Bowobado'},{nama:'Woge',distrik:'Bowobado'},
{nama:'Idego',distrik:'Kapiraya'},{nama:'Kapiraya (Komauto)',distrik:'Kapiraya'},{nama:'Mogodagi',distrik:'Kapiraya'},{nama:'Uwe Onagei',distrik:'Kapiraya'},{nama:'Yamouwitina',distrik:'Kapiraya'}
];
const districtNames=new Set(DB.get('ref_distrik',[]).map(r=>String(r.nama||'').trim().toLocaleLowerCase()));
const jobVillageKeys=new Set(['tigi|amago','tigi barat|ayatei','tigi timur|bagou','bowobado|diita','kapiraya|idego']);
const existingVillages=DB.get('ref_kampung',[]), villageKeys=new Set(), villageCounts=new Map(), newVillages=[];
existingVillages.forEach(v=>{const d=String(v.distrik||'').trim().toLocaleLowerCase(),n=String(v.nama||'').trim().toLocaleLowerCase(),key=d+'|'+n;
if(!d||!n||villageKeys.has(key))return;villageKeys.add(key);villageCounts.set(d,(villageCounts.get(d)||0)+1)});
villages.forEach(v=>{const d=v.distrik.toLocaleLowerCase(),key=d+'|'+v.nama.toLocaleLowerCase();
if(!districtNames.has(d)||villageKeys.has(key)||(!jobVillageKeys.has(key)&&(villageCounts.get(d)||0)>=5))return;
newVillages.push({id:DB.uid(),...v});villageKeys.add(key);villageCounts.set(d,(villageCounts.get(d)||0)+1)});
if(newVillages.length)DB.set('ref_kampung',[...existingVillages,...newVillages]);
const samples=[
{kode:formatJobCode('2026',1),nama:'CONTOH - Peningkatan Jalan Kampung Amago',jenis:'Jalan',distrik:'Tigi',kampung:'Amago',tahun_anggaran:'2026',sumber_dana:'APBD',pelaksana:'CONTOH - Penyedia 1',nilai_kontrak:450000000},
{kode:formatJobCode('2026',2),nama:'CONTOH - Rehabilitasi Jalan Kampung Ayatei',jenis:'Jalan',distrik:'Tigi Barat',kampung:'Ayatei',tahun_anggaran:'2026',sumber_dana:'DAK',pelaksana:'CONTOH - Penyedia 2',nilai_kontrak:625000000},
{kode:formatJobCode('2026',3),nama:'CONTOH - Pemeliharaan Jalan Kampung Bagou',jenis:'Jalan',distrik:'Tigi Timur',kampung:'Bagou',tahun_anggaran:'2026',sumber_dana:'Otsus',pelaksana:'CONTOH - Penyedia 3',nilai_kontrak:375000000},
{kode:formatJobCode('2026',4),nama:'CONTOH - Pembangunan Jembatan Kampung Diita',jenis:'Jembatan',distrik:'Bowobado',kampung:'Diita',tahun_anggaran:'2026',sumber_dana:'APBN',pelaksana:'CONTOH - Penyedia 4',nilai_kontrak:850000000},
{kode:formatJobCode('2026',5),nama:'CONTOH - Peningkatan Jalan Kampung Idego',jenis:'Jalan',distrik:'Kapiraya',kampung:'Idego',tahun_anggaran:'2026',sumber_dana:'APBD',pelaksana:'CONTOH - Penyedia 5',nilai_kontrak:500000000}
];
const jobs=DB.get('pekerjaan',[]),codes=new Set(jobs.map(r=>String(r.kode||'').trim().toLocaleLowerCase()));
const newJobs=samples.filter(r=>!codes.has(r.kode.toLocaleLowerCase())).slice(0,Math.max(0,5-jobs.length)).map(r=>({id:DB.uid(),...r}));
if(newJobs.length)DB.set('pekerjaan',[...jobs,...newJobs]);
localStorage.setItem(marker,'1');
});
initializeStorage(function migrateWorkDates(){
const data=Object.fromEntries(KEYS.map(key=>[key,DB.get(key)])),next=reconcileWorkDates(data);
if(next.pekerjaan.some((row,index)=>row!==data.pekerjaan[index]))DB.set('pekerjaan',next.pekerjaan);
if(next.monitoring.some((row,index)=>row!==data.monitoring[index]))DB.set('monitoring',next.monitoring)
});
const IDB={db:null,urls:new Map(),pendingUrls:new Map(),async o(){return this.db||(this.db=await new Promise((s,j)=>{const r=indexedDB.open('sidok_foto',1);r.onupgradeneeded=()=>r.result.createObjectStore('foto');r.onsuccess=()=>s(r.result);r.onerror=j}))},
async tx(m,f){
const d=await this.o();
return new Promise((resolve,reject)=>{
const transaction=d.transaction('foto',m),store=transaction.objectStore('foto');
let result;
transaction.oncomplete=()=>resolve(result);
transaction.onerror=()=>reject(transaction.error||new Error('Transaksi penyimpanan foto gagal.'));
transaction.onabort=()=>reject(transaction.error||new Error('Transaksi penyimpanan foto dibatalkan.'));
try{
const request=f(store);
request.onsuccess=()=>{result=request.result};
request.onerror=()=>reject(request.error||new Error('Permintaan penyimpanan foto gagal.'))
}catch(error){
try{transaction.abort()}catch{}
reject(error)
}
})
},
async put(id,b){const result=await this.tx('readwrite',s=>s.put(b,id));this.revoke(id);return result},get(id){return this.tx('readonly',s=>s.get(id))},async del(id){await this.tx('readwrite',s=>s.delete(id));this.revoke(id)},
revoke(id){this.pendingUrls.delete(id);const url=this.urls.get(id);if(url){URL.revokeObjectURL(url);this.urls.delete(id)}},
async url(id){
if(this.urls.has(id))return this.urls.get(id);
if(this.pendingUrls.has(id))return this.pendingUrls.get(id);
const pending=this.get(id).then(blob=>{if(!blob||this.pendingUrls.get(id)!==pending)return'';const url=URL.createObjectURL(blob);this.urls.set(id,url);return url}).finally(()=>{if(this.pendingUrls.get(id)===pending)this.pendingUrls.delete(id)});
this.pendingUrls.set(id,pending);return pending}};
