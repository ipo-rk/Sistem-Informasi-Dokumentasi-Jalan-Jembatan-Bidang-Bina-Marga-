document.addEventListener('alpine:init', () => Alpine.data('arsip', () => ({
    rows: [],
    q: '',
    th: '',
    ds: '',
    init() {
        this.load();
        this.dataListener = event => {
            const key = event.detail && event.detail.key;
            if (key === '*' || key === 'pekerjaan' || key === 'dokumentasi') this.load()
        };
        window.addEventListener('sidok:data-change', this.dataListener)
    },
    destroy() { if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener) },
    get orphanCount() { return this.rows.filter(row => !row.linked).length },
    load() {
        const jobs = DB.get('pekerjaan');
        const photos = DB.get('dokumentasi');
        const currentIds = new Set(photos.map(photo => String(photo.id)));
        this.rows.forEach(row => { if (!currentIds.has(String(row.id))) IDB.revoke(row.id) });
        this.rows = photos.map(photo => {
            const job = jobs.find(item => String(item.id) === String(photo.pekerjaan_id));
            const stage = String(photo.tahap || '').trim().toLocaleLowerCase();
            return {
                ...photo,
                tahap: stage === 'sebelum' ? 'Sebelum' : stage === 'setelah' ? 'Setelah' : photo.tahap,
                linked: Boolean(job),
                pk: job ? job.nama || '-' : 'Pekerjaan tidak tersedia',
                tahun: job ? String(job.tahun_anggaran || 'Tidak diketahui') : 'Tidak diketahui',
                distrik: job ? job.distrik || '-' : 'Relasi pekerjaan tidak valid',
                kampung: job ? job.kampung || '' : ''
            }
        })
    },
    get tahun() { return [...new Set(this.rows.map(row => row.tahun))].sort((a, b) => String(b).localeCompare(String(a), undefined, { numeric: true })) },
    get distrik() { return [...new Set(this.rows.map(row => row.distrik))].sort((a, b) => String(a).localeCompare(String(b))) },
    get groups() {
        const query = this.q.trim().toLocaleLowerCase(), grouped = new Map();
        this.rows.filter(row =>
            (!this.th || row.tahun === this.th) &&
            (!this.ds || String(row.distrik).toLocaleLowerCase() === this.ds.toLocaleLowerCase()) &&
            JSON.stringify(row).toLocaleLowerCase().includes(query)
        ).forEach(row => {
            if (!grouped.has(row.tahun)) grouped.set(row.tahun, []);
            grouped.get(row.tahun).push(row)
        });
        return [...grouped.entries()].sort(([a], [b]) => b.localeCompare(a, 'id', { numeric: true }))
            .map(([tahun, items]) => ({ tahun, items }))
    },
    async dl(row) {
        let url;
        try {
            const blob = await IDB.get(row.id);
            if (!blob) return Swal.fire('Foto tidak tersedia', 'Berkas foto tidak ditemukan di penyimpanan lokal.', 'warning');
            url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = row.nama_file || `${row.pk}-${row.tahap}-${row.tanggal}.jpg`;
            anchor.click()
        } catch (error) {
            await Swal.fire('Unduhan gagal', error.message || 'Berkas foto tidak dapat dibaca.', 'error')
        } finally {
            if (url) setTimeout(() => URL.revokeObjectURL(url), 1000)
        }
    }
})));
