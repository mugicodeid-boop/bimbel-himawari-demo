const CLASS_PREVIEW_WEEKS = 8;
const classById = key => (db.classes ?? []).find(group => group.id === key);
const MAX_WEEKLY_MEETINGS = 6;
const classCapacity = level => level === 'UTBK' ? 6 : 12;
const schoolGrades = {SD:['1','2','3','4','5','6'],SMP:['7','8','9'],'SMA/SMK':['10','11','12'],UTBK:['12','Lulusan']};
const gradeOptions = (level,any) => [['',any ? 'Semua tingkatan kelas' : 'Pilih tingkatan kelas'],
  ...(schoolGrades[level] ?? []).map(grade => [grade,grade === 'Lulusan' ? grade : 'Kelas '+grade])];
const schoolFields = (level,grade,any = false) => selectField('level','Tingkatan sekolah',[['','Pilih tingkatan sekolah'],...sessionLevels],level)+
  selectField('schoolGrade',any ? 'Tingkatan kelas' : 'Tingkatan kelas di sekolah',gradeOptions(level,any),grade,any);
function bindGradeOptions(form,any = false) {
  const {level,schoolGrade} = form.elements;
  const change = () => { schoolGrade.innerHTML = optionList(gradeOptions(level.value,any),schoolGrade.value); };
  level.addEventListener('change',change);
  return change;
}
const activeClassMembers = group => group.students.filter(key => pick('students',key)?.status === 'Aktif');
const classSeatsAvailable = group => Math.max(0,group.capacity-activeClassMembers(group).length);
function studentFitsSubjectLevel(person,subject,level,schoolGrade) {
  const details = person?.subjectDetails?.[subject];
  const sameLevel = details ? details.level === level || level === 'UTBK' && details.level === 'SMA/SMK' : studentFitsLevel(person,level);
  const grade = details?.schoolGrade ?? person?.grade?.match(/^\s*(\d{1,2})\b/)?.[1];
  return sameLevel && (!schoolGrade || schoolGrade === grade);
}
const classMatches = (person,group) => person?.status === 'Aktif' && programsFor(person).includes(group.subject) &&
  studentFitsSubjectLevel(person,group.subject,group.level,group.schoolGrade);
const fitsClass = (person,group) => studentFitsSubjectLevel(person,group.subject,group.level,group.schoolGrade);
function enrollProgram(person,subject) {
  if (!person || programsFor(person).includes(subject)) return;
  person.programs = [...programsFor(person),subject];
  person.program = person.programs[0];
}
function rosterNotes(group,students = activeClassMembers(group)) {
  const outside = students.map(key => pick('students',key)).filter(person => person && !fitsClass(person,group));
  return (students.length > group.capacity ? ' Kelas melebihi kapasitas ('+students.length+'/'+group.capacity+').' : '')+
    (outside.length ? ' '+outside.length+' siswa di luar jenjang kelas: '+outside.slice(0,3).map(person => person.name+' ('+person.grade+')').join(', ')+(outside.length > 3 ? ', dan lainnya' : '')+'.' : '');
}
const classOptionLabel = (person,group) => group.name+' · '+(classSeatsAvailable(group) ? classSeatsAvailable(group)+' kursi kosong' : 'penuh')+(fitsClass(person,group) ? '' : ' · beda jenjang');
const classSessions = group => db.sessions.filter(session => session.classId === group.id).sort(bySchedule);
const isEditableClassSession = session => !sessionLocked(session) && roomNow(session) < (roomGate(session)?.opened ?? sessionTimes(session).start);
const classSlotDays = [[0,'Senin'],[1,'Selasa'],[2,'Rabu'],[3,'Kamis'],[4,'Jumat'],[5,'Sabtu'],[6,'Minggu']];

function upcomingClassSessions() {
  const upcoming = new Map();
  for (const session of db.sessions) {
    if (session.cancellation || !session.classId || sessionTimes(session).end <= Date.now()) continue;
    const current = upcoming.get(session.classId);
    if (!current || bySchedule(session,current) < 0) upcoming.set(session.classId,session);
  }
  return upcoming;
}
function needsClassSchedule(group,upcoming) {
  return Boolean(group.weekly?.issue || (group.students.length && !upcoming.has(group.id)));
}
const classTutorNames = group => [...new Set([group.tutor,...(group.pattern ?? []).map(slot => slot.tutor).filter(Boolean)])]
  .map(tutor => showName('tutors',tutor)).join(', ');
function classLanding() {
  const groups = db.classes ?? [];
  const upcoming = upcomingClassSessions();
  const matching = groups.filter(group => queryMatches(group.name,group.subject,group.level,classTutorNames(group)) &&
    (!state.filter || group.level === state.filter) &&
    (state.classScope !== 'needs-schedule' || needsClassSchedule(group,upcoming)));
  const setup = groups.length ? classSummaryCards(groups,upcoming) : '';
  return pageTitle(state.classScope ? 'Kelas perlu jadwal' : 'Daftar kelas','Atur kelompok belajar, kapasitas, dan pertemuan mingguan.',
    button('Buat kelas','plus','class-form','primary'))+setup+
    `<section class="panel animate" style="--order:1">
      ${state.classScope ? panelHead('Tindak lanjut jadwal','Kelas beranggota tanpa pertemuan mendatang atau dengan kendala pada pola berulang.',linkButton('Semua kelas','classes')) : ''}
      ${toolbar(searchBox('Cari kelas, program, atau pengajar…'),dropdown('filter','Jenjang kelas',[['','Semua jenjang'],...sessionLevels],state.filter))}
      ${groups.length ? dataRows(matching,['Kelas','Program dan jenjang','Anggota','Pengajar','Jadwal berikutnya','Aksi'],group => {
        const next = upcoming.get(group.id);
        return [`<strong>${clean(group.name)}</strong>`,clean(group.subject)+' · '+clean(group.level),
          chip(activeClassMembers(group).length+'/'+group.capacity+' siswa',classSeatsAvailable(group) ? 'blue' : 'amber'),
          clean(classTutorNames(group)),group.weekly?.issue ? chip('Pola perlu dicek','amber') :
            next ? clean(datedSession(next))+' WIB' : 'Belum dijadwalkan',
          openButton(needsClassSchedule(group,upcoming) ? 'Atur jadwal' : 'Kelola kelas',needsClassSchedule(group,upcoming) ? 'class-plan' : 'class-detail',group.id)];
      }) : `<div class="class-empty">${empty('Belum ada kelas','Buat kelas pertama untuk menyimpan peserta dan jadwal bersama.')}
        ${button('Buat kelas','plus','class-form','primary')}</div>`}
    </section>`;
}
function classSummaryCards(groups,upcoming) {
  const enrolled = new Set(groups.flatMap(group => group.students)).size;
  return `<div class="metrics class-metrics">
    ${metric('Kelas terdaftar',groups.length,'panels-top-left','',null,1)}
    ${metric('Siswa dalam kelas',enrolled,'users-round','t-violet',null,2)}
    ${metric('Kelas dengan jadwal',upcoming.size,'calendar-days','t-green',null,3)}
  </div>`;
}
function classForm() {
  formDialog('Buat Kelas','Simpan kelas sekali, lalu pilih peserta dan jadwalnya.','class-create',
    selectField('subject','Program',subjects)+
    schoolFields('','',true)+
    textField('name','Nama kelas (opsional)','',{optional:true,attrs:'maxlength="65" placeholder="Otomatis dari program dan jenjang"'})+
    groupField('Pengajar',`<select name="tutor" aria-label="Pengajar" required>${tutorChoices(subjects[0])}</select>`)+
    numberField('capacity','Kapasitas',12,1,40),{label:'Simpan dan pilih siswa',
    footer:'<p>Kelas reguler biasanya 10–12 siswa. UTBK biasanya 3–6 siswa.</p>'});
  const form = dialog.querySelector('form');
  const {subject,level,tutor,capacity} = form.elements;
  const updateGrades = bindGradeOptions(form,true);
  subject.addEventListener('change',() => {
    if (subject.value === 'Persiapan UTBK') {
      level.value = 'UTBK';
      updateGrades();
      capacity.value = classCapacity('UTBK');
    }
    tutor.innerHTML = tutorChoices(subject.value,tutor.value);
  });
  level.addEventListener('change',() => {capacity.value = classCapacity(level.value);});
}
function submitClass(data) {
  const capacity = Number(data.capacity);
  requireInput(subjects.includes(data.subject) && sessionLevels.includes(data.level),'Pilih program dan jenjang.');
  requireInput((data.subject === 'Persiapan UTBK') === (data.level === 'UTBK'),'Pilih Persiapan UTBK untuk kelas jenjang UTBK.');
  requireInput(Number.isInteger(capacity) && capacity >= 1 && capacity <= 40,'Kapasitas kelas harus 1–40 siswa.');
  requireInput(tutorOptions('',true).some(([key]) => key === data.tutor),'Pilih pengajar yang masih aktif.');
  requireInput(!data.schoolGrade || schoolGrades[data.level].includes(data.schoolGrade),'Pilih tingkatan kelas yang sesuai.');
  const group = {id:id(),schoolGrade:data.schoolGrade || '',name:data.name || data.subject+' '+data.level,subject:data.subject,level:data.level,tutor:data.tutor,capacity,students:[]};
  requireInput(!(db.classes ?? []).some(item => item.name.toLowerCase() === group.name.toLowerCase()),
    'Nama kelas sudah digunakan. Tambahkan nama kelompok, misalnya Matematika SMP B.');
  (db.classes ??= []).unshift(group);
  activity('Kelas dibuat · '+group.name,'calendar-days');
  save();
  render(false);
  classRosterForm(group.id);
}
function classDetail(key) {
  const group = classById(key);
  if (!group) return;
  showDialog(clean(group.name),clean(group.subject)+' · '+clean(group.level),
    definition([['Tingkatan sekolah',group.level],['Tingkatan kelas',group.schoolGrade ? 'Kelas '+group.schoolGrade : 'Semua kelas'],
      ['Pengajar',showName('tutors',group.tutor)],['Anggota aktif',activeClassMembers(group).length+' dari '+group.capacity+' siswa']])+
    actionList('Kelola kelas ini',[
      ['users-round','Kelola siswa','class-roster',key],
      ['calendar-days',group.pattern ? 'Ubah jadwal mingguan' : 'Atur jadwal mingguan','class-plan',key],
      ['layers','Ubah jenjang kelas','class-revise',key],
      ['settings-2','Nama, kapasitas & QR','class-settings',key],
    ])+`
    ${group.pattern ? `<h3 class="dialog-subheading">Pola mingguan</h3>
      ${table(['Hari','Jam','Shift','Ruang','Pengajar'],group.pattern.map(slot => [
        classSlotDays[slot.day][1],clean(slot.start+'–'+nominalEnd(slot.start,group.subject)+' WIB'),clean(slot.shift),clean(slot.room),clean(showName('tutors',slot.tutor || group.tutor))
      ]))}
      ${group.weekly?.tryoutDate ? `<p>Try out Himawari ${formatDate(group.weekly.tryoutDate)} · Pola baru berlaku ${formatDate(group.weekly.from)}.</p>` : ''}` : ''}
    ${group.weekly?.issue ? `<div class="inline-note error">${clean(group.weekly.issue)}</div>` : ''}
    ${dialogActions()}`);
}
function classReviseForm(key) {
  const group = classById(key);
  if (!group) return;
  formDialog('Ubah jenjang kelas',clean(group.name),'class-revise',schoolFields(group.level,group.schoolGrade,true),{key,label:'Simpan perubahan'});
  bindGradeOptions(dialog.querySelector('form'),true);
}
function submitClassRevision(data,key) {
  const group = classById(key);
  requireInput(group && sessionLevels.includes(data.level) && (!data.schoolGrade || schoolGrades[data.level].includes(data.schoolGrade)),
    'Periksa tingkatan sekolah dan tingkatan kelas.');
  requireInput((group.subject === 'Persiapan UTBK') === (data.level === 'UTBK'),'Pilih tingkatan sekolah yang sesuai program kelas.');
  const updated = {...group,level:data.level,schoolGrade:data.schoolGrade || ''};
  Object.assign(group,{level:updated.level,schoolGrade:updated.schoolGrade});
  for (const session of classSessions(group).filter(isEditableClassSession)) {
    Object.assign(session,{level:group.level,schoolGrade:group.schoolGrade});
  }
  auditAndRender('Tingkatan kelas diperbarui.'+rosterNotes(group),'calendar-days');
  classDetail(key);
}
function classSettings(key) {
  const group = classById(key);
  if (!group) return;
  const qr = group.qr ?? {before:10,after:20};
  formDialog('Nama, kapasitas & QR',clean(group.name),'class-settings',
    textField('name','Nama kelas',group.name,{attrs:'maxlength="65"'})+
    numberField('capacity','Kapasitas',group.capacity,1,40)+
    numberField('before','QR buka sebelum mulai (menit)',qr.before,0,180)+
    numberField('after','QR tutup setelah mulai (menit)',qr.after,1,180),
    {key,footer:'<p>Perubahan jam QR berlaku untuk sesi mendatang yang belum membuka absensi dan sesi baru.</p>'});
}
function submitClassSettings(data,key) {
  const group = classById(key);
  requireInput(group,'Kelas belum ditemukan.');
  requireInput(data.name && !db.classes.some(item => item.id !== key && item.name.toLowerCase() === data.name.toLowerCase()),
    'Isi nama kelas yang belum digunakan.');
  const capacity = Number(data.capacity);
  const qr = classQrSettings(data);
  const slots = classSessions(group).filter(isEditableClassSession);
  requireInput(Number.isInteger(capacity) && capacity >= 1 && capacity <= 40,'Isi kapasitas antara 1 dan 40 siswa.');
  Object.assign(group,{name:data.name,capacity,qr});
  for (const slot of slots) {
    slot.title = group.name;
    if (roomGate(slot)?.opened > Date.now() && !slot.attendancePlan?.previewStarted) slot.attendancePlan = newQrPlan(qr.before,qr.after);
  }
  auditAndRender('Pengaturan kelas diperbarui.'+rosterNotes(group),'calendar-days');
  classDetail(key);
}
function classRosterForm(key) {
  const group = classById(key);
  if (!group) return;
  const rank = student => group.students.includes(student.id) ? 0 : classMatches(student,group) ? 1 : 2;
  const eligible = db.students.filter(student => student.status === 'Aktif' || group.students.includes(student.id))
    .sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name,'id'));
  const choices = eligible.map(student => `<label class="roster-choice" data-roster-name="${clean((student.name+' '+student.grade).toLowerCase())}">
    <input type="checkbox" name="students" value="${clean(student.id)}" ${group.students.includes(student.id) ? 'checked' : ''}>
    <span>${clean(student.name)}</span><small>${clean(student.grade)}${student.status !== 'Aktif' ? ' · Nonaktif' : ''}${
      !programsFor(student).includes(group.subject) ? ' · belum ikut '+clean(group.subject) : fitsClass(student,group) ? '' : ' · beda jenjang'}</small></label>`).join('');
  formDialog('Kelola Siswa',clean(group.name),'class-roster','',{key,label:'Simpan siswa',
    before:`<label class="field">Cari siswa<input type="search" id="class-roster-search" placeholder="Nama atau kelas sekolah"></label>
      <div class="inline-note" id="class-roster-count" aria-live="polite">${activeClassMembers(group).length}/${group.capacity} siswa dipilih</div>
      <div class="roster-list" id="class-roster-options">${choices || '<p>Belum ada siswa aktif.</p>'}</div>
      <p>Siswa yang cocok dengan program dan jenjang kelas tampil lebih dulu. Siswa lain tetap bisa dipilih; programnya ditambahkan ke profil secara otomatis.</p>
      <p>Daftar baru berlaku untuk pertemuan mendatang yang QR-nya belum aktif dan belum punya reschedule siswa.</p>`});
  const form = dialog.querySelector('form');
  const search = byId('class-roster-search');
  search.addEventListener('input',() => {
    const query = search.value.toLowerCase().trim();
    form.querySelectorAll('[data-roster-name]').forEach(item => {item.hidden = !item.dataset.rosterName.includes(query);});
  });
  form.addEventListener('change',() => {
    const count = new FormData(form).getAll('students').length;
    byId('class-roster-count').textContent = count+'/'+group.capacity+' siswa dipilih'+(count > group.capacity ? ' · melebihi kapasitas, tetap bisa disimpan' : '');
  });
}
function validateClassRoster(group,students) {
  requireInput(students.every(key => db.students.some(item => item.id === key && (item.status === 'Aktif' || group.students.includes(key)))),
    'Ada siswa yang sudah nonaktif. Hapus centangnya, lalu simpan lagi.');
}
function applyClassRoster(group,students) {
  const slots = classSessions(group).filter(isEditableClassSession);
  const proposed = new Map(slots.map(session => [session.id,{...session,student:students[0] ?? '',students:[...students]}]));
  requireInput(students.length || !slots.length,'Sisakan minimal satu siswa untuk kelas dengan jadwal mendatang.');
  const pool = db.sessions.map(session => proposed.get(session.id) ?? session);
  for (const slot of proposed.values()) validateSession(slot,slot.id,pool);
  group.students = students;
  for (const session of slots) Object.assign(session,proposed.get(session.id));
}
function submitClassRoster(data,key) {
  const group = classById(key);
  requireInput(group,'Kelas belum ditemukan.');
  const students = [...new Set(data.students)];
  validateClassRoster(group,students);
  applyClassRoster(group,students);
  for (const key of students) enrollProgram(pick('students',key),group.subject);
  auditAndRender('Daftar siswa kelas diperbarui.'+rosterNotes(group,students),'calendar-days');
  if (classSessions(group).length) classDetail(key);
  else classPlanForm(key);
}
function classPlanForm(key, draft = {}) {
  const group = classById(key);
  if (!group) return;
  if (!group.students.length) return classRosterForm(key);
  const defaults = group.pattern ?? [];
  const start = addDays(weekStart(addDays(localToday(),7)),defaults[0]?.day ?? 0);
  const qr = group.qr ?? {before:10,after:20};
  const frequency = draft.frequency ?? (defaults.length || 2);
  const spareDays = [0,3,5,1,2,4];
  const slotFields = Array.from({length:MAX_WEEKLY_MEETINGS},(_,i) =>
    `<fieldset class="class-slot-field" data-slot="${i}"><legend>Pertemuan ${i+1}</legend><div class="form-grid">
    ${i ? selectField('day'+i,'Hari pertemuan '+(i+1),classSlotDays,draft['day'+i] ?? defaults[i]?.day ?? spareDays[i]) :
      dateField('date','Tanggal mulai berlaku',draft.date ?? start)+'<div class="inline-note" id="first-meeting-day" aria-live="polite"></div>'}
    ${timeField('start'+i,'Jam mulai',draft['start'+i] ?? defaults[i]?.start ?? defaults[0]?.start ?? '09:00')}
    ${selectField('shift'+i,'Shift',[['','Pilih shift'],...shifts],draft['shift'+i] ?? defaults[i]?.shift ?? defaults[0]?.shift)}
    ${textField('room'+i,'Ruang',draft['room'+i] ?? defaults[i]?.room ?? defaults[0]?.room ?? '',{attrs:'maxlength="35"'})}
    ${groupField('Pengajar pertemuan',`<select name="tutor${i}" aria-label="Pengajar pertemuan ${i+1}">${tutorChoices(group.subject,draft['tutor'+i] ?? defaults[i]?.tutor ?? '','Ikuti pengajar utama')}</select>`)}</div></fieldset>`).join('');
  formDialog(defaults.length ? 'Ubah jadwal mingguan' : 'Atur jadwal mingguan',clean(group.name),'class-plan',
    (defaults.length ? textField('tryout','Tanggal try out Himawari (opsional)',draft.tryout ?? '',{type:'date',optional:true}) : '')+
    selectField('frequency','Pertemuan per minggu',Array.from({length:MAX_WEEKLY_MEETINGS},(_,i) => [i+1,(i+1)+' pertemuan']),frequency)+
    groupField('Pengajar utama',`<select name="tutor" aria-label="Pengajar utama" required>${tutorChoices(group.subject,draft.tutor ?? group.tutor)}</select>`),
    {key,label:'Periksa jadwal',footer:slotFields+
      `<p>Durasi ${programMinutes(group.subject)} menit per pertemuan. Pilih Siang untuk jadwal pagi hingga sore atau Malam untuk jadwal malam. Fee mengikuti pilihan ini.</p>
      <p>${defaults.length ? 'Tanggal try out boleh dikosongkan jika belum ada info. Jika diisi, pola baru harus mulai setelah tanggal itu. Jadwal sebelum tanggal mulai dan pertemuan yang sudah terkait absensi atau perubahan siswa tetap tersimpan.' :
        'Pola ini berulang setiap minggu. Hari pertemuan 1 mengikuti tanggal mulai; hari pertemuan lainnya dipilih sendiri.'}</p>
      <details class="room-demo"><summary>Atur jam buka dan tutup QR</summary><div class="form-grid">
        ${numberField('before','Buka sebelum mulai (menit)',draft.before ?? qr.before,0,180)}
        ${numberField('after','Tutup setelah mulai (menit)',draft.after ?? qr.after,1,180)}
      </div><p>Satu aturan untuk QR siswa dan pengajar di setiap pertemuan.</p></details>`});
  const form = dialog.querySelector('form');
  const updateFrequency = () => {
    for (const slot of form.querySelectorAll('[data-slot]')) slot.hidden = slot.disabled = Number(slot.dataset.slot) >= Number(form.elements.frequency.value);
  };
  form.elements.frequency.addEventListener('change',updateFrequency);
  updateFrequency();
  const date = form.elements.date;
  const updateDay = () => {
    byId('first-meeting-day').textContent = validDate(date.value) ?
      'Hari pertemuan 1 · '+formatDate(date.value,{weekday:'long'}) : 'Pilih tanggal untuk menetapkan hari pertemuan 1.';
  };
  date.addEventListener('change',updateDay);
  updateDay();
}
function createClassSlots(group,monday,weeks,pattern) {
  return Array.from({length:weeks},(_,week) => pattern.map(({day,start,shift,room,tutor},weeklySlot) => ({
    classId:group.id,title:group.name,subject:group.subject,level:group.level,...(group.schoolGrade ? {schoolGrade:group.schoolGrade} : {}),tutor:tutor || group.tutor,student:group.students[0] ?? '',
    students:group.students.slice(),date:addDays(monday,week*7+day),start,end:nominalEnd(start,group.subject),shift,room,
    weeklySlot,weeklyWeek:addDays(monday,week*7),
  }))).flat().sort(bySchedule);
}
function classQrSettings(data) {
  const qr = {before:Number(data.before),after:Number(data.after)};
  requireInput(Number.isInteger(qr.before) && qr.before >= 0 && qr.before <= 180 &&
    Number.isInteger(qr.after) && qr.after >= 1 && qr.after <= 180,'Isi batas waktu QR dengan angka yang valid.');
  return qr;
}
function prepareClassPlan(data,key) {
  const group = classById(key);
  requireInput(group && group.students.length,'Masukkan siswa ke kelas terlebih dahulu.');
  requireInput(validDate(data.date) && data.date >= localToday() && data.date <= addDays(localToday(),364),
    'Tanggal mulai berlaku harus hari ini atau setelahnya, paling jauh satu tahun ke depan.');
  if (syncWeeklySchedules(data.date)) save();
  requireInput(!data.tryout || group.pattern && validDate(data.tryout) && data.date > data.tryout,
    'Pola baru mulai berlaku setelah tanggal try out Himawari. Kosongkan tanggal try out jika belum ditentukan.');
  validateClassRoster(group,activeClassMembers(group));
  const frequency = Number(data.frequency ?? 2);
  requireInput(Number.isInteger(frequency) && frequency >= 1 && frequency <= MAX_WEEKLY_MEETINGS,'Pilih 1 sampai '+MAX_WEEKLY_MEETINGS+' pertemuan per minggu.');
  const pattern = Array.from({length:frequency},(_,i) => ({day:i ? Number(data['day'+i]) : (dateAt(data.date).getUTCDay()+6)%7,start:data['start'+i],shift:data['shift'+i],room:data['room'+i],
    ...(data['tutor'+i] ? {tutor:data['tutor'+i]} : {})}));
  requireInput(pattern.every(slot => Number.isInteger(slot.day) && slot.day >= 0 && slot.day <= 6 &&
    validSessionTime(slot.start) && shifts.includes(slot.shift) && slot.room),
    'Isi hari, jam mulai, shift, dan ruang untuk setiap pertemuan.');
  requireInput(new Set(pattern.map(slot => slot.day)).size === pattern.length,'Setiap pertemuan harus di hari yang berbeda. Ada dua pertemuan di hari '+
    (classSlotDays.find(([day]) => pattern.filter(slot => slot.day === day).length > 1)?.[1] ?? 'yang sama')+'.');
  const qr = classQrSettings(data);
  const tutor = data.tutor || group.tutor;
  const eligible = new Set(tutorOptions('',true).map(([id]) => id));
  requireInput(eligible.has(tutor) && pattern.every(slot => !slot.tutor || eligible.has(slot.tutor)),
    'Pilih pengajar yang masih aktif.');
  const last = classSessions(group).at(-1)?.date ?? data.date;
  const target = weeklyHorizon(data.date);
  const horizon = last > target ? addDays(weekStart(last),6) : target;
  const retained = db.sessions.filter(session => session.classId !== group.id || session.date < data.date || !Number.isInteger(session.weeklySlot) ||
    !isEditableClassSession(session) || db.changes.some(item => item.session === session.id) || db.covers.some(item => item.session === session.id));
  const proposed = {...group,students:activeClassMembers(group),tutor,pattern,qr};
  const slots = draftRecurringSessions(proposed,data.date,horizon,retained)
    .filter(session => sessionTimes(session).start - qr.before*60_000 > Date.now());
  const published = validateRecurringSessions(slots,retained,qr);
  requireInput(published.length,'Tanggal ini tidak menghasilkan pertemuan baru. Pilih tanggal mulai yang lebih jauh, misalnya minggu depan.');
  return {group,tutor,pattern,qr,horizon,retained,published,
    preserved:retained.filter(item => item.classId === key && item.date >= data.date).length};
}
function submitClassPlan(data,key) {
  const plan = prepareClassPlan(data,key);
  const hiddenFields = Object.entries(data).map(([name,value]) => `<input type="hidden" name="${clean(name)}" value="${clean(value)}">`).join('');
  formDialog('Pratinjau jadwal',clean(plan.group.name),'class-plan-publish','',{key,label:'Terbitkan jadwal',before:
    hiddenFields+`<input type="hidden" name="reviewed" value="${clean(planSignature(plan))}">`+
    definition([['Mulai berlaku',formatDate(data.date)],['Sesi terdampak yang dipertahankan',plan.preserved],['Siswa di kelas',plan.group.students.length]])+
    table(['Tanggal','Waktu','Ruang','Pengajar'],plan.published.slice(0,Math.max(4,plan.pattern.length*2)).map(item => [
      formatDate(item.date),clean(displayTime(item)+' WIB · '+sessionShift(item)),clean(item.room),clean(showName('tutors',item.tutor))
    ]))+`<div class="actions start">${button('Kembali dan ubah','arrow-left','class-plan-edit','soft')}</div>`});
}
function planSignature(plan) {
  return JSON.stringify([plan.group.students,plan.qr,plan.preserved,
    plan.published.map(item => [item.date,item.start,item.end,item.room,item.tutor,item.shift])]);
}
function publishClassPlan(data,key) {
  const {group,tutor,pattern,qr,horizon,retained,published,preserved} = prepareClassPlan(data,key);
  requireInput(data.reviewed === planSignature({group,qr,published,preserved}),'Ada perubahan data sejak pratinjau dibuat. Klik Kembali dan ubah, lalu Periksa jadwal lagi.');
  db.sessions = [...retained,...published];
  Object.assign(group,{tutor,pattern,qr,weekly:{from:data.date,through:horizon,...(data.tryout ? {tryoutDate:data.tryout} : {})}});
  const message = (data.tryout ? 'Pola pasca-try out' : 'Pola mingguan')+' · '+group.name+' · berlaku '+formatDate(data.date);
  notify(published[0],message);
  for (const teacher of new Set(published.map(item => item.tutor))) {
    if (teacher !== published[0].tutor) notify({tutor:teacher,students:[]},message);
  }
  auditAndRender('Pola mingguan diterbitkan · '+group.name,'calendar-days');
  classDetail(key);
}
const weeklyHorizon = date => addDays(weekStart(date),(CLASS_PREVIEW_WEEKS-1)*7+6);
function draftRecurringSessions(group,from,through,pool) {
  const monday = weekStart(from);
  const weeks = Math.round((dateAt(weekStart(through)) - dateAt(monday))/604800000)+1;
  const occupied = new Set(pool.filter(item => item.classId === group.id && item.weeklyWeek && Number.isInteger(item.weeklySlot))
    .map(item => item.weeklyWeek+'|'+item.weeklySlot));
  const weeklyCount = new Map();
  for (const item of pool) {
    if (item.classId !== group.id || !Number.isInteger(item.weeklySlot) || item.date < monday || item.date > through) continue;
    const week = weekStart(item.date);
    weeklyCount.set(week,(weeklyCount.get(week) ?? 0)+1);
  }
  return createClassSlots(group,monday,weeks,group.pattern).filter(item => {
    if (item.date < from || item.date > through || occupied.has(item.weeklyWeek+'|'+item.weeklySlot)) return false;
    const current = weeklyCount.get(item.weeklyWeek) ?? 0;
    if (current >= group.pattern.length) return false;
    weeklyCount.set(item.weeklyWeek,current+1);
    return true;
  });
}
function validateRecurringSessions(slots,existing,qr) {
  const pool = existing.slice();
  const pending = slots.map(session => {
    const item = {...session,id:id(),attendancePlan:newQrPlan(qr.before,qr.after)};
    try {
      validateSession(item,'',pool);
    } catch (error) {
      throw new Error(fullDay(item.date)+' · '+item.start+' WIB · '+error.message);
    }
    pool.push(item);
    return item;
  });
  return pending;
}
function syncWeeklySchedules(anchor = localToday()) {
  const today = localToday();
  const target = weeklyHorizon(anchor > today && anchor <= addDays(today,364) ? anchor : today);
  let changed = false;
  for (const group of db.classes ?? []) {
    if (!group.pattern?.length || !group.students.length) continue;
    if (!group.weekly) {
      const last = classSessions(group).at(-1)?.date ?? addDays(today,-1);
      const from = last >= today ? addDays(weekStart(last),7) : today;
      group.weekly = {from,through:addDays(from,-1)};
      changed = true;
    }
    const weekly = group.weekly;
    if (weekly.through >= target || weekly.from > target) continue;
    const from = addDays(weekly.through,1);
    try {
      const slots = draftRecurringSessions(group,from,target,db.sessions);
      const upcoming = validateRecurringSessions(slots,db.sessions,group.qr ?? {before:10,after:20});
      db.sessions.push(...upcoming);
      weekly.through = target;
      delete weekly.issue;
      changed = true;
    } catch (error) {
      if (weekly.issue !== error.message) {
        weekly.issue = error.message;
        changed = true;
      }
    }
  }
  return changed;
}
function validClasses(data) {
  return data.classes === undefined || Array.isArray(data.classes) && data.classes.every(group =>
    matchesShape(group,{id:'s',name:'s',subject:'s',level:'s',tutor:'s',capacity:'n',students:'a'}) &&
    subjects.includes(group.subject) && sessionLevels.includes(group.level) && group.capacity >= 1 && group.capacity <= 40 &&
    new Set(group.students).size === group.students.length &&
    group.students.every(key => data.students.some(person => person.id === key)) &&
    (group.schoolGrade === undefined || group.schoolGrade === '' || schoolGrades[group.level].includes(group.schoolGrade)) && data.tutors.some(tutor => tutor.id === group.tutor) &&
    (group.qr === undefined || matchesShape(group.qr,{before:'n',after:'n'}) && group.qr.before >= 0 && group.qr.before <= 180 &&
      group.qr.after >= 1 && group.qr.after <= 180) &&
    (group.weekly === undefined || matchesShape(group.weekly,{from:'d',through:'d'}) &&
      group.weekly.through >= addDays(group.weekly.from,-1) &&
      (group.weekly.tryoutDate === undefined || validDate(group.weekly.tryoutDate) && group.weekly.tryoutDate < group.weekly.from) &&
      (group.weekly.issue === undefined || typeof group.weekly.issue === 'string')) &&
    (!group.pattern || Array.isArray(group.pattern) && group.pattern.length >= 1 && group.pattern.length <= MAX_WEEKLY_MEETINGS && group.pattern.every(slot =>
      matchesShape(slot,{day:'n',start:'s',shift:'s',room:'s'}) && slot.day >= 0 && slot.day <= 6 && shifts.includes(slot.shift) && validSessionTime(slot.start) &&
      (slot.tutor === undefined || data.tutors.some(tutor => tutor.id === slot.tutor)))));
}

function addWeeklyDemoClasses(data) {
  if (data.weeklyDemoAdded || data.classes?.length) return false;
  const samples = [
    ['Matematika SMP A','Matematika','SMP','t1',['s1','s4','s16','s24','s31'],0,3,'09:00','Siang','Ruang A'],
    ['Matematika SD A','Matematika','SD','t1',['s9','s22','s28'],0,3,'12:00','Siang','Ruang A'],
    ['Matematika SMP B','Matematika','SMP','t7',['s14','s29'],1,4,'19:00','Malam','Ruang A'],
    ['Bahasa Inggris SMP','Bahasa Inggris','SMP','t2',['s5','s26'],1,4,'14:00','Siang','Ruang B'],
    ['Bahasa Inggris SMA/SMK','Bahasa Inggris','SMA/SMK','t2',['s2','s17','s30'],1,4,'16:00','Siang','Ruang B'],
    ['Persiapan UTBK','Persiapan UTBK','UTBK','t5',['s6','s13','s20','s27'],2,5,'19:00','Malam','Ruang C'],
  ];
  const from = addDays(localToday(),1);
  data.classes = samples.flatMap(([name,subject,level,tutor,ids,first,second,start,shift,room]) => {
    const students = ids.filter(key => classMatches(data.students.find(item => item.id === key),{subject,level}));
    if (!students.length || !data.tutors.some(item => item.id === tutor && item.status === 'Aktif' && subjectsForTutor(item).includes(subject))) return [];
    return [{id:id(),name,subject,level,tutor,students,capacity:classCapacity(level),
      pattern:[first,second].map(day => ({day,start,shift,room})),qr:{before:10,after:20},
      weekly:{from,through:addDays(from,-1)}}];
  });
  data.weeklyDemoAdded = true;
  return true;
}
