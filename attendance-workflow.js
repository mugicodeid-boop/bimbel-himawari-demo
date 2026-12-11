const ROOM_WINDOW_MS = 20 * 60_000;
const QR_ROTATION_MS = 60_000;
const TUTOR_MONTH_TARGET = 8;
const RESCHEDULED = 'Dijadwal ulang';

const sessionRoster = session => session.students ?? (session.student ? [session.student] : []);
const isMovedOut = (session,student) => db.moves.some(item => item.from === session.id && item.student === student);
const activeRoster = session => sessionRoster(session).filter(student => !isMovedOut(session,student));
const studentSessionEntry = (session,student) => db.attendance.find(item =>
  item.type === 'student' && item.person === student && item.session === session.id && item.date === session.date);
const canViewClassAttendance = session => Boolean(session && (canEdit() || state.role === 'tutor' && session.tutor === currentActor()));
const startMinute = value => Number(value.slice(0,2))*60+Number(value.slice(3));
const movesInto = (session,student) => db.moves.find(item => item.to === session.id && item.student === student);
const timeLabel = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const nominalEnd = (start,program) => start ? timeLabel(startMinute(start)+programMinutes(program)) : '';
const regularSessionMinutes = session => startMinute(session.end)-startMinute(session.start);
const extendedEnd = (session,minutes) => timeLabel(startMinute(session.end)+minutes);
const withExtensions = session => ({...session,end:extendedEnd(session,Math.max(0,...db.moves.filter(move => move.to === session.id).map(move => move.minutes)))});
const weekStart = date => addDays(date,-((dateAt(date).getUTCDay()+6)%7));
function weekSessions(date,pool = db.sessions) {
  const first = weekStart(date);
  const last = addDays(first,6);
  return pool.filter(item => item.date >= first && item.date <= last);
}
function weeklyStudentBookings(student,date) {
  return weekSessions(date).filter(item => !item.cancellation && activeRoster(item).includes(student));
}

const sessionTimes = session => ({
  start:Date.parse(session.date+'T'+session.start+':00+07:00'),
  end:Date.parse(session.date+'T'+session.end+':00+07:00'),
});
const tutorSessionEntry = session => db.attendance.find(item =>
  item.type === 'tutor' && item.person === session.tutor && item.session === session.id && item.date === session.date);

function newQrPlan(before = 10,after = 20) {
  return {key:id(),before,after,settled:false};
}
function roomGate(session) {
  if (session.cancellation) return null;
  const plan = session.attendancePlan;
  if (!plan) return session.roomCheckin ?? null;
  const {start,end} = sessionTimes(session);
  return {opened:start-plan.before*60_000,until:Math.min(end,start+plan.after*60_000),key:plan.key,settled:plan.settled};
}
function roomNow(session,now = Date.now()) {
  const preview = session.attendancePlan?.previewStarted;
  return preview ? sessionTimes(session).start+now-preview : now;
}
function roomOpen(session,now = roomNow(session)) {
  const room = roomGate(session);
  return Boolean(room && !room.settled && now >= room.opened && now < room.until);
}
function roomSessionState(session) {
  if (session.cancellation) return 'Dibatalkan';
  if (roomOpen(session)) return 'Absensi dibuka';
  const gate = roomGate(session);
  return gate?.settled || gate && roomNow(session) >= gate.until || !gate && finishedSession(session) ? 'Absensi ditutup' : 'Terjadwal';
}
function initializeQrSchedules(data,now = Date.now()) {
  let changed = false;
  const sampleDate = '2026-11-30';
  const sampleStart = '10:30', sampleEnd = '12:00', sampleRoom = 'Ruang A';
  if (!data.qrExampleAdded && now < Date.parse(sampleDate+'T10:20:00+07:00') &&
    data.students.some(item => item.id === 's1' && item.status === 'Aktif') &&
    data.tutors.some(item => item.id === 't1' && item.status === 'Aktif' && item.subject === 'Matematika') &&
    !data.sessions.some(item => item.id === 'demo-qr-pair' || item.date === sampleDate && item.start < sampleEnd && item.end > sampleStart &&
      (item.tutor === 't1' || sessionRoster(item).includes('s1') || item.room.toLowerCase() === sampleRoom.toLowerCase()))) {
    data.qrExampleAdded = true;
    data.sessions.push({id:'demo-qr-pair',title:'Matematika SMP · Demo QR',subject:'Matematika',student:'s1',tutor:'t1',
      room:sampleRoom,date:sampleDate,start:sampleStart,end:sampleEnd});
    changed = true;
  }
  for (const session of data.sessions) {
    if (session.roomCheckin) continue;
    const {start,end} = sessionTimes(session);
    const recorded = data.attendance.some(item => item.session === session.id && item.date === session.date && item.status !== RESCHEDULED);
    if (start > now && !recorded && ['demo-night','demo-tomorrow','demo-qr-pair'].includes(session.id) && /^\d{2}:\d{2}$/.test(session.start)) {
      const nextEnd = nominalEnd(session.start,session.subject);
      if (session.end !== nextEnd && !data.moves.some(move => move.to === session.id) &&
        !data.sessions.some(other => other.id !== session.id && other.date === session.date && other.start < nextEnd && other.end > session.start &&
          (other.room === session.room || other.tutor === session.tutor || sessionRoster(other).some(student => sessionRoster(session).includes(student))))) {
        session.end = nextEnd;
        changed = true;
      }
    }
    if (session.attendancePlan || Math.min(end,start+20*60_000) <= now || recorded) continue;
    session.attendancePlan = newQrPlan();
    changed = true;
  }
  return changed;
}
function recordRoomEntry(session,type,person,time,status,source,preview = false) {
  return upsert(db.attendance,'',{type,person,session:session.id,date:session.date,time,status,source,corrections:[],...(preview ? {preview} : {})});
}
function clearQrPreview(session) {
  delete session.attendancePlan.previewStarted;
  db.attendance = db.attendance.filter(item => item.session !== session.id || !item.preview);
}
function settleRoomAttendance(now = Date.now()) {
  let changed = false;
  for (const session of db.sessions) {
    if (session.cancellation) continue;
    const room = roomGate(session);
    if (session.attendancePlan?.previewStarted) {
      if (roomNow(session,now) < room.until && now < room.opened) continue;
      clearQrPreview(session);
      changed = true;
    }
    if (!room || room.settled || roomNow(session,now) < room.until) continue;
    for (const student of activeRoster(session)) {
      if (!studentSessionEntry(session,student)) recordRoomEntry(session,'student',student,'—','Alpa','Tutup otomatis');
    }
    if (session.attendancePlan && !tutorSessionEntry(session)) {
      recordRoomEntry(session,'tutor',session.tutor,'—','Alpa','Tutup otomatis');
    }
    (session.attendancePlan ?? session.roomCheckin).settled = true;
    changed = true;
  }
  return changed;
}
function roomToken(session,type,person,now = roomNow(session)) {
  return ['HMW',session.id,type,person,Math.floor(now/QR_ROTATION_MS),roomGate(session).key].join('|');
}
function extraScanWindow(session,move,now) {
  const gate = roomGate(session);
  if (!move?.minutes || !gate) return false;
  const times = sessionTimes(session);
  const end = session.attendancePlan ? times.end : gate.opened+times.end-times.start;
  const expected = end+move.minutes*60_000;
  return now >= expected && now < expected+ROOM_WINDOW_MS;
}
function classDelivered(session) {
  if (session.cancellation) return false;
  const tutor = tutorSessionEntry(session);
  return wasPresent(tutor) && !tutor.preview && (!session.attendancePlan ||
    activeRoster(session).some(student => {
      const entry = studentSessionEntry(session,student);
      return wasPresent(entry) && !entry.preview;
    }));
}
function personalScanDetails(session,code,now) {
  const role = state.role;
  const actor = currentActor();
  requireInput(['student','tutor'].includes(role) && session && roomGate(session),'Buka absensi dari akun pengajar atau siswa untuk sesi ini.');
  const parts = code.split('|');
  const [, ,type,person] = parts;
  requireInput(parts.length === 6 && ['student','tutor'].includes(type),'Gunakan QR pribadi pengajar atau siswa untuk sesi ini.');
  const tutor = type === 'tutor';
  requireInput(role === type && actor === person,'Gunakan QR milik akun ini.');
  requireInput(tutor ? person === session.tutor : activeRoster(session).includes(person),
    tutor ? 'QR ini bukan milik pengajar yang ditugaskan untuk sesi ini.' : 'Siswa tidak terdaftar di sesi ini.');
  const account = db[tutor ? 'tutors' : 'students'].find(item => item.id === person && item.status === 'Aktif');
  requireInput(account,'Akun pemilik QR sudah tidak aktif.');
  const current = roomToken(session,type,person,now);
  const previous = roomToken(session,type,person,now-QR_ROTATION_MS);
  requireInput(code === current || code === previous && now%QR_ROTATION_MS < 5000,'QR sudah kedaluwarsa atau berasal dari sesi lain.');
  const existing = tutor ? tutorSessionEntry(session) : studentSessionEntry(session,person);
  const move = tutor ? null : movesInto(session,person);
  const extra = wasPresent(existing) && extraScanWindow(session,move,now);
  if (extra) {
    requireInput(wasPresent(tutorSessionEntry(session)),'Scan kehadiran pengajar diperlukan untuk mencatat extra jam.');
    requireInput(!db.payroll[session.date.slice(0,7)],'Rekap penggajian periode ini sudah final.');
    requireInput(!db.extras.some(item => item.move === move.id),'Extra jam sudah tercatat.');
  } else {
    requireInput(roomOpen(session,now),'QR absensi tersedia hanya dalam jadwal sesi.');
    requireInput(!existing || wasPresent(existing),'Status kehadiran ini sudah ditetapkan. Periksa dari menu Absensi.');
  }
  return {type,person,name:account.name,move,extra,existing};
}
function recordPersonalScan(session,code,now = roomNow(session),method = 'camera') {
  const {type,person,name,move,extra,existing} = personalScanDetails(session,code,now);
  const preview = Boolean(session.attendancePlan?.previewStarted);
  const source = preview ? 'Simulasi QR' : method === 'gallery' ? 'QR pribadi · Galeri' : 'QR pribadi · Kamera';
  if (extra) {
    requireInput(!preview,'Extra jam hanya dicatat dalam sesi terjadwal.');
    db.extras.unshift({id:id(),session:session.id,student:person,tutor:session.tutor,date:session.date,minutes:move.minutes,
      bill:0,reason:'Scan selesai extra jam · '+source,approver:move.approvedBy,move:move.id});
    return {message:name+' · Extra '+move.minutes+' menit tercatat',symbol:'timer'};
  }
  if (wasPresent(existing)) return {message:name+' · '+existing.status+' pukul '+existing.time+' WIB',symbol:'scan-line',unchanged:true};
  const start = session.attendancePlan ? sessionTimes(session).start : roomGate(session).opened;
  const elapsed = Math.floor((now-start)/60_000);
  const minute = (startMinute(session.start)+elapsed+1440)%1440;
  const time = String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  const status = elapsed > 5 ? 'Terlambat' : 'Hadir';
  recordRoomEntry(session,type,person,time,status,source,preview);
  return {message:name+' · '+status,symbol:'scan-line'};
}
function roomQrImage(token,{name='QR-Absensi-Himawari',alt='QR pribadi untuk absensi sesi'} = {}) {
  const qr = qrcode(0,'M');
  qr.addData(token);
  qr.make();
  const size = qr.getModuleCount(), scale = 5, margin = 20;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size*scale + margin*2;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.fillStyle = '#000';
  for (let row=0;row<size;row++) for (let col=0;col<size;col++) {
    if (qr.isDark(row,col)) context.fillRect(margin+col*scale,margin+row*scale,scale,scale);
  }
  const png = canvas.toDataURL('image/png');
  return `<div class="qr-art"><img src="${png}" alt="${clean(alt)}"></div>
    <a class="button small soft" href="${png}" download="${clean(name)}.png">${icon('download')} Unduh QR</a>`;
}
function personalQrAvailable(session,type,person,now = roomNow(session)) {
  if (session.cancellation) return false;
  if (type === 'tutor') return session.tutor === person && roomOpen(session,now) && !tutorSessionEntry(session);
  if (!activeRoster(session).includes(person)) return false;
  const existing = studentSessionEntry(session,person);
  const move = movesInto(session,person);
  return roomOpen(session,now) && !existing || wasPresent(existing) && extraScanWindow(session,move,now) &&
    !db.extras.some(item => item.move === move.id);
}
const windowLabel = time => new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  .format(new Date(time))+' WIB';
const byQrTime = (a,b) => roomGate(a).opened-roomGate(b).opened;
const isPersonalParticipant = (session,type,person) => type === 'tutor' ? session.tutor === person : activeRoster(session).includes(person);

function personalPanelData(key = state.personalSession) {
  const type = state.role;
  const person = currentActor();
  const sessions = sessionsForRole().filter(item => roomGate(item) && isPersonalParticipant(item,type,person)).sort(byQrTime);
  const active = sessions.filter(item => personalQrAvailable(item,type,person));
  const next = sessions.find(item => roomGate(item).opened > roomNow(item));
  const latest = sessions.slice().reverse().find(item => roomGate(item).opened <= roomNow(item) &&
    (type === 'tutor' ? tutorSessionEntry(item) : studentSessionEntry(item,person)));
  const selected = sessions.find(item => item.id === key);
  return {type,person,active:selected ? active.filter(item => item.id === selected.id) : active,
    next:selected ? (roomGate(selected).opened > roomNow(selected) ? selected : null) : next,
    latest:selected ? (type === 'tutor' ? tutorSessionEntry(selected) : studentSessionEntry(selected,person)) && selected : latest,
    selected};
}
function personalPanelMarkup(data) {
  const {type,person,active,next,latest,selected} = data;
  if (active.length) return `<div class="auto-qr-grid">${active.map(session => {
    const entry = type === 'student' && studentSessionEntry(session,person);
    const purpose = entry ? 'QR selesai extra jam' : 'QR masuk sesi';
    return `<article class="auto-qr-card">
      ${chip(purpose,'green','scan-line')}<strong>${clean(session.subject)}${sessionLevel(session) ? ' · '+clean(sessionLevel(session)) : ''} · ${sessionShift(session)}</strong>
      <small>${clean(session.title)} · ${clean(session.room)}</small>
      <small>${session.start}–${type === 'student' ? extendedEnd(session,movesInto(session,person)?.minutes ?? 0) : withExtensions(session).end} WIB</small>
      <span class="qr-account-name">${clean(actorName())}</span>
      ${roomQrImage(roomToken(session,type,person),{name:type === 'tutor' ? 'Himawari-QR-Pengajar' : 'Himawari-QR-Siswa'})}
      <div class="actions qr-scan-actions">
        <label class="button small primary file-button">${icon('image')}<span>Scan dari galeri</span>
          <input data-personal-gallery="${clean(session.id)}" type="file" accept="image/*" aria-label="Scan QR saya dari galeri">
        </label>
        ${button('Scan dengan kamera','video','personal-camera','small',`data-key="${clean(session.id)}"`)}
      </div><div class="personal-gallery-status" role="status" hidden></div>
      <small>${session.attendancePlan?.previewStarted ? 'Simulasi waktu demo. ' : ''}Untuk absen di perangkat ini, unduh QR lalu scan dari galeri. Kode diperbarui tiap menit.</small>
    </article>`;
  }).join('')}</div>`;
  if (latest) {
    const entry = type === 'tutor' ? tutorSessionEntry(latest) : studentSessionEntry(latest,person);
    return `<div class="auto-qr-state">${chip(entry.status)}<strong>${clean(latest.title)}</strong>
      <small>${entry.time === '—' ? formatDate(entry.date) : clean(entry.time)+' WIB · '+formatDate(entry.date)}</small>
      ${next ? `<p>QR sesi berikutnya muncul ${windowLabel(roomGate(next).opened)}.</p>` : ''}</div>`;
  }
  return next ? `<div class="auto-qr-state">${chip('Terjadwal','blue','clock')}<strong>${clean(next.title)}</strong>
    <small>${clean(next.subject)} · ${sessionShift(next)} · ${clean(next.room)} · ${displayTime(next)} WIB</small><p>QR muncul otomatis ${windowLabel(roomGate(next).opened)}.</p></div>` :
    selected ? empty('QR pertemuan ini sudah ditutup','Lihat riwayat atau hubungi Admin jika ada kendala.') : empty('Belum ada QR aktif','QR muncul sesuai jadwal kelas.');
}
function personalQrPanel() {
  return `<section class="panel animate auto-qr-panel" style="--order:1">
    ${panelHead(state.role === 'tutor' ? 'QR Pengajar' : 'QR Siswa','QR mengikuti sesi di jadwalmu.',state.personalSession ? linkButton('Semua sesi','attendance') : '')}
    <div data-personal-panel class="panel-body" aria-live="polite">${personalPanelMarkup(personalPanelData())}</div>
    ${!state.personalSession ? `<div class="panel-body personal-preview">${button('Coba QR dengan jam demo','clock','personal-preview','soft small')}</div>` : ''}</section>`;
}
function updatePersonalPanel() {
  if (!['tutor','student'].includes(state.role)) return;
  document.querySelectorAll('[data-personal-panel]').forEach(updateQrPanel);
}
function updateQrPanel(panel) {
  const data = personalPanelData(panel.dataset.session || state.personalSession);
  const entry = data.latest && (data.type === 'tutor' ? tutorSessionEntry(data.latest) : studentSessionEntry(data.latest,data.person));
  const key = JSON.stringify([data.active.map(session => [session.id,roomToken(session,data.type,data.person)]),
    data.selected?.id,data.next?.id, data.next && roomGate(data.next).opened, data.latest?.id, entry?.status, entry?.time]);
  if (panel.dataset.rendered === key || panel.querySelector('[data-personal-gallery][aria-busy="true"]')) return;
  panel.dataset.rendered = key;
  panel.innerHTML = personalPanelMarkup(data);
  icons();
}
function qrPlanDialog(key) {
  const session = getSession(key);
  if (!session) return;
  if (attendanceStarted(session)) return toast('Jadwal QR terkunci karena absensi sesi telah tercatat.',true);
  const plan = session.attendancePlan;
  const gate = roomGate(session);
  formDialog('Atur Jadwal QR',clean(session.title)+' · '+datedSession(session)+' WIB','qr-plan',
    numberField('before','Buka sebelum sesi (menit)',plan?.before ?? 10,0,180)+
    numberField('after','Tutup sejak sesi dimulai (menit)',plan?.after ?? 20,1,180),
    {key,label:'Simpan jadwal QR',before:gate ? definition([['QR aktif',windowLabel(gate.opened)],['QR ditutup',windowLabel(gate.until)]]) : '',
      footer:'<div class="inline-note">Aturan berlaku untuk QR pengajar dan siswa. Batas paling akhir mengikuti jam selesai sesi.</div>'});
}
function submitQrPlan(data,key) {
  const session = getSession(key);
  const before = Number(data.before), after = Number(data.after);
  requireInput(session && !attendanceStarted(session),'Absensi sesi sudah tercatat.');
  requireInput(Number.isInteger(before) && before >= 0 && before <= 180 &&
    Number.isInteger(after) && after >= 1 && after <= 180,'Isi batas waktu QR dengan angka yang valid.');
  requireInput(Math.min(sessionTimes(session).end,sessionTimes(session).start+after*60_000) > Date.now(),
    'Waktu QR sudah lewat. Ubah jadwal sesi atau gunakan pratinjau demo.');
  session.attendancePlan = newQrPlan(before,after);
  auditAndRender('Jadwal QR pengajar dan siswa diperbarui.','calendar-days');
}
function canMoveStudent(session,student) {
  return !session.cancellation && activeRoster(session).includes(student) && !roomOpen(session) && !wasPresent(studentSessionEntry(session,student));
}
function replacementSlots(origin) {
  return db.sessions.filter(item => item.subject === origin.subject && item.id !== origin.id && !item.cancellation &&
    (item.date > origin.date || item.date === origin.date && item.start >= origin.end) &&
    !attendanceStarted(item) && (!roomGate(item) || roomNow(item) < roomGate(item).until)).sort((a,b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}
function studentMoveForm(key) {
  const origin = getSession(key);
  if (!origin) {
    const options = nearSessions(db.sessions.filter(item => activeRoster(item).some(student => canMoveStudent(item,student))));
    return formDialog('Reschedule','Pilih sesi asal dalam 7 hari ke depan. Untuk tanggal lain, klik pertemuannya di kalender Jadwal.','move-source',
      selectField('session','Sesi asal',[['','Pilih sesi'],...sessionOptions(options)]),{label:'Lanjutkan'});
  }
  const self = state.role === 'student';
  const person = currentActor();
  if (self && !canMoveStudent(origin,person)) return;
  const students = activeRoster(origin).filter(student => canMoveStudent(origin,student));
  const targets = replacementSlots(origin).filter(target => !self || !studentMoveIssue(origin,target,person));
  const level = sessionLevel(origin);
  const fitsLevel = item => !level || !sessionLevel(item) || sessionLevel(item) === level;
  const className = [origin.subject,level].filter(Boolean).join(' ');
  formDialog(self ? 'Ganti jadwal' : 'Reschedule',clean(origin.title)+' · '+datedSession(origin),self ? 'self-move' : 'move-student',
    (self ? '' : selectField('student','Siswa',[['','Pilih siswa'],...students.map(student => [student,showName('students',student)])]))+
    dateField('targetDate','Tanggal pengganti',(targets.find(fitsLevel) ?? targets[0])?.date ?? origin.date)+
    selectField('slot','Sesi pengganti',[['','Pilih sesi']])+selectField('target','Tutor pengganti',[['','Pilih tutor']])+
    `<div class="field wide makeup-options"><div id="makeup-dates" class="inline-note" hidden></div>
      <label class="check-line"><input type="checkbox" name="otherLevels"> Tampilkan juga pertemuan ${clean(origin.subject)} dari jenjang lain</label></div>`+
    notesField('reason','Alasan reschedule'),{
      key,label:'Simpan jadwal pengganti',submitDisabled:!targets.length,before:targets.length ? '' : '<div class="inline-note">Belum ada tujuan yang cocok dengan kelas, kapasitas, dan ketersediaan jadwal.</div>',
      footer:'<div id="makeup-preview" class="inline-note">Pilih siswa, sesi, dan tutor pengganti untuk melihat durasi.</div>',
    });
  const form = dialog.querySelector('form');
  const slotKey = item => [item.start,item.end,item.subject,sessionLevel(item)].join('|');
  const allowed = item => form.elements.otherLevels.checked || fitsLevel(item);
  const daySessions = () => targets.filter(item => item.date === form.elements.targetDate.value && allowed(item));
  const listTutors = () => {
    const matches = daySessions().filter(item => slotKey(item) === form.elements.slot.value).sort((a,b) => showName('tutors',a.tutor).localeCompare(showName('tutors',b.tutor),'id'));
    const repeated = new Set(matches.map(item => item.tutor)).size < matches.length;
    form.elements.target.innerHTML = optionList([['',matches.length ? 'Pilih tutor' : 'Pilih sesi dulu'],
      ...matches.map(item => [item.id,showName('tutors',item.tutor)+(repeated ? ' · '+item.room : '')+(self && activeRoster(item).includes(person) ? ' · Tambah waktu' : '')])],
      matches.length === 1 ? matches[0].id : '');
  };
  const listTargets = () => {
    const sameLevel = item => Number(sessionLevel(item) !== sessionLevel(origin));
    const day = daySessions().sort((a,b) => sameLevel(a)-sameLevel(b) || a.start.localeCompare(b.start));
    const slots = new Map(day.map(item => [slotKey(item),item.start+'–'+item.end+' · '+[item.subject,sessionLevel(item)].filter(Boolean).join(' ')]));
    form.elements.slot.innerHTML = optionList([['',slots.size ? 'Pilih sesi ('+slots.size+')' : 'Tidak ada pertemuan di tanggal ini'],...slots],slots.size === 1 ? [...slots.keys()][0] : '');
    const dates = [...new Set(targets.filter(allowed).map(item => item.date))].filter(date => date !== form.elements.targetDate.value).slice(0,4);
    const note = byId('makeup-dates');
    note.hidden = Boolean(slots.size);
    note.innerHTML = `Tidak ada pertemuan ${clean(form.elements.otherLevels.checked ? origin.subject : className)} pada ${formatDate(form.elements.targetDate.value,{weekday:'long',day:'numeric',month:'long'})}. `+
      (dates.length ? 'Tanggal terdekat yang ada: '+dates.map(date => `<button type="button" class="date-pick" data-date="${date}">${formatDate(date,{weekday:'short',day:'numeric',month:'short'})}</button>`).join(' ') :
        'Belum ada pertemuan lain yang bisa dipilih.');
    listTutors();
  };
  byId('makeup-dates').addEventListener('click',event => {
    const date = event.target.closest('[data-date]')?.dataset.date;
    if (!date) return;
    form.elements.targetDate.value = date;
    listTargets();
  });
  form.elements.otherLevels.addEventListener('change',listTargets);
  form.elements.targetDate.addEventListener('change',listTargets);
  form.elements.slot.addEventListener('change',listTutors);
  listTargets();
  form.addEventListener('change',() => {
    const target = getSession(form.elements.target.value);
    const person = self ? currentActor() : form.elements.student.value;
    const notice = byId('makeup-preview');
    if (!target || !person) return;
    const extra = activeRoster(target).includes(person) ? programMinutes(origin.subject) : 0;
    notice.textContent = extra ? 'Sesi reguler + pengganti = '+(regularSessionMinutes(target)+extra)+' menit. Selesai '+extendedEnd(target,extra)+' WIB.' :
      'Sesi pengganti berdurasi '+regularSessionMinutes(target)+' menit.';
  });
}
function studentMoveIssue(origin,target,student) {
  if (isMovedOut(target,student)) return 'Siswa sudah dipindahkan dari pertemuan tujuan.';
  const combined = activeRoster(target).includes(student);
  const minutes = combined ? programMinutes(origin.subject) : 0;
  if (db.moves.some(item => item.student === student && item.to === target.id)) return 'Siswa sudah memiliki pengganti di sesi ini.';
  if (minutes && db.payroll[target.date.slice(0,7)]) return 'Penggajian periode sesi pengganti sudah final.';
  if (startMinute(target.end)+minutes >= 1440) return 'Extra jam harus selesai di tanggal pengganti yang sama.';
  const checkTarget = {...target,end:extendedEnd(target,minutes)};
  if (db.sessions.some(other => !other.cancellation && ![origin.id,target.id].includes(other.id) && other.date === target.date &&
    timesOverlap(withExtensions(other),checkTarget) &&
    (activeRoster(other).includes(student) || minutes > 0 && (other.tutor === target.tutor || roomKey(other.room) === roomKey(target.room))))) {
    return 'Sesi pengganti atau extra jam bentrok dengan jadwal siswa, tutor, atau ruang.';
  }
  return '';
}
function submitStudentMove(data,key) {
  return withLatestDemoData(() => {
    requireInput(canEdit() || state.role === 'student','Akun ini tidak dapat memindahkan sesi.');
    return saveStudentMove(data,key,state.role === 'student' ? currentActor() : data.student);
  });
}
function saveStudentMove(data,key,student) {
  const origin = getSession(key);
  const target = getSession(data.target);
  requireInput(origin && canMoveStudent(origin,student),'Pilih siswa yang belum tercatat hadir di sesi asal.');
  requireInput(target && replacementSlots(origin).includes(target),'Pilih pertemuan pengganti dari program yang sama yang absensinya belum dibuka.');
  requireInput(data.reason,'Masukkan alasan ganti jadwal.');
  const issue = studentMoveIssue(origin,target,student);
  requireInput(!issue,issue);
  const combined = activeRoster(target).includes(student);
  const minutes = combined ? programMinutes(origin.subject) : 0;
  const sourceEntry = studentSessionEntry(origin,student);
  const move = {id:id(),student,from:origin.id,to:target.id,minutes,combined,reason:data.reason,approvedBy:actorName(),date:localToday(),
    sourceDate:origin.date,targetDate:target.date,before:datedSession(origin),after:minutes ? formatDate(target.date)+', '+target.start+'–'+extendedEnd(target,minutes) : datedSession(target)};
  if (sourceEntry) {
    sourceEntry.corrections.unshift({date:move.date,admin:move.approvedBy,before:sourceEntry.status,after:RESCHEDULED,reason:move.reason});
    sourceEntry.status = RESCHEDULED;
  } else recordRoomEntry(origin,'student',student,'—',RESCHEDULED,'Reschedule');
  target.students = [...new Set([...sessionRoster(target),student])];
  db.moves.unshift(move);
  notify({...target,student,students:[student]},'Sesi pengganti · '+move.after+(minutes ? ' · Extra '+minutes+' menit' : ''));
  auditAndRender('Sesi pengganti disimpan untuk '+showName('students',student)+'.','calendar-days');
}
function validAttendanceExtensions(data) {
  return (data.moves === undefined || Array.isArray(data.moves) &&
    data.moves.every(item => matchesShape(item,{id:'s',student:'s',from:'s',to:'s',minutes:'n',reason:'s',approvedBy:'s',date:'d',
      sourceDate:'d',targetDate:'d',before:'s',after:'s'}) && item.minutes >= 0 && item.minutes <= 600 && (item.combined === undefined || typeof item.combined === 'boolean'))) &&
    data.sessions.every(item => (item.classId === undefined || data.classes?.some(group => group.id === item.classId)) && (item.level === undefined || sessionLevels.includes(item.level)) && (item.shift === undefined || shifts.includes(item.shift)) && (item.students === undefined || Array.isArray(item.students) && item.students.every(student => typeof student === 'string')) &&
      (item.cancellation === undefined || matchesShape(item.cancellation,{reason:'s',by:'s',date:'d'})) &&
      (item.roomCheckin === undefined || matchesShape(item.roomCheckin,{opened:'n',until:'n',key:'s',settled:'b'})) &&
      (item.attendancePlan === undefined || matchesShape(item.attendancePlan,{key:'s',before:'n',after:'n',settled:'b'}) &&
        item.attendancePlan.before >= 0 && item.attendancePlan.before <= 180 && item.attendancePlan.after >= 1 && item.attendancePlan.after <= 180 &&
        (item.attendancePlan.previewStarted === undefined || Number.isSafeInteger(item.attendancePlan.previewStarted))));
}

let roomAvailability = '';
let lastScheduleDay = '';
function refreshAttendanceWorkflow() {
  const today = localToday();
  const weeklyChanged = today !== lastScheduleDay && syncWeeklySchedules();
  lastScheduleDay = today;
  const changed = settleRoomAttendance() || weeklyChanged;
  if (changed) save();
  if (!dialog.open && ['dashboard','operations','schedule','attendance','teaching'].includes(state.page)) {
    const availability = db.sessions.filter(session => roomOpen(session)).map(session => session.id).join('|');
    if (changed || roomAvailability !== availability) render(false);
    roomAvailability = availability;
  }
  updatePersonalPanel();
}
function sessionRosterForm(session) {
  if (!session || sessionLocked(session)) return toast('Daftar peserta sesi ini sudah terkunci.',true);
  const picked = sessionRoster(session);
  const matching = item => programsFor(item).includes(session.subject) && studentFitsSubjectLevel(item,session.subject,sessionLevel(session),session.schoolGrade);
  const rank = item => picked.includes(item.id) ? 0 : matching(item) ? 1 : 2;
  const roster = activeStudents().sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name,'id'));
  const cards = roster.map(student => `<label class="roster-choice" data-roster-name="${clean((student.name+' '+student.grade).toLowerCase())}"><input type="checkbox" name="students" value="${clean(student.id)}"
    ${picked.includes(student.id) ? 'checked' : ''}><span>${clean(student.name)}</span><small>${clean(student.grade)}${matching(student) ? '' : ' · di luar program/jenjang'}</small></label>`).join('');
  formDialog('Atur peserta',clean(session.title),'roster','',{
    key:session.id,before:`<label class="field">Cari siswa<input type="search" id="session-roster-search" placeholder="Nama atau kelas sekolah"></label>
      <div class="roster-list">${cards}</div><p>Siswa yang cocok dengan program dan jenjang tampil lebih dulu. Siswa lain tetap bisa dipilih.</p>`,
  });
  const search = byId('session-roster-search');
  search.addEventListener('input',() => {
    const query = search.value.toLowerCase().trim();
    dialog.querySelectorAll('[data-roster-name]').forEach(item => {item.hidden = !item.dataset.rosterName.includes(query);});
  });
}
function submitSessionRoster(data,key) {
  const session = getSession(key);
  requireInput(session && !sessionLocked(session),'Daftar peserta sesi ini sudah terkunci.');
  const students = [...new Set(data.students)];
  requireInput(students.length && students.every(student => db.students.some(item => item.id === student && item.status === 'Aktif')),'Pilih minimal satu siswa aktif.');
  const record = {...session,student:students[0],students};
  validateSession(record,key);
  Object.assign(session,record);
  for (const student of students) enrollProgram(pick('students',student),session.subject);
  auditAndRender('Daftar peserta sesi diperbarui.','calendar-days');
}

function extraTutorMinutes(tutor,period) {
  const bySession = new Map();
  let manual = 0;
  for (const extra of db.extras) {
    if (extra.tutor !== tutor || !extra.date.startsWith(period)) continue;
    if (extra.move) bySession.set(extra.session,Math.max(bySession.get(extra.session) ?? 0,extra.minutes));
    else manual += extra.minutes;
  }
  return manual + [...bySession.values()].reduce((sum,minutes) => sum+minutes,0);
}

function previewPersonalAttendance() {
  if (!['student','tutor'].includes(state.role)) return;
  const type = state.role;
  const person = currentActor();
  const session = sessionsForRole().slice().sort(bySchedule).find(item => isPersonalParticipant(item,type,person) &&
    roomGate(item)?.opened > Date.now() && !attendanceStarted(item) && !db.payroll[item.date.slice(0,7)]);
  if (!session) return toast('Belum ada pertemuan mendatang untuk mencoba QR.',true);
  if (!session.attendancePlan.previewStarted) {
    session.attendancePlan.previewStarted = Date.now();
    save();
  }
  openPersonalQr(session.id);
}
