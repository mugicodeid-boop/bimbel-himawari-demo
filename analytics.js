function monthOffset(period,offset) {
  const date = dateAt(period+'-01');
  date.setUTCMonth(date.getUTCMonth()+offset,1);
  return date.toISOString().slice(0,7);
}
function analyticsRecords() {
  return [
    ...db.attendance,...db.invoices,...db.invoices.flatMap(invoice => invoice.payments),
    ...(db.expenses ?? []),...db.sessions,...db.applicants,...db.extras,...db.changes,...db.moves,...db.covers,
    ...db.students.flatMap(item => [{date:item.joined},{date:item.left}]),
  ];
}
function monthlyAnalytics(period) {
  const inMonth = item => item.date.startsWith(period);
  const monthEnd = addDays(monthOffset(period,1)+'-01',-1);
  const invoices = db.invoices.filter(item => item.period === period);
  const balance = invoice => Math.max(0,invoice.total - invoice.payments
    .filter(payment => payment.date <= monthEnd).reduce((sum,payment) => sum+payment.amount,0));
  const outstanding = invoices.map(invoice => ({invoice,amount:balance(invoice)})).filter(item => item.amount > 0);
  const attendance = db.attendance.filter(item => !item.preview && inMonth(item));
  const students = db.students.filter(item => item.joined <= monthEnd && (item.left ? item.left > monthEnd : item.status === 'Aktif'));
  const studentAttendance = attendance.filter(item => item.type === 'student' && item.status !== RESCHEDULED);
  const tutorAttendance = tutorDailyRecords(attendance);
  const sessions = db.sessions.filter(inMonth);
  const confirmed = sessions.filter(classDelivered).length;
  return {
    period, students, studentAttendance, tutorAttendance,
    presenceRate:percent(studentAttendance.filter(wasPresent).length,studentAttendance.length),
    newStudents:db.students.filter(item => item.joined.startsWith(period)).length,
    inactive:db.students.filter(item => item.left?.startsWith(period)).length,
    billed:invoices.reduce((total,item) => total+item.total,0),
    revenue:db.invoices.flatMap(invoice => invoice.payments).filter(inMonth).reduce((total,item) => total+item.amount,0),
    balance:outstanding.reduce((total,item) => total+item.amount,0),
    overdue:outstanding.filter(item => item.invoice.due < monthEnd).sort((a,b) => a.invoice.due.localeCompare(b.invoice.due) || b.amount-a.amount),
    fee:tutorPayroll(period).reduce((total,item) => total+item.total,0),
    finalFee:Boolean(db.payroll[period]),
    sessions:sessions.length, confirmed,
    changes:db.changes.filter(inMonth).length+db.moves.filter(inMonth).length,
    covers:db.covers.filter(inMonth).length,
    minutes:db.extras.filter(inMonth).reduce((sum,item) => sum+item.minutes,0),
    pending:db.applicants.filter(item => inMonth(item) && ['Menunggu','Ditinjau'].includes(item.status)).length,
  };
}
const attendanceCounts = records => Object.fromEntries(attendanceStatuses.map(status => [status,records.filter(item => item.status === status).length]));
const compareLabel = (change, unit, lowerIsBetter = false) => {
  if (!change) return chip('Tetap');
  return chip((change > 0 ? '+' : '−')+Math.abs(change)+unit,
    (lowerIsBetter ? change < 0 : change > 0) ? 'green' : 'amber',change > 0 ? 'trending-up' : 'trending-down');
};
const signedCompact = value => (value < 0 ? '−' : '')+compactMoney(Math.abs(value));

function ownerDashboard() {
  const available = availablePeriods(analyticsRecords());
  const latest = available[0];
  const anchor = monthOffset(state.period,2) >= latest ? latest : state.period;
  const periods = [-2,-1,0].map(offset => monthlyAnalytics(monthOffset(anchor,offset)));
  const month = periods.find(item => item.period === state.period);
  const previousPeriod = monthOffset(state.period,-1);
  const previous = periods.find(item => item.period === previousPeriod) || monthlyAnalytics(previousPeriod);
  const compare = monthLabel(previousPeriod);
  const revenueDelta = previous.revenue ? compareLabel(Math.round(100*(month.revenue-previous.revenue)/previous.revenue),'%') : '';
  const balanceDelta = previous.balance ? compareLabel(Math.round(100*(month.balance-previous.balance)/previous.balance),'%',true) : '';
  const range = dropdown('period','Periode analitik',available.map(period => [period,monthLabel(period)]),state.period);
  const actions = `<label class="analytics-period">${icon('calendar-days')}${range}</label><a class="button primary" href="#reports/${state.period}">${icon('file-text')} Laporan bulanan</a>`;
  return pageTitle('Ringkasan Owner','Pantau siswa, jadwal kelas, dan pekerjaan Admin.')+`
    ${ownerOperationsOverview()}
    <div class="analytics-overview owner-month-heading animate" style="--order:2">
      <div><h2>Ringkasan Bulanan</h2><span>${monthLabel(state.period)} · Dibanding ${compare}</span></div>
      <div class="actions">${actions}</div>
    </div>
    <div class="metrics owner-metrics">
      ${metric('Siswa aktif akhir bulan',month.students.length,'users-round','',compareLabel(month.students.length-previous.students.length,''),2)}
      ${metric('Kehadiran siswa',month.studentAttendance.length ? month.presenceRate+'%' : '—','clipboard-check','t-green',
        month.studentAttendance.length && previous.studentAttendance.length ? compareLabel(month.presenceRate-previous.presenceRate,' poin') : '',3)}
      ${metric('Pembayaran diterima',compactMoney(month.revenue),'wallet','t-violet',revenueDelta,4,rupiah(month.revenue))}
      ${metric('Sisa tagihan akhir bulan',compactMoney(month.balance),'hourglass','t-amber',balanceDelta,5,rupiah(month.balance))}
    </div>
    ${ownerDecisions(month)}
    <div class="dashboard-grid owner-grid">${financeAnalytics(periods,month)}${attendanceAnalytics(month)}</div>
    <div class="dashboard-grid owner-grid">${studentAnalytics(month)}${operationsAnalytics(month)}</div>`;
}
function ownerOperationsOverview() {
  const upcoming = upcomingClassSessions();
  const classes = (db.classes ?? []).filter(group => needsClassSchedule(group,upcoming));
  const today = localToday();
  const start = weekStart(today);
  const end = addDays(start,6);
  const week = db.sessions.filter(item => item.date >= start && item.date <= end);
  const links = [
    ['students/active','users-round',activeStudents().length,'Siswa aktif','Buka daftar siswa dan filter per kelas'],
    ['students/unplaced','user-round-plus',pendingProgramsByStudent().size,'Siswa perlu penempatan','Temukan program yang masih tanpa kelas'],
    ['classes/needs-schedule','calendar-clock',classes.length,'Kelas perlu jadwal','Buka antrean pengaturan jadwal'],
    ['schedule/beban','calendar-days',week.length,'Pertemuan minggu ini','Lihat beban pengajar dan ruang'],
    ['settings','shield-check',db.admins.filter(account => account.status === 'Aktif').length,'Admin aktif','Atur akses dan lihat pekerjaan Admin'],
  ];
  return `<section class="owner-operations animate" aria-labelledby="owner-operations-heading">
    <div class="analytics-overview"><h2 id="owner-operations-heading">Operasional saat ini</h2><span>${fullDay(today)}</span></div>
    <div class="owner-operation-grid">${links.map(([route,symbol,count,label,description]) => `<a href="#${route}" class="owner-operation-card">
      <div class="owner-operation-top">${tile(symbol)}${icon('arrow-up-right')}</div>
      <strong>${count}</strong><span>${label}</span><small>${description}</small>
    </a>`).join('')}</div>
  </section>`;
}
function ownerDecisions(month) {
  const links = [
    ['payroll/'+month.period,'banknote','Penggajian',db.payroll[month.period] ? 'Rekap sudah final' : 'Tinjau rekap fee'],
    ['billing/'+month.period+'/overdue-asof','wallet','Tagihan lewat jatuh tempo',month.overdue.length+' tagihan'],
  ];
  return `<nav class="operational-shortcuts animate" aria-label="Akses keputusan owner">${links.map(([href,symbol,title,caption]) =>
    `<a href="#${href}">${tile(symbol)}<span><strong>${title}</strong><small>${caption}</small></span>${icon('chevron-right')}</a>`).join('')}</nav>`;
}
function financeAnalytics(periods,month) {
  const peak = Math.max(1,...periods.flatMap(item => [item.billed,item.revenue,item.fee]));
  const unit = peak >= 1e6 ? 1e6 : 1e3;
  const step = Math.ceil(peak/(4*unit))*unit;
  const top = step*4;
  const ticks = [4,3,2,1,0].map(mark => {
    const value = mark*step;
    return value ? new Intl.NumberFormat('id-ID').format(value/unit)+(unit === 1e6 ? ' jt' : ' rb') : '0';
  });
  const legend = [['Tagihan','billed'],['Pembayaran diterima','revenue'],['Fee pengajar','fee']];
  const feeTag = chip(month.finalFee ? 'Fee final' : 'Estimasi fee',month.finalFee ? 'green' : 'blue');
  return `<section class="panel analytics-panel animate" style="--order:5">
    ${panelHead('Tren Keuangan','Klik bulan pada grafik untuk melihat rinciannya.',linkButton('Pembayaran','billing/'+state.period))}
    <div class="analytics-legend">${legend.map(([label,key]) => `<span><i class="legend-dot finance-${key}"></i>${label}</span>`).join('')}</div>
    <div class="finance-chart"><div class="finance-scale" aria-hidden="true">${ticks.map(tick => `<span>${tick}</span>`).join('')}</div>
      <div class="finance-chart-body"><div class="finance-guides" aria-hidden="true">${ticks.map(() => '<i></i>').join('')}</div>
      ${periods.map(item => {
        const details = legend.map(([label,key]) => label+' '+rupiah(item[key])).join(', ');
        return `<button class="finance-group" data-action="analytics-period" data-key="${item.period}" aria-pressed="${item.period === state.period}"
          aria-label="${monthLabel(item.period)+', '+details}" title="${details}">
          <span class="finance-bars" aria-hidden="true">${legend.map(([,key]) =>
            `<i class="finance-bar finance-${key}" style="--bar:${100*item[key]/top}%"></i>`).join('')}</span>
          <span class="finance-month">${formatDate(item.period+'-01',{month:'short'})}</span>
        </button>`;
      }).join('')}</div>
    </div>
    <div class="analytics-totals"><div><small>Fee pengajar</small><strong>${compactMoney(month.fee)}</strong>${feeTag}</div><div><small>Pemasukan setelah fee</small><strong>${signedCompact(month.revenue-month.fee)}</strong></div></div>
  </section>`;
}
function attendanceAnalytics(month) {
  const type = state.analyticsAttendance;
  const records = type === 'tutor' ? month.tutorAttendance : month.studentAttendance;
  const counts = attendanceCounts(records);
  const rate = percent(counts.Hadir+counts.Terlambat,records.length);
  const keys = ['hadir','terlambat','izin','sakit','alpa'];
  let cumulative = 0;
  const segments = records.length ? attendanceStatuses.map((label,i) => {
    const from = 100*cumulative/records.length;
    cumulative += counts[label];
    return `var(--att-${keys[i]}) ${from}% ${100*cumulative/records.length}%`;
  }) : [];
  const gradient = segments.length ? `conic-gradient(${segments.join(',')})` : '#eaf0fa';
  return `<section class="panel analytics-panel animate" style="--order:6">
    ${panelHead('Kehadiran','Persentase hadir termasuk keterlambatan.',dropdown('analyticsAttendance','Jenis kehadiran analitik',[['student','Siswa'],['tutor','Pengajar']],type))}
    <div class="attendance-visual">
      <div class="attendance-donut" style="--donut:${gradient}" role="img" aria-label="${records.length ? rate+' persen hadir' : 'Belum ada data kehadiran'}">
        <div><strong>${records.length ? rate+'%' : '—'}</strong><small>Tingkat hadir</small></div></div>
      <div class="attendance-breakdown">${attendanceStatuses.map((label,i) => `<div><span><i class="legend-dot status-${keys[i]}"></i>${label}</span><strong>${counts[label]}</strong></div>`).join('')}</div>
    </div>
    <div class="analytics-panel-foot"><span>${records.length} catatan ${type === 'tutor' ? 'harian pengajar' : 'kehadiran siswa'}</span>${linkButton('Lihat absensi','attendance/'+state.period+(type === 'tutor' ? '/tutor' : ''))}</div>
  </section>`;
}
function studentAnalytics(month) {
  const byProgram = new Map();
  for (const student of month.students) for (const program of programsFor(student)) byProgram.set(program,(byProgram.get(program) || 0)+1);
  const programs = [...byProgram].sort((a,b) => b[1]-a[1]);
  return `<section class="panel analytics-panel animate" style="--order:6">
    ${panelHead('Perkembangan Siswa','Siswa aktif akhir bulan per program.',linkButton('Data siswa','students'))}
    <div class="student-trends"><span>Terdaftar baru <strong>${month.newStudents}</strong></span><span>Nonaktif <strong>${month.inactive}</strong></span></div>
    ${programs.length ? `<div class="programs">${programs.map(([name,count]) => `
      <div class="program-row"><div><span>${clean(name)}</span><strong>${count} siswa</strong></div>
      <progress aria-label="${clean(name)}" value="${count}" max="${month.students.length}">${count}</progress></div>`).join('')}</div>` : empty('Belum ada siswa aktif','Pilih periode lain untuk melihat data siswa.')}
  </section>`;
}
function operationsAnalytics(month) {
  const cells = [
    ['Sesi terjadwal',month.sessions,'calendar-days',''],['Sesi terlaksana',month.confirmed,'calendar-check','t-green'],
    ['Reschedule',month.changes,'calendar-clock','t-violet'],['Pengajar pengganti',month.covers,'repeat-2','t-sky'],
    ['Extra jam',month.minutes+' mnt','timer','t-amber'],['Pendaftaran tertunda',month.pending,'user-round-plus',''],
  ];
  return `<section class="panel analytics-panel animate" style="--order:7">
    ${panelHead('Operasional Kelas','Aktivitas yang tercatat pada bulan pilihan.',linkButton('Jadwal kelas','schedule'))}
    <div class="ops-grid">${cells.map(([label,value,symbol,color]) =>
      `<div class="ops-tile">${tile(symbol,color)}<span><strong>${value}</strong><small>${label}</small></span></div>`).join('')}</div>
  </section>`;
}
