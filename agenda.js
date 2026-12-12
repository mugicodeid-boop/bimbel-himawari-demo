const sessionLevels = ['PD','SD','SMP','SMA/SMK','UTBK'];
const bySchedule = (a,b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title);

function gradeLevel(grade) {
  const label = String(grade ?? '').toUpperCase();
  if (/\bUTBK\b/.test(label)) return 'UTBK';
  if (/\b(?:SMA|SMK|MA)\b/.test(label)) return 'SMA/SMK';
  if (/\b(?:SMP|MTS)\b/.test(label)) return 'SMP';
  if (/\b(?:SD|MI)\b/.test(label)) return 'SD';
  if (/\bPD\b/.test(label)) return 'PD';
  return '';
}

function weeklyAgenda() {
  const first = weekStart(state.date);
  const days = Array.from({length:7},(_,index) => addDays(first,index));
  const last = days.at(-1);
  const teammate = state.teamTutor;
  const list = teammate ? db.sessions.filter(item => item.tutor === teammate) : sessionsForRole();
  const filtered = agendaItems(list).filter(item => !state.filter || sessionShift(item) === state.filter);
  const items = filtered.filter(item => item.date >= first && item.date <= last);
  const next = items.length ? null : filtered.find(item => item.date > last);
  const perDay = new Map(days.map(day => [day,[]]));
  for (const item of items) perDay.get(item.date).push(item);
  const occupied = new Set(items.map(item => item.date)).size;
  const today = localToday();
  const shiftControl = dropdown('filter','Shift jadwal',[['','Semua shift'],...shifts],state.filter);
  return `${agendaFilters(false)}<div class="weekly-agenda">
    <div class="agenda-calendar-head"><div>
      <h2>${formatDate(first,{day:'numeric',month:'short'})} – ${formatDate(last)}</h2>
      <p>${state.role === 'student' ? weeklyStudentBookings(currentActor(),first).length+' pertemuan minggu ini' :
        items.length+' pertemuan · '+occupied+' hari terjadwal'} · WIB</p>
    </div><div class="actions">
      ${button('','chevron-left','week','small','data-key="-7" aria-label="Minggu sebelumnya"')}
      <input type="date" class="select-button small" data-control="date" aria-label="Pilih minggu jadwal" value="${state.date}" max="${addDays(today,364)}">
      ${button('','chevron-right','week','small','data-key="7" aria-label="Minggu berikutnya"')}
      ${button('Minggu ini','calendar-days','choose-date','small',`data-key="${today}"`)}
      ${canEdit() ? '' : shiftControl}${teammate ? '' : calendarViewSwitch()}
    </div></div>
    <div class="weekly-grid" aria-label="Kalender Mingguan">${days.map(day => {
      const sessions = perDay.get(day);
      return `<section class="weekly-day${day === today ? ' weekly-today' : ''}">
        <header><h3>${formatDate(day,{weekday:'long'})} <span>${Number(day.slice(-2))}</span></h3><span>${sessions.length ? sessions.length+' kelas' : 'Kosong'}</span></header>
        <div class="weekly-slots">${sessions.map(item => weeklySlot(item,Boolean(teammate))).join('')}</div>
      </section>`;
    }).join('')}</div>
    ${next ? `<div class="agenda-next">${button('Minggu berikut yang ada kelas','arrow-right','choose-date','soft',`data-key="${next.date}"`)}</div>` : ''}
  </div>`;
}
function weeklySlot(session,teammate) {
  const shift = sessionShift(session);
  const moved = state.role === 'student' && isMovedOut(session,currentActor());
  const tutor = state.role === 'tutor' && !teammate;
  const replaced = tutor && db.covers.some(item => item.session === session.id && item.substitute === session.tutor);
  const isAdmin = canEdit();
  const title = teammate ? [session.subject,sessionLevel(session)].filter(Boolean).join(' · ') : session.title;
  const open = !teammate || isAdmin;
  return `<${open ? `button type="button" data-action="session-detail" data-key="${clean(session.id)}"` : 'article'} class="weekly-slot" data-shift="${shift === 'Malam' ? 'night' : 'day'}">
    <strong class="weekly-time">${clean(session.start+'–'+(teammate ? withExtensions(session).end : agendaEnd(session)))}</strong>
    <span class="weekly-title">${clean(title)}</span>
    <p>${clean(teammate ? session.room : [session.subject,sessionLevel(session),session.room].filter(Boolean).join(' · '))}</p>
    ${isAdmin ? `<p>${clean(showName('tutors',session.tutor))}</p>` : ''}
    <span class="agenda-slot-meta">${chip(shift,shift === 'Malam' ? 'violet' : 'blue')}${replaced ? chip('Pengganti') : ''}
      ${moved ? chip(RESCHEDULED) : ''}</span>
  </${open ? 'button' : 'article'}>`;
}
function classTeamPage() {
  const periodStart = weekStart(localToday());
  const periodEnd = addDays(periodStart,6);
  const team = canEdit() || state.tab === 'team';
  const tabs = `<nav class="team-nav" aria-label="Kelas dan tim">
    <a href="#class-team"${team ? '' : ' aria-current="page"'}>Kelas saya</a>
    <a href="#class-team/pengajar"${team ? ' aria-current="page"' : ''}>Tim pengajar</a>
  </nav>`;
  if (team) {
    const peers = db.tutors.filter(person => person.status === 'Aktif' && queryMatches(person.name,subjectsForTutor(person).join(' ')) &&
      (!state.filter || subjectsForTutor(person).includes(state.filter))).sort((a,b) => a.name.localeCompare(b.name,'id'));
    const totals = new Map();
    for (const session of db.sessions) {
      if (session.date >= periodStart && session.date <= periodEnd) totals.set(session.tutor,(totals.get(session.tutor) ?? 0)+1);
    }
    return pageTitle('Kelas & Tim','Cari rekan pengajar dan lihat jadwal tim.')+
      `<section class="panel animate">${canEdit() ? '' : tabs}
      ${toolbar(searchBox('Cari nama atau program…'),dropdown('filter','Program pengajar',[['','Semua program'],...subjects],state.filter))}
      ${dataRows(peers,['Pengajar','Program','Minggu ini','Aksi'],(person,index) => [
        personCell(person.name,person.id === currentActor() ? 'Akun saya' : '',index),clean(subjectsForTutor(person).join(' · ')),
        chip((totals.get(person.id) ?? 0)+' sesi','blue'),
        linkButton('Lihat jadwal',person.id === currentActor() && !canEdit() ? 'schedule' : 'schedule/tim/'+encodeURIComponent(person.id)),
      ])}</section>`;
  }
  const byClass = new Map();
  const now = Date.now();
  for (const session of sessionsForRole().slice().sort(bySchedule)) {
    if (sessionTimes(session).end < now || !queryMatches(session.title,session.subject,sessionLevel(session))) continue;
    const key = session.classId ?? [session.title,session.subject,sessionLevel(session)].join('|');
    if (!byClass.has(key)) byClass.set(key,session);
  }
  const classes = [...byClass.values()];
  return pageTitle('Kelas & Tim','Lihat peserta dan pertemuan berikutnya dari kelas yang Anda ajar.')+
    `<section class="panel animate">${tabs}
    ${toolbar(searchBox('Cari kelas atau program…'))}
    ${dataRows(classes,['Kelas','Program dan jenjang','Peserta sesi','Pertemuan berikutnya','Aksi'],session => [
      clean(session.title),clean([session.subject,sessionLevel(session)].filter(Boolean).join(' · ')),
      chip(activeRoster(session).length+' siswa','blue'),clean(datedSession(session)+' WIB'),
      openButton('Daftar anggota','class-members',session.id),
    ])}</section>`;
}
function classMembersDetail(key) {
  const session = getSession(key);
  if (!canViewClassAttendance(session)) return;
  const roster = activeRoster(session);
  showDialog('Anggota Kelas',clean(session.title+' · '+datedSession(session)+' WIB'),
    table(['Nama siswa','Jenjang'],roster.map(person => {
      const student = db.students.find(item => item.id === person);
      return [clean(student?.name ?? '—'),clean(student?.grade ?? '—')];
    }))+
    dialogActions(openButton('Kehadiran sesi','session-attendance',key)));
}
function studentFitsLevel(student,level) {
  if (!student || !level) return true;
  const grade = gradeLevel(student.grade);
  return !grade || grade === level || (level === 'UTBK' && grade === 'SMA/SMK');
}
function sessionLevel(session) {
  if (session.level) return session.level;
  if (session.subject === 'Persiapan UTBK') return 'UTBK';
  const titleLevel = gradeLevel(session.title);
  if (titleLevel) return titleLevel;
  const levels = new Set(sessionRoster(session).map(key => gradeLevel(db.students.find(student => student.id === key)?.grade)));
  return levels.size === 1 ? [...levels][0] : '';
}
function addAgendaExamples(data) {
  if (data.agendaExampleAdded) return data;
  const samples = [
    ['agenda-math-sd','Matematika SD','Matematika','SD','t1','s9','09:00','10:30','Ruang A','Siang'],
    ['agenda-math-smp','Matematika SMP','Matematika','SMP','t1','s1','12:00','13:30','Ruang A','Siang'],
    ['agenda-english','Bahasa Inggris SMA/SMK','Bahasa Inggris','SMA/SMK','t2','s2','12:00','13:00','Ruang B','Siang'],
    ['agenda-utbk','Latihan UTBK','Persiapan UTBK','UTBK','t5','s6','18:30','20:00','Ruang C','Malam'],
  ];
  for (const [id,title,subject,level,tutor,student,start,end,room,shift] of samples) {
    const date = '2026-12-07';
    if (!data.tutors.some(item => item.id === tutor && subjectsForTutor(item).includes(subject) && item.status === 'Aktif') ||
        !data.students.some(item => item.id === student && item.status === 'Aktif' && programsFor(item).includes(subject)) ||
        data.sessions.some(item => item.id === id || item.date === date && item.start < end && item.end > start &&
          (item.tutor === tutor || item.room === room || sessionRoster(item).includes(student)))) continue;
    data.sessions.push({id,title,subject,level,tutor,student,start,end,room,shift,date});
  }
  data.agendaExampleAdded = true;
  return data;
}
function agendaQrStatus(session) {
  if (session.cancellation) return 'Dibatalkan';
  return !roomGate(session) && sessionTimes(session).end < Date.now() && !finishedSession(session) ?
    'QR tidak tercatat' : roomSessionState(session);
}
const fullDay = date => formatDate(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
function attendanceSnapshot(session) {
  const tutor = tutorSessionEntry(session);
  const roster = sessionRoster(session).map(person => {
    const entry = studentSessionEntry(session,person);
    const status = isMovedOut(session,person) ? RESCHEDULED : entry?.status ?? 'Belum scan';
    return {person,entry,status};
  });
  const active = roster.filter(item => item.status !== RESCHEDULED);
  const scanned = active.filter(item => wasPresent(item.entry)).length;
  return {tutor,roster,active,scanned};
}
function agendaDayPicker(page,items,isWeek = false,extra = '') {
  const first = weekStart(state.date);
  const dates = Array.from({length:7},(_,i) => addDays(first,i));
  return `<div class="agenda-calendar">
    <div class="agenda-calendar-head">
      <div><h2>${isWeek ? formatDate(first,{day:'numeric',month:'short'})+' – '+formatDate(addDays(first,6)) : fullDay(state.date)}</h2><p>Waktu Indonesia Barat</p></div>
      <div class="actions">
        ${button('','chevron-left','week','small','data-key="-7" aria-label="Minggu sebelumnya"')}
        <input type="date" class="select-button small" data-control="date" aria-label="Pilih tanggal ${page}" value="${state.date}">
        ${button('','chevron-right','week','small','data-key="7" aria-label="Minggu berikutnya"')}
        ${button(isWeek ? 'Minggu ini' : 'Hari ini','calendar-days','choose-date','small',`data-key="${localToday()}"`)}${extra}
      </div>
    </div>
    ${isWeek ? '' : `<div class="week">${dates.map(date => {
      const count = items.filter(item => item.date === date).length;
      return `<button type="button" class="day" data-action="choose-date" data-key="${date}" aria-pressed="${date === state.date}" aria-label="${fullDay(date)}, ${count} kelas">
        <span>${formatDate(date,{weekday:'short'})}</span><strong>${Number(date.slice(-2))}</strong>
        <span class="agenda-day-count">${count ? count+' kelas' : '—'}</span></button>`;
    }).join('')}</div>`}
  </div>`;
}
function agendaItems(items) {
  return items.filter(item => (!state.agendaTutor || item.tutor === state.agendaTutor) &&
    (!state.agendaLevel || sessionLevel(item) === state.agendaLevel) &&
    (!state.agendaRoom || roomKey(item.room) === state.agendaRoom) &&
    (!state.agendaShift || sessionShift(item) === state.agendaShift)).sort(bySchedule);
}
function agendaFilters(attendanceMode) {
  if (!canEdit()) return '';
  const tutors = db.tutors.map(item => [item.id,item.name]).sort((a,b) => a[1].localeCompare(b[1]));
  const rooms = [...new Map(db.sessions.map(item => [roomKey(item.room),item.room])).entries()].sort((a,b) => a[1].localeCompare(b[1],'id'));
  return `<div class="agenda-filters">
    <label>Pengajar ${dropdown('agendaTutor','Filter pengajar',[['','Semua pengajar'],...tutors],state.agendaTutor)}</label>
    <label>Jenjang ${dropdown('agendaLevel','Filter jenjang',[['','Semua jenjang'],...sessionLevels],state.agendaLevel)}</label>
    <label>Ruang ${dropdown('agendaRoom','Filter ruang',[['','Semua ruang'],...rooms],state.agendaRoom)}</label>
    ${attendanceMode ? '' : `<label>Shift ${dropdown('agendaShift','Filter shift',[['','Semua shift'],...shifts],state.agendaShift)}</label>`}
    ${attendanceMode ? `<label>Status ${dropdown('attendanceFocus','Filter status absensi',[['','Semua kelas'],['active','QR aktif'],['review','Perlu dicek']],state.attendanceFocus)}</label>` : ''}
  </div>`;
}
function attendanceNeedsReview(session,snapshot = attendanceSnapshot(session)) {
  return Boolean(roomGate(session)?.settled && (!wasPresent(snapshot.tutor) || snapshot.active.length > 0 && !snapshot.scanned));
}
function agendaEnd(session) {
  return state.role === 'student' ? extendedEnd(session,movesInto(session,currentActor())?.minutes ?? 0) : withExtensions(session).end;
}
function agendaSlot(session,attendanceMode) {
  const end = agendaEnd(session);
  const level = sessionLevel(session);
  const snapshot = attendanceMode ? attendanceSnapshot(session) : null;
  const moved = state.role === 'student' && isMovedOut(session,currentActor());
  return `<article class="agenda-slot">
    <div class="agenda-time"><strong>${session.start}–${end}</strong><small>${startMinute(end)-startMinute(session.start)} menit</small></div>
    <div class="agenda-slot-main">
      <div class="agenda-slot-title">${tile(classIcon(session.subject),classColor(session.subject))}<div><h3>${clean(session.title)}</h3>
      <p>${clean(session.subject)} · ${clean(session.room)}${attendanceMode || state.agendaGroup === 'room' ? ' · '+clean(showName('tutors',session.tutor)) : ''}</p></div></div>
      <div class="agenda-slot-meta">${level ? chip(level,'blue') : chip('Jenjang belum diatur')}${attendanceMode ? chip(sessionShift(session),'violet') : ''}
        ${chip(moved ? RESCHEDULED : agendaQrStatus(session))}
        ${snapshot && attendanceNeedsReview(session,snapshot) ? chip('Perlu dicek','amber') : ''}</div>
    </div>
    ${attendanceMode ? `<div class="agenda-slot-counts"><span>Pengajar ${chip(snapshot.tutor?.status ?? 'Belum scan')}</span><span>Siswa <strong>${snapshot.scanned}/${snapshot.active.length} hadir</strong></span></div>` : ''}
    ${button(attendanceMode ? 'Lihat absensi' : 'Detail kelas',attendanceMode ? 'scan-line' : 'chevron-right',
      attendanceMode ? 'session-attendance' : 'session-detail','small',`data-key="${clean(session.id)}"`)}
  </article>`;
}
function agendaGroups(items,attendanceMode) {
  if (attendanceMode || !canEdit()) return `<div class="agenda-groups">${items.map(item => agendaSlot(item,attendanceMode)).join('')}</div>`;
  const grouped = new Map();
  const byRoom = state.agendaGroup === 'room';
  for (const item of items) {
    const key = byRoom ? roomKey(item.room) : item.tutor;
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(item);
  }
  return `<div class="agenda-groups">${Array.from(grouped,([key,slots]) => `<section class="agenda-tutor">
    <header>${personCell(byRoom ? slots[0].room : showName('tutors',key))}${chip(slots.length+' kelas','blue')}</header>
    ${shifts.map(shift => {
      const group = slots.filter(slot => sessionShift(slot) === shift);
      return group.length ? `<div class="agenda-shift"><h3>${icon(shift === 'Malam' ? 'moon' : 'sun')} ${shift}</h3>
        ${group.map(item => agendaSlot(item,false)).join('')}</div>` : '';
    }).join('')}</section>`).join('')}</div>`;
}
function agendaPanel(attendanceMode = false) {
  const items = agendaItems(sessionsForRole());
  const day = items.filter(item => item.date === state.date);
  const next = items.find(item => item.date > state.date);
  const page = attendanceMode ? 'absensi' : 'jadwal';
  const active = attendanceMode ? day.filter(item => roomOpen(item)) : [];
  const review = attendanceMode ? day.filter(item => attendanceNeedsReview(item)) : [];
  const rows = attendanceMode && state.attendanceFocus === 'active' ? active :
    attendanceMode && state.attendanceFocus === 'review' ? review : day;
  const summary = attendanceMode && day.length ? `<div class="attendance-day-summary">
    <span>${icon('calendar-days')} <strong>${day.length}</strong> kelas</span>
    <span>${icon('scan-line')} <strong>${active.length}</strong> QR aktif</span>
    <span>${icon('circle-alert')} <strong>${review.length}</strong> perlu dicek</span>
  </div>` : '';
  const grouping = !attendanceMode && canEdit() ? toolbar('',dropdown('agendaGroup','Kelompokkan agenda',
    [['','Per pengajar'],['room','Per ruang']],state.agendaGroup)) : '';
  return agendaFilters(attendanceMode)+agendaDayPicker(page,items,false,attendanceMode ? '' : calendarViewSwitch())+`<div class="agenda-results">${summary}${grouping}
    ${rows.length ? agendaGroups(rows,attendanceMode) : day.length ? empty('Tidak ada kelas dengan status ini','Pilih status lain untuk melihat absensi.') :
      empty('Belum ada kelas pada tanggal ini','Pilih tanggal lain atau ubah filter.')}
    ${!day.length && next ? `<div class="agenda-next">${button('Lihat '+fullDay(next.date),'arrow-right','choose-date','soft',`data-key="${next.date}"`)}</div>` : ''}
  </div>`;
}
function weeklyWorkload() {
  const start = weekStart(state.date);
  const end = addDays(start,6);
  const week = agendaItems(db.sessions.filter(item => item.date >= start && item.date <= end));
  const tutorTotals = new Map();
  const rooms = new Map();
  for (const item of week) {
    if (!tutorTotals.has(item.tutor)) tutorTotals.set(item.tutor,{day:0,night:0,minutes:0});
    const tutor = tutorTotals.get(item.tutor);
    tutor[sessionShift(item) === 'Siang' ? 'day' : 'night']++;
    tutor.minutes += startMinute(agendaEnd(item))-startMinute(item.start);
    const key = roomKey(item.room);
    if (!rooms.has(key)) rooms.set(key,{name:item.room,days:new Set(),count:0,first:item});
    const room = rooms.get(key);
    room.days.add(item.date);
    room.count++;
  }
  return agendaFilters(false)+agendaDayPicker('beban jadwal',week,true)+
    `<div class="workload-grid">
      <section class="panel">${panelHead('Pembagian pengajar','Jumlah pertemuan dan waktu terjadwal per pengajar.')}
        ${table(['Pengajar','Siang','Malam','Jam terjadwal'],[...tutorTotals]
          .sort((a,b) => b[1].minutes-a[1].minutes).map(([key,item]) => [
            linkButton(clean(showName('tutors',key)),'schedule/tim/'+encodeURIComponent(key)+'/'+start),item.day,item.night,
            Math.floor(item.minutes/60)+' j '+item.minutes%60+' mnt']))}</section>
      <section class="panel">${panelHead('Pemakaian ruang','Cek ruang yang dipakai dan lihat susunan kelasnya.')}
        ${table(['Ruang','Hari terpakai','Pertemuan'],[...rooms].sort((a,b) => b[1].count-a[1].count).map(([key,item]) => [
          linkButton(clean(item.name),'schedule/'+item.first.date+'/room/'+encodeURIComponent(key)),item.days.size,item.count]))}</section>
    </div>`;
}
function sessionAttendanceDetail(session) {
  if (!canViewClassAttendance(session)) return;
  const editable = canEdit();
  const {tutor,roster,scanned,active} = attendanceSnapshot(session);
  if (session.cancellation) {
    return showDialog('Pertemuan dibatalkan',clean(session.title),definition([['Alasan',session.cancellation.reason]])+dialogActions());
  }
  if (editable) roster.sort((a,b) => newestCorrection(a.entry,b.entry));
  const qr = roomGate(session);
  const scanLabel = entry => entry?.time && entry.time !== '—' ? clean(entry.time)+' WIB' : '—';
  const correction = entry => entry && !entry.preview && entry.status !== RESCHEDULED ?
    button('Koreksi','','attendance-correction','small',`data-key="${clean(entry.id)}" data-class-attendance`) : '—';
  showDialog('Absensi Kelas',clean(session.title)+' · '+clean(sessionLevel(session) || 'Jenjang belum diatur')+' · '+sessionShift(session),
    definition([['Tanggal dan jam',datedSession(session)+' WIB'],['Ruang',session.room],['Status QR',agendaQrStatus(session)],
      ['QR aktif',qr ? windowLabel(qr.opened)+' – '+windowLabel(qr.until) : '—']])+
    `<h3 class="dialog-subheading">Pengajar</h3>`+
    table(['Pengajar','Status','Jam scan',...(editable ? ['Aksi'] : [])],
      [[clean(showName('tutors',session.tutor)),chip(tutor?.status ?? 'Belum scan'),scanLabel(tutor),...(editable ? [correction(tutor)] : [])]])+
    `<h3 class="dialog-subheading">Siswa · ${scanned}/${active.length} hadir</h3>`+
    table(['Siswa','Status','Jam scan',...(editable ? ['Aksi'] : [])],roster.map(({person,entry,status}) =>
      [clean(showName('students',person)),chip(status),scanLabel(entry),...(editable ? [entry ? correction(entry) :
        openButton('Catat izin','student-leave',session.id+'/'+person)] : [])]))+dialogActions());
}
