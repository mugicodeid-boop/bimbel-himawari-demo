const attendanceStatuses = ['Hadir','Terlambat','Izin','Sakit','Alpa'];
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
const newestCorrection = (a,b) => (b?.correctedAt ?? 0) - (a?.correctedAt ?? 0);
const todaySessions = () => sessionsForRole().filter(item => item.date === localToday() && (state.role !== 'student' || !isMovedOut(item,currentActor()))).sort((a,b) => a.start.localeCompare(b.start));
const classIcon = subject => ({'Matematika':'calculator','Bahasa Inggris':'languages','IPA':'flask-conical','Calistung':'book-open','Persiapan UTBK':'notebook-pen'})[subject] || 'book-open';
const classColor = subject => ({'Bahasa Inggris':'t-violet','IPA':'t-green','Calistung':'t-amber','Persiapan UTBK':'t-sky'})[subject] || '';
const studentRecord = item => showName('students',item.student);
function nextScheduledSession() {
  const person = currentActor();
  return sessionsForRole().filter(item => !item.cancellation && item.date > localToday() &&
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
function personalClassAction(session,type) {
  if (!session) return workspaceLink('Buka jadwal','schedule','calendar-days','focus-button');
  if (personalQrAvailable(session,type,currentActor())) return button('QR & scan absensi','scan-line','personal-qr','focus-button',`data-key="${clean(session.id)}"`);
  const entry = type === 'tutor' ? tutorSessionEntry(session) : studentSessionEntry(session,currentActor());
  const gate = roomGate(session);
  const status = entry ? entry.status+(entry.time !== '—' ? ' pukul '+entry.time+' WIB' : '') :
    gate && roomNow(session) < gate.opened ? 'QR dibuka '+windowLabel(gate.opened) : 'Lihat status pertemuan';
  return `<p class="class-checkin-status">${icon(entry && wasPresent(entry) ? 'circle-check' : 'clock')} ${clean(status)}</p>
    <div class="actions start">${button(type === 'tutor' ? 'Lihat anggota' : 'Lihat detail kelas',type === 'tutor' ? 'users-round' : 'calendar-days',
      type === 'tutor' ? 'class-members' : 'session-detail','focus-button',`data-key="${clean(session.id)}"`)}</div>`;
}
function studentDashboard() {
  const today = localToday();
  const period = today.slice(0,7);
  const sessions = todaySessions();
  const person = currentActor();
  const featured = personalPanelData().active[0] ?? sessions.find(item => !item.cancellation && sessionTimes(item).end >= Date.now()) ?? nextScheduledSession() ?? sessions.at(-1);
  const future = sessionsForRole().filter(item => !item.cancellation && item !== featured && item.date >= today && sessionTimes(item).end >= Date.now() &&
    !isMovedOut(item,person)).sort(bySchedule).slice(0,4);
  const open = myInvoices().filter(item => moneyPaid(item) < item.total).sort((a,b) => a.due.localeCompare(b.due));
  const move = db.moves.find(item => item.student === person && item.targetDate >= today);
  const pendingPrograms = programsFor(pick('students',person)).filter(program =>
    !(db.classes ?? []).some(group => group.subject === program && group.students.includes(person)) &&
    !sessionsForRole().some(session => session.subject === program && session.date >= today));
  return pageTitle('Hari ini',clean(actorName())+' · '+fullDay(today))+
    `<section class="workspace-focus animate"><div class="workspace-focus-copy">
      <span class="workspace-focus-label">${icon('calendar-days')} ${featured?.date === today ? 'Kelas hari ini' : 'Kelas berikutnya'}</span>
      <h2>${featured ? clean(featured.title) : 'Belum ada kelas terjadwal'}</h2>
      <p>${featured ? clean(fullDay(featured.date)+' · '+featured.start+'–'+agendaEnd(featured)+' WIB · '+featured.room+' · '+showName('tutors',featured.tutor)) :
        'Jadwal muncul setelah Himawari menempatkanmu di kelas.'}</p>
      ${personalClassAction(featured,'student')}
    </div><div class="workspace-focus-counts">
      <a href="#schedule"><strong>${weeklyStudentBookings(person,today).length}</strong><span>Pertemuan minggu ini</span></a>
      <a href="#my-billing"><strong>${open.length}</strong><span>Tagihan terbuka</span></a>
    </div></section>
    <div class="dashboard-grid workspace-dashboard"><section class="panel animate" style="--order:2">
      ${panelHead('Jadwal belajar','',linkButton('Jadwal lengkap','schedule'))}
      ${future.length ? `<div class="work-agenda">${future.map(item => `<p class="schedule-next-date">${fullDay(item.date)}</p>${scheduleCards([item])}`).join('')}</div>` :
        empty('Belum ada pertemuan lain','Cek kalender untuk melihat semua jadwal.')}
    </section><div class="stack">
      ${pendingPrograms.length ? `<section class="panel animate">${panelHead('Menunggu penempatan')}
        <div class="panel-body">${pendingPrograms.map(program => chip(program,'blue')).join(' ')}</div></section>` : ''}
      ${move ? `<section class="panel animate">${panelHead('Perubahan jadwal')}${definition([['Jadwal pengganti',move.after],['Tambahan waktu',move.minutes+' menit']])}</section>` : ''}
      <section class="panel animate">${panelHead('Tagihan berikutnya','',linkButton('Tagihan saya','my-billing'))}
      ${open.length ? definition([['Sisa tagihan',rupiah(open[0].total-moneyPaid(open[0]))],['Jatuh tempo',formatDate(open[0].due)]]) :
        empty('Tidak ada tagihan terbuka','Riwayat tersedia di Tagihan saya.')}</section>
    </div></div>`;

}
function pendingProgramsByStudent() {
  const placed = new Map();
  for (const group of db.classes ?? []) {
    for (const student of group.students) {
      if (!placed.has(student)) placed.set(student,new Set());
      placed.get(student).add(group.subject);
    }
  }
  return new Map(activeStudents().map(student => [student.id,programsFor(student).filter(program => !placed.get(student.id)?.has(program))])
    .filter(([,programs]) => programs.length));
}
function students() {
  const group = classById(state.studentClass);
  const pending = pendingProgramsByStudent();
  const items = db.students.filter(item => queryMatches(item.id,item.name,item.school,programsLabel(item),item.parent) &&
    (!state.filter || item.status === state.filter) &&
    (state.studentScope !== 'unplaced' || pending.has(item.id)) && (!state.studentLevel || studentFitsLevel(item,state.studentLevel)) &&
    (!state.studentProgram || programsFor(item).includes(state.studentProgram)) && (!group || group.students.includes(item.id)))
    .map((item,index) => ({item,index,level:(sessionLevels.indexOf(gradeLevel(item.grade))+sessionLevels.length+1)%(sessionLevels.length+1),grade:Number(item.grade.match(/\d+/)?.[0] ?? 99)}))
    .sort((a,b) => a.level-b.level || a.grade-b.grade || a.item.name.localeCompare(b.item.name,'id')).map(entry => entry.item);
  return pageTitle('Data siswa','Kelola profil siswa, wali, program belajar dan penempatan kelas.',button('Tambah siswa','user-round-plus','student-form','primary')) +
    `<section class="panel animate" style="--order:1">
    <nav class="team-nav" aria-label="Daftar siswa">
      <a href="#students"${!state.studentScope ? ' aria-current="page"' : ''}>Semua siswa</a>
      <a href="#students/unplaced"${state.studentScope === 'unplaced' ? ' aria-current="page"' : ''}>Perlu penempatan <span class="nav-count">${pending.size}</span></a>
    </nav>
    ${toolbar(searchBox('Cari nama atau nomor siswa…'),
      dropdown('filter','Status siswa',[['','Semua status'],'Aktif','Nonaktif'],state.filter)+
      dropdown('studentLevel','Jenjang siswa',[['','Semua jenjang'],...sessionLevels],state.studentLevel)+
      dropdown('studentProgram','Program siswa',[['','Semua program'],...subjects],state.studentProgram)+
      dropdown('studentClass','Kelas siswa',[['','Semua kelas'],...(db.classes ?? []).map(item => [item.id,item.name])],state.studentClass))}
    ${dataRows(items,['Nama siswa','Jenjang','Program','Penempatan','Status','Aksi'],(item,i) => [personCell(item.name,item.school,i),clean(item.grade),clean(programsLabel(item)),item.status !== 'Aktif' ? '—' : pending.has(item.id) ? clean(pending.get(item.id).join(', '))+' belum ada kelas' : chip('Sudah ditempatkan','green'),
      chip(item.status),openButton('Detail','student-detail',item.id)+(pending.has(item.id) ? button('Tempatkan','','place-student','small soft',`data-key="${clean(item.id)}"`) : '')])}
  </section>`;
}
const isOpenApplicant = item => ['Menunggu','Ditinjau'].includes(item.status);
function admissions() {
  const items = db.applicants.filter(item => queryMatches(item.name,programsLabel(item),item.parent) &&
    (!state.admissionAssignee || isOpenApplicant(item) && (state.admissionAssignee === 'unassigned' ? !item.assignedAdmin : item.assignedAdmin === state.admissionAssignee)) &&
    (!state.filter || item.status === state.filter || state.filter === 'pending' && ['Menunggu','Ditinjau'].includes(item.status)));
  return pageTitle('Pendaftaran','Tinjau calon siswa, lalu aktifkan dan tempatkan ke kelas.',button('Tambah pendaftaran','plus','applicant-form','primary')) + `<section class="panel animate" style="--order:1">
    <nav class="team-nav" aria-label="Antrean pendaftaran">
      <a href="#admissions"${!state.admissionAssignee && !state.filter ? ' aria-current="page"' : ''}>Semua pendaftaran</a>
      <a href="#admissions/pending"${state.filter === 'pending' ? ' aria-current="page"' : ''}>Perlu diproses <span class="nav-count">${db.applicants.filter(isOpenApplicant).length}</span></a>
      <a href="#admissions/assigned/unassigned"${state.admissionAssignee === 'unassigned' ? ' aria-current="page"' : ''}>Belum ditugaskan</a>
      ${state.role === 'admin' ? `<a href="#admissions/assigned"${state.admissionAssignee === currentActor() ? ' aria-current="page"' : ''}>Tugas saya</a>` : ''}
    </nav>
    ${toolbar(searchBox('Cari calon siswa…'),dropdown('filter','Status pendaftaran',[['','Semua status'],'Menunggu','Ditinjau','Disetujui','Ditolak'],state.filter === 'pending' ? '' : state.filter))}
    ${dataRows(items,['Calon siswa','Program','Tanggal daftar','Admin','Status','Aksi'],(item,i) => [personCell(item.name,item.grade,i),clean(programsLabel(item)),
      formatDate(item.date),clean(pick('admins',item.assignedAdmin)?.name ?? 'Belum ditugaskan'),chip(item.status),openButton('Tinjau','applicant-detail',item.id)])}
  </section>`;
}
function tutors() {
  const items = db.tutors.filter(item => queryMatches(item.name,subjectsForTutor(item).join(' '),item.position) && (!state.filter || subjectsForTutor(item).includes(state.filter)));
  return pageTitle('Tutor','Kelola profil tutor, mata pelajaran, dan ketersediaan mengajar.',exportMenu('staff-export','staff-pdf')+button('Tambah tutor','plus','tutor-form','primary')) +
    `<section class="panel animate" style="--order:1">
    ${toolbar(searchBox('Cari tutor…'),dropdown('filter','Filter mata pelajaran',[['','Semua mata pelajaran'],...subjects],state.filter))}
    ${dataRows(items,['Nama tutor','Mata pelajaran','Mulai bekerja','Ketersediaan','Status','Aksi'],(item,i) => [
      personCell(item.name,item.position,i),clean(subjectsForTutor(item).join(' · ')),formatDate(item.started),clean(item.availability),chip(item.status),
      openButton('Detail','tutor-detail',item.id),
    ])}
  </section>`;
}
const scheduleChangeTypes = [['move','Reschedule'],['change','Jadwal pertemuan diubah'],['cover','Pengajar pengganti'],['extra','Extra jam']];
function scheduleChanges() {
  const title = key => db.sessions.find(item => item.id === key)?.title ?? 'Sesi kelas';
  const records = [
    ...db.moves.map(item => ({type:'move',date:item.date,who:showName('students',item.student),detail:item.before+' → '+item.after+(item.minutes ? ' · extra '+item.minutes+' menit' : ''),reason:item.reason,by:item.approvedBy})),
    ...db.changes.map(item => ({type:'change',date:item.date,who:title(item.session),detail:item.before+' → '+item.after,reason:item.reason,by:item.admin})),
    ...db.covers.map(item => ({type:'cover',date:item.date,who:title(item.session),detail:showName('tutors',item.tutor)+' → '+showName('tutors',item.substitute),reason:item.reason,by:item.admin})),
    ...db.extras.map(item => ({type:'extra',date:item.date,who:studentRecord(item)+' · '+showName('tutors',item.tutor),detail:item.minutes+' menit · '+rupiah(item.bill),reason:item.reason,by:item.approver})),
  ].filter(item => (!state.filter || item.type === state.filter) && queryMatches(item.who,item.detail,item.reason)).sort(byNewest);
  const labels = Object.fromEntries(scheduleChangeTypes);
  const colors = {move:'blue',change:'violet',cover:'green',extra:'amber'};
  return toolbar(searchBox('Cari siswa, kelas, atau alasan…'),dropdown('filter','Jenis perubahan',[['','Semua jenis'],...scheduleChangeTypes],state.filter))+
    dataRows(records,['Tanggal','Jenis','Siswa / kelas','Perubahan','Alasan','Dicatat oleh'],
      item => [formatDate(item.date),chip(labels[item.type],colors[item.type]),clean(item.who),clean(item.detail),clean(item.reason || '—'),clean(item.by || '—')]);
}
const calendarViewSwitch = () => `<div class="segmented" role="group" aria-label="Tampilan kalender">${[['','Minggu'],['daily','Hari']].map(([key,label]) =>
  `<button type="button" data-action="tab" data-key="${key}" aria-pressed="${state.tab === key}">${label}</button>`).join('')}</div>`;
function schedule() {
  const teammate = state.teamTutor;
  const manage = canEdit() && !teammate;
  const calendar = !['workload','changes'].includes(state.tab) || !manage;
  const tabs = manage ? pills([['','Kalender'],['workload','Beban pengajar & ruang'],['changes','Riwayat perubahan']],calendar ? '' : state.tab) : '';
  const rows = !calendar ? state.tab === 'workload' ? weeklyWorkload() : scheduleChanges() :
    state.tab === 'daily' && !teammate ? agendaPanel() : weeklyAgenda();
  const create = state.tab === 'changes' ? button('Catat perubahan','plus','change-menu','primary') : state.tab === 'workload' ? '' :
    button('Tambah satu pertemuan','plus','session-form')+button('Atur jadwal mingguan','calendar-plus','schedule-class','primary');
  const heading = manage ? pageTitle('Jadwal','Kalender pertemuan, pembagian pengajar dan ruang, serta riwayat perubahan.',create) :
    teammate ? pageTitle('Jadwal '+clean(showName('tutors',teammate)),'Kalender mengajar per minggu.',
      workspaceLink(canEdit() ? 'Kembali ke beban pengajar' : 'Kembali ke tim',canEdit() ? 'schedule/beban' : 'class-team/pengajar','arrow-left')) :
    pageTitle(state.role === 'tutor' ? 'Jadwal mengajar' : 'Jadwal saya',state.role === 'tutor' ? 'Kalender pertemuan yang ditugaskan ke akunmu.' : 'Kalender kelas yang kamu ikuti.');
  return heading+`<section class="panel animate" style="--order:1">${tabs}${rows}</section>`;
}

function attendance() {
  const tabs = canEdit() ? pills([['','Per kelas'],['student','Riwayat siswa'],['tutor','Riwayat pengajar']],state.tab) : '';
  if (canEdit() && !state.tab) {
    return pageTitle('Absensi','Pantau hasil pemindaian dari akun pengajar dan siswa per kelas.')+
      `<section class="panel animate" style="--order:1">${tabs}${agendaPanel(true)}</section>`;
  }
  const type = state.role === 'tutor' || state.tab === 'tutor' ? 'tutor' : 'student';
  const rows = scopedAttendance().filter(item => item.type === type && isInPeriod(item) && (!state.dateOnly || item.date === state.date) && (!state.filter || item.status === state.filter) &&
    queryMatches(showName(type === 'tutor' ? 'tutors' : 'students',item.person),item.status)).sort((a,b) => (canEdit() ? newestCorrection(a,b) : 0) || byNewest(a,b) || b.time.localeCompare(a.time));
  const headers = tabs;
  const dateInput = `<input type="date" class="select-button" aria-label="Tanggal absensi" data-control="date" value="${state.dateOnly ? state.date : ''}">`;
  const filter = (canEdit() ? searchBox('Cari nama…') : '') + (canEdit() ? dropdown('filter','Status kehadiran',[['','Semua status'],...attendanceStatuses,...(type === 'student' ? [RESCHEDULED] : [])],state.filter) : '');
  const period = periodControl(scopedAttendance()) + dateInput + (state.dateOnly ? button('Semua tanggal','','clear-date','small') : '');
  const side = canEdit() ? type === 'student' ? '' : tutorAttendanceSummary() : personalQrPanel();
  return pageTitle(canEdit() ? 'Absensi' : 'Absensi Saya',type === 'tutor' ? 'Kehadiran pengajar tercatat dari QR per sesi.' : 'Kehadiran siswa tercatat dari QR per sesi.') + `<div class="${canEdit() && !side ? '' : 'split'} ${canEdit() ? '' : 'self-attendance'}">${canEdit() ? '' : side}<section class="panel animate attendance-history" style="--order:1">${!canEdit() ? panelHead('Riwayat kehadiran') : headers}${toolbar(filter,period)}
    ${dataRows(rows,['Nama','Tanggal','Jam','Status','Sumber',...(canEdit() ? ['Aksi'] : [])],(item,i) => [personCell(showName(type === 'tutor' ? 'tutors' : 'students',item.person),db.sessions.find(s => s.id === item.session)?.title ?? (type === 'tutor' ? 'Kehadiran harian' : ''),i),formatDate(item.date),clean(item.time),chip(item.status),clean(item.source)+(item.corrections.length ? ' · Dikoreksi' : ''),...(canEdit() ? [item.status === RESCHEDULED ? '—' : openButton('Koreksi','attendance-correction',item.id)] : [])])}
  </section>${canEdit() ? side : ''}</div>`;
}
function tutorAttendanceSummary() {
  const target = state.dateOnly ? state.date : attendanceDay();
  const daily = new Map(tutorDailyRecords(db.attendance.filter(item => item.date === target)).map(item => [item.person,item]));
  const tutorIds = [...new Set([...db.sessions.filter(item => item.date === target).map(item => item.tutor),...daily.keys()])];
  return `<section class="panel animate" style="--order:2">${panelHead('Ringkasan Harian Pengajar',formatDate(target))}<div class="panel-body">${tutorIds.length ? definition(tutorIds.map(key => {
    const entry = daily.get(key);
    return [showName('tutors',key),wasPresent(entry) ? entry.time+' WIB' : entry?.status ?? 'Belum scan'];
  })) : empty('Belum ada jadwal','Tidak ada pengajar terjadwal.')}</div></section>`;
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
    button('Tagihan satu siswa','user-round','invoice-form')+button('Buat tagihan','plus','invoice-bulk-form','primary'))+(isOwner() ? `<div class="metrics">
    ${metric('Total tagihan',compactMoney(total),'receipt','',chip(scope.length + ' tagihan','blue'),1,rupiah(total))}
    ${metric('Pembayaran diterima',compactMoney(paid),'wallet','t-green',total ? chip(ratio + '% tertagih','green') : '',2,rupiah(paid))}
    ${metric('Sisa tagihan',compactMoney(total-paid),'hourglass','t-amber',null,3,rupiah(total-paid))}
    ${metric('Tagihan lunas',scope.filter(item => invoiceStatus(item) === 'Lunas').length,'circle-check','t-sky',null,4)}
    </div>` : '')+`<section class="panel animate" style="--order:1">${tabs}${rows}</section>`;
}
function billingInvoices(scope,period) {
  const monthEnd = addDays(monthOffset(state.period,1)+'-01',-1);
  const historical = state.filter === 'overdue-asof';
  const paidAt = item => historical ? item.payments.filter(payment => payment.date <= monthEnd).reduce((sum,payment) => sum+payment.amount,0) : moneyPaid(item);
  const items = scope.filter(item => queryMatches(studentRecord(item),billingKindLabel(item),invoiceStatus(item)) &&
    (historical ? item.due < monthEnd && paidAt(item) < item.total : !state.filter || invoiceStatus(item) === state.filter));
  const controls = period+dropdown('filter','Status tagihan',[['','Semua status'],...invoiceStatuses],historical ? '' : state.filter);
  const note = historical ? `<div class="panel-note">${icon('info')}<span>Menampilkan tagihan yang masih tertunggak per akhir ${monthLabel(state.period)}.</span>${linkButton('Lihat semua tagihan','billing/'+state.period)}</div>` : '';
  return toolbar(searchBox('Cari nama siswa…'),controls)+note+dataRows(items,['Siswa','Jatuh tempo','Tagihan','Terbayar','Status','Aksi'],(item,i) =>
    [personCell(studentRecord(item),billingKindLabel(item),i),formatDate(item.due),rupiah(item.total),rupiah(paidAt(item)),chip(historical ? OVERDUE : invoiceStatus(item)),
      openButton('Detail','invoice-detail',item.id)+(!historical && moneyPaid(item) < item.total ? button('Catat bayar','','pay-form','small soft',`data-key="${clean(item.id)}"`) : '')]);
}
function billingHistory(scope,period) {
  const items = scope.flatMap(invoice => invoice.payments.map((payment,index) => ({...payment,invoice,index})))
    .filter(item => (!state.filter || item.method === state.filter) && queryMatches(studentRecord(item.invoice),item.method,item.admin))
    .sort((a,b) => byNewest(a,b) || (b.time ?? '').localeCompare(a.time ?? ''));
  const method = dropdown('filter','Metode pembayaran',[['','Semua metode'],...paymentMethods],state.filter);
  return toolbar(searchBox('Cari siswa atau admin…'),method+period)+dataRows(items,
    ['Detail','Nama Siswa','Program','Pembayaran','Nominal','Nama Admin','Waktu Pembayaran'],(item,i) => [
      button('Lihat detail','receipt-text','receipt-detail','small',receiptAttributes(item.invoice.id,item.index)),
      personCell(studentRecord(item.invoice),monthLabel(item.invoice.period),i),clean(paymentProgram(item.invoice,item)),clean(item.method),
      rupiah(item.amount),clean(item.admin || '—'),clean(paymentWhen(item)),
    ]);
}
function payroll() {
  const items = tutorPayroll(state.period);
  const final = db.payroll[state.period];
  const legacy = final && !usesAttendanceRates(final.rates);
  const missing = payrollMissingRates(items);
  const status = chip(final ? 'Final' : 'Draf')+(legacy ? chip('Tarif per sesi') : '')+
    (missing ? chip(missing+' pertemuan belum punya tarif','amber') : '')+
    (final?.review?.length ? chip(final.review.length+' koreksi perlu direkonsiliasi','amber') : '');
  const rates = final || !isOwner() ? button('Lihat tarif','sliders-horizontal','payroll-rates') :
    button('Atur tarif','sliders-horizontal','rates-form');
  const actions = rates+exportMenu('payroll-export','payroll-pdf')+
    (isOwner() && !final && !missing ? button('Finalisasi','lock-keyhole','payroll-final','primary') : '');
  const periods = [...db.sessions,...Object.keys(db.payroll).map(period => ({period}))];
  const description = legacy ? 'Rekap ini difinalisasi dengan tarif per sesi.' :
    'Honor per pertemuan dihitung dari tarif kategori dan masa kerja tutor dikali jumlah siswa hadir.';
  return pageTitle('Penggajian',description,actions)+`<div class="metrics">
    ${metric(missing ? 'Total sementara' : 'Total honor',compactMoney(items.reduce((total,item) => total+item.total,0)),'banknote','t-green','',1)}
    ${metric('Pengajar dihitung',items.length,'graduation-cap','t-violet','',2)}
    ${metric('Kehadiran siswa',legacy ? '—' : items.reduce((total,item) => total+payrollAttendance(item),0),'users-round','',null,3)}
    ${metric('Extra jam',items.reduce((total,item) => total+item.extra,0)+' menit','timer','t-amber',null,4)}
    </div><section class="panel animate" style="--order:4">${toolbar(status,periodControl(periods))}
    ${dataRows(items,['Pengajar','Target sesi','Sesi siang','Sesi malam','Kehadiran siswa','Extra jam','Total honor','Rincian'],(item,i) => [
      personCell(item.name,item.subject,i),
      chip(item.day+item.night+' / '+TUTOR_MONTH_TARGET,item.day+item.night < TUTOR_MONTH_TARGET ? 'amber' : 'green'),
      item.day,item.night,payrollAttendance(item) ?? '—',item.extra+' menit',rupiah(item.total),
      item.meetings ? openButton('Per pertemuan','payroll-detail',item.id) : '—',
    ])}</section>`;
}

function payrollDetail(key) {
  const item = tutorPayroll(state.period).find(row => row.id === key);
  if (!item?.meetings) return;
  showDialog('Rincian Honor Pengajar',clean(item.name)+' · '+monthLabel(state.period),
    definition([['Kehadiran siswa',payrollAttendance(item)],['Honor extra',rupiah(item.extraFee)],['Total honor tercatat',rupiah(item.total)]])+
    (item.meetings.length ? table(['Pertemuan','Tarif per siswa','Hadir','Honor'],item.meetings.map(meeting => [
      clean(formatDate(meeting.date))+'<br><strong>'+clean(meeting.title)+'</strong>',
      meeting.rate === null ? 'Jenjang belum diatur' : rupiah(meeting.rate)+'<br>'+payrollCategories[meeting.category]+' · '+payrollTenures[meeting.senior ? 'senior' : 'standard'],
      meeting.present,meeting.fee === null ? 'Perlu diperiksa' : rupiah(meeting.fee),
    ])) : empty('Belum ada pertemuan','Rincian muncul setelah kehadiran tutor tercatat.'))+dialogActions());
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
    ...attendanceStatuses.map(status => ['Absensi harian pengajar',status,tutorCounts[status]]),
    ['Keuangan','Total tagihan',rupiah(analytics.billed)],['Keuangan','Pembayaran diterima',rupiah(analytics.revenue)],
    ['Keuangan','Sisa tagihan akhir periode',rupiah(analytics.balance)],['Keuangan','Fee pengajar',rupiah(analytics.fee)],
    ['Jadwal','Sesi terjadwal',analytics.sessions],['Jadwal','Sesi terlaksana',analytics.confirmed],
    ['Jadwal','Reschedule',analytics.changes],['Jadwal','Pengajar pengganti',analytics.covers],['Jadwal','Extra jam',analytics.minutes+' menit'],
  ];
  return {
    title:'Laporan Operasional Owner',
    summary:[['Siswa aktif akhir periode',analytics.students.length],['Siswa baru',analytics.newStudents],
      ['Pemasukan',compactMoney(analytics.revenue)],['Sisa tagihan',compactMoney(analytics.balance)]],
    headers:['Kategori','Indikator','Nilai'],rows,
  };
}
function reports() {
  if (state.page === 'reports' && isOwner()) return ownerReportsPage();
  const report = getReport();
  if (!report) return unavailableAccount();
  const parent = state.page === 'parent-reports';
  const symbols = ['users-round','user-round-plus','wallet','hourglass','clipboard-list'];
  const periods = periodControl(analyticsRecords());
  const chooser = parent ? dropdown('reportStudent','Pilih siswa',db.students.map(item => [item.id,item.name]),state.reportStudent) : '';
  return pageTitle(parent ? 'Laporan Orang Tua' : 'Laporan Bulanan',parent ? 'Pilih siswa dan periode kehadiran untuk dibagikan ke wali.' : 'Tinjau rekap keuangan, kehadiran, dan operasional per bulan.',exportMenu('report-export','report-pdf'))+`<div class="metrics report-metrics">
    ${report.summary.map(([label,value],i) => metric(label,value,symbols[i],['','t-violet','t-green','t-amber','t-sky'][i],null,i+1)).join('')}
    </div><section class="panel animate" style="--order:4">
    ${toolbar(`<strong class="toolbar-title">${clean(report.title)}</strong>`,chooser+periods)}
    ${table(report.headers,report.rows.map(row => row.map(clean)))}</section>`;
}
function settingsPage() {
  const accountView = state.adminActivity && state.adminActivity !== 'all' ? pick('admins',state.adminActivity) : null;
  const nav = `<nav class="team-nav" aria-label="Pengelolaan Admin">
    <a href="#settings"${!state.adminActivity ? ' aria-current="page"' : ''}>Akun Admin</a>
    <a href="#settings/activity"${state.adminActivity ? ' aria-current="page"' : ''}>Aktivitas Admin</a>
  </nav>`;
  if (state.adminActivity) {
    const records = db.activity.filter(item => !item.ownerOnly && (item.role === 'admin' || !item.role && db.admins.some(account => account.name === item.actor)) &&
      (!accountView || (item.actorId ? item.actorId === accountView.id : item.actor === accountView.name)) && queryMatches(item.text,item.actor));
    return pageTitle('Aktivitas Admin',accountView?.name ?? 'Riwayat pekerjaan akun Admin.')+
      `<section class="panel animate">${nav}${toolbar(searchBox('Cari aktivitas atau nama Admin…'),
        accountView ? linkButton('Semua Admin','settings/activity') : '')}
      ${dataRows(records,['Tanggal','Admin','Aktivitas'],item => [formatDate(item.date),clean(item.actor),clean(item.text)])}</section>`;
  }
  const accounts = db.admins.slice().sort((a,b) => Number(b.status === 'Aktif')-Number(a.status === 'Aktif') ||
    a.name.localeCompare(b.name,'id'));
  return pageTitle('Akses Admin','Atur siapa yang bisa mengelola operasional Himawari.',
    button('Tambah admin','user-round-plus','admin-form','primary'))+
    `<section class="panel animate" style="--order:1">
      ${nav}${panelHead('Akun Admin','Admin mengelola jadwal, siswa, absensi, dan tagihan serta dapat meninjau rekap penggajian.')}
      ${toolbar(searchBox('Cari nama atau email admin…'))}
      ${dataRows(accounts.filter(item => queryMatches(item.name,item.email)),['Admin','Ditambahkan','Tugas terbuka','Status','Aksi'],(item,i) => [
        personCell(item.name,item.email,i),formatDate(item.created),
        linkButton(String(db.applicants.filter(record => record.assignedAdmin === item.id && isOpenApplicant(record)).length)+' pendaftaran','admissions/assigned/'+encodeURIComponent(item.id)),
        chip(item.status),linkButton('Aktivitas','settings/activity/'+encodeURIComponent(item.id))+' '+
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
  return pageTitle('Cadangan data','Unduh salinan data demo atau pulihkan dari berkas cadangan.') + `<div class="split">
    <section class="panel animate" style="--order:1">${panelHead('Cadangan data','Berkas JSON menyimpan data demo di browser ini.')}
    <div class="panel-body stack"><p>Cadangan memuat data siswa, tutor, jadwal, kehadiran, pembayaran, dan riwayat administrasi.</p><div class="actions start">${button('Unduh backup','download','backup-export','primary')}${button('Pulihkan backup','upload','backup-form')}</div></div></section>
    <section class="panel animate" style="--order:2">${panelHead('Data Demo','Kembalikan isi dashboard ke data awal.')}<div class="panel-body">${button('Reset data demo','rotate-ccw','reset-dialog','danger')}</div></section></div>`;
}
