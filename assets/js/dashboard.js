const compareBudgetYears = (left, right) => {
    const leftIsYear = /^\d{4}$/.test(left);
    const rightIsYear = /^\d{4}$/.test(right);
    if (leftIsYear && rightIsYear) return Number(left) - Number(right);
    if (leftIsYear !== rightIsYear) return leftIsYear ? -1 : 1;
    return left.localeCompare(right, 'id', { numeric: true, sensitivity: 'base' })
};
const dashboardChartInstances = new WeakMap();

document.addEventListener('alpine:init', () => Alpine.data('dash', () => ({
    s: { pek: 0, foto: 0, sel: 0, belum: 0, monitored: 0, unmonitored: 0, sebelum: 0, setelah: 0 },
    recent: [],
    recentJobs: [],
    chartHasData: false,
    chartError: '',
    chartRevision: 0,
    get statCards() {
        return [
            { key: 'jobs', label: 'Total Pekerjaan', value: this.s.pek, note: 'Terdaftar di SIDOK-JJ', icon: 'fa-road', tone: 'tone-blue' },
            { key: 'monitoring', label: 'Sudah Dimonitor', value: this.s.monitored, note: `${this.s.unmonitored} belum dimonitor`, icon: 'fa-chart-line', tone: 'tone-amber' },
            { key: 'completed', label: 'Telah Selesai', value: this.s.sel, note: `${this.s.belum} belum selesai`, icon: 'fa-circle-check', tone: 'tone-green' },
            { key: 'photos', label: 'Foto Dokumentasi', value: this.s.foto, note: `${this.s.sebelum} sebelum · ${this.s.setelah} setelah`, icon: 'fa-camera', tone: 'tone-violet' }
        ]
    },
    init() {
        this.refresh();
        this.dataListener = event => {
            const key = event.detail && event.detail.key;
            if (key === '*' || key === 'theme' || KEYS.includes(key)) this.refresh()
        };
        window.addEventListener('sidok:data-change', this.dataListener)
    },
    destroy() {
        this.chartRevision++;
        if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener);
        const chart = dashboardChartInstances.get(this.$el);
        if (chart) {
            chart.destroy();
            dashboardChartInstances.delete(this.$el)
        }
    },
    statusClass(status, completedName) {
        const normalized = String(status || '').trim().toLocaleLowerCase();
        if (normalized === completedName) return 'is-complete';
        if (normalized === 'belum dimonitor') return 'is-unmonitored';
        if (normalized === 'berjalan') return 'is-progress';
        return 'is-planned'
    },
    refresh() {
        const jobs = DB.get('pekerjaan'), docs = DB.get('dokumentasi'), statuses = DB.get('ref_status');
        const jobById = new Map(jobs.map(job => [String(job.id), job]));
        const monitoring = new Map(DB.get('monitoring').map(row => [String(row.pekerjaan_id), row]));
        const completed = statuses.find(row => row.key === 'completed') ||
            statuses.find(row => String(row.nama || '').trim().toLocaleLowerCase() === 'selesai');
        const completedName = completed ? String(completed.nama || 'Selesai').trim().toLocaleLowerCase() : 'selesai';
        const monitoredCount = jobs.filter(job => monitoring.has(String(job.id))).length;
        const done = jobs.filter(job =>
            String((monitoring.get(String(job.id)) || {}).status || '').trim().toLocaleLowerCase() === completedName
        ).length;
        const before = docs.filter(row => String(row.tahap || '').trim().toLocaleLowerCase() === 'sebelum').length;
        const after = docs.filter(row => String(row.tahap || '').trim().toLocaleLowerCase() === 'setelah').length;
        this.s = {
            pek: jobs.length,
            foto: docs.length,
            sel: done,
            belum: jobs.length - done,
            monitored: monitoredCount,
            unmonitored: jobs.length - monitoredCount,
            sebelum: before,
            setelah: after
        };
        this.recent = docs.slice()
            .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.id).localeCompare(String(a.id)))
            .slice(0, 5)
            .map(row => {
                const stage = String(row.tahap || '').trim().toLocaleLowerCase();
                const job = jobById.get(String(row.pekerjaan_id));
                return {
                    ...row,
                    tahap: stage === 'sebelum' ? 'Sebelum' : stage === 'setelah' ? 'Setelah' : row.tahap,
                    nama: job ? job.nama || '-' : 'Pekerjaan tidak tersedia',
                    jobKode: job ? job.kode || '-' : 'Relasi pekerjaan tidak valid',
                    lokasi: job ? [job.kampung, job.distrik].filter(Boolean).join(' · ') : ''
                }
            });
        this.recentJobs = jobs.slice()
            .sort((a, b) =>
                compareBudgetYears(String(b.tahun_anggaran || ''), String(a.tahun_anggaran || '')) ||
                String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true, sensitivity: 'base' })
            )
            .slice(0, 7)
            .map(job => {
                const monitor = monitoring.get(String(job.id));
                const status = monitor ? String(monitor.status || 'Status tidak tersedia') : 'Belum dimonitor';
                return {
                    ...job,
                    lokasi: [job.kampung, job.distrik].filter(Boolean).join(' · ') || 'Lokasi belum dicatat',
                    status,
                    statusClass: this.statusClass(status, completedName)
                }
            });

        const validYears = new Set(DB.get('ref_tahun')
            .map(row => String(row.nama ?? '').trim())
            .filter(year => /^\d{4}$/.test(year)));
        const byYear = new Map();
        jobs.forEach(job => {
            const rawYear = String(job.tahun_anggaran ?? '').trim();
            const year = validYears.has(rawYear) ? rawYear : 'Tidak diketahui';
            byYear.set(year, (byYear.get(year) || 0) + 1)
        });
        const labels = [...byYear.keys()].sort(compareBudgetYears);
        const values = labels.map(year => byYear.get(year));
        this.chartHasData = labels.length > 0;
        this.chartError = '';
        const revision = ++this.chartRevision;

        this.$nextTick(() => {
            if (revision !== this.chartRevision) return;
            const chart = dashboardChartInstances.get(this.$el);
            if (!labels.length) {
                if (chart) {
                    chart.destroy();
                    dashboardChartInstances.delete(this.$el)
                }
                return
            }
            if (typeof Chart === 'undefined') {
                this.chartError = 'Grafik tidak tersedia karena Chart.js gagal dimuat. Periksa koneksi internet, lalu muat ulang halaman.';
                console.error(this.chartError);
                return
            }

            const canvas = this.$refs.c;
            if (!canvas || !canvas.isConnected) {
                this.chartError = 'Area grafik tidak tersedia. Muat ulang halaman untuk mencoba kembali.';
                console.error(this.chartError);
                return
            }

            const styles = getComputedStyle(document.documentElement);
            const textColor = styles.getPropertyValue('--tx').trim() || '#44516b';
            try {
                if (chart && chart.canvas !== canvas) {
                    chart.destroy();
                    dashboardChartInstances.delete(this.$el)
                }
                const currentChart = dashboardChartInstances.get(this.$el);
                if (!currentChart) {
                    dashboardChartInstances.set(this.$el, new Chart(canvas, {
                        type: 'bar',
                        data: {
                            labels,
                            datasets: [{
                                label: 'Jumlah pekerjaan',
                                data: values,
                                backgroundColor: '#4c6ef5',
                                hoverBackgroundColor: '#364fc7',
                                borderRadius: 8,
                                borderSkipped: false,
                                maxBarThickness: 48
                            }]
                        },
                        options: {
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                                legend: { display: false },
                                tooltip: {
                                    callbacks: {
                                        label: context => `${context.parsed.y} pekerjaan`
                                    }
                                }
                            },
                            scales: {
                                x: {
                                    grid: { display: false },
                                    ticks: { color: textColor },
                                    title: { display: true, text: 'Tahun anggaran', color: textColor }
                                },
                                y: {
                                    beginAtZero: true,
                                    ticks: { precision: 0, color: textColor },
                                    grid: { color: 'rgba(133, 146, 168, .25)' },
                                    title: { display: true, text: 'Jumlah pekerjaan', color: textColor }
                                }
                            }
                        }
                    }));
                    return
                }

                currentChart.data.labels = labels;
                currentChart.data.datasets[0].data = values;
                const textOptions = currentChart.options.scales;
                textOptions.x.ticks.color = textColor;
                textOptions.x.title.color = textColor;
                textOptions.y.ticks.color = textColor;
                textOptions.y.title.color = textColor;
                currentChart.update()
            } catch (error) {
                const failedChart = dashboardChartInstances.get(this.$el);
                if (failedChart) {
                    failedChart.destroy();
                    dashboardChartInstances.delete(this.$el)
                }
                this.chartError = `Grafik gagal ditampilkan: ${error.message || 'terjadi kesalahan saat membuat grafik.'}`;
                console.error('Gagal memperbarui grafik pekerjaan per tahun anggaran.', error)
            }
        })
    }
})));
