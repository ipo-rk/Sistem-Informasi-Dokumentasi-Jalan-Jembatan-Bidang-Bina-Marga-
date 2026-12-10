document.addEventListener('alpine:init', () => Alpine.data('dok', () => ({
    rows: [],
    pk: [],
    photoUrls: {},
    cmp: '',
    filterJob: '',
    q: '',
    galleryOpen: false,
    file: null,
    editingId: '',
    loadVersion: 0,
    loadError: '',
    f: { pekerjaan_id: '', tahap: 'Sebelum', tanggal: '', keterangan: '' },
    today() {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        return now.toISOString().slice(0, 10)
    },
    init() {
        this.resetForm();
        this.load();
        this.dataListener = event => {
            const key = event.detail && event.detail.key;
            if (key === '*' || key === 'pekerjaan' || key === 'dokumentasi') this.load()
        };
        window.addEventListener('sidok:data-change', this.dataListener)
    },
    destroy() {
        this.loadVersion++;
        if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener);
        this.rows.forEach(row => IDB.revoke(row.id))
    },
    get filteredRows() {
        const query = this.q.trim().toLocaleLowerCase();
        return this.rows.filter(row =>
            (!this.filterJob || String(row.pekerjaan_id) === String(this.filterJob)) &&
            (!query || `${row.jobKode} ${row.jobNama} ${row.lokasi} ${row.tahap} ${row.tanggal} ${row.keterangan}`.toLocaleLowerCase().includes(query))
        )
    },
    get orphanCount() { return this.rows.filter(row => !row.linked).length },
    get stats() {
        return {
            total: this.rows.length,
            sebelum: this.rows.filter(row => row.tahap === 'Sebelum').length,
            setelah: this.rows.filter(row => row.tahap === 'Setelah').length
        }
    },
    async load() {
        const version = ++this.loadVersion;
        const jobs = DB.get('pekerjaan');
        const photos = DB.get('dokumentasi');
        const currentIds = new Set(photos.map(row => String(row.id)));
        this.rows.forEach(row => { if (!currentIds.has(String(row.id))) IDB.revoke(row.id) });
        this.pk = jobs.slice().sort((a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true, sensitivity: 'base' }));
        const jobById = new Map(jobs.map(job => [String(job.id), job]));
        this.rows = photos.map(photo => {
            const job = jobById.get(String(photo.pekerjaan_id));
            const stage = String(photo.tahap || '').trim().toLocaleLowerCase();
            return {
                ...photo,
                tahap: stage === 'sebelum' ? 'Sebelum' : stage === 'setelah' ? 'Setelah' : photo.tahap,
                linked: Boolean(job),
                jobKode: job ? job.kode || '-' : 'Pekerjaan tidak tersedia',
                jobNama: job ? job.nama || '-' : 'Relasi pekerjaan tidak ditemukan',
                lokasi: job ? [job.kampung, job.distrik, job.tahun_anggaran].filter(Boolean).join(' · ') || 'Lokasi tidak dicatat' : 'Data pekerjaan sudah tidak tersedia'
            }
        }).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.id).localeCompare(String(a.id)));
        if (!this.pk.some(job => String(job.id) === String(this.cmp))) this.cmp = '';

        const urls = {};
        try {
            await Promise.all(this.rows.map(async row => {
                const url = await IDB.url(row.id);
                if (url) urls[row.id] = url
            }));
            if (version === this.loadVersion) {
                this.photoUrls = urls;
                this.loadError = ''
            }
        } catch (error) {
            if (version === this.loadVersion) {
                this.photoUrls = urls;
                this.loadError = `Penyimpanan foto tidak dapat dibaca: ${error.message || 'kesalahan IndexedDB.'}`;
                console.error('Gagal memuat foto dokumentasi.', error)
            }
        }
    },
    validDate(value) {
        const date = String(value ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
        const parsed = new Date(`${date}T00:00:00Z`);
        return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    },
    dateLabel(value) {
        const date = String(value || '');
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
        return match ? `${match[3]}/${match[2]}/${match[1]}` : date || 'Tanggal tidak tersedia'
    },
    jobLabel(id) {
        const job = this.pk.find(row => String(row.id) === String(id));
        return job ? `${job.kode || '-'} – ${job.nama || '-'}` : 'Pekerjaan tidak tersedia'
    },
    ba(stage) {
        return this.rows.find(row =>
            String(row.pekerjaan_id) === String(this.cmp) &&
            String(row.tahap || '').trim().toLocaleLowerCase() === stage.toLocaleLowerCase()
        )
    },
    photoUrl(stage) {
        const row = this.ba(stage);
        return row ? this.photoUrls[row.id] || '' : ''
    },
    resetForm() {
        this.editingId = '';
        this.file = null;
        this.f = { pekerjaan_id: '', tahap: 'Sebelum', tanggal: this.today(), keterangan: '' };
        if (this.$refs && this.$refs.file) this.$refs.file.value = ''
    },
    cancelEdit() { this.resetForm() },
    edit(row) {
        const current = DB.get('dokumentasi').find(item => String(item.id) === String(row.id));
        if (!current) return Swal.fire('Dokumentasi tidak ditemukan', 'Muat ulang halaman sebelum mengedit data.', 'warning');
        this.editingId = String(current.id);
        this.f = {
            pekerjaan_id: String(current.pekerjaan_id || ''),
            tahap: String(current.tahap || '').trim().toLocaleLowerCase() === 'setelah' ? 'Setelah' : 'Sebelum',
            tanggal: current.tanggal || '',
            keterangan: current.keterangan || ''
        };
        this.file = null;
        if (this.$refs && this.$refs.file) this.$refs.file.value = '';
        document.getElementById('photo-job').focus()
    },
    async save() {
        const jobs = DB.get('pekerjaan');
        const job = jobs.find(item => String(item.id) === String(this.f.pekerjaan_id));
        if (!job) return Swal.fire('Pekerjaan tidak tersedia', 'Pilih pekerjaan yang masih terdaftar untuk menautkan foto.', 'warning');
        const stage = String(this.f.tahap || '').trim().toLocaleLowerCase();
        if (!['sebelum', 'setelah'].includes(stage))
            return Swal.fire('Tahap tidak valid', 'Pilih tahap Sebelum atau Setelah.', 'warning');
        if (!this.validDate(this.f.tanggal))
            return Swal.fire('Tanggal tidak valid', 'Masukkan tanggal dokumentasi yang valid.', 'warning');
        if (this.file && (!this.file.type || !this.file.type.startsWith('image/')))
            return Swal.fire('File tidak valid', 'Pilih berkas gambar untuk dokumentasi.', 'warning');
        if (!this.editingId && !this.file)
            return Swal.fire('Lengkapi data', 'Pilih file foto sebelum menyimpan dokumentasi baru.', 'warning');

        const currentRows = DB.get('dokumentasi');
        const existing = this.editingId
            ? currentRows.find(item => String(item.id) === String(this.editingId))
            : null;
        if (this.editingId && !existing)
            return Swal.fire('Dokumentasi tidak ditemukan', 'Data ini sudah berubah atau dihapus. Muat ulang halaman.', 'warning');

        const replacesPhoto = Boolean(this.file);
        const nextId = replacesPhoto || !existing ? DB.uid() : String(existing.id);
        let newPhotoStored = false;
        try {
            if (replacesPhoto) {
                await IDB.put(nextId, this.file);
                newPhotoStored = true
            }
            const metadata = {
                ...(existing || {}),
                id: nextId,
                id_foto: nextId,
                pekerjaan_id: String(job.id),
                tahap: stage === 'sebelum' ? 'Sebelum' : 'Setelah',
                tanggal: this.f.tanggal,
                keterangan: String(this.f.keterangan || '').trim(),
                nama_file: replacesPhoto ? this.file.name : existing.nama_file
            };
            const nextRows = existing
                ? currentRows.map(item => String(item.id) === String(existing.id) ? metadata : item)
                : [...currentRows, metadata];
            DB.set('dokumentasi', nextRows)
        } catch (error) {
            let cleanupError;
            if (newPhotoStored) {
                try { await IDB.del(nextId) } catch (failure) { cleanupError = failure }
            }
            const message = cleanupError
                ? `${error.message || 'Metadata dokumentasi gagal disimpan.'} Foto sementara juga gagal dibersihkan: ${cleanupError.message || 'kesalahan penyimpanan.'}`
                : error.message || 'Perubahan tidak dapat disimpan.';
            return Swal.fire('Gagal menyimpan dokumentasi', message, 'error')
        }

        let cleanupError;
        if (existing && replacesPhoto) {
            try { await IDB.del(existing.id) } catch (error) { cleanupError = error }
        }
        this.resetForm();
        await this.load();
        if (cleanupError) {
            await Swal.fire('Data tersimpan', `Metadata dan foto baru berhasil disimpan, tetapi foto lama tidak dapat dibersihkan: ${cleanupError.message || 'kesalahan penyimpanan.'}`, 'warning');
            return
        }
        await Swal.fire({ icon: 'success', title: existing ? 'Perubahan tersimpan' : 'Foto tersimpan', timer: 900, showConfirmButton: false })
    },
    async download(row) {
        let url;
        try {
            const blob = await IDB.get(row.id);
            if (!blob) return Swal.fire('Foto tidak tersedia', 'Berkas foto tidak ditemukan di penyimpanan lokal.', 'warning');
            url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = String(row.nama_file || `${row.jobKode}-${row.tahap}-${row.tanggal}.jpg`).replace(/[<>:"/\\|?*\x00-\x1F]/g, '-');
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove()
        } catch (error) {
            await Swal.fire('Unduhan gagal', error.message || 'Berkas foto tidak dapat dibaca.', 'error')
        } finally {
            if (url) setTimeout(() => URL.revokeObjectURL(url), 1000)
        }
    },
    async del(row) {
        if (!(await Swal.fire({ title: 'Hapus dokumentasi?', text: `${row.jobKode} · ${row.tahap} · ${this.dateLabel(row.tanggal)}`, icon: 'warning', showCancelButton: true })).isConfirmed) return;
        const rows = DB.get('dokumentasi');
        const current = rows.find(item => String(item.id) === String(row.id));
        if (!current) return Swal.fire('Dokumentasi tidak ditemukan', 'Data ini sudah dihapus atau berubah.', 'warning');
        try {
            DB.set('dokumentasi', rows.filter(item => String(item.id) !== String(row.id)))
        } catch (error) {
            return Swal.fire('Gagal menghapus foto', error.message || 'Metadata dokumentasi tidak dapat diperbarui.', 'error')
        }
        try {
            await IDB.del(row.id);
            await this.load()
        } catch (error) {
            let rollbackError;
            try { DB.set('dokumentasi', rows) } catch (failure) { rollbackError = failure }
            const message = rollbackError
                ? `${error.message || 'Berkas foto tidak dapat dihapus.'} Metadata juga gagal dipulihkan: ${rollbackError.message || 'kesalahan penyimpanan.'}`
                : error.message || 'Berkas foto tidak dapat dihapus.';
            await Swal.fire('Gagal menghapus foto', message, 'error')
        }
    }
})));
