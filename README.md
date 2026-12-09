# Demo Bimbel Himawari

Demo interaktif berbahasa Indonesia untuk meninjau rancangan sistem manajemen Bimbel Himawari.

## Buka demo

Buka `index.html` di browser modern. Untuk mencoba kamera, jalankan server lokal dari folder project lalu buka `http://localhost:4173/`.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Beranda publik memuat program belajar dan formulir **Daftar siswa baru**. Formulir demo masuk ke antrean **Pendaftaran** saat dibuka dari browser dan alamat lokal yang sama. Klik **Masuk** atau **Lihat demo** untuk membuka pintu masuk demo.

Dari halaman **Masuk demo Himawari**, pilih Owner, Admin, Pengajar, atau Siswa. Gunakan menu profil → **Keluar** untuk kembali ke pilihan peran. Pada peran Pengajar, buka **Jadwal Mengajar** untuk kalender pribadi dan **Kelas & Tim → Tim pengajar** untuk melihat jadwal rekan. Jadwal rekan terbuka sebagai kalender tim. Untuk contoh Miss Zahra, pilih **Masuk sebagai Miss Zahra**, lalu buka **Jadwal mengajar → Referensi Miss Zahra**. Ringkasan referensi memuat 36 entri Senin–Sabtu. Kode peserta menyamarkan nama dari catatan asal. Entri referensi tidak mencatat absensi atau fee.

- **Owner** melihat jumlah siswa aktif, antrean penempatan, kelas yang perlu jadwal, pembagian pengajar dan ruang, serta Admin aktif dari Ringkasan. Laporan bulanan memiliki pilihan periode tersendiri. Keuangan memuat pembayaran dan penggajian. Laporan bulanan Owner, data staf, serta cadangan hanya tersedia untuk Owner.
- **Admin** mengurus kelas, jadwal, absensi, pendaftaran, data siswa, poin, laporan orang tua, dan pencatatan pembayaran. Dari menu Siswa, gunakan tab untuk berpindah antarfitur.
- **Admin → Beranda kerja** membuka agenda dan antrean tugas. **Siswa → Pendaftaran** memuat penempatan. **Kelas & jadwal** memuat kalender, daftar kelas dan tim pengajar. **Pembayaran** memuat penagihan massal.
- **Pengajar → Dashboard** menunjukkan kelas berikutnya, agenda hari ini dan tujuh hari ke depan, QR pribadi, dan progres sesi. Di **Rekap Mengajar**, pengajar bisa melihat status sesi sendiri, pembagian Siang dan Malam, serta extra jam. Dari **Detail** kelas, pengajar bisa membaca kehadiran siswa di sesi tersebut.
- **Owner → Pengaturan → Akses Admin** bisa menambah akun, membuka aktivitas kerja, dan mencabut akses. Dari detail pendaftaran, Owner dapat menugaskan Admin. Pekerjaan muncul di antrean Admin dan kembali ke antrean bersama jika aksesnya dicabut.

## Alur yang bisa dicoba

- Di **Kelas → Buat kelas**, pilih program, jenjang, pengajar, dan anggota. Kapasitas awal 12 untuk reguler dan 6 untuk UTBK. Atur dua pertemuan mingguan dan periksa pratinjau sebelum menerbitkan. Gunakan pengajar utama atau pilih pengajar per pertemuan. Buka **Jadwal kelas → Beban mingguan** untuk melihat pembagian pengajar dan ruang. Pola tetap berulang dan demo menyiapkan pertemuan mendatang otomatis ketika dibuka. Sistem memeriksa benturan pengajar, siswa, dan ruang. Demo baru langsung berisi 520 siswa fiktif, lengkap dengan kelas, jadwal, tagihan periode contoh dan riwayat absensi. Browser dengan versi lama menerima tambahan data tanpa menghapus perubahan yang sudah dibuat.
- Di **Kelas → Ubah pola pasca-try out**, masukkan tanggal try out internal dan tanggal mulai yang lebih akhir. Jadwal baru mulai pada tanggal berlaku. Sesi sebelum tanggal berlaku serta pertemuan yang sudah memiliki absensi, reschedule, atau pengajar pengganti tetap tersimpan.
- **Jadwal Mengajar** menyediakan kalender Senin–Minggu, pilihan harian, dan filter shift. Di **Kelas & Tim → Kelas saya**, buka daftar anggota untuk sesi yang ditugaskan. Di tab **Tim pengajar**, cari rekan berdasarkan nama atau program untuk membuka kalender kerjanya.
- **Pendaftaran → Aktifkan siswa** menawarkan kelas yang sesuai dan masih punya tempat. Atur anggota melalui **Kelas → Kelola siswa**. Perubahan diterapkan ke pertemuan mendatang yang absensinya belum terbuka dan belum terkait reschedule. **Jadwal Kelas** menampilkan agenda harian pengajar, dengan filter jenjang dan pengajar.
- **Absensi → Per kelas** menunjukkan QR aktif, status pengajar, dan jumlah siswa hadir. Filter **Perlu dicek** menemukan sesi yang QR-nya telah ditutup dan pengajarnya belum tercatat hadir atau belum ada siswa yang hadir. Buka **Lihat absensi** untuk memeriksa waktu scan atau mencatat koreksi.
- Siswa dan pengajar bisa punya beberapa program pada profil masing-masing. Jadwal mencatat peserta, program, ruang, pengajar, dan shift **Siang** atau **Malam**. Durasi reguler otomatis 90 menit, khusus Bahasa Inggris 60 menit. Siswa bisa dijadwalkan maksimal dua sesi reguler per program dalam satu minggu.
- Buka **Jadwal Kelas → Reschedule → Pindah sesi siswa**. Jika siswa sudah terdaftar di sesi reguler tujuan, sesi yang terlewat ditambahkan ke durasinya. Matematika 90 + 90 menit menjadi 180 menit, dan Bahasa Inggris 60 + 60 menjadi 120 menit. Sesi pengganti terpisah berdurasi reguler. Tambahan waktu terverifikasi ketika siswa scan lagi setelah jam selesai gabungan.
- QR pribadi siswa dan pengajar muncul otomatis saat waktunya. Pemindai ruang mengikuti pergantian sesi. Pemindai ruang dibuka oleh Admin atau Owner. Siswa dan pengajar bisa menampilkan QR langsung atau memilih gambar QR aktif dari galeri akun pribadi. Arahkan QR tersebut ke kamera fisik ruang untuk mencatat kehadiran. Koreksi pengecualian disimpan bersama alasan dan riwayat.
- Admin atau Owner bisa mengubah jendela QR dari **Kelas → Pengaturan kelas**, atau lewat **Jadwal Kelas → Atur QR** untuk satu pertemuan. Default 10 menit sebelum mulai sampai 20 menit setelah mulai, dengan batas jam selesai. Untuk simulasi lokal tanpa menunggu jam asli, pilih **Detail → Pratinjau jam demo** lalu buka **Simulasi pemindaian**.
- Untuk uji QR tanpa menunggu jadwal, masuk sebagai Pengajar atau Siswa, buka **Absensi saya → Coba QR dengan jam demo**. Di Pemindai ruang, Admin atau Owner dapat mencoba hasil scan lewat **Simulasi pemindaian**. Catatan simulasi dikecualikan dari analitik dan penggajian.
- Di **Pembayaran → Buat tagihan massal**, pilih semua siswa aktif atau satu kelas. Isi periode, jatuh tempo, dan nominal per siswa. Tinjau daftar penerima, lalu terbitkan. Siswa yang sudah memiliki jenis tagihan yang sama pada periode itu dilewati. Tagihan dan notifikasi muncul di akun siswa melalui **Tagihan Saya**. Gunakan **Tagihan satu siswa** untuk nominal khusus.
- Admin atau Owner mencatat dana yang diterima pada tagihan siswa terkait. Sistem mendukung pembayaran sebagian dan lunas. Bukti pembayaran tersedia lewat **Riwayat Pembayaran** untuk Admin/Owner dan detail tagihan untuk siswa yang bersangkutan.
- Tinjau tarif contoh dan rekap fee, lalu coba finalisasi. Pada jadwal baru, pilih shift Siang atau Malam untuk setiap slot karena jam transisi belum ditentukan. Rekap menampilkan minimum 8 sesi mengajar per bulan. Tarif masa kerja di atas dua tahun berlaku untuk sesi setelah ulang tahun kerja kedua. Unduh laporan owner, laporan bulanan orang tua, rekap fee, dan data tutor serta karyawan dalam format PDF dan Excel.
- Unduh atau pulihkan backup JSON dari menu Backup Data.

Riwayat awal memuat November 2026 dan periode sebelum bulan saat data 520 siswa pertama kali dibuat. Jadwal mingguan mengikuti kalender saat demo dibuka. Peran dan penyimpanan di browser adalah bagian dari simulasi. Untuk operasional, validasi kehadiran perlu backend, akun terautentikasi, serta pemindai terdaftar yang dipakai di ruang kelas. QR mengidentifikasi akun dan sesi. Kehadiran fisik perlu dipastikan saat pemindaian. Tarif, kebijakan, status, dan notifikasi di website ini adalah bagian dari demo.

Ilustrasi dashboard dibuat dengan ImageGen. Aset dan pustaka demo tersedia secara lokal untuk pemakaian tanpa internet.

<details>
<summary>Prompt ilustrasi dashboard</summary>

Mode ImageGen bawaan. Hasil yang digunakan adalah `assets/hero.jpg`.

> Create a premium 3D educational still life as a raster hero illustration for an Indonesian tutoring admin dashboard. Landscape composition. A sculptural ivory white and cobalt-blue open book as the centerpiece, a floating midnight navy graduation cap with a single golden tassel, one beautifully detailed golden sunflower, and a stack of two slim hardcover books in pale periwinkle and rich blue. Small ivory sparkle accents, delicate fine orbital curves. Objects float above a subtly reflective royal-blue ground. Saturated royal blue (#2560e8) monochromatic studio backdrop with soft falloff at the edges, no borders, sophisticated realistic soft-touch materials, soft shadows, dramatic but clean light, high-end product render. Group the objects as a single cohesive composition centered in the frame with ample blue breathing room on all edges; keep the objects entirely within the frame. No text, no letters, no people, no watermark. Strong, readable large silhouette when shown in a small wide banner.

</details>

<details>
<summary>Prompt foto landing page</summary>

Mode ImageGen bawaan. Hasil yang digunakan adalah pembuatan foto ilustratif untuk beranda di <code>assets/landing-hero.jpg</code>.

> A realistic editorial photograph for the homepage of a modern Indonesian tutoring center. Wide horizontal 4:3 or landscape photograph. A friendly young adult Southeast Asian female tutor wearing a light blue modest long-sleeved blouse sits with two Indonesian middle-school pupils (a girl and a boy, around 12–14), all staying focused on a shared open notebook at a clean pale wood study table, natural small smiles, candid three-quarter angle. Comfortable contemporary sunlit tutoring studio with large windows, soft off-white walls, restrained blue school supplies, one little sunflower in a vase in the background, clean daylight and balanced blue and neutral color grading. Put all three people in the central two-thirds of the frame so it crops well to near-square website hero. Hands look natural and actively studying. Premium real photography, subtle depth of field, welcoming academic atmosphere. No logos, signs, legible text, captions, borders or watermark.

</details>
