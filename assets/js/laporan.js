const excelPhotoThumbnail = async (blob, maxDimension = 640) => {
    if (typeof createImageBitmap !== 'function') throw new Error('Browser ini tidak mendukung pemrosesan foto untuk Excel.');
    const bitmap = await createImageBitmap(blob);
    try {
        const scale = Math.min(1, maxDimension / bitmap.width, maxDimension / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Kanvas foto tidak dapat dibuat.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return { base64: canvas.toDataURL('image/jpeg', 0.82), extension: 'jpeg', width: canvas.width, height: canvas.height }
    } finally {
        bitmap.close()
    }
};

const loadPdfLogo = src => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
        const scale = Math.min(1, 512 / image.naturalWidth, 512 / image.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
            reject(new Error('Kanvas logo laporan tidak dapat dibuat.'));
            return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height })
    };
    image.onerror = () => reject(new Error(`Logo laporan tidak dapat dimuat: ${src}`));
    image.src = src
});

document.addEventListener('alpine:init', () => Alpine.data('lap', () => ({
    jobs: [],
    monitoring: [],
    documentation: [],
    year: '',
    district: '',
    status: '',
    q: '',
    revision: 0,
    printing: false,
    printPhotoUrls: {},
    normalize(value) { return String(value ?? '').trim().toLocaleLowerCase() },
    init() {
        this.load();
        this.dataListener = event => {
            const key = event.detail && event.detail.key;
            if (key === '*' || ['pekerjaan', 'monitoring', 'dokumentasi', 'ref_status'].includes(key)) {
                this.revision++;
                this.load()
            }
        };
        window.addEventListener('sidok:data-change', this.dataListener)
    },
    destroy() { if (this.dataListener) window.removeEventListener('sidok:data-change', this.dataListener) },
    load() {
        this.jobs = DB.get('pekerjaan');
        this.monitoring = DB.get('monitoring');
        this.documentation = DB.get('dokumentasi')
    },
    get years() {
        return [...new Set(this.jobs.map(x => String(x.tahun_anggaran || '')).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))
    },
    get districts() {
        const values = this.jobs.map(x => String(x.distrik || '')).filter(Boolean);
        return values.filter((value, index) => values.findIndex(item => this.normalize(item) === this.normalize(value)) === index).sort()
    },
    get statusOptions() {
        this.revision;
        const values = ['Belum dimonitor', ...DB.get('ref_status').map(x => x.nama), ...this.monitoring.map(x => x.status)]
            .filter(value => value !== undefined && value !== null && String(value).trim())
            .map(String);
        return values.filter((value, index) => values.findIndex(item => this.normalize(item) === this.normalize(value)) === index)
    },
    get completedStatus() {
        this.revision;
        const status = DB.get('ref_status').find(x => x.key === 'completed') || DB.get('ref_status').find(x => this.normalize(x.nama) === 'selesai');
        return status ? status.nama : 'Selesai'
    },
    get orphaned() {
        const jobIds = new Set(this.jobs.map(job => String(job.id)));
        return {
            monitoring: this.monitoring.filter(row => !jobIds.has(String(row.pekerjaan_id))).length,
            documentation: this.documentation.filter(row => !jobIds.has(String(row.pekerjaan_id))).length
        }
    },
    get rows() {
        const query = this.q.trim().toLocaleLowerCase();
        return this.jobs.map(job => {
            const monitor = this.monitoring.find(x => String(x.pekerjaan_id) === String(job.id));
            const photos = this.documentation.filter(x => String(x.pekerjaan_id) === String(job.id));
            const progress = monitor && monitor.progres !== '' && monitor.progres !== undefined && monitor.progres !== null ? Number(monitor.progres) : null;
            return {
                id: job.id,
                kode: job.kode || '-',
                nama: job.nama || '-',
                distrik: job.distrik || '-',
                kampung: job.kampung || '-',
                tahun: String(job.tahun_anggaran || '-'),
                tgl_mulai: String(job.tgl_mulai || ''),
                tgl_selesai: String(job.tgl_selesai || ''),
                nilaiKontrak: job.nilai_kontrak,
                status: monitor ? monitor.status : 'Belum dimonitor',
                progres: Number.isFinite(progress) ? progress : null,
                fotoSebelum: photos.filter(x => this.normalize(x.tahap) === 'sebelum').length,
                fotoSetelah: photos.filter(x => this.normalize(x.tahap) === 'setelah').length,
                monitored: Boolean(monitor)
            }
        }).filter(row =>
            (!this.year || row.tahun === this.year) &&
            (!this.district || this.normalize(row.distrik) === this.normalize(this.district)) &&
            (!this.status || this.normalize(row.status) === this.normalize(this.status)) &&
            (!query || `${row.kode} ${row.nama} ${row.distrik} ${row.kampung} ${row.status} ${row.tahun}`.toLocaleLowerCase().includes(query))
        )
    },
    latestPhoto(row, stage) {
        return this.documentation
            .filter(photo =>
                String(photo.pekerjaan_id) === String(row.id) &&
                this.normalize(photo.tahap) === this.normalize(stage)
            )
            .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))[0] || null
    },
    photoUrl(row, stage) {
        const photo = this.latestPhoto(row, stage);
        return photo ? this.printPhotoUrls[String(photo.id)] || '' : ''
    },
    get totals() {
        const rows = this.rows;
        const linkedPhotos = rows.reduce((sum, row) => sum + row.fotoSebelum + row.fotoSetelah, 0);
        const filtersActive = Boolean(this.year || this.district || this.status || this.q.trim());
        return {
            pekerjaan: rows.length,
            monitoring: rows.filter(x => x.monitored).length,
            selesai: rows.filter(x => this.normalize(x.status) === this.normalize(this.completedStatus)).length,
            foto: linkedPhotos + (filtersActive ? 0 : this.orphaned.documentation)
        }
    },
    get yearly() {
        const grouped = new Map();
        this.rows.forEach(row => {
            if (!grouped.has(row.tahun)) grouped.set(row.tahun, { tahun: row.tahun, pekerjaan: 0, monitoring: 0, selesai: 0, sebelum: 0, setelah: 0 });
            const summary = grouped.get(row.tahun);
            summary.pekerjaan++;
            if (row.monitored) summary.monitoring++;
            if (this.normalize(row.status) === this.normalize(this.completedStatus)) summary.selesai++;
            summary.sebelum += row.fotoSebelum;
            summary.setelah += row.fotoSetelah
        });
        return [...grouped.values()].sort((a, b) => a.tahun.localeCompare(b.tahun, 'id', { numeric: true }))
    },
    clearFilters() { this.year = ''; this.district = ''; this.status = ''; this.q = '' },
    async xls() {
        if (typeof ExcelJS === 'undefined')
            return Swal.fire('Ekspor tidak tersedia', 'Pustaka Excel bergambar belum dimuat. Periksa koneksi internet lalu coba lagi.', 'error');
        try {
            const workbook = new ExcelJS.Workbook();
            workbook.creator = 'SIDOK-JJ';
            const imageIds = new Map();
            const getImageId = async photo => {
                const id = String(photo.id);
                if (imageIds.has(id)) return imageIds.get(id);
                const blob = await IDB.get(photo.id);
                if (!blob) throw new Error(`Foto dengan ID ${photo.id} tidak ditemukan pada penyimpanan lokal.`);
                let image;
                try {
                    image = await excelPhotoThumbnail(blob)
                } catch (error) {
                    throw new Error(`Foto dengan ID ${photo.id} gagal diproses: ${error.message || 'format gambar tidak valid.'}`)
                }
                const imageId = workbook.addImage(image);
                imageIds.set(id, imageId);
                return imageId
            };
            const addSheet = (name, headers, rows, widths) => {
                const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
                sheet.columns = headers.map((header, index) => ({ header, key: `c${index}`, width: widths[index] }));
                sheet.addRows(rows);
                sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
                const header = sheet.getRow(1);
                header.height = 26;
                header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF243969' } };
                header.alignment = { vertical: 'middle', wrapText: true };
                sheet.eachRow((row, rowNumber) => {
                    if (rowNumber > 1) {
                        row.alignment = { vertical: 'middle', wrapText: true };
                        if (rowNumber % 2 === 0)
                            row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F6FA' } }
                    }
                });
                return sheet
            };
            const reportRows = this.rows;
            const detail = reportRows.map(row => [
                row.kode, row.nama, row.distrik, row.kampung, row.tahun, row.tgl_mulai, row.tgl_selesai, row.status,
                row.progres === null ? '' : row.progres, row.fotoSebelum, '', row.fotoSetelah, ''
            ]);
            const detailSheet = addSheet('RINCIAN',
                ['Kode', 'Pekerjaan', 'Distrik', 'Kampung', 'Tahun', 'Tanggal Mulai', 'Tanggal Selesai', 'Status', 'Progres (%)', 'Foto Sebelum (jumlah)', 'Pratinjau Sebelum', 'Foto Setelah (jumlah)', 'Pratinjau Setelah'],
                detail, [20, 42, 20, 20, 12, 14, 14, 20, 14, 18, 18, 18, 18]);
            const summary = this.yearly.map(row => [
                row.tahun, row.pekerjaan, row.monitoring, row.selesai, row.sebelum, row.setelah
            ]);
            addSheet('REKAP TAHUN',
                ['Tahun', 'Pekerjaan', 'Monitoring', 'Selesai', 'Foto Sebelum', 'Foto Setelah'],
                summary, [16, 16, 16, 16, 20, 20]);

            const jobIds = new Set(this.jobs.map(job => String(job.id)));
            const invalidRelations = [
                ...this.monitoring.filter(row => !jobIds.has(String(row.pekerjaan_id))).map(row => [
                    'Monitoring', row.id, row.pekerjaan_id, row.status || '', row.progres ?? '',
                    row.tgl_mulai || row.tgl_selesai || '', row.catatan || ''
                ]),
                ...this.documentation.filter(row => !jobIds.has(String(row.pekerjaan_id))).map(row => [
                    'Dokumentasi', row.id, row.pekerjaan_id, row.tahap || '', '',
                    row.tanggal || '', row.keterangan || ''
                ])
            ];
            addSheet('RELASI TIDAK VALID',
                ['Modul', 'ID', 'Pekerjaan_ID', 'Status/Tahap', 'Progres (%)', 'Tanggal', 'Keterangan'],
                invalidRelations, [18, 24, 28, 20, 16, 18, 40]);

            const visibleJobIds = new Set(reportRows.map(row => String(row.id)));
            const filtersActive = Boolean(this.year || this.district || this.status || this.q.trim());
            const photos = this.documentation
                .filter(row => !filtersActive || visibleJobIds.has(String(row.pekerjaan_id)))
                .slice()
                .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
            const photosByJob = new Map();
            photos.forEach(photo => {
                const jobId = String(photo.pekerjaan_id);
                if (!photosByJob.has(jobId)) photosByJob.set(jobId, []);
                photosByJob.get(jobId).push(photo)
            });
            for (const [index, row] of reportRows.entries()) {
                const jobPhotos = photosByJob.get(String(row.id)) || [];
                const before = jobPhotos.find(photo => String(photo.tahap || '').trim().toLocaleLowerCase() === 'sebelum');
                const after = jobPhotos.find(photo => String(photo.tahap || '').trim().toLocaleLowerCase() === 'setelah');
                if (!before && !after) continue;
                detailSheet.getRow(index + 2).height = 68;
                if (before) {
                    const imageId = await getImageId(before);
                    detailSheet.addImage(imageId, { tl: { col: 10, row: index + 1 }, ext: { width: 90, height: 58 } })
                }
                if (after) {
                    const imageId = await getImageId(after);
                    detailSheet.addImage(imageId, { tl: { col: 12, row: index + 1 }, ext: { width: 90, height: 58 } })
                }
            }
            const photoSheet = addSheet('FOTO DOKUMENTASI',
                ['Kode', 'Pekerjaan', 'Distrik', 'Kampung', 'Tahun', 'Tahap', 'Tanggal', 'Keterangan', 'ID Foto', 'Pekerjaan_ID', 'Foto'],
                [], [20, 42, 20, 20, 12, 16, 16, 40, 26, 28, 24]);
            if (!photos.length) {
                photoSheet.addRow(['Tidak ada foto dokumentasi untuk filter yang dipilih.'])
            } else {
                const jobById = new Map(this.jobs.map(job => [String(job.id), job]));
                for (const photo of photos) {
                    const imageId = await getImageId(photo);
                    const job = jobById.get(String(photo.pekerjaan_id));
                    const stage = String(photo.tahap || '').trim().toLocaleLowerCase();
                    const row = photoSheet.addRow([
                        job ? job.kode || '-' : 'Pekerjaan tidak tersedia',
                        job ? job.nama || '-' : 'Relasi pekerjaan tidak valid',
                        job ? job.distrik || '-' : '-',
                        job ? job.kampung || '-' : '-',
                        job ? job.tahun_anggaran || '-' : '-',
                        stage === 'sebelum' ? 'Sebelum' : stage === 'setelah' ? 'Setelah' : photo.tahap || '-',
                        photo.tanggal || '',
                        photo.keterangan || '',
                        photo.id,
                        photo.pekerjaan_id || '',
                        ''
                    ]);
                    row.height = 68;
                    photoSheet.addImage(imageId, {
                        tl: { col: 10, row: row.number - 1 },
                        ext: { width: 120, height: 78 }
                    })
                }
            }

            const buffer = await workbook.xlsx.writeBuffer();
            const url = URL.createObjectURL(new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            }));
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'Laporan-SIDOK-JJ.xlsx';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (error) {
            console.error('Gagal mengekspor laporan Excel bergambar.', error);
            await Swal.fire('Ekspor gagal', error.message || 'Laporan Excel bergambar tidak dapat dibuat.', 'error')
        }
    },
    async print() {
        try {
            this.printing = true;
            const photoUrls = {};
            for (const row of this.rows) {
                for (const stage of ['Sebelum', 'Setelah']) {
                    const photo = this.latestPhoto(row, stage);
                    if (!photo) continue;
                    const url = await IDB.url(photo.id);
                    if (!url) throw new Error(`Foto dengan ID ${photo.id} tidak ditemukan pada penyimpanan lokal.`);
                    photoUrls[String(photo.id)] = url
                }
            }
            this.printPhotoUrls = photoUrls;
            await this.$nextTick();
            const images = [...this.$el.querySelectorAll('.report-detail-photo')].filter(image => image.getAttribute('src'));
            await Promise.all(images.map(image => image.decode()));
            window.print()
        } catch (error) {
            console.error('Gagal menyiapkan cetak laporan.', error);
            await Swal.fire('Cetak gagal', error.message || 'Laporan tidak dapat disiapkan untuk dicetak.', 'error')
        } finally {
            this.printing = false
        }
    },
    async pdf() {
        if (!window.jspdf || !window.jspdf.jsPDF)
            return Swal.fire('Ekspor tidak tersedia', 'Pustaka PDF belum dimuat. Periksa koneksi internet lalu coba lagi.', 'error');
        try {
            const [puprLogo, regencyLogo] = await Promise.all([
                loadPdfLogo('../Logo.webp'),
                loadPdfLogo('../logo-kabupaten.png')
            ]);
            const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth(), pageHeight = doc.internal.pageSize.getHeight();
            const margin = 14, contentWidth = pageWidth - margin * 2;
            const widths = [8, 20, 45, 34, 11, 17, 17, 25, 22, 15, 24, 24];
            const headers = ['No', 'Kode', 'Nama Pekerjaan', 'Lokasi', 'Tahun', 'Mulai', 'Selesai', 'Nilai Kontrak', 'Status', 'Progres', 'Foto Sebelum', 'Foto Setelah'];
            const tableWidth = widths.reduce((sum, width) => sum + width, 0);
            const tableX = (pageWidth - tableWidth) / 2;
            const rows = this.rows;
            const photosByJob = new Map();
            this.documentation.slice()
                .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))
                .forEach(photo => {
                    const jobId = String(photo.pekerjaan_id);
                    if (!photosByJob.has(jobId)) photosByJob.set(jobId, {});
                    const stage = this.normalize(photo.tahap);
                    const photos = photosByJob.get(jobId);
                    if (stage === 'sebelum' && !photos.before) photos.before = photo;
                    if (stage === 'setelah' && !photos.after) photos.after = photo
                });
            const imageById = new Map();
            const loadPhotoImage = async photo => {
                if (!photo) return null;
                const id = String(photo.id);
                if (imageById.has(id)) return imageById.get(id);
                const blob = await IDB.get(photo.id);
                if (!blob) throw new Error(`Foto dengan ID ${photo.id} tidak ditemukan pada penyimpanan lokal.`);
                let image;
                try {
                    image = await excelPhotoThumbnail(blob, 320)
                } catch (error) {
                    throw new Error(`Foto dengan ID ${photo.id} gagal diproses: ${error.message || 'format gambar tidak valid.'}`)
                }
                imageById.set(id, image);
                return image
            };
            const rowImages = [];
            for (const row of rows) {
                const photos = photosByJob.get(String(row.id)) || {};
                rowImages.push({
                    before: await loadPhotoImage(photos.before),
                    after: await loadPhotoImage(photos.after)
                })
            }
            const printedAt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
            const filterText = `Tahun Anggaran: ${this.year || 'Semua'}  |  Distrik: ${this.district || 'Semua'}  |  Status: ${this.status || 'Semua'}`;
            const addLogo = (logo, x, y, maxWidth, maxHeight) => {
                const scale = Math.min(maxWidth / logo.width, maxHeight / logo.height);
                const width = logo.width * scale, height = logo.height * scale;
                doc.addImage(logo.data, 'PNG', x + (maxWidth - width) / 2, y + (maxHeight - height) / 2, width, height)
            };
            const drawInstitutionHeader = includeSummary => {
                addLogo(puprLogo, margin, 7, 20, 22);
                addLogo(regencyLogo, pageWidth - margin - 20, 7, 20, 22);
                const center = pageWidth / 2;
                doc.setTextColor(25, 35, 55);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(10);
                doc.text('PEMERINTAH KABUPATEN DEIYAI', center, 11, { align: 'center' });
                doc.setFontSize(9.5);
                doc.text('DINAS PEKERJAAN UMUM DAN PENATAAN RUANG', center, 17, { align: 'center' });
                doc.setFontSize(10);
                doc.text('BIDANG BINA MARGA', center, 23, { align: 'center' });
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.text('PROVINSI PAPUA TENGAH', center, 28, { align: 'center' });
                doc.setDrawColor(35, 53, 84);
                doc.setLineWidth(0.7);
                doc.line(margin, 33, pageWidth - margin, 33);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(13);
                doc.text('LAPORAN MONITORING PEKERJAAN', center, 41, { align: 'center' });
                doc.setFontSize(9);
                doc.text('JALAN DAN JEMBATAN', center, 46, { align: 'center' });
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.5);
                doc.text(filterText, margin, 52);
                doc.text(`Pencarian: ${this.q.trim() || '-'}`, margin, 57);
                doc.text(`Dicetak: ${printedAt}`, pageWidth - margin, 57, { align: 'right' });
                if (!includeSummary) return 62;
                const summary = [
                    ['TOTAL PEKERJAAN', this.totals.pekerjaan],
                    ['SUDAH DIMONITOR', this.totals.monitoring],
                    ['PEKERJAAN SELESAI', this.totals.selesai],
                    ['TOTAL DOKUMENTASI', this.totals.foto]
                ];
                const gap = 3, cardWidth = (contentWidth - gap * (summary.length - 1)) / summary.length;
                summary.forEach((item, index) => {
                    const x = margin + index * (cardWidth + gap);
                    doc.setFillColor(244, 247, 251);
                    doc.setDrawColor(216, 223, 233);
                    doc.roundedRect(x, 60, cardWidth, 16, 1.5, 1.5, 'FD');
                    doc.setTextColor(85, 98, 120);
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(6.5);
                    doc.text(item[0], x + 3, 66);
                    doc.setTextColor(31, 51, 82);
                    doc.setFontSize(11);
                    doc.text(String(item[1]), x + 3, 73)
                });
                if (this.orphaned.monitoring || this.orphaned.documentation) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(7);
                    doc.setTextColor(150, 75, 35);
                    doc.text(`Perhatian: ${this.orphaned.monitoring} monitoring dan ${this.orphaned.documentation} dokumentasi tanpa relasi pekerjaan valid.`, margin, 81)
                }
                return 85
            };
            const drawTableHeader = y => {
                let x = tableX;
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7);
                headers.forEach((label, index) => {
                    doc.setFillColor(35, 53, 84);
                    doc.setDrawColor(255, 255, 255);
                    doc.rect(x, y, widths[index], 9, 'FD');
                    doc.setTextColor(255, 255, 255);
                    doc.text(doc.splitTextToSize(label, widths[index] - 2), x + widths[index] / 2, y + 3.5, { align: 'center' });
                    x += widths[index]
                });
                return y + 9
            };
            const formatDate = value => {
                if (!validISODate(value)) return '-';
                const [year, month, day] = value.split('-');
                return `${day}/${month}/${year}`
            };
            let y = drawTableHeader(drawInstitutionHeader(true));
            if (!rows.length) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9);
                doc.setTextColor(85, 98, 120);
                doc.text('Tidak ada pekerjaan yang sesuai dengan filter laporan.', pageWidth / 2, y + 10, { align: 'center' });
                y += 20
            } else {
                rows.forEach((row, index) => {
                    const amount = row.nilaiKontrak === '' || row.nilaiKontrak === null || row.nilaiKontrak === undefined
                        ? null
                        : Number(row.nilaiKontrak);
                    const cells = [
                        String(index + 1),
                        row.kode,
                        row.nama,
                        [row.kampung, row.distrik].filter(value => value && value !== '-').join(' / ') || '-',
                        row.tahun,
                        formatDate(row.tgl_mulai),
                        formatDate(row.tgl_selesai),
                        Number.isFinite(amount) ? `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)}` : '-',
                        row.status,
                        row.progres === null ? '-' : `${row.progres}%`,
                        rowImages[index].before ? '' : '-',
                        rowImages[index].after ? '' : '-'
                    ];
                    const lines = cells.map((value, cellIndex) => doc.splitTextToSize(String(value), widths[cellIndex] - 4));
                    const hasPhoto = Boolean(rowImages[index].before || rowImages[index].after);
                    const rowHeight = Math.max(hasPhoto ? 18 : 8, ...lines.map(value => value.length * 3.2 + 3));
                    if (y + rowHeight > pageHeight - 17) {
                        doc.addPage();
                        y = drawTableHeader(drawInstitutionHeader(false))
                    }
                    let x = tableX;
                    const completed = this.normalize(row.status) === this.normalize(this.completedStatus);
                    const statusFill = completed ? [226, 242, 231] : this.normalize(row.status) === 'berjalan' ? [255, 245, 220] : [239, 242, 247];
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(7);
                    lines.forEach((value, cellIndex) => {
                        doc.setFillColor(index % 2 ? 248 : 255, index % 2 ? 250 : 255, index % 2 ? 253 : 255);
                        if (cellIndex === 8) doc.setFillColor(...statusFill);
                        doc.setDrawColor(207, 215, 226);
                        doc.rect(x, y, widths[cellIndex], rowHeight, 'FD');
                        doc.setTextColor(37, 48, 66);
                        const align = [0, 4, 5, 6, 9, 10, 11].includes(cellIndex) ? 'center' : cellIndex === 7 ? 'right' : 'left';
                        const textX = align === 'center' ? x + widths[cellIndex] / 2 : align === 'right' ? x + widths[cellIndex] - 2 : x + 2;
                        const photo = cellIndex === 10 ? rowImages[index].before : cellIndex === 11 ? rowImages[index].after : null;
                        if (photo) {
                            const scale = Math.min((widths[cellIndex] - 2) / photo.width, (rowHeight - 2) / photo.height);
                            const imageWidth = photo.width * scale, imageHeight = photo.height * scale;
                            doc.addImage(photo.base64, 'JPEG', x + (widths[cellIndex] - imageWidth) / 2, y + (rowHeight - imageHeight) / 2, imageWidth, imageHeight)
                        } else if (value) {
                            doc.text(value, textX, y + 3.4, { align, lineHeightFactor: 1.05 })
                        }
                        x += widths[cellIndex]
                    });
                    y += rowHeight
                })
            }
            if (y + 40 > pageHeight - 16) {
                doc.addPage();
                y = drawInstitutionHeader(false) + 7
            } else {
                y += 7
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(35, 53, 84);
            doc.text('PENGESAHAN', pageWidth / 2, y, { align: 'center' });
            const signatureY = y + 6, leftX = margin + 30, rightX = pageWidth - margin - 30;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.text('Mengetahui,', leftX, signatureY, { align: 'center' });
            doc.text('Deiyai, __________________', rightX, signatureY, { align: 'center' });
            doc.text('Kepala Bidang Bina Marga', leftX, signatureY + 5, { align: 'center' });
            doc.text('Penyusun Laporan', rightX, signatureY + 5, { align: 'center' });
            doc.setDrawColor(80, 90, 105);
            doc.line(leftX - 28, signatureY + 23, leftX + 28, signatureY + 23);
            doc.line(rightX - 28, signatureY + 23, rightX + 28, signatureY + 23);
            doc.setFontSize(7);
            doc.text('Nama / NIP', leftX, signatureY + 27, { align: 'center' });
            doc.text('Nama / NIP', rightX, signatureY + 27, { align: 'center' });
            const pageCount = doc.internal.getNumberOfPages();
            for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
                doc.setPage(pageNumber);
                doc.setDrawColor(210, 217, 227);
                doc.setLineWidth(0.3);
                doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7);
                doc.setTextColor(95, 105, 120);
                doc.text('SIDOK-JJ | Bidang Bina Marga | Kabupaten Deiyai', margin, pageHeight - 7);
                doc.text(`Halaman ${pageNumber} dari ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' })
            }
            doc.save('Laporan-Monitoring-SIDOK-JJ.pdf')
        } catch (error) {
            console.error('Gagal membuat laporan PDF resmi.', error);
            await Swal.fire('Ekspor PDF gagal', error.message || 'Laporan PDF tidak dapat dibuat.', 'error')
        }
    }
})));
