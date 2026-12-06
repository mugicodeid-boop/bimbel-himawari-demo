const DEMO_DAY = '2026-11-28';
const DEMO_MONTH = DEMO_DAY.slice(0, 7);

const subjects = ['Matematika', 'Bahasa Inggris', 'IPA', 'Calistung', 'Persiapan UTBK'];

const programMinutes = program => program === 'Bahasa Inggris' ? 60 : 90;
const programsFor = person => person?.programs?.length ? person.programs : person?.program ? [person.program] : [];
const programsLabel = person => programsFor(person).join(' · ');
const subjectsForTutor = tutor => tutor?.subjects?.length ? tutor.subjects : tutor?.subject ? [tutor.subject] : [];
const shifts = ['Siang','Malam'];
const sessionShift = session => session.shift || (session.start >= '17:00' ? 'Malam' : 'Siang');
const WEEKLY_PROGRAM_SESSIONS = 2;

const people = [
  ['Alya Putri', '8 SMP', 'Matematika', 'Rina Putri'], ['Raka Pratama', '10 SMA', 'Bahasa Inggris', 'Fajar Pratama'],
  ['Nabila Safitri', '6 SD', 'IPA', 'Nina Safitri'], ['Dimas Saputra', '9 SMP', 'Matematika', 'Arief Saputra'],
  ['Keisha Ramadhani', '7 SMP', 'Bahasa Inggris', 'Maya Ramadhani'], ['Farhan Akbar', '12 SMA', 'Persiapan UTBK', 'Dewi Akbar'],
  ['Amira Zahra', '3 SD', 'Calistung', 'Siti Zahra'], ['Kevin Wijaya', '8 SMP', 'IPA', 'Laura Wijaya'],
  ['Naura Maharani', '6 SD', 'Matematika', 'Anna Maharani'], ['Aditya Nugraha', '11 SMA', 'Bahasa Inggris', 'Iqbal Nugraha'],
  ['Hana Lestari', '4 SD', 'Calistung', 'Ayu Lestari'], ['Rizky Hidayat', '9 SMP', 'IPA', 'Fira Hidayat'],
  ['Nadine Putri', '12 SMA', 'Persiapan UTBK', 'Dian Putri'], ['Bagas Ananta', '7 SMP', 'Matematika', 'Yuli Ananta'],
  ['Karen Amelia', '8 SMP', 'Bahasa Inggris', 'Yenny Amelia'], ['Vino Mahendra', '5 SD', 'IPA', 'Fitri Mahendra'],
  ['Zahra Amelia', '3 SD', 'Calistung', 'Ika Amelia'], ['Rafi Alfarizi', '10 SMA', 'Matematika', 'Nadia Alfarizi'],
  ['Dara Anindya', '12 SMA', 'Persiapan UTBK', 'Ratih Anindya'], ['Fikri Maulana', '9 SMP', 'Bahasa Inggris', 'Lina Maulana'],
  ['Mikha Salsabila', '6 SD', 'IPA', 'Reina Salsabila'], ['Naufal Haris', '7 SMP', 'Matematika', 'Astri Haris'],
  ['Intan Permata', '11 SMA', 'Bahasa Inggris', 'Yeni Permata'], ['Satria Wibowo', '12 SMA', 'Persiapan UTBK', 'Rita Wibowo'],
  ['Aurel Kartika', '8 SMP', 'Matematika', 'Rani Kartika'], ['Reno Anggara', '5 SD', 'IPA', 'Rini Anggara'],
  ['Elina Marcella', '3 SD', 'Calistung', 'Tania Marcella'], ['Alif Ibrahim', '9 SMP', 'Bahasa Inggris', 'Ina Ibrahim'],
  ['Bunga Cahyani', '12 SMA', 'Persiapan UTBK', 'Wina Cahyani'], ['Yusuf Ramadhan', '7 SMP', 'Matematika', 'Yani Ramadhan'],
  ['Ziva Aulia', '6 SD', 'IPA', 'Ana Aulia'], ['Rania Putri', '8 SMP', 'Matematika', 'Dina Putri'],
];
const staff = [
  ['Sarah Anindita', 'Matematika', '2023-01-04'], ['Fikri Mahendra', 'Bahasa Inggris', '2025-01-15'],
  ['Nadia Kusuma', 'IPA', '2022-09-07'], ['Dewi Anggraini', 'Calistung', '2024-11-28'],
  ['Rizal Prakoso', 'Persiapan UTBK', '2023-06-11'], ['Maya Kartika', 'Bahasa Inggris', '2026-01-09'],
  ['Andre Saputra', 'Matematika', '2024-08-01'], ['Intan Puspita', 'IPA', '2025-10-18'],
];
const todayClasses = [
  ['Matematika SMP', 'Matematika', 't1', '13:30', '15:00', 'Ruang A', 's1'],
  ['English Conversation', 'Bahasa Inggris', 't2', '15:30', '16:30', 'Ruang B', 's2'],
  ['IPA Terpadu', 'IPA', 't3', '18:00', '19:30', 'Ruang A', 's3'],
];
const timeline = [10, 24, 18, 30, 25, 29, 32];

function demoEmployees() {
  return [
    {id:'e-office-1',name:'Rini Wulandari',position:'Administrasi',contact:'08xx-xxxx-2201',started:'2024-08-12',status:'Aktif'},
    {id:'e-office-2',name:'Bagas Pranoto',position:'Operasional',contact:'08xx-xxxx-2202',started:'2025-03-17',status:'Aktif'},
  ];
}
const DEFAULT_ADMIN = 'admin-himawari';
function demoAdmins() {
  return [{id:DEFAULT_ADMIN,name:'Admin Himawari',email:'admin@himawari.example',status:'Aktif',created:DEMO_DAY}];
}

function addAttendanceDemoScenarios(data) {
  if (data.moves !== undefined) return data;
  data.moves = [];
  if (!data.students.some(item => item.id === 's1') || !data.students.some(item => item.id === 's4') || !data.tutors.some(item => item.id === 't1')) return data;
  const examples = [
    {id:'demo-morning',title:'Matematika SMP · Siang',date:DEMO_DAY,start:'12:00',end:'13:30',student:'s1',students:['s1','s4']},
    {id:'demo-night',title:'Matematika SMP · Malam',date:DEMO_DAY,start:'20:00',end:'21:30',student:'s4'},
    {id:'demo-tomorrow',title:'Matematika SMP · Sesi Pengganti',date:'2026-11-29',start:'15:00',end:'16:30',student:'s4'},
  ];
  for (const item of examples) {
    const room = 'Ruang A', tutor = 't1';
    if (data.sessions.some(session => session.id === item.id || session.date === item.date && item.start < session.end && session.start < item.end &&
     (session.tutor === tutor || session.room.toLowerCase() === room.toLowerCase() || (session.students ?? [session.student]).includes(item.student)))) continue;
    const session = {...item,room,tutor,subject:'Matematika'};
    data.sessions.push(session);
    if (item.id === 'demo-morning') {
      const opened = Date.parse(DEMO_DAY+'T12:00:00+07:00');
      session.roomCheckin = {opened,until:opened+20*60_000,key:'demo-morning-history',settled:true};
      data.attendance.push(
        {id:'demo-morning-absence',type:'student',person:'s1',session:item.id,date:item.date,time:'—',status:'Alpa',source:'Riwayat demo',corrections:[]},
        {id:'demo-morning-present',type:'student',person:'s4',session:item.id,date:item.date,time:'12:02',status:'Hadir',source:'Riwayat demo',corrections:[]},
        {id:'demo-morning-tutor',type:'tutor',person:tutor,session:item.id,date:item.date,time:'12:02',status:'Hadir',source:'Riwayat demo',corrections:[]},
      );
    }
  }
  return data;
}

function demoSeed() {
  const students = people.map(([name, grade, program, parent], i) => ({
    id: 's' + (i + 1), name, grade, program, parent, school: 'Sekolah Contoh ' + (i % 4 + 1),
    programs: i === 0 ? [program,'Bahasa Inggris'] : [program],contact: '08xx-xxxx-' + String(i + 1101), joined: i >= 28 ? '2026-11-02' : '2026-07-13', status: 'Aktif',
  }));
  const tutors = staff.map(([name, subject, started], i) => ({
    id: 't' + (i + 1), name, subject, started, availability: 'Senin–Sabtu', contact: '08xx-xxxx-' + String(i + 2101),
    position: 'Tutor', status: 'Aktif',
  }));
  const sessions = [
    ...todayClasses.map(([title, subject, tutor, start, end, room, student], i) => (
      {id: 'k' + (i + 1), title, subject, tutor, student, date: DEMO_DAY, start, end, room}
    )),
    ...Array.from({length: 28}, (_, i) => {
      const tutor = tutors[i % tutors.length];
      return {id: 'ks' + i, title: tutor.subject + ' · Reguler', subject: tutor.subject, tutor: i === 0 ? 't7' : tutor.id,
        student: students.find(student => student.program === tutor.subject).id,
        date: '2026-11-' + String(3 + Math.floor(i / 2)).padStart(2, '0'),
        start: i % 3 === 1 ? '18:00' : '15:00', end: i % 3 === 1 ? (tutor.subject === 'Bahasa Inggris' ? '19:00' : '19:30') : (tutor.subject === 'Bahasa Inggris' ? '16:00' : '16:30'), room: 'Ruang ' + (i % 2 ? 'B' : 'A')};
    }),
    ...staff.map(([, subject], i) => ({
      id:'ko'+i, title:subject+' · Reguler', subject, tutor:tutors[i].id, student:students.find(student => student.program === subject).id,
      date:'2026-10-'+String(17+i).padStart(2,'0'), start:i%2 ? '18:00' : '15:00', end:i%2 ? (subject === 'Bahasa Inggris' ? '19:00' : '19:30') : (subject === 'Bahasa Inggris' ? '16:00' : '16:30'), room:'Ruang A',
    })),
    {id:'k4', title:'Persiapan UTBK', subject:'Persiapan UTBK', tutor:'t5', student:'s6', date:'2026-11-30', start:'15:30', end:'17:00', room:'Ruang C'},
    {id:'demo-english',title:'Bahasa Inggris SMP',subject:'Bahasa Inggris',shift:'Siang',
      tutor:'t2',student:'s1',date:'2026-12-01',start:'13:00',end:'14:00',room:'Ruang B'},
  ];
  const attendanceDays = [
    ...[11,15,0,18,20,24,14].map((count,i) => ['2026-10-'+(22+i),count]),
    ...[13,0,12,16,18,24,14,0,11,15,19,23,22,15,0,18,23,14,20,24,17].map((count,i) => ['2026-11-'+String(i+1).padStart(2,'0'),count]),
    ...timeline.map((count,i) => ['2026-11-'+(22+i),count]),
  ];
  const attendance = attendanceDays.flatMap(([date, total], i) => Array.from({length:total}, (_, j) => {
    const today = date === DEMO_DAY;
    const person = students[(j + (today ? 0 : 4 * i)) % (date.startsWith('2026-10') ? 28 : students.length)];
    const session = today ? ({s2:'k2',s3:'k3'}[person.id] || '') : '';
    return {
      id: 'a' + i + '-' + j, type: 'student', person: person.id, session,
      date, time: j < 3 && today ? ['13:28', '15:22', '18:08'][j] : '15:' + String((j * 7) % 60).padStart(2, '0'),
      status: j === 1 && today ? 'Hadir' : j === 2 && today ? 'Terlambat' : today && j === 31 ? 'Izin' : (j + i * 3) % 39 === 25 ? 'Alpa' : (j + i) % 21 === 15 ? 'Izin' : (j + i) % 17 === 10 ? 'Terlambat' : 'Hadir',
      source: today && j < 10 ? 'QR' : 'Manual', corrections: [],
    };
  }));
  attendance.splice(attendance.findIndex(item => item.date === DEMO_DAY && item.person === 's1'), 1);
  attendance.push(...sessions.slice(1,2).concat(sessions.filter(session => session.date < DEMO_DAY)).map((session, i) => (
    {id:'at' + i, type:'tutor', person:session.tutor, session:session.id, date:session.date, time:session.start, status:'Hadir', source:'Check-in', corrections:[]}
  )));
  const invoices = students.map((student, i) => {
    const total = [550000, 650000, 500000, 550000, 650000, 750000][i % 6];
    const paid = i % 10 === 2 || i % 11 === 4 ? 0 : i % 9 === 3 ? 250000 : total;
    const payments = paid ? [{amount: paid, date: '2026-11-' + String(3 + i % 19).padStart(2,'0'), method: i % 4 ? 'Transfer bank' : 'Tunai', note: ''}] : [];
    return {id:'b' + (i + 1), student:student.id, period:DEMO_MONTH, total, due:'2026-11-15', payments};
  });
  invoices.push(...invoices.slice(0,28).map((invoice,i) => ({
    ...invoice,id:'bo'+i,period:'2026-10',due:'2026-10-15',
    payments:i % 11 === 2 ? [] : [{amount:invoice.total,date:'2026-10-'+String(5+i%17).padStart(2,'0'),method:'Transfer bank',note:''}],
  })));
  return addAttendanceDemoScenarios({
    students, tutors, employees:demoEmployees(), admins:demoAdmins(), sessions, attendance, invoices,
    applicants: [
      {id:'p1', name:'Nayla Andini', grade:'7 SMP', program:'Bahasa Inggris', school:'Sekolah Contoh 2', parent:'Febi Andini', contact:'08xx-xxxx-3101', date:'2026-11-26', status:'Menunggu', note:'Tertarik jadwal sore.'},
      {id:'p2', name:'Gilang Prasetyo', grade:'5 SD', program:'Matematika', school:'Sekolah Contoh 1', parent:'Rika Prasetyo', contact:'08xx-xxxx-3102', date:'2026-11-24', status:'Ditinjau', note:'Hubungi wali untuk konfirmasi.'},
    ],
    points: [
      {id:'pt1', student:'s1', amount:25, date:'2026-11-26', reason:'Latihan mingguan lengkap', admin:'Admin Himawari'},
      {id:'pt2', student:'s2', amount:15, date:'2026-11-27', reason:'Partisipasi aktif di kelas', admin:'Admin Himawari'},
      {id:'pt3', student:'s1', amount:10, date:'2026-11-28', reason:'Kuis Matematika', admin:'Admin Himawari'},
    ],
    changes: [{id:'ch1', session:'k4', date:'2026-11-26', before:'29 Nov 2026, 15:30–17:00', after:'30 Nov 2026, 15:30–17:00', reason:'Penyesuaian jadwal siswa', admin:'Admin Himawari'}],
    covers: [{id:'co1', session:'ks0', tutor:'t1', substitute:'t7', date:'2026-11-03', reason:'Tutor utama berhalangan', admin:'Admin Himawari'}],
    extras: [{id:'e1', session:'ks6', student:'s1', tutor:'t7', date:'2026-11-06', minutes:30, reason:'Pembahasan soal tambahan', approver:'Admin Himawari', bill:0}],
    rates:{day:70000, night:90000, seniorDay:85000, seniorNight:105000, extra:50000},
    payroll:{},
    notifications:[],
    activity:[
      {text:'Raka Pratama mencatat absensi QR', icon:'scan-line', date:DEMO_DAY},
      {text:'Pembayaran Alya Putri tercatat lunas', icon:'wallet', date:'2026-11-26'},
      {text:'Pendaftaran Nayla Andini diterima', icon:'user-round-plus', date:'2026-11-26'},
    ],
  });
}
