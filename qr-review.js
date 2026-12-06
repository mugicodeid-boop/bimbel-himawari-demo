const QR_REVIEW_DURATION = 5 * 60_000;
const qrReviewProfiles = {
  student:{label:'Siswa',name:'Alya Contoh',symbol:'graduation-cap'},
  tutor:{label:'Pengajar',name:'Sarah Contoh',symbol:'user-round'},
};
let qrReview;

function openQrReview(now = Date.now()) {
  return {key:id(),expiresAt:now+QR_REVIEW_DURATION,marked:new Set(),pending:'',read:0};
}

function qrReviewCode(review,type) {
  return 'HIMAWARI-QR-DEMO|'+review.key+'|'+type;
}

function qrReviewProfile(review,code,now = Date.now()) {
  requireInput(now < review.expiresAt,'QR demo sudah kedaluwarsa. Klik Buat QR Baru.');
  const type = Object.keys(qrReviewProfiles).find(type => code === qrReviewCode(review,type));
  requireInput(type,'Gunakan QR Siswa atau QR Pengajar yang diunduh dari halaman demo ini.');
  requireInput(!review.marked.has(type),'QR ini sudah tercatat dalam simulasi.');
  return type;
}

function qrReviewPage() {
  if (!qrReview || Date.now() >= qrReview.expiresAt) qrReview = openQrReview();
  return `${publicHeader(true)}<main class="public-width qr-review-page">
    ${pageTitle('Coba QR Absensi','Unduh QR Siswa atau Pengajar, lalu pilih gambarnya dari galeri untuk mencoba pemindaian.',
      button('Buat QR Baru','rotate-ccw','qr-review-reset','soft'))}
    <div class="qr-review-grid">
      ${Object.entries(qrReviewProfiles).map(([type,profile]) => `<section class="panel animate auto-qr-card">
        ${tile(profile.symbol)}<h2>QR ${profile.label}</h2><p>${profile.name}</p>
        ${roomQrImage(qrReviewCode(qrReview,type),{name:'QR-Demo-'+profile.label+'-Himawari',alt:'QR demo '+profile.label})}
        <div id="qr-review-status-${type}" aria-live="polite">${qrReviewStatus(type)}</div>
      </section>`).join('')}
    </div>
    <section class="panel animate qr-review-scanner" style="--order:1">
      ${panelHead('Pemindai Demo','Cocokkan nama yang tampil, lalu catat hasil simulasi.')}
      <div class="panel-body stack">
        <div class="actions start"><label class="button primary file-button">
          ${icon('image')}<span>Pilih dari Galeri</span><input id="qr-review-gallery" type="file" accept="image/*" aria-label="Pilih gambar QR demo dari galeri">
        </label></div>
        <div class="inline-note" id="qr-review-feedback" role="status">QR demo berlaku 5 menit. Hasil scan hanya tampil di halaman simulasi ini.</div>
        <div id="qr-review-confirm" hidden></div>
      </div>
    </section>
  </main>${publicFooter()}`;
}

function qrReviewStatus(type) {
  return qrReview.marked.has(type) ? chip('Hadir · Simulasi','green','check') : chip('Belum dipindai');
}

function showQrReviewFeedback(message,error = false) {
  const feedback = byId('qr-review-feedback');
  feedback.textContent = message;
  feedback.classList.toggle('error',error);
}

async function readQrReviewGallery(event) {
  const input = event.currentTarget;
  const image = input.files?.[0];
  input.value = '';
  if (!image || state.page !== 'qr-demo') return;
  const review = qrReview;
  const read = ++review.read;
  const isCurrent = () => input.isConnected && state.page === 'qr-demo' && review === qrReview && read === review.read;
  const confirmation = byId('qr-review-confirm');
  review.pending = '';
  confirmation.hidden = true;
  try {
    const code = await readQrImage(image);
    if (!isCurrent()) return;
    const type = qrReviewProfile(review,code);
    const profile = qrReviewProfiles[type];
    review.pending = code;
    showQrReviewFeedback('QR terbaca. Cocokkan nama pemilik sebelum mencatat hasil.');
    confirmation.innerHTML = definition([['Nama di QR',profile.name],['Peran',profile.label]])+
      `<div class="actions start">${button('Catat hadir (demo)','check','qr-review-confirm','soft')}</div>`;
    confirmation.hidden = false;
    icons();
    confirmation.querySelector('button').focus();
  } catch (error) {
    if (isCurrent()) showQrReviewFeedback(error.message || 'Gambar belum bisa dibaca.',true);
  }
}

function confirmQrReview() {
  if (state.page !== 'qr-demo' || !qrReview?.pending) return;
  const code = qrReview.pending;
  qrReview.pending = '';
  byId('qr-review-confirm').hidden = true;
  try {
    const type = qrReviewProfile(qrReview,code);
    qrReview.marked.add(type);
    byId('qr-review-status-'+type).innerHTML = qrReviewStatus(type);
    showQrReviewFeedback(qrReviewProfiles[type].name+' tercatat hadir di simulasi.');
    icons();
  } catch (error) {
    showQrReviewFeedback(error.message,true);
  }
}

function resetQrReview() {
  if (state.page !== 'qr-demo') return;
  qrReview = openQrReview();
  delete publicView.dataset.page;
  render(false);
}
