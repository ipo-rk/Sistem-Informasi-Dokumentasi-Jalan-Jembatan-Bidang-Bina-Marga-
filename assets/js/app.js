const R = location.pathname.includes('/pages/') ? '../' : '';
const NAV = [['MENU UTAMA', [['dashboard', 'Dashboard', 'fa-gauge', 'dashboard.html']]],
['MANAJEMEN DATA', [['pekerjaan', 'Data Pekerjaan', 'fa-road', 'pages/data-pekerjaan.html'], ['dokumentasi', 'Dokumentasi Foto', 'fa-camera', 'pages/dokumentasi-foto.html'], ['monitoring', 'Monitoring Pekerjaan', 'fa-chart-line', 'pages/monitoring.html'], ['arsip', 'Arsip Digital', 'fa-box-archive', 'pages/arsip-digital.html']]],
['PENGELOLAAN', [['referensi', 'Data Referensi', 'fa-database', 'pages/data-referensi.html'], ['laporan', 'Laporan', 'fa-file-lines', 'pages/laporan.html']]],
['SISTEM', [['pengaturan', 'Pengaturan Aplikasi', 'fa-gear', 'pages/pengaturan.html']]]];
const normValue = v => String(v ?? '').trim().toLocaleLowerCase();
const App = {
    mount(key) {
        if (!sessionStorage.sidok_login) { location.href = R + 'index.html'; return }
        document.documentElement.dataset.theme = DB.get('theme', 'light'); const s = DB.get('set', { instansi: 'BIDANG BINA MARGA KAB.DEIYAI' }) || {}; let t = '';
        document.getElementById('side').innerHTML = `<div class="brand"><div class="logo"><img src="${R}Logo.webp" alt="Logo SIDOK-JJ"></div><h4>DINAS PUPR</h4><small data-instansi></small></div>` +
            NAV.map(g => `<div class="nav-g">${g[0]}</div>` + g[1].map(n => { if (n[0] === key) t = n[1]; return `<a class="nav-i ${n[0] === key ? 'on' : ''}" href="${R + n[3]}"><i class="fa ${n[2]}"></i>${n[1]}</a>` }).join('')).join('');
        document.querySelector('#side [data-instansi]').textContent = s.instansi || 'BIDANG BINA MARGA KAB.DEIYAI';
        if (this.settingsListener) window.removeEventListener('sidok:data-change', this.settingsListener);
        this.settingsListener = event => {
            const changedKey = event.detail && event.detail.key;
            if (changedKey === 'set' || changedKey === '*') {
                const settings = DB.get('set', { instansi: 'BIDANG BINA MARGA KAB.DEIYAI' }) || {};
                document.querySelector('#side [data-instansi]').textContent = settings.instansi || 'BIDANG BINA MARGA KAB.DEIYAI';
            }
            if (changedKey === 'theme' || changedKey === '*') document.documentElement.dataset.theme = DB.get('theme', 'light')
        };
        window.addEventListener('sidok:data-change', this.settingsListener);
        document.getElementById('top').innerHTML = `<button class="btn-n" id="mnu" type="button" aria-label="Buka menu" aria-controls="side" aria-expanded="false" onclick="const open=document.getElementById('side').classList.toggle('show');this.setAttribute('aria-expanded',open)"><i class="fa fa-bars"></i></button><h3>${t}</h3><button class="btn-n" type="button" onclick="App.theme()" title="Tema" aria-label="Ubah tema"><i class="fa fa-circle-half-stroke"></i></button><button class="btn-n dn" type="button" onclick="App.out()" aria-label="Keluar"><i class="fa fa-right-from-bracket"></i></button>`
    },
    theme() { const t = DB.get('theme', 'light') === 'light' ? 'dark' : 'light'; DB.set('theme', t); document.documentElement.dataset.theme = t },
    out() { sessionStorage.clear(); location.href = R + 'index.html' }
};
document.addEventListener('alpine:init', () => {
    Alpine.data('crud', cfg => ({
        cfg, key: cfg.key, rows: [], f: {}, open: false, q: '', revision: 0,
        get columns() { return cfg.colsByKey ? cfg.colsByKey[this.key] || [] : cfg.cols || [] },
        init() {
            this.load();
            this.dataListener = event => {
                const key = event.detail && event.detail.key;
                if (key === '*' || KEYS.includes(key)) { this.revision++; this.load() }
            };
            window.addEventListener('sidok:data-change', this.dataListener)
        },
        destroy() { if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener) },
        load() {
            this.rows = DB.get(this.key);
            if (this.key === 'monitoring' && this.open) this.syncWorkDates()
        },
        get list() {
            const q = this.q.toLocaleLowerCase(), relation = cfg.searchRelation;
            return this.rows.filter(row => {
                const linked = relation && DB.get(relation.collection)
                    .find(item => String(item.id) === String(row[relation.field]));
                return `${JSON.stringify(row)} ${linked ? JSON.stringify(linked) : ''}`
                    .toLocaleLowerCase().includes(q)
            })
        },
        opts(f) {
            this.revision;
            if (f.opts === 'kode_pekerjaan') return this.codeOptions();
            if (f.opts === 'pekerjaan') return DB.get('pekerjaan').map(p => ({ v: String(p.id), l: p.kode + ' – ' + p.nama }));
            let rows = DB.get(f.opts);
            if (this.key === 'pekerjaan' && f.k === 'kampung') rows = rows.filter(r => normValue(r.distrik) === normValue(this.f.distrik));
            return rows.map(r => ({ v: r.nama, l: r.nama }))
                .sort((a, b) => a.l.localeCompare(b.l, 'id', { numeric: true, sensitivity: 'base' }))
        },
        codeOptions(includeCurrent = true) {
            const year = String(this.f.tahun_anggaran ?? '').trim();
            if (!/^\d{4}$/.test(year)) return [];
            const jobs = DB.get('pekerjaan');
            const used = new Set(jobs
                .filter(row => String(row.id) !== String(this.f.id))
                .map(row => normValue(row.kode)));
            const options = [];
            for (let sequence = 1; options.length < 20 && sequence <= used.size + 20; sequence++) {
                const code = formatJobCode(year, sequence);
                if (!used.has(normValue(code))) options.push({ v: code, l: code })
            }
            const current = String(this.f.kode ?? '').trim();
            if (includeCurrent && current && !options.some(option => normValue(option.v) === normValue(current)))
                options.unshift({ v: current, l: `${current} (kode saat ini)` });
            return options
        },
        fieldChanged(fl) {
            if (this.key === 'monitoring' && fl.k === 'pekerjaan_id') this.syncWorkDates();
            if (this.key === 'pekerjaan' && fl.k === 'distrik' && this.f.kampung &&
                !DB.get('ref_kampung').some(r => normValue(r.distrik) === normValue(this.f.distrik) && normValue(r.nama) === normValue(this.f.kampung))) this.f.kampung = ''
            if (this.key === 'pekerjaan' && fl.k === 'tahun_anggaran')
                this.f.kode = (this.codeOptions(false)[0] || {}).v || ''
        },
        syncWorkDates() {
            const job = DB.get('pekerjaan').find(row => String(row.id) === String(this.f.pekerjaan_id));
            this.f.tgl_mulai = job ? String(job.tgl_mulai || '') : '';
            this.f.tgl_selesai = job ? String(job.tgl_selesai || '') : ''
        },
        modalClass() {
            if (this.key === 'pekerjaan') return 'modal-columns-3 modal-size-wide';
            if (this.key === 'monitoring') return 'modal-columns-2 modal-size-wide';
            const count = cfg.fields.filter(fl => !fl.only || fl.only === this.key).length;
            return `${count > 1 ? 'modal-columns-2' : 'modal-columns-1'} modal-size-compact`
        },
        fieldClass(fl) { return fl.span ? `span-${fl.span}` : '' },
        isRequired(fl) { return cfg.req.includes(fl.k) && (!fl.only || fl.only === this.key) },
        syncRows(key, matches, changes) {
            const rows = DB.get(key); let changed = false;
            const next = rows.map(r => {
                if (!matches(r)) return r;
                changed = true; return { ...r, ...changes(r) }
            });
            if (changed) DB.set(key, next)
        },
        propagate(old, next) {
            if (this.key === 'pekerjaan') {
                this.syncRows('monitoring', row => String(row.pekerjaan_id) === String(old.id), () => ({
                    tgl_mulai: String(next.tgl_mulai || ''),
                    tgl_selesai: String(next.tgl_selesai || '')
                }))
            } else if (this.key === 'ref_distrik') {
                this.syncRows('ref_kampung', r => normValue(r.distrik) === normValue(old.nama), () => ({ distrik: next.nama }));
                this.syncRows('pekerjaan', r => normValue(r.distrik) === normValue(old.nama), () => ({ distrik: next.nama }))
            } else if (this.key === 'ref_kampung') {
                this.syncRows('pekerjaan', r => normValue(r.distrik) === normValue(old.distrik) && normValue(r.kampung) === normValue(old.nama),
                    () => ({ distrik: next.distrik, kampung: next.nama }))
            } else if (this.key === 'ref_status') {
                this.syncRows('monitoring', r => normValue(r.status) === normValue(old.nama), () => ({ status: next.nama }))
            } else if (this.key === 'ref_tahun') {
                if (normValue(old.nama) === normValue(next.nama)) return;
                const jobs = DB.get('pekerjaan');
                const updatedJobs = jobs.map(job => normValue(job.tahun_anggaran) === normValue(old.nama)
                    ? { ...job, tahun_anggaran: next.nama }
                    : job);
                if (updatedJobs.some((job, index) => job !== jobs[index]))
                    DB.set('pekerjaan', reconcileJobCodes(updatedJobs))
            } else {
                const field = { ref_jenis: 'jenis', ref_sumber_dana: 'sumber_dana' }[this.key];
                if (field) this.syncRows('pekerjaan', r => normValue(r[field]) === normValue(old.nama), () => ({ [field]: next.nama }))
            }
        },
        deleteBlock(r) {
            if (this.key === 'pekerjaan') {
                const monitoring = DB.get('monitoring').filter(x => String(x.pekerjaan_id) === String(r.id)).length;
                const photos = DB.get('dokumentasi').filter(x => String(x.pekerjaan_id) === String(r.id)).length;
                if (monitoring || photos) return `Masih terhubung dengan ${monitoring} data monitoring dan ${photos} dokumentasi foto. Hapus data terkait terlebih dahulu.`;
            }
            if (this.key === 'ref_distrik') {
                const villages = DB.get('ref_kampung').filter(x => normValue(x.distrik) === normValue(r.nama)).length;
                const jobs = DB.get('pekerjaan').filter(x => normValue(x.distrik) === normValue(r.nama)).length;
                if (villages || jobs) return `Distrik ini masih digunakan oleh ${villages} data kampung dan ${jobs} data pekerjaan.`;
            }
            if (this.key === 'ref_kampung' && DB.get('pekerjaan').some(x => normValue(x.distrik) === normValue(r.distrik) && normValue(x.kampung) === normValue(r.nama))) return 'Kampung ini masih digunakan oleh data pekerjaan.';
            const jobField = { ref_jenis: 'jenis', ref_tahun: 'tahun_anggaran', ref_sumber_dana: 'sumber_dana' }[this.key];
            if (jobField && DB.get('pekerjaan').some(x => normValue(x[jobField]) === normValue(r.nama))) return 'Data referensi ini masih digunakan oleh data pekerjaan.';
            if (this.key === 'ref_status' && DB.get('monitoring').some(x => normValue(x.status) === normValue(r.nama))) return 'Status ini masih digunakan oleh data monitoring.';
            return ''
        },
        show(r, c) {
            this.revision;
            const value = r[c.k];
            if (c.lk) {
                const linkedId = c.lkId ? r[c.lkId] : value;
                const linked = DB.get(c.lk).find(row => String(row.id) === String(linkedId));
                if (!linked) return c.lk === 'pekerjaan' ? 'Pekerjaan tidak tersedia' : '-';
                if (c.lkField === 'lokasi')
                    return [linked.kampung, linked.distrik].filter(Boolean).join(' · ') || 'Lokasi belum dicatat';
                if (c.lkField) return linked[c.lkField] || '-';
                return c.lk === 'pekerjaan'
                    ? [linked.kode, linked.nama].filter(Boolean).join(' – ') || String(linked.id)
                    : linked.nama || '-'
            }
            if (value === undefined || value === null || String(value).trim() === '') return '-';
            if (c.fmt === 'currency') {
                const amount = Number(value);
                return Number.isFinite(amount)
                    ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
                    : 'Tidak valid'
            }
            if (c.fmt === 'percent') {
                const progress = Number(value);
                return Number.isFinite(progress) && progress >= 0 && progress <= 100 ? `${progress}%` : 'Tidak valid'
            }
            return value
        },
        add() {
            this.f = {};
            this.open = true;
            if (this.key === 'monitoring') this.syncWorkDates()
        },
        edit(r) {
            this.f = { ...r };
            this.open = true;
            if (this.key === 'monitoring') this.syncWorkDates()
        },
        save() {
            const required = cfg.req.filter(k => this.isRequired(cfg.fields.find(x => x.k === k) || { k }));
            if (required.some(k => !String(this.f[k] ?? '').trim())) return Swal.fire('Lengkapi data', 'Kolom bertanda * wajib diisi', 'warning');
            if (typeof this.f.nama === 'string') this.f.nama = this.f.nama.trim();
            if (typeof this.f.kode === 'string') this.f.kode = this.f.kode.trim();
            if (this.key === 'monitoring') this.syncWorkDates();
            if (this.key === 'ref_tahun' && !/^\d{4}$/.test(String(this.f.nama ?? '').trim()))
                return Swal.fire('Tahun tidak valid', 'Tahun anggaran harus terdiri dari empat angka, misalnya 2026.', 'warning');
            if (this.key === 'pekerjaan') {
                const codeYear = /^JJ-(\d{4})-/i.exec(String(this.f.kode ?? '').trim());
                if (codeYear && codeYear[1] !== String(this.f.tahun_anggaran ?? '').trim())
                    return Swal.fire('Kode tidak sesuai', 'Tahun pada kode pekerjaan harus sama dengan tahun anggaran.', 'warning');
                for (const [field, label] of [['tgl_mulai', 'Tanggal mulai'], ['tgl_selesai', 'Tanggal selesai']]) {
                    if (this.f[field] && !validISODate(this.f[field]))
                        return Swal.fire('Tanggal tidak valid', `${label} pekerjaan tidak valid.`, 'warning')
                }
                if (this.f.tgl_mulai && this.f.tgl_selesai && this.f.tgl_selesai < this.f.tgl_mulai)
                    return Swal.fire('Tanggal tidak valid', 'Tanggal selesai pekerjaan tidak boleh lebih awal dari tanggal mulai.', 'warning');
                this.f.tgl_mulai = String(this.f.tgl_mulai || '');
                this.f.tgl_selesai = String(this.f.tgl_selesai || '')
            }
            if (this.key === 'pekerjaan' && this.f.nilai_kontrak !== undefined && this.f.nilai_kontrak !== '' &&
                (!Number.isFinite(Number(this.f.nilai_kontrak)) || Number(this.f.nilai_kontrak) < 0))
                return Swal.fire('Nilai tidak valid', 'Nilai kontrak harus berupa angka nol atau lebih.', 'warning');
            if (this.key === 'monitoring') {
                if (this.f.progres !== undefined && this.f.progres !== '' && (!Number.isFinite(Number(this.f.progres)) || Number(this.f.progres) < 0 || Number(this.f.progres) > 100))
                    return Swal.fire('Progres tidak valid', 'Progres harus berada di antara 0 dan 100 persen.', 'warning');
                if (this.f.tgl_mulai && this.f.tgl_selesai && this.f.tgl_selesai < this.f.tgl_mulai)
                    return Swal.fire('Tanggal tidak valid', 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'warning')
            }
            const a = DB.get(this.key), oldIndex = this.f.id ? a.findIndex(x => x.id === this.f.id) : -1;
            if (this.f.id && oldIndex < 0) return Swal.fire('Data tidak ditemukan', 'Muat ulang halaman sebelum menyimpan perubahan.', 'warning');
            const duplicate = a.some(x => x.id !== this.f.id && (
                this.key === 'pekerjaan' ? normValue(x.kode) === normValue(this.f.kode) :
                this.key === 'monitoring' ? String(x.pekerjaan_id) === String(this.f.pekerjaan_id) :
                this.key === 'ref_kampung' ? normValue(x.nama) === normValue(this.f.nama) && normValue(x.distrik) === normValue(this.f.distrik) :
                this.key.startsWith('ref_') && normValue(x.nama) === normValue(this.f.nama)
            ));
            if (duplicate) return Swal.fire('Data sudah ada', 'Kode, nama referensi, atau pekerjaan monitoring tersebut sudah terdaftar.', 'warning');
            if (this.key === 'pekerjaan') {
                const references = [
                    ['jenis', 'ref_jenis', true],
                    ['tahun_anggaran', 'ref_tahun', true],
                    ['distrik', 'ref_distrik', false],
                    ['sumber_dana', 'ref_sumber_dana', false]
                ];
                for (const [field, key, required] of references) {
                    if (!this.f[field] && !required) continue;
                    if (!DB.get(key).some(row => normValue(row.nama) === normValue(this.f[field])))
                        return Swal.fire('Referensi tidak valid', `${field === 'tahun_anggaran' ? 'Tahun anggaran' : field === 'sumber_dana' ? 'Sumber dana' : field === 'jenis' ? 'Jenis pekerjaan' : 'Distrik'} tidak lagi tersedia. Muat ulang pilihan lalu coba lagi.`, 'warning');
                }
            }
            if (this.key === 'monitoring') {
                if (!DB.get('pekerjaan').some(row => String(row.id) === String(this.f.pekerjaan_id)))
                    return Swal.fire('Pekerjaan tidak tersedia', 'Pilih pekerjaan yang masih terdaftar, lalu coba lagi.', 'warning');
                if (!DB.get('ref_status').some(row => normValue(row.nama) === normValue(this.f.status)))
                    return Swal.fire('Status tidak tersedia', 'Pilih status yang masih terdaftar, lalu coba lagi.', 'warning');
            }
            if (this.key === 'pekerjaan' && this.f.kampung &&
                !DB.get('ref_kampung').some(x => normValue(x.nama) === normValue(this.f.kampung) && normValue(x.distrik) === normValue(this.f.distrik)))
                return Swal.fire('Kampung tidak sesuai', 'Pilih kampung yang berada di distrik pekerjaan.', 'warning');
            if (this.key === 'ref_kampung' && !DB.get('ref_distrik').some(x => normValue(x.nama) === normValue(this.f.distrik)))
                return Swal.fire('Distrik tidak valid', 'Pilih distrik yang terdaftar terlebih dahulu.', 'warning');
            const old = oldIndex >= 0 ? a[oldIndex] : null;
            if (old) a[oldIndex] = { ...this.f }; else { this.f.id = DB.uid(); a.push({ ...this.f }) }
            DB.set(this.key, a);
            if (old) this.propagate(old, this.f);
            this.load(); this.open = false; Swal.fire({ icon: 'success', title: 'Tersimpan', timer: 900, showConfirmButton: false })
        },
        async del(r) {
            const blocked = this.deleteBlock(r);
            if (blocked) return Swal.fire('Data masih digunakan', blocked, 'warning');
            if (!(await Swal.fire({ title: 'Hapus data?', icon: 'warning', showCancelButton: true })).isConfirmed) return;
            DB.set(this.key, DB.get(this.key).filter(x => x.id !== r.id)); this.load()
        },
        tab(k) { this.key = k; this.q = ''; this.load() }
    }));
    Alpine.data('pengaturan', () => ({
        s: DB.get('set', { instansi: 'BIDANG BINA MARGA' }) || { instansi: 'BIDANG BINA MARGA' },
        init() {
            this.dataListener = event => {
                const key = event.detail && event.detail.key;
                if (key === 'set' || key === '*') this.s = DB.get('set', { instansi: 'BIDANG BINA MARGA' }) || { instansi: 'BIDANG BINA MARGA' }
            };
            window.addEventListener('sidok:data-change', this.dataListener)
        },
        destroy() { if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener) },
        save() {
            const instansi = String(this.s.instansi || '').trim();
            if (!instansi) return Swal.fire('Nama bidang wajib diisi', 'Masukkan nama bidang sebelum menyimpan.', 'warning');
            this.s = { ...this.s, instansi };
            DB.set('set', this.s);
            Swal.fire({ icon: 'success', title: 'Tersimpan', timer: 900, showConfirmButton: false })
        },
        async imp(e) {
            const file = e.target.files[0]; if (!file) return;
            try {
                const result = await ExcelDB.import(file);
                if (result.skippedDocumentation) await Swal.fire('Import selesai sebagian', 'Data foto tidak diimpor karena file Excel tidak menyertakan berkas foto.', 'warning');
                else await Swal.fire('Berhasil', 'Database Excel diimpor', 'success')
            } catch (error) { await Swal.fire('Import gagal', error.message || 'Periksa isi file Excel.', 'error') }
            finally { e.target.value = '' }
        },
        exportDb() {
            try { ExcelDB.export() } catch (error) { return Swal.fire('Ekspor gagal', error.message || 'File Excel tidak dapat dibuat.', 'error') }
        },
        backup() {
            try {
                const data = {};
                KEYS.forEach(key => data[key] = DB.get(key));
                data.set = DB.get('set', { instansi: 'BIDANG BINA MARGA' });
                const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = 'SIDOK-JJ-backup.json';
                anchor.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000)
            } catch (error) {
                return Swal.fire('Backup gagal', error.message || 'File backup tidak dapat dibuat.', 'error')
            }
        },
        async restore(e) {
            const file = e.target.files[0]; if (!file) return;
            try {
                const o = JSON.parse(await file.text()), keys = KEYS.filter(k => Object.prototype.hasOwnProperty.call(o, k));
                if (!keys.length) throw new Error('File tidak berisi data SIDOK-JJ.');
                const data = Object.fromEntries(KEYS.map(k => [k, DB.get(k)]));
                keys.forEach(k => {
                    if (!Array.isArray(o[k])) throw new Error(`Data ${k} harus berupa daftar.`);
                    data[k] = o[k].map(row => {
                        if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`Ada baris tidak valid pada data ${k}.`);
                        const id = String(k === 'dokumentasi' ? row.id || row.id_foto || DB.uid() : row.id || DB.uid());
                        return { ...row, id, ...(k === 'dokumentasi' ? { id_foto: id } : {}) }
                    })
                });
                let skippedDocumentation = false;
                if (keys.includes('dokumentasi')) {
                    const available = await Promise.all(data.dokumentasi.map(row => IDB.get(row.id)));
                    if (available.some(blob => !blob)) { data.dokumentasi = []; skippedDocumentation = true }
                }
                if (keys.includes('pekerjaan')) data.pekerjaan = reconcileJobCodes(data.pekerjaan);
                const scheduled = reconcileWorkDates(data);
                const schedulesChanged = {
                    pekerjaan: scheduled.pekerjaan.some((row, index) => row !== data.pekerjaan[index]),
                    monitoring: scheduled.monitoring.some((row, index) => row !== data.monitoring[index])
                };
                data.pekerjaan = scheduled.pekerjaan;
                data.monitoring = scheduled.monitoring;
                const errors = DataIntegrity.validate(data);
                if (errors.length) throw new Error(errors[0]);
                keys.forEach(k => DB.set(k, data[k]));
                ['pekerjaan', 'monitoring'].forEach(k => {
                    if (schedulesChanged[k] && !keys.includes(k)) DB.set(k, data[k])
                });
                if (o.set && typeof o.set === 'object' && !Array.isArray(o.set)) DB.set('set', o.set);
                if (skippedDocumentation) await Swal.fire('Restore selesai sebagian', 'Foto tidak termasuk file backup, sehingga data dokumentasi foto tidak dipulihkan.', 'warning');
                else await Swal.fire('Berhasil', 'Data dipulihkan', 'success')
            } catch (error) { await Swal.fire('Restore gagal', error.message || 'Periksa isi file backup.', 'error') }
            finally { e.target.value = '' }
        },
        async reset() {
            if (!(await Swal.fire({ title: 'Hapus SEMUA data?', text: 'Data tabel dan seluruh foto lokal akan dihapus permanen.', icon: 'warning', showCancelButton: true })).isConfirmed) return;
            try {
                if (IDB.urls.size) IDB.urls.forEach(url => URL.revokeObjectURL(url));
                IDB.urls.clear();
                IDB.pendingUrls.clear();
                await IDB.tx('readwrite', store => store.clear());
                localStorage.clear();
                localStorage.setItem('sidok_seeded', '1');
                localStorage.setItem('sidok_sample_data_v1', '1');
                window.dispatchEvent(new CustomEvent('sidok:data-change', { detail: { key: '*' } }));
                location.href = R + 'index.html'
            } catch (error) {
                await Swal.fire('Reset gagal', error.message || 'Penyimpanan lokal tidak dapat dibersihkan.', 'error')
            }
        }
    }))
});
