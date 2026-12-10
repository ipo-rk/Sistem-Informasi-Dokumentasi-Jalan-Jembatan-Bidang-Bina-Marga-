# SIDOK-JJ

Sistem Informasi Dokumentasi Jalan dan Jembatan – Bidang Bina Marga, Dinas PUPR Kabupaten Deiyai, Papua Tengah.
Frontend only, tabel di LocalStorage, foto di IndexedDB, UI Neumorphism. Instalasi pada browser/perangkat baru membuat referensi dan lima pekerjaan contoh untuk simulasi CRUD.
Jalankan: buka index.html (butuh internet untuk CDN). Login demo: admin / admin123.
Database Excel: Pengaturan > Export/Import. Berkas foto disimpan di IndexedDB dan tidak ikut dalam ekspor database Excel atau Backup JSON. Ekspor Laporan Excel menyertakan pratinjau foto terbaru untuk setiap tahap pada sheet `RINCIAN`, serta seluruh foto pada sheet `FOTO DOKUMENTASI`; foto harus tersedia di browser lokal. Ekspor PDF memakai kop PUPR Kabupaten Deiyai, logo instansi, ringkasan, tabel terfilter dengan header berulang, nomor halaman, dan area pengesahan kosong untuk dilengkapi. Kolom `Foto Sebelum` dan `Foto Setelah` di PDF menampilkan foto terbaru pada tiap tahap jika berkasnya tersedia. Tombol `Cetak` memakai tata letak browser A4 landscape dengan kop resmi dan foto terbaru per tahap; berkas foto harus tersedia di IndexedDB browser tersebut.

Integrasi data: Monitoring dan Dokumentasi terhubung ke Pekerjaan melalui `pekerjaan_id`; Dashboard, Arsip, dan Laporan membaca data pekerjaan melalui ID tersebut. Tanggal mulai dan selesai disimpan sebagai jadwal utama di Pekerjaan, lalu terisi otomatis dan hanya-baca pada Monitoring; perubahan jadwal menyinkronkan data monitoring terkait. Tanggal selesai tidak boleh lebih awal dari tanggal mulai. Penghapusan pekerjaan diblokir selama data terkait masih ada. Laporan menandai relasi yang rusak dan menyertakan rincian ID-nya pada sheet `RELASI TIDAK VALID`. Kampung harus dipilih sesuai distrik; perubahan nama referensi diterapkan ke data terkait. Satu data monitoring berlaku untuk setiap pekerjaan.

Kode pekerjaan dibuat otomatis dalam format `JJ-YYYY-NNN`, dengan nomor urut berdasarkan tahun anggaran; pilihan yang sudah digunakan tidak ditampilkan. Tahun anggaran pada referensi harus berupa empat angka. Jika tahun anggaran referensi diubah, kode pekerjaan terkait dibuat ulang secara berurutan tanpa menimpa kode lain; kode lama yang tahunnya tidak cocok diperbaiki saat aplikasi dibuka atau saat data pekerjaan diimpor.

Perubahan data diperbarui pada halaman dan tab SIDOK-JJ lain di browser yang sama. Data tetap tersimpan lokal dan tidak tersinkron otomatis ke perangkat lain; tabel dapat dipindah melalui Ekspor/Impor, tetapi file foto IndexedDB harus dipindahkan terpisah. Foto contoh tidak dibuat otomatis agar dokumentasi simulasi tidak disalahartikan sebagai foto lapangan. Reset Semua Data menghapus tabel dan foto serta tidak membuat ulang data contoh secara otomatis.

<!-- Jika Judulnya di ubah / judul yang sesuai-->

Optimalisasi Pengelolaan Dokumentasi Foto Sebelum dan Sesudah Pekerjaan Jalan dan Jembatan Berbasis Aplikasi Web dengan Fitur Impor dan Ekspor Excel pada Bidang Bina Marga Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Deiyai, Provinsi Papua Tengah
