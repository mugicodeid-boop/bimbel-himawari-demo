const ZAHRA_TUTOR = 'demo-zahra';

function campusStudent(number,subject,grade,joined) {
  const first = ['Alina','Aruna','Avisa','Basma','Celia','Danis','Dirga','Eshan','Gema','Harsa','Ilona','Jivan','Kalila','Lio','Malika','Niska','Olin','Praya','Rasya','Sania','Taris','Ulfa','Vania','Yuda','Zevan'];
  const last = ['Anggraini','Anwar','Ardiansyah','Baskara','Cahyani','Darma','Fauziah','Gunawan','Halim','Irwanto','Januari','Kartika','Laksana','Maheswari','Nugraha','Oktavia','Paramita','Raharja','Santika','Teguh','Wardani'];
  const name = first[number%first.length]+' '+last[Math.floor(number/first.length)%last.length];
  const serial = String(number+1).padStart(3,'0');
  return {id:'kampus-siswa-'+serial,name,grade,program:subject,programs:[subject],parent:'Wali '+name,
    contact:'08xx-52xx-'+serial,school:'Sekolah Contoh '+(number%12+1),joined,status:'Aktif'};
}

function campusTutor(id,name,subjects,started) {
  return {id,name,subject:subjects[0],subjects,started,availability:'Senin–Sabtu sesuai jadwal',position:'Tutor',status:'Aktif',contact:'—'};
}

// One example class per program and school level: SD covers grades 1–6, SMP 7–9, SMA/SMK 10–12.
const campusClasses = [
  ['Matematika SD','Matematika','SD','t1',[[0,'10:30'],[3,'10:30']],'Ruang A'],
  ['Matematika SMP','Matematika','SMP',ZAHRA_TUTOR,[[0,'16:00'],[4,'14:00']],'Ruang Zahra'],
  ['Matematika SMA/SMK','Matematika','SMA/SMK','t7',[[0,'17:30'],[5,'12:00']],'Ruang 3'],
  ['Bahasa Inggris SD','Bahasa Inggris','SD','t6',[[1,'16:30'],[4,'14:00']],'Ruang 2'],
  ['Bahasa Inggris SMP','Bahasa Inggris','SMP','t2',[[1,'14:00'],[4,'14:00']],'Ruang B'],
  ['Bahasa Inggris SMA/SMK','Bahasa Inggris','SMA/SMK','t2',[[1,'16:00'],[4,'16:00']],'Ruang B'],
  ['IPA SD','IPA','SD','t3',[[2,'15:00'],[4,'18:30']],'Ruang 3'],
  ['IPA SMP','IPA','SMP','t8',[[2,'18:00'],[5,'13:30']],'Ruang 4'],
  ['IPA SMA/SMK','IPA','SMA/SMK','t3',[[1,'15:00'],[3,'15:00']],'Ruang 1'],
  ['Calistung SD','Calistung','SD','t4',[[0,'14:00'],[5,'09:00']],'Ruang 4'],
  ['Persiapan UTBK','Persiapan UTBK','UTBK','t5',[[2,'19:00'],[5,'19:00']],'Ruang C'],
];
const campusGrades = {SD:['1 SD','2 SD','3 SD','4 SD','5 SD','6 SD'],SMP:['7 SMP','8 SMP','9 SMP'],'SMA/SMK':['10 SMA','11 SMA','12 SMK'],UTBK:['12 SMA']};
const CAMPUS_CLASS_SIZE = 9;

function addCampusDemo(data) {
  if (data.campusDemoAdded) return false;
  const today = localToday();
  const period = monthOffset(today.slice(0,7),-1);
  const from = addDays(today.slice(0,7)+'-01',-14);
  const through = weeklyHorizon(today);
  const monday = weekStart(from);
  const weeks = Math.floor((dateAt(through)-dateAt(monday))/604800000)+1;
  if (!data.tutors.some(item => item.id === ZAHRA_TUTOR)) data.tutors.push(campusTutor(ZAHRA_TUTOR,'Miss Zahra',['Matematika'],'2023-08-15'));

  const added = [];
  const groups = [];
  const placed = new Set((data.classes ?? []).flatMap(group => group.students));
  const idSet = new Set(data.students.map(item => item.id));
  let serial = 0;
  const createStudent = (subject,grade) => {
    while (idSet.has('kampus-siswa-'+String(serial+1).padStart(3,'0'))) serial++;
    const student = campusStudent(serial++,subject,grade,from);
    idSet.add(student.id);
    added.push(student);
    return student.id;
  };
  // Base students join the class of their own program and level; example students fill the remaining seats.
  const waiting = new Map();
  for (const student of data.students) {
    if (student.status !== 'Aktif' || !/^s\d+$/.test(student.id) || placed.has(student.id)) continue;
    const subject = programsFor(student)[0];
    const level = subject === 'Persiapan UTBK' ? 'UTBK' : gradeLevel(student.grade);
    const key = level+'|'+subject;
    if (!waiting.has(key)) waiting.set(key,[]);
    waiting.get(key).push(student.id);
  }
  for (const [name,subject,level,preferred,slots,room] of campusClasses) {
    if ((data.classes ?? []).some(group => group.subject === subject && group.level === level)) continue;
    const tutor = data.tutors.find(item => item.id === preferred && item.status === 'Aktif' && subjectsForTutor(item).includes(subject)) ??
      data.tutors.find(item => item.status === 'Aktif' && subjectsForTutor(item).includes(subject));
    if (!tutor) continue;
    const capacity = classCapacity(level);
    const students = (waiting.get(level+'|'+subject) ?? []).splice(0,capacity);
    const grades = subject === 'Calistung' ? campusGrades.SD.slice(0,3) : campusGrades[level];
    for (let i = 0; students.length < Math.min(CAMPUS_CLASS_SIZE,capacity-1); i++) students.push(createStudent(subject,grades[i%grades.length]));
    groups.push({id:id(),name,subject,level,tutor:tutor.id,capacity,students,
      pattern:slots.map(([day,start]) => ({day,start,shift:start >= '18:00' ? 'Malam' : 'Siang',room})),weekly:{from,through}});
  }
  data.students.push(...added);
  (data.classes ??= []).push(...groups);
  // Historical example records make reports and fee calculations usable on first visit.
  const members = new Set([...added.map(item => item.id),...data.students.filter(item => /^s\d+$/.test(item.id)).map(item => item.id)]);
  addCampusSessions(data,groups,monday,weeks,from);
  addCampusInvoices(data,members,period);
  data.campusDemoAdded = true;
  return true;
}

function addCampusSessions(data,groups,monday,weeks,from) {
  const existing = new Map();
  for (const session of data.sessions) {
    if (!existing.has(session.date)) existing.set(session.date,[]);
    existing.get(session.date).push(session);
  }
  const now = Date.now();
  let count = 0;
  for (const group of groups) {
    for (const slot of createClassSlots(group,monday,weeks,group.pattern)) {
      if (slot.date < from) continue;
      const day = existing.get(slot.date) ?? [];
      const overlaps = day.some(session => timesOverlap(slot,session) &&
        (session.tutor === slot.tutor || roomKey(session.room) === roomKey(slot.room) ||
         activeRoster(session).some(person => slot.students.includes(person))));
      if (overlaps) continue;
      const session = {...slot,id:id(),attendancePlan:newQrPlan()};
      const gate = roomGate(session);
      if (gate.until <= now) {
        session.attendancePlan.settled = true;
        const entry = (type,person,status,time) => ({id:id(),type,person,session:session.id,date:session.date,time,status,
          source:'Riwayat contoh',corrections:[]});
        data.attendance.push(entry('tutor',session.tutor,'Hadir',session.start));
        session.students.forEach((person,i) => {
          const sample = count+i;
          const status = sample%23 === 22 ? 'Alpa' : sample%17 === 16 ? 'Izin' : sample%11 === 10 ? 'Terlambat' : 'Hadir';
          const time = status === 'Hadir' ? session.start : status === 'Terlambat' ? extendedEnd({end:session.start},8) : '—';
          data.attendance.push(entry('student',person,status,time));
        });
        count++;
      }
      day.push(session);
      existing.set(slot.date,day);
      data.sessions.push(session);
    }
  }
}

function addCampusInvoices(data,members,period) {
  const billed = new Set(data.invoices.filter(item => item.period === period && billingKind(item) === 'monthly').map(item => item.student));
  const due = period+'-15';
  let number = 0;
  for (const student of data.students) {
    if (!members.has(student.id) || billed.has(student.id)) continue;
    const amount = student.program === 'Persiapan UTBK' ? 750000 : 500000+50000*(number%4);
    const paid = number%12 === 0 ? 0 : number%9 === 0 ? Math.floor(amount/2) : amount;
    const payments = paid ? [{amount:paid,date:period+'-'+String(5+number%15).padStart(2,'0'),method:'Transfer bank',note:'Pembayaran contoh'}] : [];
    data.invoices.push({id:id(),student:student.id,period,due,total:amount,payments,kind:'monthly'});
    number++;
  }
}

function updateDemoTutorSchedules(data) {
  if (data.demoTutorSchedulesUpdated) return false;
  const today = localToday();
  syncWeeklySchedules();

  const rhythm = [
    [[0,'14:30'],[3,'16:30']], [[1,'15:00'],[5,'10:30']], [[2,'15:00'],[4,'18:30']],
    [[0,'14:00'],[5,'09:00']], [[1,'18:00'],[4,'15:30']], [[1,'16:30'],[4,'14:00']],
    [[0,'17:30'],[5,'12:00']], [[2,'18:00'],[5,'13:30']],
  ];
  const roster = data.tutors.filter(tutor => /^t[1-8]$/.test(tutor.id) && tutor.status === 'Aktif');
  for (const tutor of roster) {
    const index = Number(tutor.id.slice(1))-1;
    const pattern = rhythm[index].map(([day,start]) => ({
      day,start,shift:start >= '18:00' ? 'Malam' : 'Siang',room:'Ruang '+(index%4+1),
    }));
    const groups = (data.classes ?? []).filter(group => / · (?:Contoh )?\d{2}$/.test(group.name) &&
      group.students.length && subjectsForTutor(tutor).includes(group.subject) && group.pattern?.length === 2 &&
      (group.pattern.every(slot => /^Ruang (?:Kampus|Contoh) \d+$/.test(slot.room) && !slot.tutor)) &&
      !group.weekly?.tryoutDate && (/^kampus-pengajar-/.test(group.tutor) || /^Pengajar Contoh /.test(showName('tutors',group.tutor))));
    for (const group of groups) {
      if (replaceExamplePattern(data,group,tutor.id,pattern,today)) break;
    }
  }
  data.demoTutorSchedulesUpdated = true;
  return true;
}

function replaceExamplePattern(data,group,tutor,pattern,today) {
  const from = addDays(today,1);
  const through = group.weekly?.through > weeklyHorizon(from) ? group.weekly.through : weeklyHorizon(from);
  const upcoming = classSessions(group).filter(session => session.date >= from);
  if (!upcoming.length || upcoming.some(session => !isEditableClassSession(session) || data.changes.some(item => item.session === session.id) ||
    data.covers.some(item => item.session === session.id))) return false;
  const removed = new Set(upcoming.map(item => item.id));
  const retained = data.sessions.filter(item => !removed.has(item.id));
  const proposal = {...group,tutor,pattern};
  const slots = draftRecurringSessions(proposal,from,through,retained);
  if (!slots.length) return false;
  let published;
  try {
    published = validateRecurringSessions(slots,retained,group.qr ?? {before:10,after:20});
  } catch {
    return false;
  }
  data.sessions = [...retained,...published];
  Object.assign(group,{tutor,pattern,weekly:{from,through}});
  return true;
}
