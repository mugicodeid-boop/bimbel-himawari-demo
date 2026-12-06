const attendanceStatuses = ['Hadir','Terlambat','Izin','Alpa'];
const isInPeriod = item => (item.period || item.date).startsWith(state.period);
const sessionsForRole = () => {
  const person = currentActor();
  if (state.role === 'tutor') return db.sessions.filter(item => item.tutor === person);
  if (state.role === 'student') return db.sessions.filter(item => sessionRoster(item).includes(person));
  return canEdit() ? db.sessions : [];
};
const scopedAttendance = () => {
  if (canEdit()) return db.attendance;
  const person = currentActor();
  return db.attendance.filter(item => item.type === state.role && item.person === person);
};
const byNewest = (a,b) => b.date.localeCompare(a.date);
const todaySessions = () => sessionsForRole().filter(item => item.date === localToday() && (state.role !== 'student' || !isMovedOut(item,currentActor()))).sort((a,b) => a.start.localeCompare(b.start));
const classIcon = subject => ({'Matematika':'calculator','Bahasa Inggris':'languages','IPA':'flask-conical','Calistung':'book-open','Persiapan UTBK':'notebook-pen'})[subject] || 'book-open';
const classColor = subject => ({'Bahasa Inggris':'t-violet','IPA':'t-green','Calistung':'t-amber','Persiapan UTBK':'t-sky'})[subject] || '';
const studentRecord = item => showName('students',item.student);
function nextScheduledSession() {
  const person = currentActor();
  return sessionsForRole().filter(item => item.date > localToday() &&
    (state.role !== 'student' || !isMovedOut(item,person))).sort(bySchedule)[0];
}
function scheduleCards(items) {
  return `<div class="schedule-list">${items.map(session => `<button type="button" class="schedule-item" data-action="session-detail" data-key="${clean(session.id)}">
    ${tile(classIcon(session.subject),classColor(session.subject))}
    <span class="schedule-text"><strong>${clean(session.title)}</strong><small>${clean(session.subject)}${sessionLevel(session) ? ' · '+clean(sessionLevel(session)) : ''} · ${sessionShift(session)} · ${clean(session.room)}</small></span>
    <span class="schedule-time">${clean(session.start+'–'+agendaEnd(session))} WIB</span>
  </button>`).join('')}</div>`;
}
function dashboard() {
  if (isOwner()) return ownerDashboard();
  if (state.role === 'admin') return operationalDashboard();
  return state.role === 'tutor' ? tutorDashboard() : studentDashboard();
}
function studentDashboard() {
  const today = localToday();
  const period = today.slice(0,7);
  const sessions = todaySessions();
  const next = sessions.length ? null : nextScheduledSession();
  const records = scopedAttendance();
  const present = records.filter(item => item.date.startsWith(period) && wasPresent(item)).length;
  const panel = sessions.length ? scheduleCards(sessions) : next ?
    `<p class="schedule-next-date">${fullDay(next.date)}</p>${scheduleCards([next])}` :
    empty('Jadwal belum tersedia','Jadwal belajar muncul setelah kelas ditetapkan.');
  const openBills = myInvoices().filter(item => moneyPaid(item) < item.total).length;
  return pageTitle('Halo, '+clean(actorName()),fullDay(today),workspaceLink(openBills ? 'Tagihan Saya · '+openBills : 'Tagihan Saya','my-billing','wallet'))+
    `<div class="dashboard-grid personal-dashboard">
      <section class="panel animate" style="--order:1">${panelHead(sessions.length ? 'Belajar Hari Ini' : 'Jadwal Berikutnya',
        !sessions.length && next ? 'Hari ini tidak ada kelas.' : '',linkButton('Jadwal saya','schedule'))}${panel}</section>
      ${personalQrPanel()}
    </div><div class="metrics personal-metrics">
      ${metric('Kelas hari ini',sessions.length,'calendar-days','',null,2)}
      ${metric('Kehadiran bulan ini',present,'scan-line','t-green',null,3)}
      ${metric('Saldo poin',pointsBalance(currentActor()),'star','t-amber',null,4)}
    </div>`;
}
function students() {
  const items = db.students.filter(item => queryMatches(item.name,item.school,programsLabel(item),item.parent) && (!state.filter || item.status === state.filter));
  return pageTitle('Data Siswa','Kelola profil siswa, wali, dan program belajar.',button('Tambah siswa','user-round-plus','student-form','primary')) + `<section class="panel animate" style="--order:1">
    ${toolbar(searchBox('Cari siswa…'),dropdown('filter','Status siswa',[['','Semua status'],'Aktif','Nonaktif'],state.filter))}
    ${dataRows(items,['Nama siswa','Jenjang','Program','Orang tua / wali','Status','Aksi'],(item,i) => [personCell(item.name,item.school,i),clean(item.grade),clean(programsLabel(item)),clean(item.parent),chip(item.status),openButton('Detail','student-detail',item.id)+openButton('Edit','student-form',item.id)])}
  </section>`;
}
function admissions() {
  const items = db.applicants.filter(item => queryMatches(item.name,programsLabel(item),item.parent) &&
    (!state.filter || item.status === state.filter || state.filter === 'pending' && ['Menunggu','Ditinjau'].includes(item.status)));
  return pageTitle('Pendaftaran Siswa','Tinjau calon siswa, tetapkan sesi, dan aktifkan pendaftaran.',button('Pendaftaran baru','plus','applicant-form','primary')) + `<section class="panel animate" style="--order:1">
    ${toolbar(searchBox('Cari calon siswa…'),dropdown('filter','Status pendaftaran',[['','Semua status'],['pending','Menunggu tindak lanjut'],'Menunggu','Ditinjau','Disetujui','Ditolak'],state.filter))}
    ${dataRows(items,['Calon siswa','Program','Tanggal daftar','Status','Aksi'],(item,i) => [personCell(item.name,item.grade,i),clean(programsLabel(item)),formatDate(item.date),chip(item.status),openButton('Tinjau','applicant-detail',item.id)])}
  </section>`;
}
function tutors() {
  const employeeTab = state.tab === 'employees';
  const items = (employeeTab ? db.employees : db.tutors).filter(item => queryMatches(item.name,subjectsForTutor(item).join(' '),item.position) && (!state.filter || subjectsForTutor(item).includes(state.filter)));
  const actions = button('Unduh Excel','download','staff-export') + button('Unduh PDF','file-text','staff-pdf') +
    button(employeeTab ? 'Tambah karyawan' : 'Tambah tutor','plus',employeeTab ? 'employee-form' : 'tutor-form','primary');
  const headers = employeeTab ? ['Nama karyawan','Posisi','Mulai bekerja','Status','Aksi'] : ['Nama tutor','Mata pelajaran','Mulai bekerja','Ketersediaan','Status','Aksi'];
  return pageTitle('Tutor & Karyawan','Kelola profil pengajar, staf, dan ketersediaan kelas.',actions) + `<section class="panel animate" style="--order:1">
    ${pills([['','Daftar tutor'],['employees','Data karyawan']],state.tab)}
    ${toolbar(searchBox(employeeTab ? 'Cari karyawan…' : 'Cari tutor…'),employeeTab ? '' : dropdown('filter','Filter mata pelajaran',[['','Semua mata pelajaran'],...subjects],state.filter))}
    ${dataRows(items,headers,(item,i) => [
      personCell(item.name,employeeTab ? '' : item.position,i),clean(employeeTab ? item.position : subjectsForTutor(item).join(' · ')),formatDate(item.started),
      ...(employeeTab ? [] : [clean(item.availability)]),chip(item.status),
      openButton('Detail',employeeTab ? 'employee-detail' : 'tutor-detail',item.id)+openButton('Edit',employeeTab ? 'employee-form' : 'tutor-form',item.id),
    ])}
  </section>`;
}
function schedule() {
  const teammate = state.teamTutor;
  const tabs = [['','Mingguan'],['daily','Harian']];
  if (canEdit()) tabs.push(['changes','Reschedule'],['covers','Pengajar pengganti'],['extras','Extra jam']);
  const histories = teammate ? '' : pills(tabs,state.tab);
  let rows;
  if (state.tab === 'changes') {
    const histories = [
      ...db.moves.map(item => ({...item,label:showName('students',item.student),extra:item.minutes+' menit',staff:item.approvedBy})),
      ...db.changes.map(item => ({...item,label:db.sessions.find(s => s.id === item.session)?.title ?? 'Sesi kelas',extra:'—',staff:item.admin})),
    ].sort(byNewest);
    rows = dataRows(histories,['Siswa / kelas','Jadwal awal','Jadwal pengganti','Extra terjadwal','Alasan','Diproses oleh'],
      item => [clean(item.label),clean(item.before),clean(item.after),clean(item.extra),clean(item.reason),clean(item.staff)]);
  } else if (state.tab === 'covers') {
    rows = dataRows(db.covers.slice().sort(byNewest),['Tanggal','Tutor utama','Pengganti','Sesi','Alasan'],item => [formatDate(item.date),clean(showName('tutors',item.tutor)),clean(showName('tutors',item.substitute)),clean(db.sessions.find(s => s.id === item.session)?.title || '—'),clean(item.reason)]);
  } else if (state.tab === 'extras') {
    rows = dataRows(db.extras.filter(isInPeriod).slice().sort(byNewest),['Tanggal','Siswa','Tutor','Extra jam','Biaya siswa','Alasan','Disetujui'],item => [formatDate(item.date),clean(studentRecord(item)),clean(showName('tutors',item.tutor)),item.minutes+' menit',rupiah(item.bill),clean(item.reason),clean(item.approver)]);
  } else {
    rows = state.tab === 'daily' && !teammate ? agendaPanel() : weeklyAgenda();
  }
  const create = state.tab === 'extras' ? button('Catat extra jam','plus','extra-select','primary') : state.tab === 'covers' ? button('Tunjuk pengganti','plus','cover-select','primary') : state.tab === 'changes' ? button('Ubah jadwal pertemuan','calendar-clock','move-select')+button('Pindah sesi siswa','repeat-2','move-student-form','primary') : button('Tambah sesi lepas','plus','session-form')+'<a class="button primary" href="#classes">'+icon('panels-top-left')+' Kelola kelas</a>';
  const heading = canEdit() ? pageTitle('Jadwal Kelas','Lihat pola mingguan, sesi harian, dan perubahan pertemuan.',create) :
    teammate ? pageTitle('Jadwal Tim',clean(showName('tutors',teammate)),workspaceLink('Kembali ke tim','class-team/pengajar','arrow-left')) :
    pageTitle(state.role === 'tutor' ? 'Jadwal Mengajar' : 'Jadwal Saya',state.role === 'tutor' ? 'Kalender pertemuan yang ditugaskan ke akunmu.' : 'Kalender kelas yang kamu ikuti.');
  return heading+`<section class="panel animate" style="--order:1">${histories}${state.tab === 'extras' ? toolbar('',periodControl(db.extras)) : ''}${rows}</section>`;
}

function attendance() {
  if (isStationView()) return autoRoomStation();
  const tabs = canEdit() ? pills([['','Per kelas'],['student','Riwayat siswa'],['tutor','Riwayat pengajar']],state.tab) : '';
  if (canEdit() && !state.tab) {
    return pageTitle('Absensi','Pantau QR, kehadiran pengajar, dan daftar siswa per kelas.',stationLink('Pemindai ruang',true))+
      `<section class="panel animate" style="--order:1">${tabs}${agendaPanel(true)}</section>`;
  }
  const type = state.role === 'tutor' || state.tab === 'tutor' ? 'tutor' : 'student';
  const rows = scopedAttendance().filter(item => item.type === type && isInPeriod(item) && (!state.dateOnly || item.date === state.date) && (!state.filter || item.status === state.filter) &&
    queryMatches(showName(type === 'tutor' ? 'tutors' : 'students',item.person),item.status)).sort((a,b) => byNewest(a,b) || b.time.localeCompare(a.time));
  const headers = tabs;
  const dateInput = `<input type="date" class="select-button" aria-label="Tanggal absensi" data-control="date" value="${state.dateOnly ? state.date : ''}">`;
  const filter = searchBox('Cari nama…') + (canEdit() ? dropdown('filter','Status kehadiran',[['','Semua status'],...attendanceStatuses,...(type === 'student' ? [RESCHEDULED] : [])],state.filter) : '');
  const period = periodControl(scopedAttendance()) + dateInput + (state.dateOnly ? button('Semua tanggal','','clear-date','small') : '');
  const edit = canEdit() || state.role === 'tutor' ? stationLink('Pemindai ruang',canEdit()) : '';
  const side = canEdit() ? type === 'student' ? roomAttendanceOverview() : tutorAttendanceSummary() : personalQrPanel();
  return pageTitle(canEdit() ? 'Absensi' : 'Absensi Saya',type === 'tutor' ? 'Kehadiran pengajar tercatat dari QR per sesi.' : 'Kehadiran siswa tercatat dari QR per sesi.',edit) + `<div class="split ${canEdit() ? '' : 'self-attendance'}"><section class="panel animate attendance-history" style="--order:1">${headers}${toolbar(filter,period)}
    ${dataRows(rows,['Nama','Tanggal','Jam','Status','Sumber',...(canEdit() ? ['Aksi'] : [])],(item,i) => [personCell(showName(type === 'tutor' ? 'tutors' : 'students',item.person),db.sessions.find(s => s.id === item.session)?.title ?? (type === 'tutor' ? 'Kehadiran harian' : ''),i),formatDate(item.date),clean(item.time),chip(item.status),clean(item.source)+(item.corrections.length ? ' · Dikoreksi' : ''),...(canEdit() ? [item.status === RESCHEDULED ? '—' : openButton('Koreksi','attendance-correction',item.id)] : [])])}
  </section>${side}</div>`;
}
function tutorAttendanceSummary() {
  const target = state.dateOnly ? state.date : attendanceDay();
  const daily = new Map(tutorDailyRecords(db.attendance.filter(item => item.date === target)).map(item => [item.person,item]));
  const tutorIds = [...new Set([...db.sessions.filter(item => item.date === target).map(item => item.tutor),...daily.keys()])];
  return `<section class="panel animate" style="--order:2">${panelHead('Ringkasan Harian Pengajar',formatDate(target))}<div class="panel-body">${tutorIds.length ? definition(tutorIds.map(key => {
    const entry = daily.get(key);
    return [showName('tutors',key),wasPresent(entry) ? entry.time+' WIB' : entry?.status ?? 'Belum scan'];
  })) : empty('Belum ada jadwal','Tidak ada tutor terjadwal.')}</div></section>`;
}
const pointsBalance = key => db.points.filter(item => item.student === key).reduce((total,item) => total+item.amount,0);
function points() {
  const items = db.points.filter(item => (canEdit() || item.student === currentActor()) && queryMatches(studentRecord(item),item.reason)).sort(byNewest);
  return pageTitle(canEdit() ? 'Poin Siswa' : 'Poin Saya','Riwayat perubahan dan saldo poin.',canEdit() ? button('Catat poin','plus','point-form','primary') : '') +
    `${canEdit() ? '' : `<div class="metrics">${metric('Saldo poin saya',pointsBalance(currentActor()),'star','t-amber','',1)}</div>`}
    <section class="panel animate" style="--order:1">${canEdit() ? toolbar(searchBox('Cari siswa atau alasan…')) : ''}
    ${dataRows(items,['Siswa','Tanggal','Perubahan','Saldo','Alasan','Dicatat oleh'],(item,i) => [personCell(studentRecord(item),'',i),formatDate(item.date),chip((item.amount > 0 ? '+' : '')+item.amount,item.amount > 0 ? 'green' : 'red'),pointsBalance(item.student),clean(item.reason),clean(item.admin)])}</section>`;
}
function billing() {
  const scope = db.invoices.filter(isInPeriod);
  const history = state.tab === 'history';
  const total = scope.reduce((sum,item) => sum+item.total,0);
  const paid = scope.reduce((sum,item) => sum+moneyPaid(item),0);
  const ratio = percent(paid,total);
  const tabs = pills([['','Daftar tagihan'],['history','Riwayat pembayaran']],state.tab);
  const period = periodControl(db.invoices);
  const rows = history ? billingHistory(scope,period) : billingInvoices(scope,period);
  return pageTitle('Pembayaran','Terbitkan tagihan per periode dan catat pembayaran yang diterima.',
    button('Tagihan satu siswa','user-round','invoice-form')+button('Buat tagihan massal','plus','invoice-bulk-form','primary'))+(isOwner() ? `<div class="metrics">
    ${metric('Total tagihan',compactMoney(total),'receipt','',chip(scope.length + ' tagihan','blue'),1,rupiah(total))}
    ${metric('Pembayaran diterima',compactMoney(paid),'wallet','t-green',total ? chip(ratio + '% tertagih','green') : '',2,rupiah(paid))}
    ${metric('Sisa tagihan',compactMoney(total-paid),'hourglass','t-amber',null,3,rupiah(total-paid))}
    ${metric('Tagihan lunas',scope.filter(item => invoiceStatus(item) === 'Lunas').length,'circle-check','t-sky',null,4)}
    </div>` : '')+`<section class="panel animate" style="--order:1">${tabs}${rows}</section>`;
}
function billingInvoices(scope,period) {
  const items = scope.filter(item => queryMatches(studentRecord(item),invoiceStatus(item)) &&
    (!state.filter || invoiceStatus(item) === state.filter || state.filter === 'unsettled' && item.due < localToday() && moneyPaid(item) < item.total));
  const controls = period+dropdown('filter','Filter tagihan',[['','Semua status'],['unsettled','Lewat jatuh tempo'],'Lunas','Sebagian','Terlambat','Belum dibayar'],state.filter);
  return toolbar(searchBox('Cari nama siswa…'),controls)+dataRows(items,['Siswa','Jatuh tempo','Tagihan','Terbayar','Status','Aksi'],(item,i) =>
    [personCell(studentRecord(item),monthLabel(item.period),i),formatDate(item.due),rupiah(item.total),rupiah(moneyPaid(item)),chip(invoiceStatus(item)),
      openButton('Detail','invoice-detail',item.id)+(moneyPaid(item) < item.total ? openButton('Catat bayar','pay-form',item.id) : '')]);
}
function billingHistory(scope,period) {
  const items = scope.flatMap(invoice => invoice.payments.map((payment,index) => ({...payment,invoice,index})))
    .filter(item => queryMatches(studentRecord(item.invoice),item.method,item.note)).sort(byNewest);
  return toolbar(searchBox('Cari siswa atau metode…'),period)+dataRows(items,['Siswa','Tanggal bayar','Nominal','Metode','Referensi','Bukti'],(item,i) => [
    personCell(studentRecord(item.invoice),monthLabel(item.invoice.period),i),formatDate(item.date),rupiah(item.amount),clean(item.method),clean(item.note || '—'),
    button('Lihat bukti','receipt-text','receipt-detail','small',receiptAttributes(item.invoice.id,item.index)),
  ]);
}
function seniorOn(tutor,date) {
  const anniversary = dateAt(tutor.started);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear()+2);
  return date > anniversary;
}
function tutorPayroll(period) {
  const snapshot = db.payroll[period];
  if (snapshot) return snapshot.rows;
  const periodEnd = dateAt(period+'-01');
  periodEnd.setUTCMonth(periodEnd.getUTCMonth()+1,0);
  return db.tutors.map(tutor => {
    const sessions = db.sessions.filter(session => session.tutor === tutor.id && session.date.startsWith(period) && classDelivered(session));
    let day = 0;
    let fee = 0;
    for (const session of sessions) {
      const isDay = sessionShift(session) === 'Siang';
      const senior = seniorOn(tutor,dateAt(session.date));
      const rate = senior ? (isDay ? db.rates.seniorDay : db.rates.seniorNight) : (isDay ? db.rates.day : db.rates.night);
      if (isDay) day++;
      fee += rate;
    }
    const extra = extraTutorMinutes(tutor.id,period);
    return {id:tutor.id,name:tutor.name,subject:subjectsForTutor(tutor).join(' · '),senior:seniorOn(tutor,periodEnd),day,night:sessions.length-day,extra,total:fee+Math.round(extra/60*db.rates.extra)};
  });
}
function payroll() {
  const items = tutorPayroll(state.period);
  const final = db.payroll[state.period];
  return pageTitle('Penggajian Tutor','Fee mengikuti shift Siang atau Malam. Minimum pengajar 8 sesi per bulan.',button('Atur tarif','sliders-horizontal','rates-form')+button('Ekspor Excel','download','payroll-export')+button('Unduh PDF','file-text','payroll-pdf')+(!final ? button('Finalisasi','lock-keyhole','payroll-final','primary') : ''))+`<div class="metrics">
    ${metric('Total fee',compactMoney(items.reduce((total,item) => total+item.total,0)),'banknote','t-green','',1)}
    ${metric('Tutor dihitung',items.length,'graduation-cap','t-violet','',2)}
    ${metric('Sesi tercatat',items.reduce((total,item) => total+item.day+item.night,0),'calendar-check','',null,3)}
    ${metric('Extra jam',items.reduce((total,item) => total+item.extra,0)+' menit','timer','t-amber',null,4)}
    </div><section class="panel animate" style="--order:4">${toolbar(chip(final ? 'Final' : 'Draft'),periodControl(db.sessions))}
    ${dataRows(items,['Tutor','Masa kerja akhir bulan','Minimum bulanan','Sesi siang','Sesi malam','Extra jam','Total fee'],(item,i) => [personCell(item.name,item.subject,i),item.senior ? '> 2 tahun' : '≤ 2 tahun',item.day+item.night+' / '+TUTOR_MONTH_TARGET,item.day,item.night,item.extra+' menit',rupiah(item.total)])}</section>`;
}
function getReport() {
  if (state.page === 'parent-reports' && canEdit()) {
    const entries = db.attendance.filter(item => !item.preview && item.type === 'student' && item.person === state.reportStudent && isInPeriod(item) && item.status !== RESCHEDULED).sort(byNewest);
    const related = db.changes.filter(item => isInPeriod(item) && db.sessions.some(s => s.id === item.session && sessionRoster(s).includes(state.reportStudent)));
    const moves = db.moves.filter(item => item.student === state.reportStudent && [item.sourceDate,item.targetDate].some(date => date.startsWith(state.period)));
    return {
      title:'Laporan Kehadiran Siswa · '+showName('students',state.reportStudent),
      summary:[['Pertemuan tercatat',entries.length],...attendanceStatuses.map(status => [status,entries.filter(item => item.status === status).length])],
      headers:['Tanggal','Sesi / catatan','Jam','Status'],
      rows:entries.map(item => [formatDate(item.date),db.sessions.find(s => s.id === item.session)?.title || 'Sesi bimbel',item.time,item.status]).concat(
        related.map(item => [formatDate(item.date),item.reason,'—','Reschedule']),
        moves.map(item => [formatDate(item.sourceDate),item.before+' → '+item.after+(item.minutes ? ' · Extra '+item.minutes+' menit' : ''),'—',RESCHEDULED])),
    };
  }
  if (state.page !== 'reports' || !isOwner()) return null;
  const analytics = monthlyAnalytics(state.period);
  const studentCounts = attendanceCounts(analytics.studentAttendance);
  const tutorCounts = attendanceCounts(analytics.tutorAttendance);
  const rows = [
    ['Siswa','Siswa aktif akhir periode',analytics.students.length],['Siswa','Siswa baru',analytics.newStudents],['Siswa','Siswa nonaktif bulan ini',analytics.inactive],
    ...attendanceStatuses.map(status => ['Absensi siswa',status,studentCounts[status]]),
    ...attendanceStatuses.map(status => ['Absensi harian tutor',status,tutorCounts[status]]),
    ['Keuangan','Total tagihan',rupiah(analytics.billed)],['Keuangan','Pembayaran diterima',rupiah(analytics.revenue)],
    ['Keuangan','Sisa tagihan akhir periode',rupiah(analytics.balance)],['Keuangan','Fee tutor',rupiah(analytics.fee)],
    ['Jadwal','Sesi terjadwal',analytics.sessions],['Jadwal','Sesi terlaksana',analytics.confirmed],
    ['Jadwal','Reschedule',analytics.changes],['Jadwal','Tutor pengganti',analytics.covers],['Jadwal','Extra jam',analytics.minutes+' menit'],
  ];
  return {
    title:'Laporan Operasional Owner',
    summary:[['Siswa aktif akhir periode',analytics.students.length],['Siswa baru',analytics.newStudents],
      ['Pemasukan',compactMoney(analytics.revenue)],['Sisa tagihan',compactMoney(analytics.balance)]],
    headers:['Kategori','Indikator','Nilai'],rows,
  };
}
function reports() {
  const report = getReport();
  if (!report) return unavailableAccount();
  const parent = state.page === 'parent-reports';
  const symbols = ['users-round','user-round-plus','wallet','hourglass','clipboard-list'];
  const periods = periodControl(analyticsRecords());
  const chooser = parent ? dropdown('reportStudent','Pilih siswa',db.students.map(item => [item.id,item.name]),state.reportStudent) : '';
  return pageTitle(parent ? 'Laporan Orang Tua' : 'Laporan Bulanan',parent ? 'Pilih siswa dan periode kehadiran untuk dibagikan ke wali.' : 'Tinjau rekap keuangan, kehadiran, dan operasional per bulan.',button('Ekspor Excel','download','report-export')+button('Unduh PDF','file-text','report-pdf','primary'))+`<div class="metrics report-metrics">
    ${report.summary.map(([label,value],i) => metric(label,value,symbols[i],['','t-violet','t-green','t-amber','t-sky'][i],null,i+1)).join('')}
    </div><section class="panel animate" style="--order:4">
    ${toolbar(`<strong class="toolbar-title">${clean(report.title)}</strong>`,chooser+periods)}
    ${table(report.headers,report.rows.map(row => row.map(clean)))}</section>`;
}
function settingsPage() {
  const accounts = db.admins.slice().sort((a,b) => Number(b.status === 'Aktif')-Number(a.status === 'Aktif') ||
    a.name.localeCompare(b.name,'id'));
  return pageTitle('Akses Admin','Atur siapa yang bisa mengelola operasional Himawari.',
    button('Tambah admin','user-round-plus','admin-form','primary'))+
    `<section class="panel animate" style="--order:1">
      ${panelHead('Akun Admin','Admin mengelola jadwal, siswa, absensi, dan tagihan. Pengaturan akses dan penggajian dikelola Owner.')}
      ${toolbar(searchBox('Cari nama atau email admin…'))}
      ${dataRows(accounts.filter(item => queryMatches(item.name,item.email)),['Admin','Ditambahkan','Status','Aksi'],(item,i) => [
        personCell(item.name,item.email,i),formatDate(item.created),chip(item.status),
        openButton(item.status === 'Aktif' ? 'Cabut akses' : 'Aktifkan lagi','admin-access-form',item.id),
      ])}
    </section>`;
}
function unavailableAccount() {
  return pageTitle('Akses Admin Dinonaktifkan','Akun ini sudah kehilangan akses ke ruang kerja.')+
    `<section class="panel animate"><div class="panel-body stack"><p>Hubungi Owner untuk mengaktifkan kembali akun.</p>
      <div class="actions start">${button('Kembali ke pilihan demo','shuffle','demo','primary')}<a class="button" href="#beranda">Beranda Himawari</a></div>
    </div></section>`;
}
function backup() {
  return pageTitle('Backup Data','Unduh salinan data demo atau pulihkan dari berkas cadangan.') + `<div class="split">
    <section class="panel animate" style="--order:1">${panelHead('Cadangan Sistem','Berkas JSON menyimpan data demo di browser ini.')}
    <div class="panel-body stack"><p>Cadangan memuat data siswa, tutor, jadwal, kehadiran, pembayaran, dan riwayat administrasi.</p><div class="actions start">${button('Unduh backup','download','backup-export','primary')}${button('Pulihkan backup','upload','backup-form')}</div></div></section>
    <section class="panel animate" style="--order:2">${panelHead('Data Demo','Kembalikan isi dashboard ke data awal.')}<div class="panel-body">${button('Reset data demo','rotate-ccw','reset-dialog','danger')}</div></section></div>`;
}
