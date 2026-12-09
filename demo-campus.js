const CAMPUS_DEMO_STUDENTS = 520;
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

function addCampusDemo(data) {
  if (data.campusDemoAdded) return false;
  const today = localToday();
  const period = monthOffset(today.slice(0,7),-1);
  const from = addDays(today.slice(0,7)+'-01',-14);
  const through = weeklyHorizon(today);
  const monday = weekStart(from);
  const weeks = Math.floor((dateAt(through)-dateAt(monday))/604800000)+1;
  const cohorts = [
    ['SD','4 SD','Matematika'],['SD','5 SD','Calistung'],['SMP','7 SMP','Matematika'],
    ['SMP','8 SMP','IPA'],['SMP','9 SMP','Matematika'],['SMA/SMK','10 SMA','Bahasa Inggris'],
    ['SMA/SMK','11 SMK','Matematika'],['SD','6 SD','Bahasa Inggris'],['UTBK','12 SMA','Persiapan UTBK'],
  ];
  const lanes = Array.from({length:8},(_,i) => {
    const key = 'kampus-pengajar-'+(i+1);
    const existing = data.tutors.find(item => item.id === key);
    return existing ?? campusTutor(key,'Pengajar Kampus '+(i+1),subjects,i%2 ? '2022-03-01' : '2024-08-01');
  });
  const zahra = data.tutors.find(item => item.id === ZAHRA_TUTOR) ??
    campusTutor(ZAHRA_TUTOR,'Miss Zahra',['Matematika'],'2023-08-15');
  if (!data.tutors.some(item => item.id === ZAHRA_TUTOR)) data.tutors.push(zahra);
  for (const teacher of lanes) {
    if (!data.tutors.some(item => item.id === teacher.id)) data.tutors.push(teacher);
  }

  const missing = Math.max(0,CAMPUS_DEMO_STUDENTS-data.students.length);
  const added = [];
  const groups = [];
  const enrolled = new Map();
  for (const group of data.classes ?? []) {
    for (const student of group.students) {
      if (!enrolled.has(student)) enrolled.set(student,new Set());
      enrolled.get(student).add(group.subject);
    }
  }
  const idSet = new Set(data.students.map(item => item.id));
  let serial = 0;
  const createStudent = (subject,grade) => {
    while (idSet.has('kampus-siswa-'+String(serial+1).padStart(3,'0'))) serial++;
    const student = campusStudent(serial++,subject,grade,from);
    idSet.add(student.id);
    added.push(student);
    return student.id;
  };
  const zahraGroups = [
    ['Matematika SMP · Kelompok sore', '8 SMP', 10, [[0,'16:00'],[4,'14:00']]],
    ['Matematika SMP · Kelompok awal', '9 SMP', 9, [[1,'13:30'],[2,'13:30']]],
    ['Matematika SMP · Privat', '8 SMP', 1, [[0,'17:30'],[4,'12:30']]],
  ];
  for (const [name,grade,size,slots] of zahraGroups) {
    const count = Math.min(size,missing-added.length);
    if (!count) continue;
    groups.push({id:id(),name,subject:'Matematika',level:'SMP',tutor:zahra.id,
      capacity:size === 1 ? 1 : 12,students:Array.from({length:count},() => createStudent('Matematika',grade)),
      pattern:slots.map(([day,start]) => ({day,start,shift:'Siang',room:'Ruang Zahra'})),weekly:{from,through}});
  }

  const regular = new Map();
  for (const student of data.students) {
    if (student.status !== 'Aktif' || !/^s\d+$/.test(student.id)) continue;
    if (enrolled.has(student.id)) continue;
    for (const subject of programsFor(student).slice(0,1)) {
      const level = subject === 'Persiapan UTBK' ? 'UTBK' : gradeLevel(student.grade);
      if (!sessionLevels.includes(level)) continue;
      const key = level+'|'+subject;
      if (!regular.has(key)) regular.set(key,[]);
      regular.get(key).push(student.id);
    }
  }
  let cohort = 0;
  while (added.length < missing) {
    const [level,grade,subject] = cohorts[cohort++%cohorts.length];
    const key = level+'|'+subject;
    if (!regular.has(key)) regular.set(key,[]);
    const target = level === 'UTBK' ? 5 : 11;
    const count = Math.min(target,missing-added.length);
    for (let i=0;i<count;i++) regular.get(key).push(createStudent(subject,grade));
  }
  let index = 0;
  for (const [key,students] of regular) {
    const [level,subject] = key.split('|');
    const target = level === 'UTBK' ? 5 : 11;
    const groupCount = Math.ceil(students.length/target);
    const size = Math.floor(students.length/groupCount);
    const remainder = students.length%groupCount;
    let offset = 0;
    for (let i=0;i<groupCount;i++) {
      const lane = index%lanes.length;
      const wave = Math.floor(index/lanes.length);
      const day = wave%3;
      const shiftIndex = Math.floor(wave/3);
      const members = size+Number(i<remainder);
      const pattern = [day,day+3].map(day => {
        const start = (day === 5 ? ['09:00','10:30','12:00','13:30'] : ['13:30','15:00','16:30','18:00'])[shiftIndex];
        return {day,start,shift:start >= '18:00' ? 'Malam' : 'Siang',room:'Ruang Kampus '+(lane+1)};
      });
      groups.push({id:id(),name:subject+' '+level+' · '+String(++index).padStart(2,'0'),subject,level,
        tutor:lanes[lane].id,capacity:classCapacity(level),students:students.slice(offset,offset+members),pattern,weekly:{from,through}});
      offset += members;
    }
  }
  data.students.push(...added);
  (data.classes ??= []).push(...groups);
  // Historical example records make reports and fee calculations usable on first visit.
  const members = new Set([...added.map(item => item.id),...data.students.filter(item => /^s\d+$/.test(item.id)).map(item => item.id)]);
  for (const group of data.classes) {
    if (data.scaleDemoLoaded && / · Contoh \d+$/.test(group.name)) {
      for (const student of group.students) members.add(student);
    }
  }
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
  // Older demo data put Alya in two regular programs at once. Keep the established math plan.
  const english = data.classes?.find(group => group.name === 'Bahasa Inggris SMP' &&
    group.tutor === 't2' && group.pattern?.length === 2 && group.pattern.every(slot =>
      [1,4].includes(slot.day) && slot.start === '14:00' && slot.room === 'Ruang B'));
  const math = data.classes?.find(group => group.name === 'Matematika SMP A' && group.students.includes('s1') && group.pattern?.length === 2);
  if (english && math && english.students.includes('s1')) {
    english.students = english.students.filter(student => student !== 's1');
    for (const session of classSessions(english)) {
      if (!isEditableClassSession(session)) continue;
      session.students = sessionRoster(session).filter(student => student !== 's1');
      session.student = session.students[0] ?? '';
    }
  }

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
