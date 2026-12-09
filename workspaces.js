const workspaceLink = (label,route,symbol,style='soft') =>
  `<a class="button ${style}" href="#${route}">${icon(symbol)}<span>${label}</span></a>`;

function operationalDashboard() {
  const today = localToday();
  const upcoming = db.sessions.filter(item => item.date >= today && item.date < addDays(today,7) &&
    sessionTimes(item).end >= Date.now()).sort(bySchedule);
  const sessions = todaySessions();
  const active = sessions.filter(item => roomOpen(item));
  const flagged = sessions.filter(item => attendanceNeedsReview(item));
  const applicants = db.applicants.filter(item => ['Menunggu','Ditinjau'].includes(item.status)).sort(byNewest);
  const scheduledClasses = upcomingClassSessions();
  const classesToPlan = (db.classes ?? []).filter(item => needsClassSchedule(item,scheduledClasses));
  const unplaced = pendingProgramsByStudent().size;
  const assigned = state.role === 'admin' ? applicants.filter(item => item.assignedAdmin === currentActor()).length : 0;
  const unpaid = db.invoices.filter(item => moneyPaid(item) < item.total && item.due < today);
  const paymentPeriod = unpaid.map(item => item.period).sort().at(-1) ?? today.slice(0,7);
  const periodUnpaid = unpaid.filter(item => item.period === paymentPeriod).length;
  const featured = active[0] ?? upcoming[0];
  const agenda = sessions.length ? sessions : upcoming;
  const queue = [
    ['user-round-plus','Pendaftaran menunggu',applicants.length,'admissions/pending','Tinjau calon siswa',applicants.length ?
      openButton('Tinjau','applicant-detail',applicants[0].id) : ''],
    ['clipboard-check','Pendaftaran ditugaskan ke saya',assigned,'admissions/assigned','Lanjutkan tugas pendaftaran Anda',''],
    ['users-round','Siswa perlu penempatan',unplaced,'students/unplaced','Pilih kelas untuk siswa aktif',''],
    ['calendar-clock','Kelas perlu jadwal',classesToPlan.length,'classes/needs-schedule','Atur dua pertemuan mingguan',classesToPlan.length ?
      openButton('Jadwalkan','class-plan',classesToPlan[0].id) : ''],
    ['scan-line','Absensi perlu dicek',flagged.length,'attendance/hari-ini/review','Periksa kelas setelah QR ditutup',flagged.length ?
      openButton('Periksa','session-attendance',flagged[0].id) : ''],
    ['receipt','Tagihan lewat jatuh tempo',periodUnpaid,'billing/'+paymentPeriod+'/unsettled',monthLabel(paymentPeriod),''],
  ].filter(task => task[2] > 0);
  return pageTitle(isOwner() ? 'Operasional' : 'Beranda kerja',fullDay(today),button('Buat kelas','plus','class-form','primary')+button('Buat tagihan','receipt','invoice-bulk-form','soft'))+
    `<section class="workspace-focus animate" aria-label="Sesi kelas berikutnya">
      <div class="workspace-focus-copy"><span class="workspace-focus-label">${icon('calendar-days')} ${active.length ? 'Absensi sedang berjalan' : 'Kelas berikutnya'}</span>
        <h2>${featured ? clean(featured.title) : 'Siapkan jadwal kelas'}</h2>
        <p>${featured ? clean(fullDay(featured.date)+' · '+featured.start+'–'+agendaEnd(featured)+' WIB · '+featured.room+' · '+showName('tutors',featured.tutor)) :
          'Pilih kelas, tetapkan pengajar, lalu jadwalkan pertemuan mingguan.'}</p>
        ${featured ? button(active.length ? 'Pantau absensi kelas' : 'Buka detail kelas',active.length ? 'scan-line' : 'calendar-days',
          active.length ? 'session-attendance' : 'session-detail','focus-button',`data-key="${clean(featured.id)}"`) :
          workspaceLink('Atur kelas','classes','panels-top-left','focus-button')}
      </div><div class="workspace-focus-counts">
        <a href="#schedule/hari-ini"><strong>${sessions.length}</strong><span>Kelas hari ini</span></a>
        <a href="#attendance/hari-ini/active"><strong>${active.length}</strong><span>QR aktif</span></a>
        <a href="#admissions/pending"><strong>${applicants.length}</strong><span>Siswa menunggu</span></a>
      </div>
    </section>
    <div class="dashboard-grid workspace-dashboard">
      <section class="panel animate" style="--order:2">
        ${panelHead(sessions.length ? 'Agenda Hari Ini' : 'Agenda 7 Hari ke Depan','',linkButton('Buka jadwal','schedule/hari-ini'))}
        ${agenda.length ? teachingAgenda(agenda.slice(0,5),'ops') : empty('Jadwal belum tersedia','Atur pertemuan dari daftar kelas.')}
      </section>
      <section class="panel animate workspace-inbox" style="--order:3">
        ${panelHead('Antrean Kerja','Buka tugas yang perlu ditangani.')}
        <div class="task-list">${queue.length ? queue.map(([symbol,title,count,route,caption,action]) => `
          <div class="workspace-task"><a href="#${route}">${tile(symbol,count ? 't-violet' : '')}
          <span><strong>${title}</strong><small>${caption}</small></span>${chip(count,count ? 'blue' : '')}</a>${action}</div>`).join('') : empty('Tidak ada tugas tertunda','Agenda hari ini tetap bisa dipantau dari jadwal.')}</div>
      </section>
    </div>
    <section class="panel animate workspace-tools" style="--order:4">
      ${panelHead('Perubahan Kelas dan Rekap')}
      <div class="panel-body actions start">
        ${button('Pindah sesi siswa','repeat-2','move-student-form','soft')}
        ${button('Tunjuk pengajar pengganti','graduation-cap','cover-select','soft')}
        ${workspaceLink('Beban pengajar','schedule/beban','calendar-days')+workspaceLink('Lihat extra jam','schedule/extras','timer')}
        ${workspaceLink('Laporan orang tua','parent-reports','file-text')}
      </div>
    </section>`;
}

function workflowPage() {
  const flows = {
    '':[
      ['Pendaftaran','Orang tua mengisi formulir. Admin membuka antrean dan meninjau data serta program yang dipilih.','Orang Tua → Admin','admissions/pending','Buka antrean','user-round-plus'],
      ['Penempatan siswa','Admin mengaktifkan pendaftaran dan memilih kelas dengan kursi kosong. Untuk program lain, tambahkan siswa ke kelas program tersebut.','Admin','classes','Buka daftar kelas','users-round'],
      ['Jadwal mingguan','Admin menetapkan dua hari, jam, ruang, shift, dan pengajar. Jadwal langsung muncul di akun siswa dan pengajar.','Admin → Pengajar dan Siswa','schedule','Buka jadwal','calendar-days'],
      ['Kehadiran kelas','Saat jendela absensi aktif, QR pribadi muncul. Pengajar dan siswa menunjukkan QR ke pemindai ruang. Sistem menyimpan kehadiran.','Pengajar dan Siswa → Sistem','attendance','Buka absensi','scan-line'],
    ],
    daily:[
      ['Lihat kelas yang akan berjalan','Admin melihat agenda dan QR aktif dari dashboard. Pengajar melihat jam, ruang, dan daftar peserta dari detail kelasnya.','Admin dan Pengajar','schedule/hari-ini','Lihat jadwal hari ini','calendar-days'],
      ['Scan QR di ruang kelas','Pengajar dan siswa membuka QR pribadi. Pemindai ruang mencatat waktu scan dan menutup absensi sesuai jadwal.','Pengajar dan Siswa → Sistem','attendance/ruang','Buka pemindai ruang','scan-line'],
      ['Tangani perubahan kelas','Admin bisa memindahkan satu siswa ke sesi pengganti atau menunjuk pengajar pengganti. Jadwal akun terkait ikut berubah.','Admin → Pengajar dan Siswa','schedule/changes','Buka reschedule','repeat-2'],
      ['Periksa hasil absensi','Admin membuka kelas yang perlu dicek dan mengoreksi catatan jika diperlukan. Pengajar melihat hasil scan serta progres mengajar di akun sendiri.','Sistem → Admin dan Pengajar','attendance/hari-ini/review','Lihat kelas yang perlu dicek','clipboard-check'],
    ],
    monthly:[
      ['Catat pembayaran','Admin membuat tagihan dan mencatat pembayaran yang diterima. Bukti dan sisa tagihan tersimpan di pembayaran.','Admin','billing','Buka pembayaran','wallet'],
      ['Siapkan laporan orang tua','Pilih siswa dan bulan. Laporan mengambil catatan kehadiran dan reschedule dari sesi siswa.','Admin','parent-reports','Buka laporan orang tua','file-text'],
      isOwner() ?
        ['Tinjau dan finalisasi fee','Owner meninjau sesi terverifikasi. Fee dihitung dari shift, masa kerja, dan extra jam tercatat.','Owner','payroll','Buka penggajian','banknote'] :
        ['Hasil kerja masuk rekap Owner','Sesi yang terlaksana, pembayaran, dan absensi masuk ke laporan bulanan. Owner meninjau hasil dan memfinalisasi penggajian.','Sistem → Owner',null,null,'banknote'],
    ],
  };
  const steps = flows[state.tab] ?? flows[''];
  const sample = db.sessions.filter(session => roomGate(session)?.opened > Date.now() &&
    activeRoster(session).length && !attendanceStarted(session) && !db.payroll[session.date.slice(0,7)]).sort(bySchedule)[0];
  return pageTitle('Alur Kerja','Ikuti urutan kerja dari data masuk sampai hasilnya muncul di akun terkait.')+
    `<section class="panel animate workflow-panel" style="--order:1">
      ${pills([['','Siswa Baru'],['daily','Kelas Berjalan'],['monthly','Akhir Bulan']],state.tab)}
      <ol class="workflow-steps">${steps.map(([title,description,actor,route,label,symbol]) => `
        <li>${tile(symbol)}<div class="workflow-step-copy"><h2>${title}</h2><p>${description}</p><small>${actor}</small></div>
          ${route ? workspaceLink(label,route,'arrow-right') : ''}</li>`).join('')}</ol>
    </section>`+(sample ? `<section class="panel animate workspace-tools" style="--order:3">
      ${panelHead('Coba Satu Kelas',clean(sample.title+' · '+datedSession(sample)+' WIB · '+sample.room+' · '+showName('tutors',sample.tutor)))}
      <div class="panel-body actions start">
        ${openButton('Lihat daftar peserta dan jadwal','session-detail',sample.id)}
        ${button('Simulasikan QR kelas','scan-line','qr-preview','soft',`data-key="${clean(sample.id)}"`)}
      </div>
    </section>` : '');
}

function teachingAgenda(items,mode='tutor') {
  return `<div class="work-agenda">${items.map(session => {
    const extra = withExtensions(session).end !== session.end;
    const tutor = tutorSessionEntry(session);
    const count = activeRoster(session).length;
    const status = mode === 'ops' ? agendaQrStatus(session) : tutor?.status ?? (roomOpen(session) ? 'QR aktif' : agendaQrStatus(session));
    const replacement = mode === 'tutor' && db.covers.some(item => item.session === session.id && item.substitute === session.tutor);
    return `<article class="work-agenda-row">
      <div class="work-agenda-time"><small>${formatDate(session.date,{weekday:'short',day:'numeric',month:'short'})}</small><strong>${session.start}–${agendaEnd(session)} WIB</strong></div>
      <div class="work-agenda-detail"><strong>${clean(session.title)}</strong><small>${clean([session.subject,sessionLevel(session),session.room,mode === 'ops' ? showName('tutors',session.tutor) : count+' siswa'].filter(Boolean).join(' · '))}</small>
        <div class="agenda-slot-meta">${chip(sessionShift(session),'violet')}${chip(status,status === 'QR aktif' ? 'green' : undefined)}${replacement ? chip('Pengajar pengganti','blue') : ''}${extra ? chip('Extra jam','amber') : ''}</div>
      </div>${openButton('Detail','session-detail',session.id)}
    </article>`;
  }).join('')}</div>`;
}

function teachingSummary(period) {
  const person = currentActor();
  const sessions = sessionsForRole().filter(item => item.date.startsWith(period)).sort(bySchedule);
  const confirmed = sessions.filter(classDelivered);
  const final = db.payroll[period]?.rows.find(item => item.id === person);
  if (final) return {sessions,progress:final.day+final.night,day:final.day,night:final.night,extra:final.extra};
  const day = confirmed.filter(item => sessionShift(item) === 'Siang').length;
  return {sessions,progress:confirmed.length,day,night:confirmed.length-day,extra:extraTutorMinutes(person,period)};
}

function tutorDashboard() {
  const today = localToday();
  const period = today.slice(0,7);
  const remaining = sessionsForRole().filter(item => item.date >= today && sessionTimes(item).end >= Date.now()).sort(bySchedule);
  const todayItems = todaySessions();
  const qr = personalPanelData();
  const featured = qr.active[0] ?? remaining[0] ?? todayItems.at(-1);
  const summary = teachingSummary(period);
  const future = remaining.filter(item => item.date > today && item.date < addDays(today,8));
  const fallback = future.length ? future : remaining.filter(item => item.date > today).slice(0,1);
  return pageTitle('Hari ini',clean(actorName())+' · '+fullDay(today),workspaceLink('Jadwal saya','schedule','calendar-days'))+
    `<section class="workspace-focus animate" aria-label="Tugas mengajar berikutnya">
      <div class="workspace-focus-copy"><span class="workspace-focus-label">${icon(qr.active.length ? 'scan-line' : 'calendar-days')} ${qr.active.length ? 'QR kelas aktif' : 'Kelas berikutnya'}</span>
        <h2>${featured ? clean(featured.title) : 'Jadwal mengajar'}</h2>
        <p>${featured ? clean(fullDay(featured.date)+' · '+featured.start+'–'+agendaEnd(featured)+' WIB · '+featured.room) : 'Kelas muncul saat Admin menugaskan jadwal ke akun ini.'}</p>
        ${personalClassAction(featured,'tutor')}
      </div><div class="workspace-focus-counts">
        <a href="#schedule/hari-ini"><strong>${todayItems.length}</strong><span>Kelas hari ini</span></a>
        <a href="#teaching/${period}"><strong>${summary.progress} / ${TUTOR_MONTH_TARGET}</strong><span>Target sesi bulan ini</span></a>
      </div>
    </section>
    <div class="dashboard-grid workspace-dashboard">
      <section class="panel animate" style="--order:2">
        ${panelHead('Agenda Mengajar','',linkButton('Jadwal lengkap','schedule'))}
        ${todayItems.length ? `<h3 class="work-agenda-label">Hari ini</h3>${teachingAgenda(todayItems)}` : ''}
        ${fallback.length ? `<h3 class="work-agenda-label">${future.length ? '7 hari ke depan' : 'Pertemuan selanjutnya'}</h3>${teachingAgenda(fallback.slice(0,5))}` : ''}
        ${!todayItems.length && !fallback.length ? empty('Belum ada kelas terjadwal','Jadwal yang ditugaskan tampil di sini.') : ''}
      </section>
      <div class="stack">
        ${teachingProgressPanel(summary,period)}
      </div>
    </div>`;
}

function teachingProgressPanel(summary,period) {
  const remaining = Math.max(0,TUTOR_MONTH_TARGET-summary.progress);
  return `<section class="panel animate" style="--order:3">
    ${panelHead('Progres Mengajar',monthLabel(period),linkButton('Buka rekap','teaching/'+period))}
    <div class="panel-body stack teaching-progress">
      <div><strong>${summary.progress} dari ${TUTOR_MONTH_TARGET} sesi</strong><small>${remaining ? remaining+' sesi menuju target' : 'Target bulanan tercapai'}</small></div>
      <progress value="${Math.min(summary.progress,TUTOR_MONTH_TARGET)}" max="${TUTOR_MONTH_TARGET}" aria-label="Progres target sesi mengajar"></progress>
      <div class="attendance-day-summary"><span>${icon('sun')} ${summary.day} Siang</span><span>${icon('moon')} ${summary.night} Malam</span>
        <span>${icon('timer')} ${summary.extra} menit extra</span></div>
    </div>
  </section>`;
}

function teachingPage() {
  const {sessions,day,night,progress,extra} = teachingSummary(state.period);
  const rows = sessions.slice().reverse().filter(item => !state.filter || sessionShift(item) === state.filter);
  return pageTitle('Rekap Mengajar','Tinjau sesi dari jadwal, hasil QR, dan extra jam untuk akunmu.')+
    `<div class="metrics">
      ${metric('Target bulanan',progress+' / '+TUTOR_MONTH_TARGET,'calendar-check','',null,1)}
      ${metric('Sesi siang terlaksana',day,'sun','t-amber',null,2)}
      ${metric('Sesi malam terlaksana',night,'moon','t-violet',null,3)}
      ${metric('Extra tercatat',extra+' menit','timer','t-green',null,4)}
    </div><section class="panel animate" style="--order:3">
      ${panelHead('Riwayat Sesi','Sesi dihitung setelah kehadiran sesuai aturan QR terverifikasi.')}
      ${toolbar(dropdown('filter','Shift',[['','Semua shift'],...shifts],state.filter),periodControl(sessionsForRole()))}
      ${dataRows(rows,['Tanggal','Kelas','Jam dan ruang','Shift','QR saya','Status sesi','Aksi'],session => [
        formatDate(session.date),clean(session.title),clean(session.start+'–'+agendaEnd(session)+' WIB · '+session.room),chip(sessionShift(session),'violet'),
        chip(tutorSessionEntry(session)?.status ?? 'Belum scan'),classDelivered(session) ? chip('Terlaksana','green') : chip(agendaQrStatus(session)),
        openButton('Detail','session-detail',session.id),
      ])}
    </section>`;
}
