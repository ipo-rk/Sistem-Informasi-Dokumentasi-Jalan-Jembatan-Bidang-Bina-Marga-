const ExcelDB={
export(name='SIDOK-JJ-Database.xlsx'){
const wb=XLSX.utils.book_new();
KEYS.forEach(k=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(DB.get(k)),k.toUpperCase()));
XLSX.writeFile(wb,name)
},
async import(file){
if(!file)throw new Error('Pilih file Excel terlebih dahulu.');
const wb=XLSX.read(await file.arrayBuffer()),data={},imported=[];
KEYS.forEach(k=>data[k]=DB.get(k));
KEYS.forEach(k=>{
const sheet=wb.Sheets[k.toUpperCase()];
if(!sheet)return;
const rows=XLSX.utils.sheet_to_json(sheet,{defval:''});
if(!Array.isArray(rows))throw new Error(`Sheet ${k.toUpperCase()} tidak valid.`);
data[k]=rows.map(row=>{
const id=String(k==='dokumentasi'?(row.id||row.id_foto||DB.uid()):(row.id||DB.uid()));
return{...row,id,...(k==='dokumentasi'?{id_foto:id}:{})}
});
imported.push(k)
});
if(!imported.length)throw new Error('Tidak ditemukan sheet data SIDOK-JJ pada file.');
let skippedDocumentation=false;
if(imported.includes('dokumentasi')){
const available=await Promise.all(data.dokumentasi.map(row=>IDB.get(row.id)));
if(available.some(blob=>!blob)){data.dokumentasi=DB.get('dokumentasi');imported.splice(imported.indexOf('dokumentasi'),1);skippedDocumentation=true}
}
if(imported.includes('pekerjaan'))data.pekerjaan=reconcileJobCodes(data.pekerjaan);
const scheduled=reconcileWorkDates(data);
const schedulesChanged={pekerjaan:scheduled.pekerjaan.some((row,index)=>row!==data.pekerjaan[index]),monitoring:scheduled.monitoring.some((row,index)=>row!==data.monitoring[index])};
data.pekerjaan=scheduled.pekerjaan;data.monitoring=scheduled.monitoring;
const errors=DataIntegrity.validate(data);
if(errors.length)throw new Error(errors[0]);
imported.forEach(k=>DB.set(k,data[k]));
['pekerjaan','monitoring'].forEach(k=>{if(schedulesChanged[k]&&!imported.includes(k))DB.set(k,data[k])});
return{imported,skippedDocumentation}
}
};
