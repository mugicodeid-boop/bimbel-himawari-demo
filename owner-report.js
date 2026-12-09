const ownerReportSheets = ['Izin','Absensi Kehadiran','Keuangan','Jadwal'];
const reportAttendanceStatuses = ['Hadir','Izin','Sakit','Alpa'];
const reportExpenseTypes = ['Honor Pengajar','Operasional'];
const reportPaymentTypes = ['Tunai','QRIS','Transfer','Lainnya'];
const reportCount = value => value.toLocaleString('id-ID');

const reportStatus = entry => wasPresent(entry) ? 'Hadir' : entry?.status || 'Belum tercatat';
const reportSessionLabel = session => session ? (session.title === session.subject ? session.title : session.subject+' / '+session.title) : '';
const reportProgram = (session,person) => session?.subject || (programsFor(person).length === 1 ? programsFor(person)[0] : '');
const reportCalendarStatus = (session,changed) => session.cancellation ? 'Dibatalkan' :
  changed ? 'Diganti' : classDelivered(session) ? 'Terlaksana' : sessionTimes(session).end > Date.now() ? 'Terjadwal' : 'Belum terverifikasi';

function ownerSessionRows(period) {
  const sessions = db.sessions.filter(session => session.date.startsWith(period)).sort(bySchedule);
  const changed = new Set([...db.changes,...db.covers].map(item => item.session));
  const perClass = new Map();
  return sessions.map(session => {
    const group = session.classId || [session.subject,session.title,session.tutor].join('|');
    const number = (perClass.get(group) ?? 0)+1;
    perClass.set(group,number);
    return {session,number,status:reportCalendarStatus(session,changed.has(session.id))};
  });
}

function ownerAttendanceReport(period,scheduled) {
  const students = new Map(db.students.map(item => [item.id,item]));
  const tutors = new Map(db.tutors.map(item => [item.id,item.name]));
  const byId = new Map(scheduled.map(item => [item.session.id,item]));
  const logs = db.attendance.filter(item => !item.preview && item.date.startsWith(period));
  const indexed = new Map();
  for (const log of logs) {
    const key = [log.type,log.person,log.session,log.date].join('|');
    const previous = indexed.get(key);
    if (!previous || newestCorrection(previous,log) > 0) indexed.set(key,log);
  }
  const detail = [];
  const teacherDetail = [];
  const leaves = [];
  const counted = new Set();
  for (const {session,number} of scheduled) {
    if (session.cancellation) continue;
    const date = session.date;
    const teacher = tutors.get(session.tutor) ?? '';
    const noScan = sessionTimes(session).end > Date.now() ? 'Terjadwal' : 'Belum tercatat';
    for (const studentId of sessionRoster(session)) {
      const key = ['student',studentId,session.id,date].join('|');
      const entry = indexed.get(key);
      const status = isMovedOut(session,studentId) ? RESCHEDULED : entry ? reportStatus(entry) : noScan;
      detail.push({studentId,date,student:students.get(studentId)?.name ?? '',program:reportSessionLabel(session),teacher,number,status});
      counted.add(key);
    }
    const key = ['tutor',session.tutor,session.id,date].join('|');
    const entry = indexed.get(key);
    teacherDetail.push({date,teacher,program:reportSessionLabel(session),number,status:entry ? reportStatus(entry) : noScan});
    counted.add(key);
  }
  for (const [key,entry] of indexed) {
    const scheduledEntry = byId.get(entry.session);
    if (scheduledEntry?.session.cancellation) continue;
    const session = scheduledEntry?.session;
    if (!counted.has(key)) {
      if (entry.type === 'student') {
        const person = students.get(entry.person);
        detail.push({studentId:entry.person,date:entry.date,student:person?.name ?? '',program:reportProgram(session,person),
          teacher:tutors.get(session?.tutor) ?? '',number:scheduledEntry?.number,status:reportStatus(entry)});
      } else {
        teacherDetail.push({date:entry.date,teacher:tutors.get(entry.person) ?? '',program:reportSessionLabel(session),
          number:scheduledEntry?.number,status:reportStatus(entry)});
      }
    }
    if (entry.type !== 'student' || !['Izin','Sakit'].includes(entry.status)) continue;
    const person = students.get(entry.person);
    const correction = entry.corrections?.[0];
    leaves.push([entry.date,person?.name ?? '',reportSessionLabel(session) || reportProgram(session,person),
      tutors.get(session?.tutor) ?? '',entry.leaveType || entry.status,entry.leaveReason || correction?.reason || '',
      entry.leaveBy || correction?.admin || '']);
  }
  const totals = new Map();
  for (const item of detail) {
    if (!totals.has(item.studentId)) totals.set(item.studentId,{name:item.student,Hadir:0,Izin:0,Sakit:0,Alpa:0,total:0});
    const row = totals.get(item.studentId);
    if (reportAttendanceStatuses.includes(item.status)) {
      row[item.status]++;
      row.total++;
    }
  }
  const byDate = (a,b) => a.date.localeCompare(b.date);
  detail.sort(byDate);
  teacherDetail.sort(byDate);
  leaves.sort((a,b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1],'id'));
  return {leaves,detail,teacherDetail,totals:[...totals.values()].sort((a,b) => a.name.localeCompare(b.name,'id'))};
}

function ownerFinanceReport(period) {
  const entries = [];
  for (const invoice of db.invoices) {
    invoice.payments.forEach((payment,index) => {
      if (!payment.date.startsWith(period)) return;
      const kind = payment.method === 'Transfer bank' ? 'Transfer' : reportPaymentTypes.includes(payment.method) ? payment.method : 'Lainnya';
      const proof = requiresPaymentImage(payment.method) && paymentImage(payment.proof) ? paymentProofUrl(invoice.id,index) : '';
      entries.push({date:payment.date,time:payment.time,category:'Pemasukan',kind,student:studentRecord(invoice),
        program:paymentProgram(invoice,payment),amount:payment.amount,actor:payment.admin,proof});
    });
  }
  for (const expense of db.expenses ?? []) {
    if (!expense.date.startsWith(period)) continue;
    entries.push({date:expense.date,time:expense.time,category:'Pengeluaran',kind:expense.kind,
      teacher:expense.tutor ? showName('tutors',expense.tutor) : '',amount:expense.amount,actor:expense.actor,description:expense.description});
  }
  entries.sort((a,b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
  const income = entries.filter(item => item.category === 'Pemasukan').reduce((total,item) => total+item.amount,0);
  const expenses = entries.filter(item => item.category === 'Pengeluaran').reduce((total,item) => total+item.amount,0);
  return {entries,income,expenses,balance:income-expenses};
}

function paymentProofUrl(invoice,index) {
  const url = new URL(location.pathname,location.origin);
  url.searchParams.set('bukti-pembayaran',invoice+'/'+index);
  return url.href;
}

function ownerReportData(period) {
  const scheduled = ownerSessionRows(period);
  return {scheduled,attendance:ownerAttendanceReport(period,scheduled),finance:ownerFinanceReport(period)};
}

const excelDateValue = date => validDate(date) ? Date.parse(date+'T00:00:00Z')/86400000+25569 : undefined;
const excelTimeValue = time => validSessionTime(time ?? '') ? startMinute(time)/1440 : 0;
const excelDateCell = (date,z = 'dd/mm/yyyy') => ({t:'n',v:excelDateValue(date),z});
const excelAmountCell = (v,f) => ({t:'n',v,z:'"Rp" #,##0;[Red]-"Rp" #,##0',...(f ? {f} : {})});
const excelRateCell = (v,f) => ({t:'n',v,z:'0.0%',f});

function styledReportSheet(title,period,widths) {
  const context = [[title],[monthLabel(period)]];
  const sheet = XLSX.utils.aoa_to_sheet(context);
  sheet['!cols'] = widths.map(wch => ({wch}));
  return sheet;
}
function appendReportRows(sheet,rows) {
  const last = XLSX.utils.decode_range(sheet['!ref']).e.r;
  const start = last+1;
  XLSX.utils.sheet_add_aoa(sheet,rows,{origin:{r:start,c:0}});
  return start;
}
function appendReportTable(sheet,headers,rows,filter = false) {
  const start = appendReportRows(sheet,[headers,...rows]);
  if (filter && rows.length) {
    sheet['!autofilter'] = {ref:XLSX.utils.encode_range({s:{r:start,c:0},e:{r:start+rows.length,c:headers.length-1}})};
  }
  return {start,end:start+rows.length};
}

function buildOwnerWorkbook(period) {
  const book = XLSX.utils.book_new();
  const {scheduled,attendance,finance} = ownerReportData(period);
  const izin = styledReportSheet('Izin Siswa',period,[19,27,46,25,23,57,27]);
  appendReportTable(izin,['Tanggal Izin','Nama Siswa','Program / Kelas','Nama Pengajar','Jenis Izin','Keterangan','Dicatat Oleh'],
    attendance.leaves.map(([date,...rest]) => [excelDateCell(date),...rest]),true);

  const hadir = styledReportSheet('Absensi Kehadiran',period,[26,24,50,24,19,22,29]);
  const navigation = appendReportRows(hadir,[['Lompat ke rekap siswa','Lompat ke detail pengajar']]);
  appendReportRows(hadir,[[],['A. Detail kehadiran siswa per pertemuan']]);
  appendReportTable(hadir,['Tanggal','Nama Siswa','Program / Mata Pelajaran','Nama Pengajar','Pertemuan Ke-','Status Kehadiran'],
    attendance.detail.map(item => [excelDateCell(item.date),item.student,item.program,item.teacher,item.number,item.status]));
  const summaryAt = appendReportRows(hadir,[[],['B. Rekap bulanan per siswa'],['Persentase = Hadir ÷ (Hadir + Izin + Sakit + Alpa). Hadir mencakup terlambat.']]);
  const firstSummary = summaryAt+5;
  appendReportTable(hadir,['Nama Siswa','Total Hadir','Total Izin','Total Sakit','Total Alpa','Total Pertemuan','Persentase Kehadiran'],
    attendance.totals.map((item,index) => {
      const row = firstSummary+index;
      return [item.name,item.Hadir,item.Izin,item.Sakit,item.Alpa,item.total,item.total ?
        excelRateCell(item.Hadir/item.total,'IF(F'+row+'=0,"",B'+row+'/F'+row+')') : null];
    }));
  const teachersAt = appendReportRows(hadir,[[],['C. Detail kehadiran pengajar per pertemuan']]);
  appendReportTable(hadir,['Tanggal','Nama Pengajar','Program / Mata Pelajaran','Pertemuan Ke-','Status Kehadiran'],
    attendance.teacherDetail.map(item => [excelDateCell(item.date),item.teacher,item.program,item.number,item.status]));
  hadir['A'+(navigation+1)].l = {Target:"#'Absensi Kehadiran'!A"+(summaryAt+2)};
  hadir['B'+(navigation+1)].l = {Target:"#'Absensi Kehadiran'!A"+(teachersAt+2)};

  const cash = styledReportSheet('Keuangan',period,[26,19,23,29,26,40,22,23,27,44]);
  const {start,end} = appendReportTable(cash,['Tanggal & Waktu','Kategori','Jenis Keuangan','Nama Siswa','Nama Pengajar','Program',
    'Nominal','Nama Admin','Bukti Pembayaran','Keterangan'],finance.entries.map(item => [
    {t:'n',v:excelDateValue(item.date)+excelTimeValue(item.time),z:item.time ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy'},
    item.category,item.kind,item.student,item.teacher,item.program,excelAmountCell(item.amount),item.actor,
    item.proof ? {t:'s',v:'Buka foto bukti',l:{Target:item.proof,Tooltip:'Buka bukti pembayaran di Himawari'}} : '',item.description,
  ]),true);
  appendReportRows(cash,[[],['Ringkasan bulanan'],['Kategori','Jenis Keuangan','Nominal']]);
  const categoryRange = '$B$'+(start+2)+':$B$'+(end+1);
  const kindRange = '$C$'+(start+2)+':$C$'+(end+1);
  const amountRange = '$G$'+(start+2)+':$G$'+(end+1);
  const financeGroups = [['Pemasukan',reportPaymentTypes],['Pengeluaran',reportExpenseTypes]];
  for (const [category,kinds] of financeGroups) {
    const firstRow = XLSX.utils.decode_range(cash['!ref']).e.r+2;
    appendReportRows(cash,kinds.map((kind,index) => {
      const row = firstRow+index;
      const sum = finance.entries.filter(item => item.kind === kind && item.category === category).reduce((total,item) => total+item.amount,0);
      const f = finance.entries.length ? 'SUMIFS('+amountRange+','+categoryRange+',A'+row+','+kindRange+',B'+row+')' : undefined;
      return [category,kind,excelAmountCell(sum,f)];
    }));
  }
  const totalsAt = XLSX.utils.decode_range(cash['!ref']).e.r+2;
  appendReportRows(cash,[
    ['Total pemasukan',null,excelAmountCell(finance.income,finance.entries.length ? 'SUMIF('+categoryRange+',"Pemasukan",'+amountRange+')' : undefined)],
    ['Total pengeluaran',null,excelAmountCell(finance.expenses,finance.entries.length ? 'SUMIF('+categoryRange+',"Pengeluaran",'+amountRange+')' : undefined)],
    ['Saldo bersih',null,excelAmountCell(finance.balance,'C'+totalsAt+'-C'+(totalsAt+1))],
  ]);

  const schedule = styledReportSheet('Jadwal Pertemuan',period,[29,22,52,25,27,29,18,23]);
  appendReportTable(schedule,['Tanggal & Hari','Jam','Program / Kelas','Mata Pelajaran','Nama Pengajar','Nama Siswa','Pertemuan Ke-','Status'],
    scheduled.flatMap(({session,number,status}) => {
      const date = excelDateCell(session.date,'"'+formatDate(session.date,{weekday:'long'})+', "dd/mm/yyyy');
      const roster = sessionRoster(session);
      return (roster.length ? roster : ['']).map(student => [
        date,session.start+'–'+extendedEnd(session,movesInto(session,student)?.minutes ?? 0),reportSessionLabel(session),session.subject,
        showName('tutors',session.tutor),student ? showName('students',student) : '',number,
        status !== 'Dibatalkan' && student && isMovedOut(session,student) ? 'Diganti' : status,
      ]);
    }),true);

  [izin,hadir,cash,schedule].forEach((sheet,index) => XLSX.utils.book_append_sheet(book,sheet,ownerReportSheets[index]));
  return book;
}

function exportOwnerReport(period) {
  if (!isOwner() || !validMonth(period)) return;
  try {
    XLSX.writeFile(buildOwnerWorkbook(period),'Himawari-laporan-bulanan-'+period+'.xlsx',{compression:true});
    toast('Laporan Excel diunduh.');
  } catch {
    toast('Laporan Excel belum dapat dibuat.',true);
  }
}

function reportExpenseForm() {
  if (!isOwner()) return;
  formDialog('Catat pengeluaran','Masukkan pengeluaran yang sudah dibayar.','report-expense',
    selectField('kind','Jenis keuangan',reportExpenseTypes,'Operasional')+
    selectField('tutor','Nama pengajar',[['','Pilih pengajar'],...tutorOptions()],'',true)+
    dateField('date','Tanggal pembayaran',localToday())+timeField('time','Jam pembayaran (WIB)',localTime())+
    numberField('amount','Nominal (Rp)','',1)+notesField('description','Keterangan'),{label:'Simpan pengeluaran'});
  const {kind,tutor} = dialog.querySelector('form').elements;
  const update = () => {
    const honor = kind.value === 'Honor Pengajar';
    tutor.disabled = !honor;
    tutor.required = honor;
    tutor.closest('label').hidden = !honor;
  };
  kind.addEventListener('change',update);
  update();
}

function submitReportExpense(data) {
  requireInput(isOwner(),'Pencatatan pengeluaran tersedia untuk Owner.');
  const {kind,date,time,description} = data;
  const amount = Number(data.amount);
  const tutor = kind === 'Honor Pengajar' ? data.tutor : '';
  requireInput(reportExpenseTypes.includes(kind) && validDate(date) && date <= localToday() && validSessionTime(time) &&
    Number.isSafeInteger(amount) && amount > 0 && description,'Lengkapi jenis, tanggal, waktu, nominal, dan keterangan.');
  requireInput(kind !== 'Honor Pengajar' || pick('tutors',tutor),'Pilih nama pengajar penerima honor.');
  (db.expenses ??= []).push({id:id(),kind,date,time,amount,description,tutor,actor:actorName()});
  state.period = date.slice(0,7);
  history.replaceState(null,'','#reports/'+state.period);
  auditAndRender('Pengeluaran '+kind.toLowerCase()+' dicatat.','wallet',true);
}

function ownerReportsPage() {
  const data = ownerReportData(state.period);
  const {attendance,finance,scheduled} = data;
  const selector = `<label class="report-period"><span>Bulan dan tahun</span>
    <input type="month" class="select-button" aria-label="Bulan dan tahun laporan" data-control="period" value="${clean(state.period)}"></label>`;
  const sheets = [
    ['Izin','clipboard-list',attendance.leaves.length+' catatan izin siswa'],
    ['Absensi Kehadiran','calendar-check',reportCount(attendance.detail.length)+' baris siswa dan '+reportCount(attendance.teacherDetail.length)+' baris pengajar'],
    ['Keuangan','wallet',finance.entries.length+' transaksi dengan subtotal per jenis'],
    ['Jadwal','calendar-days',scheduled.length+' pertemuan dalam periode laporan'],
  ];
  const expenses = finance.entries.filter(item => item.category === 'Pengeluaran');
  return pageTitle('Laporan Bulanan Owner','Pilih bulan dan tahun untuk mengunduh laporan rinci dalam satu file Excel.',
    button('Unduh Excel','download','report-export','primary')+button('Ringkasan PDF','file-text','report-pdf','soft'))+
    `<section class="panel animate"><div class="owner-report-controls">${selector}<span>${monthLabel(state.period)}</span></div>
      <div class="owner-report-sheets">${sheets.map(([title,symbol,description]) => `<article>${tile(symbol)}
        <div><strong>${title}</strong><p>${description}</p></div></article>`).join('')}</div></section>
    <div class="metrics owner-report-metrics">
      ${metric('Total pemasukan',compactMoney(finance.income),'arrow-down-left','t-green',null,1,rupiah(finance.income))}
      ${metric('Total pengeluaran',compactMoney(finance.expenses),'arrow-up-right','t-amber',null,2,rupiah(finance.expenses))}
      ${metric('Saldo bersih',signedCompact(finance.balance),'wallet','',null,3,rupiah(finance.balance))}
    </div>
    <section class="panel animate">${panelHead('Pengeluaran tercatat','Honor pengajar dan biaya operasional sesuai tanggal pembayaran.',
      button('Catat pengeluaran','plus','report-expense','primary'))}
      ${expenses.length ? dataRows(expenses.slice().reverse(),['Tanggal & waktu','Jenis','Pengajar','Keterangan','Nominal','Dicatat oleh'],item => [
        clean(paymentWhen(item)),clean(item.kind),clean(item.teacher || '—'),clean(item.description),rupiah(item.amount),clean(item.actor),
      ]) : empty('Belum ada pengeluaran tercatat','Catat honor yang sudah dibayar atau biaya operasional untuk periode ini.')}</section>`;
}
