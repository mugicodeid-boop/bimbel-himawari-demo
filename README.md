# Demo Bimbel Himawari

Demo interaktif berbahasa Indonesia untuk meninjau rancangan sistem manajemen Bimbel Himawari.

## Buka demo

Buka `index.html` di browser modern. Untuk mencoba kamera, jalankan server lokal dari folder project lalu buka `http://localhost:4173/`.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Beranda publik memuat program belajar dan formulir **Daftar siswa baru**. Formulir demo masuk ke antrean **Pendaftaran** saat dibuka dari browser dan alamat lokal yang sama. Klik **Masuk** atau **Lihat demo** untuk membuka pintu masuk demo.

Dari halaman **Masuk demo Himawari**, pilih Owner, Admin, Pengajar, atau Siswa. Gunakan **Ganti peran** di bagian bawah sidebar (atau menu profil → **Keluar**) untuk kembali ke pilihan peran. Pada peran Pengajar, buka **Jadwal Mengajar** untuk kalender pribadi dan **Kelas & Tim → Tim pengajar** untuk melihat jadwal rekan. Jadwal rekan terbuka sebagai kalender tim. Dari pintu masuk, **Pilih akun Pengajar lain** membuka akun Miss Zahra dan pengajar lainnya.

- **Owner** melihat jumlah siswa aktif, antrean penempatan, kelas yang perlu jadwal, pembagian pengajar dan ruang, serta Admin aktif dari Ringkasan. Laporan bulanan memiliki pilihan periode tersendiri. Keuangan memuat pembayaran dan penggajian. Laporan bulanan Owner, data staf, serta cadangan hanya tersedia untuk Owner.
- **Admin** mengurus kelas, jadwal, absensi, pendaftaran, data siswa, poin, laporan orang tua, dan pencatatan pembayaran. Di **Keuangan → Penggajian**, Admin dapat meninjau tarif dan rekap honor tutor.
- **Admin → Beranda** memuat kelas hari ini dan daftar **Perlu ditangani**. **Jadwal** memuat kalender (Minggu atau Hari), beban pengajar & ruang, dan riwayat perubahan. **Catat perubahan jadwal** adalah satu pintu untuk ubah jadwal pertemuan, pindah sesi siswa, pengajar pengganti, dan extra jam.
- **Pengajar → Dashboard** menunjukkan kelas berikutnya, agenda hari ini dan tujuh hari ke depan, QR pribadi, dan progres sesi. Di **Rekap Mengajar**, pengajar bisa melihat status sesi sendiri, pembagian Siang dan Malam, serta extra jam. Dari **Detail** kelas, pengajar bisa membaca kehadiran siswa di sesi tersebut.
- **Owner → Pengaturan → Akses Admin** bisa menambah akun, membuka aktivitas kerja, dan mencabut akses. Dari detail pendaftaran, Owner dapat menugaskan Admin. Pekerjaan muncul di antrean Admin dan kembali ke antrean bersama jika aksesnya dicabut.

## Alur yang bisa dicoba

- Di **Kelas → Buat kelas**, pilih program, jenjang, pengajar, dan anggota. Kapasitas awal 12 untuk reguler dan 6 untuk UTBK. Atur 1 sampai 6 pertemuan mingguan dan periksa pratinjau sebelum menerbitkan. Dari **Jadwal**, pilih **Atur jadwal mingguan** untuk membuka pengaturan pola, atau **Tambah satu pertemuan** untuk satu tanggal. Gunakan pengajar utama atau pilih pengajar per pertemuan. Pada **Tambah satu pertemuan**, pengajar dipilih manual dari semua pengajar aktif, termasuk yang biasanya mengajar program lain. Buka **Jadwal → Beban pengajar & ruang** untuk melihat pembagian pengajar dan ruang. Pola tetap berulang dan demo menyiapkan pertemuan mendatang otomatis ketika dibuka. Sistem memeriksa benturan pengajar, siswa, dan ruang. Demo baru langsung berisi sekitar 100 siswa fiktif dalam 11 kelas contoh. Setiap mata pelajaran punya satu kelas per jenjang: SD (kelas 1–6), SMP (kelas 7–9), dan SMA/SMK (kelas 10–12), ditambah Calistung SD dan Persiapan UTBK. Data siswa diurutkan dari SD sampai SMA. Data contoh juga dilengkapi jadwal, tagihan periode contoh dan riwayat absensi. Browser yang masih menyimpan data demo versi lama (520 siswa) otomatis memuat ulang data contoh yang baru.
- Di **Kelas → Kelola kelas → Ubah jadwal mingguan**, isi tanggal mulai pada Pertemuan 1. Tanggal itu menentukan hari pertemuan pertama. Tanggal try out Himawari opsional; jika diisi, pola baru harus mulai setelah tanggal tersebut. Sesi sebelum tanggal berlaku serta pertemuan yang sudah memiliki absensi, reschedule, atau pengajar pengganti tetap tersimpan.
- **Jadwal Mengajar** menyediakan kalender Senin–Minggu, pilihan harian, dan filter shift. Di **Kelas & Tim → Kelas saya**, buka daftar anggota untuk sesi yang ditugaskan. Di tab **Tim pengajar**, cari rekan berdasarkan nama atau program untuk membuka kalender kerjanya.
- **Pendaftaran → Aktifkan siswa** menawarkan semua kelas dari program yang dipilih; kelas yang jenjangnya cocok dan masih ada kursi tampil paling atas. Buka **Data siswa → Detail → Mata Pelajaran** untuk menambahkan mata pelajaran dengan tingkatan sekolah dan kelas. Siswa yang dimasukkan ke kelas program lain otomatis mendapat program itu di profilnya. Atur anggota melalui **Kelas → Kelola siswa**. Perubahan diterapkan ke pertemuan mendatang yang absensinya belum terbuka dan belum terkait reschedule. **Jadwal → Hari** menampilkan agenda harian pengajar, dengan filter jenjang dan pengajar.
- **Absensi → Per kelas** menunjukkan QR aktif, status pengajar, dan jumlah siswa hadir. Filter **Perlu dicek** menemukan sesi yang QR-nya telah ditutup dan pengajarnya belum tercatat hadir atau belum ada siswa yang hadir. Buka **Lihat absensi** untuk memeriksa waktu scan atau mencatat koreksi. Siswa yang baru dikoreksi tampil pada baris pertama.
- Siswa dan pengajar bisa punya beberapa program pada profil masing-masing. Jadwal mencatat peserta, program, ruang, pengajar, dan shift **Siang** atau **Malam**. Durasi reguler otomatis 90 menit, khusus Bahasa Inggris 60 menit. Jumlah pertemuan siswa per minggu tidak dibatasi. Sistem tetap memeriksa benturan jadwal. Kapasitas dan jenjang kelas hanya menjadi peringatan: kelas boleh melebihi kapasitas atau berisi siswa dari jenjang lain, dan catatannya muncul setelah disimpan. Pertemuan pengganti memindahkan slot asal. Jika siswa menggabungkannya dengan pertemuan yang sudah terjadwal, tambahan durasi tetap berada dalam satu slot.
- Buka **Jadwal → Riwayat perubahan → Catat perubahan → Reschedule**, pilih tanggal pengganti, lalu sesi dari program yang sama (jenjang boleh berbeda), atau klik pertemuan di kalender lalu pilih **Reschedule siswa**. Jika siswa sudah terdaftar di sesi reguler tujuan, sesi yang terlewat ditambahkan ke durasinya. Matematika 90 + 90 menit menjadi 180 menit, dan Bahasa Inggris 60 + 60 menjadi 120 menit. Sesi pengganti terpisah berdurasi reguler. Tambahan waktu terverifikasi ketika siswa scan lagi setelah jam selesai gabungan.
- Di dashboard Pengajar atau Siswa, pilih **QR & scan absensi** saat waktunya. Pilih **Unduh QR → Scan dari galeri** untuk satu perangkat, atau **Scan dengan kamera** untuk membaca QR sendiri dari layar lain. Sistem memeriksa pemilik QR, pertemuan, jendela waktu, masa berlaku, dan catatan yang sudah ada.
- Admin atau Owner bisa mengubah jendela QR dari **Kelas → Kelola kelas → Nama, kapasitas & QR** atau dari detail pertemuan → **Atur waktu QR**. Default 10 menit sebelum mulai sampai 20 menit setelah mulai. Hasil absensi tersedia di Admin dan Owner untuk dipantau atau dikoreksi.
- Pilih **Coba QR dengan jam demo** di Absensi saya untuk mencoba tanpa menunggu waktu kelas. Catatan simulasi dikecualikan dari analitik dan penggajian.
- Di **Pembayaran → Buat tagihan**, pilih semua siswa aktif atau satu kelas. Isi periode, jatuh tempo, dan nominal per siswa. Tinjau daftar penerima, lalu terbitkan. Siswa yang sudah memiliki jenis tagihan yang sama pada periode itu dilewati. Tagihan dan notifikasi muncul di akun siswa melalui **Tagihan Saya**. Gunakan **Tagihan satu siswa** untuk nominal khusus.
- Admin atau Owner mencatat dana yang diterima pada tagihan siswa terkait. Pembayaran boleh dicicil; kolom Terbayar menunjukkan jumlah yang sudah masuk. Status tagihan hanya tiga: **Lunas**, **Belum dibayar**, dan **Lewat jatuh tempo**. QRIS dan transfer meminta unggahan foto atau screenshot. Bukti tersimpan di browser dan bisa dibuka dari **Riwayat Pembayaran** serta detail tagihan siswa. Untuk pembayaran tunai, form meminta tanggal, jam, nominal, metode, dan nama admin penerima. Riwayat tunai memuat metode, program, nominal, Admin dan waktu pembayaran.
- Di **Owner → Laporan**, pilih bulan dan tahun lalu klik **Unduh Excel**. File berisi sheet Izin, Absensi Kehadiran, Keuangan, dan Jadwal. Sheet Jadwal memuat satu baris per pertemuan dengan jumlah siswanya; nama siswa ada di sheet Absensi Kehadiran. Catat izin dari detail absensi kelas. Masukkan honor yang sudah dibayar dan biaya operasional melalui **Catat pengeluaran**. Nominal mengikuti waktu transaksi. Tautan bukti pembayaran membuka foto dari data demo di browser yang mencatatnya.
- Di **Owner → Keuangan → Penggajian**, ubah tarif contoh per siswa hadir untuk PD, SD, SMP, SMA, dan Bahasa. Bahasa Inggris memakai tarif Bahasa, sedangkan SMA/SMK dan UTBK memakai tarif SMA. Tarif masa kerja di atas dua tahun mulai berlaku sehari setelah ulang tahun kerja kedua. Jika tarifnya Rp5.000 dan 6 siswa berstatus Hadir atau Terlambat, honor dasar tutor yang tercatat hadir adalah Rp30.000. Shift dan target 8 sesi ditampilkan untuk rekap mengajar. Honor extra dihitung prorata dari tarif per jam. Owner dapat memfinalisasi periode setelah memeriksa rincian per pertemuan. Rekap penggajian dapat diunduh dalam PDF dan Excel.
- Unduh atau pulihkan backup JSON dari **Pengaturan → Cadangan data**.

Riwayat awal memuat November 2026 dan periode sebelum bulan saat data contoh pertama kali dibuat. Jadwal mingguan mengikuti kalender saat demo dibuka. Peran dan penyimpanan di browser adalah bagian dari simulasi. Untuk operasional, validasi peran, akun dan QR perlu backend bersama. QR pribadi membuktikan kecocokan akun dan pertemuan dalam simulasi ini. Validasi kehadiran fisik membutuhkan sinyal terpisah. Tarif, kebijakan, status, dan notifikasi di website ini adalah bagian dari demo.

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
