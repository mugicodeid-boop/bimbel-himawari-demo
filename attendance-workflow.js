const ROOM_WINDOW_MS = 20 * 60_000;
const QR_ROTATION_MS = 60_000;
const TUTOR_MONTH_TARGET = 8;
const RESCHEDULED = 'Dijadwal ulang';

const sessionRoster = session => session.students ?? (session.student ? [session.student] : []);
const isMovedOut = (session,student) => db.moves.some(item => item.from === session.id && item.student === student);
const activeRoster = session => sessionRoster(session).filter(student => !isMovedOut(session,student));
const studentSessionEntry = (session,student) => db.attendance.find(item =>
  item.type === 'student' && item.person === student && item.session === session.id && item.date === session.date);
const canOperateRoom = session => Boolean(session && (canEdit() || state.role === 'tutor' && session.tutor === currentActor()));
const startMinute = value => Number(value.slice(0,2))*60+Number(value.slice(3));
const movesInto = (session,student) => db.moves.find(item => item.to === session.id && item.student === student);
const timeLabel = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const nominalEnd = (start,program) => start ? timeLabel(startMinute(start)+programMinutes(program)) : '';
const regularSessionMinutes = session => startMinute(session.end)-startMinute(session.start);
const extendedEnd = (session,minutes) => timeLabel(startMinute(session.end)+minutes);
const withExtensions = session => ({...session,end:extendedEnd(session,Math.max(0,...db.moves.filter(move => move.to === session.id).map(move => move.minutes)))});
const weekStart = date => addDays(date,-((dateAt(date).getUTCDay()+6)%7));
function validateWeeklyProgram(session,key = '',pool = db.sessions) {
  const monday = weekStart(session.date);
  const sunday = addDays(monday,6);
  const sameWeek = pool.filter(item => item.subject === session.subject && item.id !== key && item.date >= monday && item.date <= sunday);
  const regular = (item,student) => {
    const move = movesInto(item,student);
    return activeRoster(item).includes(student) && (!move || (move.combined ?? move.minutes > 0));
  };
  requireInput(sessionRoster(session).every(student => !regular(session,student) ||
    sameWeek.filter(item => regular(item,student)).length < WEEKLY_PROGRAM_SESSIONS),
    'Jadwal reguler dibatasi dua sesi per siswa untuk program yang sama dalam satu minggu.');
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
  upsert(db.attendance,'',{type,person,session:session.id,date:session.date,time,status,source,corrections:[],...(preview ? {preview} : {})});
}
function clearQrPreview(session) {
  delete session.attendancePlan.previewStarted;
  db.attendance = db.attendance.filter(item => item.session !== session.id || !item.preview);
}
function settleRoomAttendance(now = Date.now()) {
  let changed = false;
  for (const session of db.sessions) {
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
  const tutor = tutorSessionEntry(session);
  return wasPresent(tutor) && !tutor.preview && (!session.attendancePlan ||
    activeRoster(session).some(student => {
      const entry = studentSessionEntry(session,student);
      return wasPresent(entry) && !entry.preview;
    }));
}
function roomScanDetails(session,code,now) {
  requireInput(canOperateRoom(session) && roomGate(session),'Pindai dari perangkat ruang sesi ini.');
  const parts = code.split('|');
  const [, ,type,person] = parts;
  requireInput(parts.length === 6 && ['student','tutor'].includes(type),'Gunakan QR pribadi pengajar atau siswa untuk sesi ini.');
  const tutor = type === 'tutor';
  requireInput(canEdit(),'Perangkat ruang hanya dapat dioperasikan oleh Admin atau Owner.');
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
function recordRoomScan(session,code,now = roomNow(session),method = 'camera') {
  const {type,person,name,move,extra,existing} = roomScanDetails(session,code,now);
  requireInput(method === 'camera' || method === 'simulation','Gunakan kamera ruang untuk mencatat kehadiran.');
  const preview = Boolean(session.attendancePlan?.previewStarted);
  requireInput(method !== 'simulation' || preview,'Mulai pratinjau sesi untuk mencoba simulasi QR.');
  const source = preview ? 'Simulasi QR' : 'QR ruang · Kamera';
  if (extra) {
    requireInput(!preview,'Extra jam hanya dicatat dalam sesi terjadwal.');
    db.extras.unshift({id:id(),session:session.id,student:person,tutor:session.tutor,date:session.date,minutes:move.minutes,
      bill:0,reason:'Selesai terverifikasi di perangkat ruang · '+source,approver:move.approvedBy,move:move.id});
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
function roomQrImage(token,{name='QR-Absensi-Himawari',alt='QR pribadi untuk perangkat kelas'} = {}) {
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

function personalPanelData() {
  const type = state.role;
  const person = currentActor();
  const sessions = sessionsForRole().filter(item => roomGate(item) && isPersonalParticipant(item,type,person)).sort(byQrTime);
  const active = sessions.filter(item => personalQrAvailable(item,type,person));
  const next = sessions.find(item => roomGate(item).opened > roomNow(item));
  const latest = sessions.slice().reverse().find(item => roomGate(item).opened <= roomNow(item) &&
    (type === 'tutor' ? tutorSessionEntry(item) : studentSessionEntry(item,person)));
  const selected = sessions.find(item => item.id === state.personalSession);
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
      <label class="button small soft file-button">${icon('image')}<span>Pilih dari galeri</span>
        <input data-personal-gallery="${clean(session.id)}" type="file" accept="image/*" aria-label="Pilih QR saya dari galeri">
      </label><div class="personal-gallery-status" role="status" hidden></div>
      <small>${session.attendancePlan?.previewStarted ? 'Simulasi waktu demo. ' : ''}Tunjukkan QR ini ke kamera ruang. Kode diperbarui tiap menit.</small>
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
    <div id="auto-personal-qr" class="panel-body" aria-live="polite">${personalPanelMarkup(personalPanelData())}</div>
    ${!state.personalSession ? `<div class="panel-body personal-preview">${button('Coba QR dengan jam demo','clock','personal-preview','soft small')}</div>` : ''}</section>`;
}
function updatePersonalPanel() {
  const panel = byId('auto-personal-qr');
  if (!panel || !['tutor','student'].includes(state.role)) return;
  const data = personalPanelData();
  const entry = data.latest && (data.type === 'tutor' ? tutorSessionEntry(data.latest) : studentSessionEntry(data.latest,data.person));
  const key = JSON.stringify([data.active.map(session => [session.id,roomToken(session,data.type,data.person)]),
    data.selected?.id,data.next?.id, data.next && roomGate(data.next).opened, data.latest?.id, entry?.status, entry?.time]);
  if (panel.dataset.rendered === key) return;
  panel.dataset.rendered = key;
  panel.innerHTML = personalPanelMarkup(data);
  icons();
}
function scannerRooms() {
  return [...new Set(sessionsForRole().filter(item => roomGate(item) && canOperateRoom(item)).map(item => item.room))].sort();
}
function currentStationRoom() {
  const rooms = scannerRooms();
  return rooms.includes(state.stationRoom) ? state.stationRoom : rooms[0] ?? '';
}
function setStationRoom(room) {
  state.stationRoom = room;
  try { sessionStorage.setItem(STATION_ROOM_KEY,room); } catch {}
}
function stationSessions() {
  const room = currentStationRoom();
  return sessionsForRole().filter(item => item.room === room && roomGate(item) && canOperateRoom(item)).sort(byQrTime);
}
function stationSessionCanScan(session) {
  if (roomOpen(session)) return true;
  return activeRoster(session).some(person => wasPresent(studentSessionEntry(session,person)) &&
    extraScanWindow(session,movesInto(session,person),roomNow(session)) &&
    !db.extras.some(extra => extra.move === movesInto(session,person)?.id));
}
function stationSessionForCode(code) {
  const [,key] = code.split('|');
  return stationSessions().find(item => item.id === key);
}
function roomStats(session) {
  const roster = activeRoster(session);
  const present = roster.filter(student => wasPresent(studentSessionEntry(session,student))).length;
  const tutor = tutorSessionEntry(session);
  return definition([['Ruang',session.room],['Pengajar',showName('tutors',session.tutor)+' · '+(tutor?.status ?? 'Belum scan')],
    ['Kehadiran siswa',present+' / '+roster.length]]);
}
function autoRoomStation() {
  const rooms = scannerRooms();
  const field = rooms.length > 1 ? dropdown('stationRoom','Ruang pemindai',rooms,currentStationRoom()) : '';
  return pageTitle('Pemindai Ruang','Sesi pengajar dan siswa mengikuti jadwal ruang ini secara otomatis.',field)+`
    <section id="room-station" class="station-grid" aria-label="Pemindai ruang otomatis">
      <div class="panel animate station-camera" style="--order:1">
        ${panelHead('Kamera ruang','Tunjukkan QR pribadi di depan kamera untuk mencatat kehadiran.')}
        <div class="panel-body stack">
          <div class="station-viewport">${icon('scan-line')}<video id="qr-video" class="qr-video" muted playsinline hidden></video></div>
          <div class="actions start">${button('Izinkan kamera perangkat','camera','camera','primary')}</div>
          <div id="room-scan-feedback" class="inline-note" role="status">Pemindai menunggu QR dari pengajar atau siswa.</div>
        </div>
      </div>
      <div class="panel animate" style="--order:2">
        ${panelHead('Jadwal Pemindaian','Waktu absensi mengikuti jadwal kelas.')}
        <div id="room-stats" class="panel-body stack"></div>
      </div>
      ${canEdit() ? '<details class="room-demo"><summary>Simulasi pemindaian</summary><div id="room-demo-actions" class="actions start"></div></details>' : ''}
    </section>`;
}
function stationLink(label = 'Pemindai ruang',primary = false) {
  return `<a class="button ${primary ? 'primary' : 'soft'}" href="#attendance/ruang">${icon('camera')}<span>${label}</span></a>`;
}
function mountAutoRoomStation() {
  updateStationPanel();

  if (cameraStream) return;
  navigator.permissions?.query({name:'camera'}).then(permission => {
    if (permission.state === 'granted' && isStationView() && !cameraStream) startCamera();
  }).catch(() => {});
}
function updateStationPanel() {
  const panel = byId('room-stats');
  if (!panel || !isStationView()) return;
  const sessions = stationSessions();
  const active = sessions.filter(stationSessionCanScan);
  const next = sessions.find(item => roomGate(item).opened > roomNow(item));
  const nextMarkup = next ? `<div class="auto-qr-state"><strong>${clean(next.title)}</strong>
    <small>${clean(next.room)} · mulai scan ${windowLabel(roomGate(next).opened)}</small></div>` : '';
  const panelMarkup = active.length ? active.map(item => `<div class="qr-agenda"><strong>${clean(item.title)}</strong>
    ${chip(item.attendancePlan?.previewStarted ? 'Simulasi QR aktif' : roomOpen(item) ? 'QR aktif' : 'Extra jam','green')}
    <small>${clean(item.subject)}${sessionLevel(item) ? ' · '+clean(sessionLevel(item)) : ''} · ${sessionShift(item)} · ${clean(item.room)} · ${item.start}–${withExtensions(item).end} WIB</small>${roomStats(item)}</div>`).join('') :
    `${empty('Belum ada sesi aktif','Pemindai beralih otomatis saat sesi mulai.')}${nextMarkup}`;
  if (panel.dataset.rendered !== panelMarkup) {
    panel.dataset.rendered = panelMarkup;
    panel.innerHTML = panelMarkup;
    icons();
  }
  const preview = active.find(item => item.attendancePlan?.previewStarted);
  const controls = byId('room-demo-actions');
  if (!controls) return;
  const current = preview?.id ?? '';
  if (controls.dataset.session === current) return;
  controls.dataset.session = current;
  const student = preview && activeRoster(preview)[0];
  controls.innerHTML = preview ? button('Simulasikan QR pengajar','scan-line','room-simulate','small',
    `data-key="${clean(preview.id)}/tutor"`)+
    (student ? button('Simulasikan QR siswa','scan-line','room-simulate','small',`data-key="${clean(preview.id)}/student/${clean(student)}"`) : '')+
    (canEdit() ? button('Akhiri simulasi','x','qr-stop-preview','small',`data-key="${clean(preview.id)}"`) : '') :
    '<span class="inline-note">Buka Pratinjau jam demo dari jadwal untuk mencoba simulasi.</span>';
  icons();
}
async function acceptStationCode(code,method = 'camera') {
  const feedback = byId('room-scan-feedback');
  if (!feedback || !isStationView()) return;
  const room = currentStationRoom();
  const verifier = [state.role,currentActor()].join('|');
  const submit = () => {
    if (!feedback.isConnected) return;
    if (!isStationView() || currentStationRoom() !== room || [state.role,currentActor()].join('|') !== verifier) return;
    const session = stationSessionForCode(code);
    try {
      requireInput(session,'QR ini untuk sesi di ruang lain atau belum terjadwal di perangkat ini.');
      const outcome = recordRoomScan(session,code,roomNow(session),method);
      if (!outcome.unchanged && !session.attendancePlan?.previewStarted) activity(outcome.message,outcome.symbol);
      if (!outcome.unchanged) save();
      feedback.classList.remove('error');
      feedback.textContent = outcome.message;
      updateStationPanel();
    } catch (error) {
      feedback.classList.add('error');
      feedback.textContent = error.message;
    }
  };
  await withLatestDemoData(submit);
}
function simulateRoomScan(key) {
  if (!canEdit()) return;
  const [sessionId,type,person] = key.split('/');
  const session = stationSessions().find(item => item.id === sessionId);
  if (session?.attendancePlan?.previewStarted) void acceptStationCode(roomToken(session,type,type === 'tutor' ? session.tutor : person),'simulation');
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
function previewQrPlan(key) {
  const session = getSession(key);
  if (!session || attendanceStarted(session) || db.payroll[session.date.slice(0,7)]) return toast('Pilih sesi demo yang absensinya belum tercatat dan periodenya masih terbuka.',true);
  session.attendancePlan ??= newQrPlan();
  if (Date.now() >= roomGate(session).opened) return toast('Pilih pertemuan mendatang yang QR-nya belum dibuka.',true);
  session.attendancePlan.previewStarted = Date.now();
  save();
  setStationRoom(session.room);
  dismiss();
  navigate('attendance/ruang');
}
function stopQrPreview(key) {
  const session = getSession(key);
  if (!session?.attendancePlan?.previewStarted) return;
  clearQrPreview(session);
  save();
  updateStationPanel();
  toast('Simulasi selesai.');
}

function canMoveStudent(session,student) {
  return activeRoster(session).includes(student) && !roomOpen(session) && !wasPresent(studentSessionEntry(session,student));
}
function replacementSlots(origin) {
  return db.sessions.filter(item => item.subject === origin.subject && item.id !== origin.id &&
    (!sessionLevel(origin) || !sessionLevel(item) || sessionLevel(origin) === sessionLevel(item)) &&
    (item.date > origin.date || item.date === origin.date && item.start >= origin.end) &&
    !attendanceStarted(item) && (!roomGate(item) || roomNow(item) < roomGate(item).until)).sort((a,b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}
function studentMoveForm(key) {
  const origin = getSession(key);
  if (!origin) {
    const options = db.sessions.filter(item => activeRoster(item).some(student => canMoveStudent(item,student)));
    return formDialog('Pindah Sesi Siswa','Pilih sesi asal untuk memindahkan satu siswa.','move-source',
      selectField('session','Sesi asal',[['','Pilih sesi'],...sessionOptions(options)]),{label:'Lanjutkan'});
  }
  const self = state.role === 'student';
  const person = currentActor();
  if (self && !canMoveStudent(origin,person)) return;
  const students = activeRoster(origin).filter(student => canMoveStudent(origin,student));
  const targets = replacementSlots(origin).filter(target => !self || !studentMoveIssue(origin,target,person));
  formDialog(self ? 'Ganti jadwal' : 'Pindah sesi siswa',clean(origin.title)+' · '+datedSession(origin),self ? 'self-move' : 'move-student',
    (self ? '' : selectField('student','Siswa',[['','Pilih siswa'],...students.map(student => [student,showName('students',student)])]))+
    selectField('target','Sesi pengganti',[['','Pilih sesi'],...targets.map(item => [item.id,item.title+' · '+datedSession(item)+(self && activeRoster(item).includes(person) ? ' · Tambah waktu' : '')])])+
    notesField('reason','Alasan reschedule'),{
      key,label:'Simpan jadwal pengganti',submitDisabled:!targets.length,before:targets.length ? '' : '<div class="inline-note">Belum ada jadwal pengganti yang tersedia.</div>',
      footer:'<div id="makeup-preview" class="inline-note">Pilih siswa dan sesi pengganti untuk melihat durasi.</div>',
    });
  const form = dialog.querySelector('form');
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
  const group = classById(target.classId);
  if (!combined && activeRoster(target).length >= (group?.capacity ?? classCapacity(sessionLevel(target)))) return 'Kelas pengganti sudah penuh.';
  const minutes = combined ? programMinutes(origin.subject) : 0;
  if (db.moves.some(item => item.student === student && item.to === target.id)) return 'Siswa sudah memiliki pengganti di sesi ini.';
  if (minutes && db.payroll[target.date.slice(0,7)]) return 'Penggajian periode sesi pengganti sudah final.';
  if (startMinute(target.end)+minutes >= 1440) return 'Extra jam harus selesai di tanggal pengganti yang sama.';
  const checkTarget = {...target,end:extendedEnd(target,minutes)};
  if (db.sessions.some(other => ![origin.id,target.id].includes(other.id) && other.date === target.date &&
    timesOverlap(withExtensions(other),checkTarget) &&
    (activeRoster(other).includes(student) || minutes > 0 && (other.tutor === target.tutor || other.room.toLowerCase() === target.room.toLowerCase())))) {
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
  requireInput(target && replacementSlots(origin).includes(target),'Pilih pertemuan yang masih tersedia untuk program dan jenjang yang sama.');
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
  if (isStationView()) {
    updateStationPanel();
    return;
  }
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
  const roster = activeStudents().filter(item => (programsFor(item).includes(session.subject) && studentFitsLevel(item,sessionLevel(session))) || picked.includes(item.id));
  const cards = roster.map(student => `<label class="roster-choice"><input type="checkbox" name="students" value="${clean(student.id)}"
    ${picked.includes(student.id) ? 'checked' : ''}><span>${clean(student.name)}</span><small>${clean(student.grade)}</small></label>`).join('');
  formDialog('Peserta Sesi',clean(session.title),'roster','',{
    key:session.id,before:`<div class="roster-list">${cards}</div>`,
  });
}
function submitSessionRoster(data,key) {
  const session = getSession(key);
  requireInput(session && !sessionLocked(session),'Daftar peserta sesi ini sudah terkunci.');
  const students = [...new Set(data.students)];
  requireInput(students.length && students.every(student => db.students.some(item => item.id === student && item.status === 'Aktif' &&
    ((programsFor(item).includes(session.subject) && studentFitsLevel(item,sessionLevel(session))) || sessionRoster(session).includes(student)))),'Pilih satu atau lebih siswa aktif dari program ini.');
  const record = {...session,student:students[0],students};
  validateSession(record,key,true);
  Object.assign(session,record);
  auditAndRender('Daftar peserta sesi diperbarui.','calendar-days');
}

function roomAttendanceOverview() {
  const sessions = db.sessions.filter(item => roomGate(item) && (roomOpen(item) || roomGate(item).opened > roomNow(item)))
    .sort((a,b) => Number(roomOpen(b))-Number(roomOpen(a)) || roomGate(a).opened-roomGate(b).opened).slice(0,4);
  return `<section class="panel animate" style="--order:2">${panelHead('Jadwal QR Sesi','QR pengajar dan siswa aktif otomatis.')}
    <div class="panel-body stack">${sessions.length ? sessions.map(item => `<div class="qr-agenda">
      <strong>${clean(item.title)}</strong>${chip(roomSessionState(item))}
      <small>${windowLabel(roomGate(item).opened)} · ${clean(item.room)}</small>
      <div class="actions start">
        ${attendanceStarted(item) ? '' : openButton('Atur QR','qr-plan-form',item.id)}
        ${item.id === 'demo-qr-pair' && !attendanceStarted(item) && !roomOpen(item) ? openButton('Pratinjau jam demo','qr-preview',item.id) : ''}
      </div></div>`).join('') : empty('Belum ada jadwal QR berikutnya','Atur jadwal dari menu Jadwal Kelas.')}
      ${linkButton('Lihat jadwal kelas','schedule')}</div>
  </section>`;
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
  navigate('attendance/sesi/'+encodeURIComponent(session.id));
}
