const publicPrograms = [
  ['Matematika','Ulang materi yang masih sulit, lalu coba kerjakan soal sejenis.','calculator',''],
  ['Bahasa Inggris','Belajar kosakata dan tata bahasa, lalu pakai dalam percakapan.','languages','t-violet'],
  ['IPA','Bahas materi IPA dengan contoh yang bisa ditemui sehari-hari.','flask-conical','t-green'],
  ['Calistung','Latihan membaca, menulis, dan berhitung dari dasar.','book-open','t-amber'],
  ['Persiapan UTBK','Latihan soal UTBK dan bahas cara mengerjakannya bersama pengajar.','notebook-pen','t-sky'],
];
const enrollmentLink = program => '#daftar'+(program ? '/'+encodeURIComponent(program) : '');
function publicBrand() {
  return `<a class="brand landing-brand" href="#beranda"><span class="brand-mark">${icon('sun')}</span>
    <span><strong>Himawari<span>.</span></strong><small>BIMBINGAN BELAJAR</small></span></a>`;
}
function publicHeader(enrollment = false) {
  return `<header class="public-header"><div class="public-width public-header-inner">
    ${publicBrand()}
    ${enrollment
      ? `<a class="public-back" href="#beranda">${icon('arrow-left')} <span>Kembali ke beranda</span></a>`
      : `<nav class="public-nav" aria-label="Navigasi publik"><a href="#program">Program</a><a href="#cara-daftar">Cara daftar</a></nav>
        <a class="public-login" href="#masuk">${icon('log-in')} <span>Masuk</span></a>`}
  </div></header>`;
}
function publicFooter() {
  return `<footer class="public-footer"><div class="public-width">${publicBrand()}<span>© 2026 Bimbel Himawari</span><a href="#masuk">Masuk ${icon('arrow-up-right')}</a></div></footer>`;
}
const publicCTA = (label,href,symbol = 'arrow-up-right') => `<a class="public-cta" href="${href}">${label} ${icon(symbol)}</a>`;
function landingPage() {
  const steps = [
    ['Isi formulir','Masukkan data siswa dan nomor orang tua atau wali, lalu pilih program.'],
    ['Kami cek kelasnya','Tim Himawari mengecek pilihan program dan ketersediaan kelas.'],
    ['Lihat jadwal belajar','Begitu siswa masuk kelas, jadwalnya bisa dilihat dari akun siswa.'],
  ];
  return `${publicHeader()}<main class="public-home">
    <section class="public-width landing-hero">
      <div class="landing-intro animate">
        <span class="landing-levels">${icon('graduation-cap')} Untuk siswa SD, SMP, dan SMA/SMK</span>
        <h1>Les sekolah &amp;<br><em>persiapan UTBK</em></h1>
        <p>Di Himawari, siswa bisa bertanya tentang materi yang belum dipahami di sekolah dan latihan soal bersama pengajar.</p>
        <div class="landing-links">${publicCTA('Daftar siswa baru',enrollmentLink())}<a class="landing-demo-link" href="#demo">Lihat demo ${icon('arrow-right')}</a></div>
      </div>
      <figure class="landing-figure animate" style="--order:2">
        <img src="./assets/landing-hero.jpg" alt="Dua siswa belajar bersama seorang pengajar" width="1200" height="900" fetchpriority="high">
      </figure>
    </section>
    <section class="program-section" id="program"><div class="public-width public-section">
      <div class="public-section-heading"><h2>Program belajar</h2><p>Siswa boleh ikut lebih dari satu program.</p></div>
      <div class="public-programs">${publicPrograms.map(([title,description,symbol,color],index) => `
        <a class="public-program animate" style="--order:${index}" href="${enrollmentLink(title)}" aria-label="Daftar program ${clean(title)}">
          ${tile(symbol,color)}<h3>${clean(title)}</h3><p>${description}</p><span>Pilih program ${icon('arrow-right')}</span>
        </a>`).join('')}</div>
    </div></section>
    <section class="public-width public-section registration-steps" id="cara-daftar">
      <div><div class="public-section-heading"><h2>Cara daftar</h2></div>${publicCTA('Isi formulir',enrollmentLink())}</div>
      <ol>${steps.map(([title,detail],i) => `<li><span aria-hidden="true">${i+1}</span><div><h3>${title}</h3><p>${detail}</p></div></li>`).join('')}</ol>
    </section>
  </main>${publicFooter()}`;
}
function enrollmentPage() {
  const receipt = state.enrollmentReceipt;
  const program = state.enrollmentProgram;
  const content = receipt ? `<section class="enrollment-card enrollment-confirm animate" aria-labelledby="enrollment-heading">
    ${tile('circle-check','t-green')}<h1 id="enrollment-heading">Formulir sudah masuk</h1>
    <div class="inline-note"><strong>${clean(receipt.number)}</strong> · Menunggu penempatan kelas</div>
    <p>Kami sudah menerima formulir <strong>${clean(receipt.name)}</strong> untuk <strong>${clean(receipt.program)}</strong>. Tim Himawari akan mengecek ketersediaan kelas.</p>
    <div class="landing-links">${publicCTA('Kembali ke beranda','#beranda','arrow-right')}<button class="public-back" type="button" data-action="enroll-again">Daftar siswa lain</button></div>
  </section>` : `<div class="enrollment-grid">
    <section class="enrollment-intro animate">
      <h1>Daftar siswa baru</h1><p>Isi data siswa dan pilih program yang diminati. Cantumkan nomor orang tua atau wali yang masih aktif.</p>
      <div class="enrollment-next">${tile('clipboard-check')}<div><strong>Setelah formulir dikirim</strong><p>Tim Himawari akan mengecek apakah ada kelas untuk program yang dipilih. Jadwal muncul di akun siswa setelah masuk kelas.</p></div></div>
    </section>
    <section class="enrollment-card animate" style="--order:1" aria-labelledby="form-enrollment-title">
      <h2 id="form-enrollment-title" tabindex="-1">Formulir pendaftaran</h2>
      <form data-form="public-admission-review" class="stack">
        <div class="form-grid">${personFields({program})}${notesField('note','Catatan (opsional)','',true)}</div>
        <div class="inline-note">Formulir ini untuk demo. Isi dengan data contoh.</div>
        <div class="inline-note error" data-form-error hidden role="alert"></div>
        <button class="public-cta" type="submit">Tinjau pendaftaran ${icon('arrow-right')}</button>
      </form>
    </section>
  </div>`;
  return `${publicHeader(true)}<main class="public-width enrollment-page">${content}</main>${publicFooter()}`;
}

function demoEntryPage() {
  const descriptions = {
    owner:'Lihat kinerja bimbel, penggajian, dan akses Admin.',
    admin:'Atur kelas, tempatkan siswa, dan terbitkan tagihan.',
    tutor:'Lihat jadwal mengajar, anggota kelas, dan QR Pengajar.',
    student:'Lihat jadwal belajar, QR Siswa, dan tagihan.',
  };
  return `${publicHeader(true)}<main class="public-width demo-entry">
    <div class="demo-entry-heading animate"><h1>Masuk demo Himawari</h1>
      <p>Pilih peran yang ingin dicoba. Semua nama dan transaksi di sini adalah data contoh.</p></div>
    <div class="demo-entry-grid">${demoRoles.map((key,index) => {
      const role = roles[key];
      return `<article class="demo-entry-card animate" style="--order:${index+1}">
        ${tile(role.icon)}<h2>${role.label}</h2><p>${descriptions[key]}</p>
        <button class="button primary" type="button" data-action="role" data-key="${key}">Masuk sebagai ${role.label} ${icon('arrow-right')}</button>
        ${key === 'tutor' && db.tutors.some(item => item.id === ZAHRA_TUTOR && item.status === 'Aktif') ?
          button('Masuk sebagai Miss Zahra','calendar-days','demo-account','ghost',`data-key="tutor/${ZAHRA_TUTOR}"`) : ''}
        ${selectableDemoAccounts.includes(key) ? button('Pilih akun contoh','users-round','demo-accounts','ghost',`data-key="${key}"`) : ''}
      </article>`;
    }).join('')}</div>
  </main>${publicFooter()}`;
}
