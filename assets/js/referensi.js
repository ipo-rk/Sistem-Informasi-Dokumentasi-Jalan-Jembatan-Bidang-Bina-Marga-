const CFG={key:'ref_distrik',title:'Data Referensi',req:['nama','distrik'],tabs:{ref_distrik:'Distrik',ref_kampung:'Kampung',ref_jenis:'Jenis Pekerjaan',ref_tahun:'Tahun Anggaran',ref_sumber_dana:'Sumber Dana',ref_status:'Status'},
colsByKey:{
ref_distrik:[{k:'nama',l:'Nama Distrik'}],
ref_kampung:[{k:'nama',l:'Nama Kampung'},{k:'distrik',l:'Distrik'}],
ref_jenis:[{k:'nama',l:'Jenis Pekerjaan'}],
ref_tahun:[{k:'nama',l:'Tahun Anggaran'}],
ref_sumber_dana:[{k:'nama',l:'Sumber Dana'}],
ref_status:[{k:'nama',l:'Status'}]
},
fields:[{k:'nama',l:'Nama'},{k:'distrik',l:'Distrik',opts:'ref_distrik',only:'ref_kampung'}]};
