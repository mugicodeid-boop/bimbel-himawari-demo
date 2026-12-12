const tutorOptions = (subject = '', active = false) => db.tutors.filter(item => (!active || item.status === 'Aktif') && (!subject || subjectsForTutor(item).includes(subject))).map(tutor => [tutor.id,tutor.name]);
function tutorChoices(program, chosen = '', blank = 'Pilih pengajar') {
  const active = db.tutors.filter(item => item.status === 'Aktif' || item.id === chosen).sort((a,b) => a.name.localeCompare(b.name,'id'));
  const teaches = active.filter(item => subjectsForTutor(item).includes(program));
  const others = active.filter(item => !teaches.includes(item));
  const group = (label,list) => list.length ? `<optgroup label="${clean(label)}">${optionList(list.map(item => [item.id,item.name]),chosen)}</optgroup>` : '';
  return optionList([['',blank]],chosen)+group('Mengajar '+program,teaches)+group('Pengajar lain',others);
}
const studentOptions = (active = false) => db.students.filter(item => !active || item.status === 'Aktif').map(student => [student.id,student.name]);
const sessionOptions = items => items.slice().sort(bySchedule).map(item => [item.id,formatDate(item.date,{weekday:'short',day:'numeric',month:'short'})+' · '+item.start+' · '+item.title]);
const nearSessions = (items,back = 0) => items.filter(item => item.date >= addDays(localToday(),-back) && item.date <= addDays(localToday(),7));
const groupField = (label, input, wide) => `<label class="field ${wide ? 'wide' : ''}"><span>${clean(label)}</span>${input}</label>`;
const textField = (name,label,value='',options={}) => groupField(label,`<input name="${name}" type="${options.type || 'text'}" value="${clean(value)}" ${options.attrs || ''} ${options.optional ? '' : 'required'}>`,options.wide);
const notesField = (name,label,value='',optional=false) => groupField(label,`<textarea name="${name}" maxlength="300" ${optional ? '' : 'required'}>${clean(value)}</textarea>`,true);
const selectField = (name,label,options,chosen='',optional=false) => groupField(label,`<select name="${name}" aria-label="${clean(label)}" ${optional ? '' : 'required'}>${optionList(options,chosen)}</select>`);
const numberField = (name,label,value,min,max=100000000) => textField(name,label,value,{type:'number',attrs:`min="${min}" max="${max}" step="1"`});
const timeField = (name,label,value) => textField(name,label,value,{type:'time'});
const dateField = (name,label,value=DEMO_DAY) => textField(name,label,value,{type:'date'});
const closeButton = () => button('Tutup','','dismiss');
const dialogActions = (content = '') => `<div class="dialog-actions">${closeButton()}${content}</div>`;
function formDialog(title, caption, action, fields, {key='',label='Simpan',footer='',before='',submitDisabled=false} = {}) {
  showDialog(title,caption,`<form data-form="${action}" data-key="${clean(key)}" class="stack">${before}${fields ? `<div class="form-grid">${fields}</div>` : ''}${footer}<div class="inline-note error" data-form-error hidden role="alert"></div><div class="dialog-actions">${button('Batal','','dismiss')}<button class="button primary" type="submit"${submitDisabled ? ' disabled' : ''}>${icon('check')} ${label}</button></div></form>`);
}
const sessionDateFields = session => dateField('date','Tanggal',session.date)+selectField('shift','Shift',[['','Pilih shift'],...shifts],session.id ? sessionShift(session) : session.shift)+
  timeField('start','Jam mulai',session.start)+textField('end','Jam selesai',session.end,{type:'time',attrs:'readonly'})+
  textField('room','Ruang',session.room,{attrs:'maxlength="35"'});
function studentProgramsField(item,teaching = false) {
  const selected = teaching ? subjectsForTutor(item) : programsFor(item);
  return `<fieldset class="field wide program-options"><legend>${teaching ? 'Program yang diajar' : 'Program belajar'}</legend><div>${subjects.map(program =>
    `<label><input type="checkbox" name="${teaching ? 'subjects' : 'programs'}" value="${clean(program)}" ${selected.includes(program) ? 'checked' : ''}>${clean(program)}</label>`).join('')}</div></fieldset>`;
}
function assignMeetingForm() {
  const classes = (db.classes ?? []).filter(group => group.students.length)
    .sort((a,b) => a.name.localeCompare(b.name,'id',{numeric:true}));
  const programs = subjects.filter(program => classes.some(group => group.subject === program));
  formDialog('Atur jadwal mingguan','Saring per program dan jenjang, lalu pilih kelasnya. Pengajar bisa diganti di langkah berikutnya.','choose-class-plan',
    selectField('program','Program',programs,programs[0],true)+
    selectField('level','Jenjang',[['','Semua jenjang'],...sessionLevels],'',true)+
    groupField('Kelas','<select name="classId" aria-label="Kelas" required></select>',true),
    {label:'Lanjut atur jadwal',submitDisabled:!classes.length});
  const {program,level,classId} = dialog.querySelector('form').elements;
  const update = () => {
    const matches = classes.filter(group => group.subject === program.value && (!level.value || group.level === level.value));
    classId.innerHTML = optionList([['',matches.length ? 'Pilih kelas ('+matches.length+')' : 'Tidak ada kelas untuk pilihan ini'],
      ...matches.map(group => [group.id,group.name+' · '+showName('tutors',group.tutor)+' · '+group.students.length+' siswa'])],'');
  };
  program.addEventListener('change',update);
  level.addEventListener('change',update);
  update();
}

function attachSessionFields(existing) {
  const form = dialog.querySelector('form');
  const {subject,tutor,student,start,end,level,date,classId} = form.elements;
  const extraRoster = form.querySelector('#new-session-roster');
  const search = form.querySelector('#session-student-search');
  const selected = new Set();
  let choiceKey = '';
  function updateRoster(group) {
    if (!extraRoster) return;
    const query = search.value.toLowerCase().trim();
    const dateAllowed = validDate(date.value) && date.value <= addDays(localToday(),364);
    if (dateAllowed && syncWeeklySchedules(date.value)) save();
    const validWeek = dateAllowed ? weekSessions(date.value) : [];
    const used = new Map();
    for (const item of validWeek) {
      for (const participant of activeRoster(item)) used.set(participant,(used.get(participant) ?? 0)+1);
    }
    const matching = item => programsFor(item).includes(subject.value) && studentFitsSubjectLevel(item,subject.value,level.value);
    const people = group ? group.students.map(key => pick('students',key)).filter(Boolean) :
      query ? activeStudents() : activeStudents().filter(item => matching(item) || selected.has(item.id));
    if (!group && choiceKey !== subject.value+'|'+level.value) selected.clear();
    choiceKey = subject.value+'|'+level.value;
    const visible = people.filter(item => group || selected.has(item.id) || (item.name+' '+item.grade).toLowerCase().includes(query));
    extraRoster.innerHTML = visible.length ? visible.map(item => `<label class="roster-choice">
        ${group ? '' : `<input type="checkbox" name="students" value="${clean(item.id)}" ${selected.has(item.id) ? 'checked' : ''}>`}
        <span>${clean(item.name)}</span><small>${clean(item.grade)} · ${used.get(item.id) ?? 0} terjadwal minggu ini${group || matching(item) ? '' : ' · di luar program/jenjang'}</small></label>`).join('') : '<p>Tidak ada siswa yang cocok. Ketik nama di pencarian untuk memilih siswa dari program atau jenjang lain.</p>';
    byId('session-roster-count').textContent = group ? group.students.length+' anggota kelas' : selected.size+' siswa dipilih';
  }
  function update() {
    const group = classById(classId?.value);
    if (classId) {
      subject.disabled = level.disabled = form.elements.title.disabled = group !== undefined;
      if (group) {
        subject.value = group.subject;
        level.value = group.level;
      }
      search.disabled = Boolean(group);
    }
    const program = subject.value;
    tutor.innerHTML = tutorChoices(program,tutor.value);
    if (student) {
      const eligible = activeStudents().filter(item => programsFor(item).includes(program) && studentFitsSubjectLevel(item,program,level.value) ||
        existing?.subject === program && sessionLevel(existing) === level.value && sessionRoster(existing).includes(item.id));
      student.innerHTML = optionList([['','Pilih siswa'],...eligible.map(item => [item.id,item.name])],student.value);
    }
    end.value = nominalEnd(start.value,program);
    updateRoster(group);
  }
  for (const field of [subject,level,date]) field?.addEventListener('change',update);
  classId?.addEventListener('change',update);
  start.addEventListener('input',() => {end.value = nominalEnd(start.value,subject.value);});
  search?.addEventListener('input',() => updateRoster(classById(classId.value)));
  extraRoster?.addEventListener('change',event => {
    const input = event.target;
    if (!input.matches('input[name="students"]')) return;
    if (input.checked) selected.add(input.value);
    else selected.delete(input.value);
    byId('session-roster-count').textContent = selected.size+' siswa dipilih';
  });
  update();
}
function formPrograms(data) {
  const programs = Array.from(new Set(data.programs ?? [data.program])).filter(program => subjects.includes(program));
  requireInput(programs.length,'Pilih minimal satu program belajar.');
  return {program:programs[0],programs};
}
const personFields = item => textField('name','Nama siswa',item.name,{attrs:'maxlength="65"'}) + textField('grade','Jenjang / kelas',item.grade,{attrs:'maxlength="24"'}) +
  textField('school','Sekolah',item.school,{attrs:'maxlength="65"'}) + studentProgramsField(item) +
  textField('parent','Nama orang tua / wali',item.parent,{attrs:'maxlength="65"'}) + textField('contact','Kontak wali',item.contact,{type:'tel',attrs:'maxlength="32"'});
function studentForm(item) {
  const details = item || {};
  formDialog(item ? 'Edit Siswa' : 'Tambah Siswa','Lengkapi profil siswa dan kontak wali.','student',personFields(details)+
    dateField('joined','Tanggal bergabung',details.joined)+selectField('status','Status',['Aktif','Nonaktif'],details.status),{key:item?.id});
}
function studentDetail(item) {
  if (!item) return;
  const groups = (db.classes ?? []).filter(group => group.students.includes(item.id));
  const pending = pendingProgramsByStudent().get(item.id) ?? [];
  showDialog(clean(item.name),clean(programsLabel(item))+' · '+clean(item.grade),
    definition([['Sekolah',item.school],['Orang tua / wali',item.parent],['Kontak wali',item.contact],['Bergabung',formatDate(item.joined)],['Status',item.status],['Saldo poin',pointsBalance(item.id)]])+
    '<h3 class="dialog-subheading">Kelas yang Diikuti</h3>'+
    (groups.length ? table(['Kelas','Jadwal berikutnya','Aksi'],groups.map(group => {
      const next = classSessions(group).find(session => activeRoster(session).includes(item.id) && sessionTimes(session).end > Date.now());
      return [clean(group.name),next ? clean(datedSession(next))+' WIB' : 'Belum ada jadwal',openButton('Buka kelas','class-detail',group.id)];
    })) : '<p>Belum terdaftar di kelas tetap.</p>')+
    (item.status === 'Aktif' ? '<h3 class="dialog-subheading">Mata pelajaran</h3>'+
      table(['Mata pelajaran','Tingkatan sekolah','Tingkatan kelas'],programsFor(item).map(subject => {
        const details = item.subjectDetails?.[subject];
        return [clean(subject),clean(details?.level ?? gradeLevel(item.grade) ?? '—'),clean(details?.schoolGrade ?? item.grade)];
      })) : '')+
    dialogActions(openButton('Edit profil','student-form',item.id)+(item.status === 'Aktif' ? openButton('Mata Pelajaran','student-subject',item.id) : '')+
      (pending.length ? button('Tempatkan ke kelas','users-round','place-student','primary',`data-key="${clean(item.id)}"`) : '')));
}
function studentSubjectForm(key) {
  const person = pick('students',key);
  if (person?.status !== 'Aktif') return;
  const subject = programsFor(person).find(item => !person.subjectDetails?.[item]) ?? subjects[0];
  formDialog('Mata Pelajaran',clean(person.name),'student-subject',
    selectField('subject','Mata Pelajaran',subjects,subject)+schoolFields(gradeLevel(person.grade),person.grade.match(/^\d+/)?.[0]),
    {key,label:'Simpan mata pelajaran'});
  const form = dialog.querySelector('form');
  const updateGrades = bindGradeOptions(form);
  form.elements.subject.addEventListener('change',() => {
    const current = person.subjectDetails?.[form.elements.subject.value];
    form.elements.level.value = current?.level ?? (form.elements.subject.value === 'Persiapan UTBK' ? 'UTBK' : gradeLevel(person.grade));
    updateGrades();
    form.elements.schoolGrade.value = current?.schoolGrade ?? person.grade.match(/^\d+/)?.[0] ?? '';
  });
  form.elements.subject.dispatchEvent(new Event('change'));
}
function submitStudentSubject(data,key) {
  const person = pick('students',key);
  const {subject,level,schoolGrade} = data;
  requireInput(person?.status === 'Aktif' && subjects.includes(subject) && schoolGrades[level]?.includes(schoolGrade),
    'Pilih mata pelajaran, tingkatan sekolah, dan tingkatan kelas.');
  requireInput((subject === 'Persiapan UTBK') === (level === 'UTBK'),'Pilih tingkatan sekolah yang sesuai mata pelajaran.');
  const programs = [...new Set([...programsFor(person),subject])];
  const subjectDetails = {...person.subjectDetails,[subject]:{level,schoolGrade}};
  const updated = {...person,program:programs[0],programs,subjectDetails};
  Object.assign(person,{program:programs[0],programs,subjectDetails});
  auditAndRender(subject+' disimpan untuk '+person.name+'.','user-round');
  if (eligiblePlacementClasses(person).some(group => group.subject === subject)) placeStudentForm(key,subject);
  else studentDetail(person);
}
function eligiblePlacementClasses(person) {
  const pending = pendingProgramsByStudent().get(person.id);
  const rank = group => Number(!fitsClass(person,group))*2+Number(!classSeatsAvailable(group));
  return (db.classes ?? []).filter(group => pending?.includes(group.subject) && !group.students.includes(person.id)).sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name,'id',{numeric:true}));
}
function placeStudentForm(key,subject = '') {
  const person = pick('students',key);
  if (person?.status !== 'Aktif') return;
  const options = eligiblePlacementClasses(person).filter(group => !subject || group.subject === subject);
  formDialog('Tempatkan siswa',clean(person.name),'place-student',
    selectField('group','Kelas tujuan',[['','Pilih kelas'],...options.map(group => [group.id,classOptionLabel(person,group)])]),
    {key,label:'Masukkan ke kelas',submitDisabled:!options.length,before:options.length ? '<p>Kelas yang jenjangnya cocok dan masih ada kursi tampil paling atas. Kelas lain tetap bisa dipilih.</p>' : '<div class="inline-note">Belum ada kelas untuk program siswa ini. Buat kelasnya dulu dari menu Kelas.</div>'});
}
function submitPlaceStudent(data,key) {
  const person = pick('students',key);
  const group = classById(data.group);
  requireInput(person?.status === 'Aktif' && group && !group.students.includes(person.id),'Pilih kelas tujuan yang belum diikuti siswa ini.');
  applyClassRoster(group,[...activeClassMembers(group),person.id]);
  enrollProgram(person,group.subject);
  auditAndRender(person.name+' masuk '+group.name+'.'+rosterNotes(group),'user-round-plus');
}
function applicantForm() {
  formDialog('Pendaftaran Baru','Masukkan data calon siswa dan orang tua atau wali.','applicant',personFields({})+dateField('date','Tanggal pendaftaran')+notesField('note','Catatan tindak lanjut','',true));
}
function applicantDetail(item) {
  if (!item) return;
  const responsible = pick('admins',item.assignedAdmin);
  const review = item.status === 'Disetujui' && item.studentId ? openButton('Buka profil siswa','student-detail',item.studentId) :
    ['Disetujui','Ditolak'].includes(item.status) ? '' : (isOwner() ? openButton('Tugaskan ke Admin','assign-applicant',item.id) : '')+openButton('Perbarui status','applicant-review',item.id)+
    button('Aktifkan siswa','user-round-check','activate-form','primary',`data-key="${clean(item.id)}"`);
  showDialog(clean(item.name),clean(programsLabel(item))+' · '+clean(item.grade),
    definition([['Sekolah',item.school],['Wali',item.parent],['Kontak',item.contact],['Tanggal daftar',formatDate(item.date)],['Sumber',item.source === 'online' ? 'Formulir publik' : 'Input internal'],['Status',item.status],['Penanggung jawab',responsible?.name ?? 'Belum ditugaskan'],['Catatan',item.note || '—']])+dialogActions(review));
}
function assignApplicantForm(key) {
  const item = pick('applicants',key);
  if (!item || !isOpenApplicant(item)) return;
  formDialog('Tugaskan pendaftaran',clean(item.name),'assign-applicant',
    selectField('assignee','Admin penanggung jawab',[['','Belum ditugaskan'],...db.admins.filter(account => account.status === 'Aktif')
      .map(account => [account.id,account.name])],item.assignedAdmin ?? '',true),{key,label:'Simpan penugasan'});
}
function submitAssignApplicant(data,key) {
  const item = pick('applicants',key);
  const responsible = pick('admins',data.assignee);
  requireInput(item && isOpenApplicant(item),'Pendaftaran ini sudah selesai.');
  requireInput(!data.assignee || responsible?.status === 'Aktif','Pilih akun Admin aktif.');
  item.assignedAdmin = responsible?.id ?? '';
  auditAndRender(responsible ? 'Pendaftaran '+item.name+' ditugaskan ke '+responsible.name+'.' :
    'Pendaftaran '+item.name+' dikembalikan ke antrean bersama.','user-round-plus');
}
function activateForm(item) {
  if (!item || ['Disetujui','Ditolak'].includes(item.status)) return;
  const rank = group => Number(!fitsClass(item,group))*2+Number(!classSeatsAvailable(group));
  const groups = (db.classes ?? []).filter(group => programsFor(item).includes(group.subject)).sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name,'id',{numeric:true}));
  if (groups.length) {
    formDialog('Tempatkan siswa',clean(item.name)+' · '+clean(programsLabel(item)),'class-admit',
      selectField('group','Kelas',[['','Pilih kelas'],...groups.map(group => [group.id,classOptionLabel(item,group)])]),
      {key:item.id,label:'Aktifkan dan masukkan ke kelas',footer:'<div id="admit-preview" class="inline-note">Pilih kelas untuk melihat jadwal mingguan.</div>'});
    dialog.querySelector('[name="group"]').addEventListener('change',event => {
      const group = classById(event.target.value);
      byId('admit-preview').textContent = group?.pattern?.length ?
        group.pattern.map(slot => classSlotDays[slot.day][1]+' '+slot.start+'–'+nominalEnd(slot.start,group.subject)+' WIB, '+slot.room).join(' · ') :
        'Jadwal mingguan belum diterbitkan.';
    });
    return;
  }
  showDialog('Menunggu penempatan kelas',clean(item.name),
    '<p>Belum ada kelas untuk program yang dipilih. Buat kelasnya dulu, lalu aktifkan siswa dari sini. Pendaftaran tetap tersimpan dalam antrean.</p>'+
    dialogActions(workspaceLink('Buka daftar kelas','classes','calendar-days')));
}
function submitClassAdmission(data,key) {
  const item = db.applicants.find(applicant => applicant.id === key);
  requireInput(item && !['Disetujui','Ditolak'].includes(item.status),'Pendaftaran sudah diproses.');
  const {name,school,grade,parent,contact} = item;
  const student = {id:id(),name,school,grade,parent,contact,program:item.program,programs:programsFor(item),joined:localToday(),status:'Aktif'};
  const group = classById(data.group);
  requireInput(group,'Pilih kelas untuk siswa ini.');
  db.students.unshift(student);
  try {
    applyClassRoster(group,[...activeClassMembers(group),student.id]);
  } catch (error) {
    db.students.shift();
    throw error;
  }
  enrollProgram(student,group.subject);
  item.status = 'Disetujui';
  item.studentId = student.id;
  auditAndRender(student.name+' diaktifkan dan masuk '+group.name+'.'+rosterNotes(group),'user-round-plus');
}
function tutorForm(item) {
  const tutor = item || {};
  formDialog(item ? 'Edit tutor' : 'Tambah tutor','Isi profil tutor dan ketersediaan kelas.','tutor',
    textField('name','Nama tutor',tutor.name,{attrs:'maxlength="65"'})+studentProgramsField(tutor,true)+
    textField('position','Posisi',tutor.position || 'Tutor',{attrs:'maxlength="40"'})+textField('contact','Kontak tutor',tutor.contact,{attrs:'maxlength="36"',type:'tel'})+
    dateField('started','Tanggal mulai bekerja',tutor.started)+selectField('status','Status',['Aktif','Nonaktif'],tutor.status)+textField('availability','Ketersediaan jadwal',tutor.availability,{wide:true,attrs:'maxlength="90" placeholder="Contoh: Senin–Sabtu, 13.00–18.00"'}),{key:item?.id});
}
function tutorDetail(item) {
  if (!item) return;
  showDialog(clean(item.name),clean(subjectsForTutor(item).join(' · ')),definition([['Posisi',item.position],['Kontak',item.contact],
    ['Mulai bekerja',formatDate(item.started)],['Ketersediaan',item.availability],['Status',item.status]])+dialogActions(openButton('Edit tutor','tutor-form',item.id)));
}
function employeeForm(item) {
  const employee = item || {};
  formDialog(item ? 'Edit Karyawan' : 'Tambah Karyawan','Isi profil staf administrasi atau operasional.','employee',
    textField('name','Nama karyawan',employee.name,{attrs:'maxlength="65"'}) +
    textField('position','Posisi',employee.position,{attrs:'maxlength="40"'}) +
    textField('contact','Kontak karyawan',employee.contact,{attrs:'maxlength="36"',type:'tel'}) +
    dateField('started','Tanggal mulai bekerja',employee.started) +
    selectField('status','Status',['Aktif','Nonaktif'],employee.status),{key:item?.id});
}
function employeeDetail(item) {
  if (!item) return;
  showDialog(clean(item.name),clean(item.position),definition([['Kontak',item.contact],
    ['Mulai bekerja',formatDate(item.started)],['Status',item.status]])+dialogActions(openButton('Edit karyawan','employee-form',item.id)));
}
function sessionForm(item, moving = false) {
  if (moving && !item) return;
  if (moving && sessionLocked(item)) return toast('Jadwal ini terkunci karena absensi atau pergantian siswa sudah tercatat.',true);
  const date = state.date >= localToday() ? state.date : localToday();
  const session = item || {date,start:'15:00',end:'16:30',room:''};
  const group = classById(session.classId);
  const options = (db.classes ?? []).filter(group => group.students.length)
    .sort((a,b) => a.name.localeCompare(b.name,'id'));
  formDialog(moving ? 'Ubah pertemuan' : 'Tambah pertemuan',
    moving ? 'Jadwal awal '+datedSession(item) : 'Buat satu pertemuan pada tanggal tertentu. Pilih kelas atau tentukan peserta sendiri.','session',
    (!item ? selectField('classId','Peserta pertemuan',[['','Pilih siswa sendiri'],...options.map(group => [group.id,group.name])],'',true) : '')+
    selectField('subject','Program',subjects,session.subject)+
    selectField('level','Jenjang',[['','Pilih jenjang'],...sessionLevels],item ? sessionLevel(item) : '')+
    textField('title','Nama pertemuan (opsional)',session.title,{optional:true,attrs:'maxlength="65" placeholder="Otomatis dari program dan jenjang"'})+
    groupField('Pengajar',`<select name="tutor" aria-label="Pengajar" required>${tutorChoices(session.subject || subjects[0],session.tutor)}</select>`)+
    (item ? selectField('student','Siswa utama',[['','Pilih siswa'],...studentOptions(true)],session.student) : '')+
    sessionDateFields(session)+(moving ? notesField('reason','Alasan perubahan') : ''),{key:item?.id,label:moving ? 'Simpan perubahan' : 'Simpan pertemuan',
      footer:(!item ? `<fieldset class="class-slot-field"><legend>Daftar siswa</legend>
        <label class="field"><span>Cari peserta</span><input type="search" id="session-student-search" placeholder="Ketik nama, termasuk siswa dari program lain"></label>
        <div id="session-roster-count" class="inline-note" role="status"></div>
        <div id="new-session-roster" class="roster-list"></div></fieldset>` : '')+
        '<p>Pengajar dipilih manual dan boleh dari program lain. Jam selesai mengikuti durasi program. Sistem mengecek benturan jadwal pengajar, siswa, dan ruang.</p>'});
  attachSessionFields(item);
  if (group) {
    const {subject,level,title,student} = dialog.querySelector('form').elements;
    subject.disabled = level.disabled = title.disabled = student.disabled = true;
  }
}
const validSessionTime = value => /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
const timesOverlap = (a,b) => a.start < b.end && a.end > b.start;
const finishedSession = session => Boolean(roomGate(session)?.settled) || classDelivered(session);
const attendanceStarted = session => Boolean(session.cancellation || session.roomCheckin || roomGate(session)?.settled ||
  session.attendancePlan && Date.now() >= roomGate(session).opened ||
  db.attendance.some(item => item.session === session.id && item.date === session.date && wasPresent(item)));
const sessionLocked = session => attendanceStarted(session) || db.moves.some(move => [move.from,move.to].includes(session.id));
function sessionDetail(session) {
  if (!session || !sessionsForRole().some(item => item.id === session.id)) return;
  const key = session.id;
  const roster = activeRoster(session);
  const person = currentActor();
  const moved = state.role === 'student' && isMovedOut(session,person);
  let actions = '';
  let changes = '';
  if (canEdit()) {
    const locked = sessionLocked(session);
    const started = attendanceStarted(session);
    changes = actionList('Ubah pertemuan ini',[
      ...(locked ? [] : [['calendar-clock','Ubah tanggal, jam, atau ruang','move-form',key]]),
      ...(started ? [] : [['graduation-cap','Tunjuk pengajar pengganti','cover-form',key]]),
      ...(roster.some(student => canMoveStudent(session,student)) ? [['repeat-2','Reschedule siswa','move-student-form',key]] : []),
      ...(!session.classId && !locked ? [['users-round','Atur peserta','roster-form',key]] : []),
      ...(roster.length && !session.cancellation ? [['timer','Catat extra jam','extra-form',key]] : []),
      ...(started ? [] : [['qr-code','Atur waktu QR','qr-plan-form',key]]),
      ...(locked ? [] : [['calendar-x','Batalkan pertemuan','cancel-session',key,'danger']]),
    ]);
    actions = (session.classId ? openButton('Kelola kelas','class-detail',session.classId) : '')+
      button('Lihat absensi','scan-line','session-attendance','primary',`data-key="${clean(key)}"`);
  } else if (state.role === 'tutor' || state.role === 'student' && !moved) {
    if (state.role === 'tutor') actions += openButton('Lihat anggota','class-members',key)+openButton('Kehadiran kelas','session-attendance',key);
    if (state.role === 'student' && canMoveStudent(session,person)) actions += openButton('Ganti jadwal','self-move-form',key);
    if (!session.cancellation) actions += button('QR & scan absensi','scan-line','personal-qr','primary',`data-key="${clean(key)}"`);
  }
  const move = state.role === 'student' ? movesInto(session,person) : null;
  const gate = roomGate(session);
  showDialog(clean(session.title),datedSession(session)+' WIB',
    definition([['Program',session.subject],['Jenjang',sessionLevel(session) || 'Belum diatur'],['Shift',sessionShift(session)],['Durasi reguler',regularSessionMinutes(session)+' menit'],['Siswa',state.role === 'student' ? showName('students',person) : roster.map(student => showName('students',student)).join(', ') || '—'],
      ['Pengajar',showName('tutors',session.tutor)],['Ruang',session.room],
      ...(session.cancellation ? [['Alasan pembatalan',session.cancellation.reason]] : []),['Status absensi',moved ? RESCHEDULED : agendaQrStatus(session)],
      ...(gate && !moved ? [['Waktu QR aktif',windowLabel(gate.opened)+' – '+windowLabel(gate.until)]] : []),
      ...(move?.minutes ? [['Extra terjadwal',move.minutes+' menit'],['Durasi total',(regularSessionMinutes(session)+move.minutes)+' menit'],['Selesai',extendedEnd(session,move.minutes)+' WIB']] : [])])+changes+dialogActions(actions));
}
function cancelSessionForm(key) {
  const session = getSession(key);
  if (!session || sessionLocked(session)) return;
  formDialog('Batalkan pertemuan',clean(session.title)+' · '+datedSession(session),'cancel-session',
    notesField('reason','Alasan pembatalan'),{key,label:'Simpan pembatalan',before:'<p>Status Dibatalkan akan muncul di jadwal peserta dan laporan bulanan.</p>'});
}
function submitSessionCancellation(data,key) {
  const session = getSession(key);
  requireInput(session && !sessionLocked(session) && data.reason,'Isi alasan pembatalan. Pertemuan yang absensinya sudah berjalan tidak bisa dibatalkan.');
  if (session.attendancePlan?.previewStarted) clearQrPreview(session);
  session.cancellation = {reason:data.reason,by:actorName(),date:localToday()};
  notify(session,'Pertemuan '+session.title+' pada '+datedSession(session)+' dibatalkan.');
  auditAndRender('Pertemuan dibatalkan.','calendar-days');
}
function selectSession(operation) {
  const accepts = {extra:item => activeRoster(item).length,cover:item => !attendanceStarted(item),move:item => !sessionLocked(item)};
  const list = nearSessions(db.sessions.filter(accepts[operation]),operation === 'extra' ? 7 : 0);
  if (!list.length) return toast('Tidak ada pertemuan dalam 7 hari ke depan yang bisa dipilih.',true);
  const title = {extra:'Catat extra jam',cover:'Tunjuk pengajar pengganti',move:'Ubah jadwal pertemuan'}[operation];
  formDialog(title,'Pilih pertemuan dalam 7 hari ke depan. Untuk tanggal lain, klik pertemuannya di kalender Jadwal.','select-session',selectField('session','Pertemuan',[['','Pilih pertemuan ('+list.length+')'],...sessionOptions(list)]),{key:operation,label:'Lanjutkan'});
}
function coverForm(session) {
  if (!session) return;
  if (attendanceStarted(session)) return toast('Jadwal sesi sudah terkunci karena absensi sudah dibuka.',true);
  const tutors = tutorOptions(session.subject,true).filter(([key]) => key !== session.tutor &&
    !db.sessions.some(other => !other.cancellation && other.tutor === key && other.date === session.date && timesOverlap(session,other)));
  formDialog('Tunjuk pengajar pengganti',clean(session.title)+' · '+datedSession(session),'cover',
    selectField('substitute','Pengajar pengganti',[['','Pilih pengajar'],...tutors])+notesField('reason','Alasan pergantian'),
    {key:session.id,before:tutors.length ? '' : '<div class="inline-note">Belum ada tutor lain untuk mata pelajaran ini yang tersedia pada jam sesi.</div>'});
}
function extraForm(session) {
  if (!session || session.cancellation) return;
  const roster = activeRoster(session);
  formDialog('Catat Extra Jam',clean(session.title)+' · '+datedSession(session),'extra',
    selectField('student','Siswa',roster.map(student => [student,showName('students',student)]))+numberField('minutes','Durasi (menit)',30,1,600)+numberField('bill','Biaya tambahan (Rp), isi 0 jika gratis',0,0)+notesField('reason','Alasan tambahan waktu'),
    {key:session.id});
}
const leaveTypes = ['Sakit','Keperluan keluarga','Keperluan sekolah','Izin lainnya'];
function leaveTypeFor(status,selected) {
  if (status === 'Sakit') return 'Sakit';
  return leaveTypes.includes(selected) && selected !== 'Sakit' ? selected : 'Izin lainnya';
}
function leaveFields(chosen) {
  return selectField('leaveType','Jenis izin',[['','Pilih jenis izin'],...leaveTypes.filter(item => item !== 'Sakit')],chosen,true);
}
function bindLeaveType() {
  const {status,leaveType} = dialog.querySelector('form').elements;
  const update = () => {
    const applies = status.value === 'Izin';
    leaveType.disabled = !applies;
    leaveType.closest('label').hidden = !applies;
  };
  status.addEventListener('change',update);
  update();
}
function studentLeaveForm(key) {
  const [sessionId,person] = key.split('/');
  const session = getSession(sessionId);
  if (!session || session.cancellation || !activeRoster(session).includes(person) || studentSessionEntry(session,person)) return;
  formDialog('Catat izin siswa',clean(showName('students',person))+' · '+clean(session.title),'student-leave',
    selectField('status','Status',['Izin','Sakit'])+leaveFields('')+notesField('reason','Keterangan'),
    {key,label:'Simpan izin'});
  bindLeaveType();
}
function submitStudentLeave(data,key) {
  const [sessionId,person] = key.split('/');
  const session = getSession(sessionId);
  requireInput(session && !session.cancellation && activeRoster(session).includes(person) && !studentSessionEntry(session,person),
    'Pertemuan ini sudah punya catatan untuk siswa tersebut. Buka Koreksi untuk memperbaruinya.');
  requireInput(['Izin','Sakit'].includes(data.status) && data.reason,'Pilih jenis izin dan isi keterangannya.');
  const entry = recordRoomEntry(session,'student',person,'—',data.status,'Catatan admin');
  Object.assign(entry,{leaveType:leaveTypeFor(data.status,data.leaveType),leaveReason:data.reason,leaveBy:actorName(),correctedAt:Date.now()});
  auditAndRender('Izin siswa dicatat.','scan-line');
  sessionAttendanceDetail(session);
}
function attendanceCorrectionForm(key,buttonEl) {
  const item = db.attendance.find(entry => entry.id === key && entry.status !== RESCHEDULED);
  if (!item) return;
  const name = showName(item.type === 'tutor' ? 'tutors' : 'students',item.person);
  const log = item.corrections.length ? definition(item.corrections.map(correction =>
    [formatDate(correction.date)+' · '+correction.admin,correction.before+' → '+correction.after+' · '+correction.reason])) : '';
  formDialog('Koreksi Absensi',clean(name)+' · '+formatDate(item.date),'attendance-correction',
    selectField('status','Status yang benar',attendanceStatuses,item.status)+
    (item.type === 'student' ? leaveFields(item.leaveType) : '')+
    textField('time','Jam hadir (WIB)',item.time === '—' ? '' : item.time,{type:'time',optional:true})+
    notesField('reason','Alasan koreksi'),{key,label:'Simpan koreksi',before:
      (buttonEl?.hasAttribute('data-class-attendance') ? '<input type="hidden" name="returnToClass" value="1">' : '')+
      definition([['Status saat ini',item.status],['Sumber catatan',item.source]])+log});
  if (item.type === 'student') bindLeaveType();
}
function submitAttendanceCorrection(data,key) {
  const item = db.attendance.find(entry => entry.id === key && entry.status !== RESCHEDULED);
  requireInput(item && attendanceStatuses.includes(data.status) && data.reason,'Lengkapi status dan alasan koreksi.');
  const attendanceTime = wasPresent(data) ? data.time : '—';
  requireInput(!wasPresent(data) || /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(attendanceTime),'Isi jam hadir yang benar.');
  const leave = item.type === 'student' && ['Izin','Sakit'].includes(data.status);
  const kind = leave ? leaveTypeFor(data.status,data.leaveType) : '';
  requireInput(item.status !== data.status || item.time !== attendanceTime || leave && (item.leaveType !== kind || item.leaveReason !== data.reason),
    'Ubah status, jam, atau keterangan izin sebelum menyimpan koreksi.');
  item.corrections.unshift({date:localToday(),admin:actorName(),before:item.status+' · '+item.time,after:data.status+' · '+attendanceTime,reason:data.reason});
  Object.assign(item,{status:data.status,time:attendanceTime,correctedAt:Date.now(),
    leaveType:kind,leaveReason:leave ? data.reason : '',leaveBy:leave ? actorName() : ''});
  if (state.page === 'attendance') {
    state.pageIndex = 0;
    state.q = '';
    state.filter = '';
  }
  const final = db.payroll[item.date.slice(0,7)];
  if (final && item.session && !item.preview) {
    (final.review ??= []).push({session:item.session,date:localToday(),actor:actorName(),reason:data.reason});
  }
  auditAndRender('Koreksi absensi disimpan dengan riwayat.','scan-line');
  if (data.returnToClass && item.session) sessionAttendanceDetail(getSession(item.session));
  else if (state.page === 'attendance') window.scrollTo(0,0);
}
function pointForm() {
  formDialog('Catat Poin','Pilih siswa dan alasan perubahan saldo.','points',selectField('student','Siswa',studentOptions(true))+
    selectField('direction','Jenis transaksi',[['plus','Tambah poin'],['minus','Kurangi poin']])+numberField('amount','Jumlah poin',10,1,10000)+dateField('date','Tanggal')+notesField('reason','Alasan transaksi'));
}
function invoiceForm() {
  formDialog('Tagihan Satu Siswa','Buat tagihan dengan nominal khusus untuk seorang siswa.','invoice',
    selectField('student','Siswa',[['','Pilih siswa'],...studentOptions(true)])+textField('period','Periode',state.period,{type:'month'})+
    billingKindField('special')+numberField('total','Nominal tagihan (Rp)','',1)+dateField('due','Jatuh tempo',''));
}
const receiptAttributes = (key,index) => `data-key="${clean(key)}" data-index="${index}"`;
function invoiceDetail(item) {
  if (!canViewInvoice(item)) return;
  const paid = moneyPaid(item);
  const ratio = percent(paid,item.total);
  const ledger = item.payments.length ? table(['Tanggal','Nominal','Metode','Admin','Bukti'],item.payments.map((entry,index) =>
    [formatDate(entry.date),rupiah(entry.amount),clean(entry.method),clean(entry.admin || '—'),button('Lihat bukti','receipt-text','receipt-detail','small',receiptAttributes(item.id,index))])) : empty('Belum ada pembayaran',canEdit() ? 'Catat pembayaran setelah dana diterima.' : 'Bukti muncul setelah administrasi mencatat pembayaran.');
  const progress = `<div class="invoice-summary"><div><strong>${rupiah(paid)} <small>terbayar</small></strong>${chip(invoiceStatus(item))}</div><progress aria-label="Persentase terbayar" value="${ratio}" max="100">${ratio}%</progress><small>${ratio}% dari ${rupiah(item.total)}</small></div>`;
  showDialog('Detail Tagihan',clean(studentRecord(item))+' · '+monthLabel(item.period),progress+
    definition([['Jatuh tempo',formatDate(item.due)],['Sisa tagihan',rupiah(item.total-paid)]])+`<h3 class="dialog-subheading">Riwayat Pembayaran</h3>`+ledger+
    dialogActions(canEdit() && item.total > paid ? button('Catat bayar','wallet','pay-form','primary',`data-key="${clean(item.id)}"`) : ''));
}
const paymentMethods = ['Tunai','Transfer bank','QRIS','Lainnya'];
const requiresPaymentImage = method => method === 'QRIS' || method === 'Transfer bank';
const paymentImage = value => typeof value === 'string' && /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value) && value.length <= 240000;
const paymentProgram = (invoice,payment) => payment?.program || (subjects.includes(billingKind(invoice)) ? billingKind(invoice) :
  programsLabel(pick('students',invoice.student)) || '—');
const paymentWhen = payment => formatDate(payment.date)+(validSessionTime(payment.time ?? '') ? ' · '+payment.time+' WIB' : '');

async function preparePaymentImage(file) {
  requireInput(file?.size > 0 && file.size <= 12000000 && ['image/png','image/jpeg','image/webp'].includes(file.type),
    'Unggah foto atau screenshot PNG, JPG, atau WebP maksimal 12 MB.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('Gambar bukti pembayaran tidak bisa dibaca.'); }
  try {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
    canvas.width = Math.max(1,Math.round(bitmap.width*ratio));
    canvas.height = Math.max(1,Math.round(bitmap.height*ratio));
    const context = canvas.getContext('2d',{alpha:false});
    context.fillStyle = '#fff';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for (const quality of [.82,.65,.48]) {
      const value = canvas.toDataURL('image/jpeg',quality);
      if (paymentImage(value)) return value;
    }
    throw new Error('Ukuran gambar bukti terlalu besar. Potong gambar di sekitar bukti pembayaran, lalu unggah kembali.');
  } finally {
    bitmap.close();
  }
}

function paymentReceipt(invoice,index) {
  const payment = invoice?.payments[index];
  if (!payment) return null;
  return [
    ['Nama Siswa',studentRecord(invoice)],['Periode',monthLabel(invoice.period)],['Program',paymentProgram(invoice,payment)],
    ['Pembayaran',payment.method],['Nominal',rupiah(payment.amount)],['Nama Admin',payment.admin || '—'],['Waktu Pembayaran',paymentWhen(payment)],
  ];
}
function receiptDetail(invoice,index) {
  if (!canViewInvoice(invoice)) return;
  const data = paymentReceipt(invoice,index);
  if (!data) return;
  const payment = invoice.payments[index];
  const image = paymentImage(payment.proof) ? `<img class="payment-proof" src="${payment.proof}" alt="Foto bukti pembayaran">` :
    requiresPaymentImage(payment.method) ? '<p>Gambar bukti pembayaran belum tersedia untuk transaksi ini.</p>' : '';
  showDialog('Bukti Pembayaran',clean(studentRecord(invoice))+' · '+monthLabel(invoice.period),definition(data)+image+
    dialogActions(openButton('Detail tagihan','invoice-detail',invoice.id)+button('Cetak / PDF','printer','receipt-print','primary',receiptAttributes(invoice.id,index))));
}
function payForm(item) {
  if (!item) return;
  const remainder = item.total-moneyPaid(item);
  if (remainder <= 0) return toast('Tagihan ini sudah lunas.',true);
  formDialog('Catat Pembayaran',clean(studentRecord(item))+' · Sisa '+rupiah(remainder),'payment',
    dateField('date','Tanggal pembayaran',localToday())+timeField('time','Jam pembayaran (WIB)',localTime())+
    numberField('amount','Nominal dibayar (Rp)',remainder,1,remainder)+selectField('method','Metode',paymentMethods)+
    `<div class="field wide" data-payment-admin>${textField('admin','Nama admin penerima',actorName(),{attrs:'maxlength="65"'})}</div>`+
    `<div class="payment-proof-fields stack" data-payment-proof>${groupField('Foto atau screenshot bukti pembayaran',
      '<input type="file" name="proof" accept="image/png,image/jpeg,image/webp">',true)}<p>PNG, JPG, atau WebP, maksimal 12 MB.</p></div>`,{key:item.id});
  const form = dialog.querySelector('form');
  const {method,proof,admin} = form.elements;
  const updateProof = () => {
    const required = requiresPaymentImage(method.value);
    const cash = method.value === 'Tunai';
    form.querySelector('[data-payment-admin]').hidden = !cash;
    admin.disabled = !cash;
    form.querySelector('[data-payment-proof]').hidden = !required;
    proof.required = required;
    proof.disabled = !required;
    if (!required) proof.value = '';
  };
  method.addEventListener('change',updateProof);
  updateProof();
}
function ratesForm() {
  formDialog('Atur Tarif Penggajian','Isi nominal rupiah per siswa hadir. Masa kerja dihitung pada tanggal pertemuan.','rates',
    numberField('extra','Extra per jam (Rp)',db.rates.extra,0,MAX_PAYROLL_RATE),{
      before:payrollRatesTable(db.rates,(key,label) =>
        `<div class="field"><input type="number" name="${key}" value="${db.rates[key]}" aria-label="${clean(label)}" min="0" max="${MAX_PAYROLL_RATE}" step="1" required></div>`),
    });
}
function payrollRatesTable(rates,cell = key => rupiah(rates[key])) {
  return table(['Kategori',...Object.values(payrollTenures)],Object.entries(payrollCategories).map(([category,label]) => [
    label,...Object.entries(payrollTenures).map(([tenure,caption]) => cell(payrollRateKey(category,tenure),label+' '+caption+' (Rp per siswa)')),
  ]));
}
function viewPayrollRates() {
  const final = db.payroll[state.period];
  const rates = final ? final.rates : db.rates;
  const attendanceRates = usesAttendanceRates(rates);
  const detail = attendanceRates ? payrollRatesTable(rates)+definition([['Extra per jam',rupiah(rates.extra)]]) :
    validSavedPayrollRates(rates) ? definition([['Siang ≤ 2 tahun',rupiah(rates.day)],['Malam ≤ 2 tahun',rupiah(rates.night)],
      ['Siang > 2 tahun',rupiah(rates.seniorDay)],['Malam > 2 tahun',rupiah(rates.seniorNight)],['Extra per jam',rupiah(rates.extra)]]) :
    empty('Tarif tidak tersimpan','Total honor tertera pada rekap final.');
  showDialog('Tarif Penggajian',attendanceRates ? 'Rupiah per siswa hadir. Bahasa Inggris memakai tarif Bahasa dan UTBK memakai tarif SMA.' :
    'Tarif per sesi pada rekap final '+monthLabel(state.period)+'.',detail+dialogActions());
}
function payrollFinal() {
  showDialog('Finalisasi Penggajian',monthLabel(state.period),`<p>Tarif dan hasil perhitungan periode ini akan disimpan sebagai rekap final.</p>${dialogActions(button('Simpan sebagai final','lock-keyhole','finalize','primary'))}`);
}
async function finalizePayroll() {
  const period = state.period;
  try {
    await withLatestDemoData(() => {
      if (!isOwner() || db.payroll[period]) return;
      const rows = tutorPayroll(period);
      requireInput(!payrollMissingRates(rows),'Periksa pertemuan yang belum memiliki tarif sebelum finalisasi.');
      db.payroll[period] = {date:localToday(),rates:{...db.rates},rows};
      auditAndRender('Rekap penggajian difinalisasi.','banknote',true);
    });
  } catch (error) {
    toast(error.message || 'Rekap penggajian belum dapat difinalisasi.',true);
  }
}
function changeRole(key) {
  if (state.page !== 'demo-entry' || !demoRoles.includes(key)) return;
  if (key === 'admin' && !currentAdmin()) return demoAccountPicker('admin');
  setDemoRole(key);
  Object.assign(state,{page:'dashboard',q:'',filter:'',agendaTutor:'',agendaLevel:'',attendanceFocus:'',pageIndex:0,tab:'',period:key === 'owner' ? state.analyticsPeriod : DEMO_MONTH,date:DEMO_DAY,dateOnly:false,popover:'',sidebar:false,analyticsAttendance:'student'});
  state.unread = userNotifications().length > 0;
  dismiss();
  navigate(state.pendingProof || 'dashboard');
}
function demoDialog() {
  dismiss();
  navigate('demo');
}
function profileDetails() {
  const role = roles[state.role];
  const person = db[accountLists[state.role]]?.find(item => item.id === currentActor());
  const details = [['Nama',actorName()],['Peran',role.label]];
  if (state.role === 'student' && person) details.push(['Jenjang',person.grade],['Program',programsLabel(person)]);
  if (state.role === 'tutor' && person) details.push(['Program',subjectsForTutor(person).join(', ')]);
  if (state.role === 'admin' && person) details.push(['Email',person.email]);
  showDialog('Profil saya','',definition(details)+dialogActions());
}
function signOut() {
  setDemoRole('guest');
  Object.assign(state,{popover:'',sidebar:false});
  dismiss();
  navigate('demo');
}
function demoAccountPicker(role) {
  if (state.page !== 'demo-entry' || !selectableDemoAccounts.includes(role)) return;
  const accounts = db[accountLists[role]].filter(person => person.status === 'Aktif');
  showDialog('Pilih akun '+roles[role].label,role === 'admin' ? 'Pilih akun Admin yang memiliki akses aktif.' : 'Jadwal dan QR akan mengikuti akun yang dipilih.',
    '<label class="field"><span>Cari nama</span><input type="search" id="demo-account-search" placeholder="Ketik nama…" autofocus></label>'+
    '<div class="role-list" id="demo-account-results"></div>'+dialogActions(button('Kembali ke pilihan peran','arrow-left','demo')));
  const input = byId('demo-account-search');
  const list = byId('demo-account-results');
  const update = () => {
    const query = input.value.trim().toLowerCase();
    const matches = accounts.slice().sort((a,b) => Number(b.id === ZAHRA_TUTOR) - Number(a.id === ZAHRA_TUTOR) || a.name.localeCompare(b.name,'id')).filter(person => person.name.toLowerCase().includes(query)).slice(0,8);
    list.innerHTML = matches.length ? matches.map(person =>
      `<button class="role-card" type="button" data-action="demo-account" data-key="${role}/${clean(person.id)}">
        ${tile(roles[role].icon)}<span><strong>${clean(person.name)}</strong><small>${clean(role === 'student' ? person.grade : role === 'admin' ? person.email : subjectsForTutor(person).join(' · '))}</small></span>
      </button>`).join('') : empty('Akun tidak ditemukan','Coba cari dengan nama lain.');
    icons();
  };
  input.addEventListener('input',update);
  update();
  input.focus();
}
function changeDemoAccount(key) {
  const [role,person] = key.split('/');
  if (state.page !== 'demo-entry' || !selectableDemoAccounts.includes(role) || !db[accountLists[role]].some(item => item.id === person && item.status === 'Aktif')) return;
  state.demoAccounts[role] = person;
  try { sessionStorage.setItem(demoAccountKey(role),person); } catch {}
  changeRole(role);
}
function searchResults(value) {
  const query = value.trim().toLowerCase();
  const results = menuItems.filter(([key]) => roles[state.role].pages.includes(key) &&
    (query || navItems(state.role).some(([page]) => page === key)) && pageLabel(key).toLowerCase().includes(query))
    .map(([key,,symbol]) => `<a href="#${key}" data-action="search-route" data-key="${key}">${icon(symbol)} ${pageLabel(key)}<small>Menu</small></a>`);
  if (query && canEdit()) {
    const records = [['students','user-round','Siswa','student-detail']];
    if (isOwner()) records.push(['tutors','graduation-cap','Tutor','tutor-detail']);
    for (const [category,symbol,label,action] of records) {
      results.push(...db[category].filter(item => item.name.toLowerCase().includes(query)).slice(0,4).map(item =>
        `<button type="button" data-action="${action}" data-key="${clean(item.id)}">${icon(symbol)} ${clean(item.name)}<small>${label}</small></button>`));
    }
  }
  byId('search-results').innerHTML = results.length ? results.join('') : empty('Tidak ditemukan','Coba kata kunci lain.');
  icons();
}
function adminForm() {
  formDialog('Tambah Admin','Akun baru bisa dipilih dari pintu masuk demo, pada kartu Admin.','admin-add',
    textField('name','Nama admin','',{attrs:'maxlength="65"'})+
    textField('email','Email akun','',{type:'email',attrs:'maxlength="120"'}),{label:'Tambah admin'});
}
function submitAdmin(data) {
  if (!isOwner()) return;
  const email = String(data.email ?? '').trim().toLowerCase();
  requireInput(data.name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Isi nama dan email yang valid.');
  requireInput(!db.admins.some(item => item.email.toLowerCase() === email),'Email sudah terdaftar. Gunakan Aktifkan lagi jika akses akun itu dicabut.');
  db.admins.push({id:id(),name:data.name,email,status:'Aktif',created:localToday()});
  auditAndRender('Admin ditambahkan · '+data.name,'user-round-plus',true);
}
function adminAccessForm(key) {
  const account = pick('admins',key);
  if (!account) return;
  const active = account.status === 'Aktif';
  const assigned = db.applicants.filter(item => item.assignedAdmin === key && isOpenApplicant(item)).length;
  formDialog(active ? 'Cabut Akses Admin' : 'Aktifkan Kembali Admin',clean(account.name)+' · '+clean(account.email),'admin-access','',
    {key,label:active ? 'Cabut akses' : 'Aktifkan akses',footer:`<input type="hidden" name="status" value="${active ? 'Dicabut' : 'Aktif'}">`,before:active ?
      `<p>Akun akan keluar dari ruang kerja Admin. Riwayat aktivitas tetap tersimpan.</p>
        ${assigned ? `<p>${assigned} pendaftaran terbuka akan kembali ke antrean bersama.</p>` : ''}` :
      '<p>Akun ini akan bisa mengakses ruang kerja Admin kembali.</p>'});
}
function submitAdminAccess(data,key) {
  if (!isOwner()) return;
  const account = pick('admins',key);
  requireInput(account,'Akun Admin tidak ditemukan.');
  requireInput(['Aktif','Dicabut'].includes(data.status),'Pilih perubahan akses yang valid.');
  if (account.status === data.status) return dismiss();
  account.status = data.status;
  if (data.status === 'Dicabut') {
    for (const item of db.applicants) {
      if (item.assignedAdmin === key && isOpenApplicant(item)) item.assignedAdmin = '';
    }
  }
  auditAndRender((data.status === 'Dicabut' ? 'Akses admin dicabut · ' : 'Akses admin diaktifkan · ')+account.name,'user-round',true);
}
function openSearch() {
  showDialog('Pencarian','Temukan menu atau profil.',`<label class="input-search">${icon('search')}<input id="global-search" type="search" aria-label="Cari menu atau profil" placeholder="Ketik untuk mencari…" autofocus></label><div id="search-results" class="result-list"></div>`);
  const input = byId('global-search');
  input.addEventListener('input',() => searchResults(input.value));
  input.addEventListener('keydown',event => {
    if (event.key === 'Enter') byId('search-results').querySelector('a, button')?.click();
  });
  searchResults('');
  input.focus();
}

let cameraStream;
let cameraFrame;
let cameraGeneration = 0;
function stopCamera() {
  cameraGeneration++;
  cancelAnimationFrame(cameraFrame);
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
}
function decodeQR(source,width,height) {
  if (!width || !height) return null;
  const scale = Math.min(1,700/Math.max(width,height));
  const canvas = document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const image = ctx.getImageData(0,0,canvas.width,canvas.height);
  return jsQR(image.data,image.width,image.height)?.data;
}
async function readQrImage(image) {
  requireInput(image.type.startsWith('image/') && image.size <= 12_000_000,'Pilih file gambar QR dengan ukuran maksimal 12 MB.');
  const bitmap = await createImageBitmap(image);
  try {
    const code = decodeQR(bitmap,bitmap.width,bitmap.height);
    requireInput(code,'QR belum terbaca dari gambar ini.');
    return code;
  } finally {
    bitmap.close();
  }
}
function openPersonalQr(key) {
  if (!['tutor','student'].includes(state.role)) return;
  const data = personalPanelData(key);
  if (!data.selected) return toast('Sesi ini tidak tersedia untuk akunmu.',true);
  showDialog(state.role === 'tutor' ? 'QR Pengajar' : 'QR Siswa',clean(data.selected.title),
    `<div data-personal-panel data-session="${clean(key)}" aria-live="polite">${personalPanelMarkup(data)}</div>`+dialogActions());
}

async function acceptPersonalCode(key,code,method,actor,role,isCurrent) {
  return withLatestDemoData(() => {
    requireInput(isCurrent() && state.role === role && currentActor() === actor,'Buka ulang absensi dari sesi yang ingin dipindai.');
    const session = getSession(key);
    requireInput(session,'Sesi absensi ini tidak ditemukan.');
    const outcome = recordPersonalScan(session,code,roomNow(session),method);
    if (!outcome.unchanged) {
      if (!session.attendancePlan?.previewStarted) activity(outcome.message,outcome.symbol);
      save();
    }
    return outcome;
  });
}

function showScanReceipt(key,outcome) {
  toast(outcome.message);
  render(false);
  if (dialog.open) openPersonalQr(key);
}

async function readPersonalGallery(event) {
  const input = event.target;
  const key = input.dataset.personalGallery;
  const image = input.files?.[0];
  if (!key || !image || !['student','tutor'].includes(state.role)) return;
  const status = input.closest('.auto-qr-card').querySelector('.personal-gallery-status');
  const role = state.role;
  const actor = currentActor();
  input.setAttribute('aria-busy','true');
  status.hidden = false;
  status.textContent = 'Membaca QR…';
  let outcome;
  try {
    const code = await readQrImage(image);
    outcome = await acceptPersonalCode(key,code,'gallery',actor,role,() => input.isConnected);
  } catch (error) {
    status.textContent = error.message || 'Gambar tidak bisa dibaca. Pilih file QR yang baru.';
  } finally {
    input.removeAttribute('aria-busy');
    input.value = '';
  }
  if (outcome && input.isConnected) showScanReceipt(key,outcome);
}

function startPersonalCamera(key) {
  const role = state.role;
  if (!['student','tutor'].includes(role)) return;
  const person = currentActor();
  const session = getSession(key);
  if (!session || !personalQrAvailable(session,role,person)) return toast('Pemindaian tersedia saat QR absensi aktif.',true);
  if (!navigator.mediaDevices?.getUserMedia) return toast('Kamera tidak bisa dibuka. Gunakan scan dari galeri.',true);
  showDialog('Scan QR pribadi',clean(session.title),`<div class="personal-camera-view">
    ${icon('scan-line')}<video id="qr-video" class="qr-video" muted playsinline hidden></video>
  </div><div id="personal-camera-feedback" class="inline-note" role="status">Menunggu izin kamera…</div>`+
    dialogActions(openButton('Kembali ke QR','personal-qr',key)));
  const video = byId('qr-video');
  const feedback = byId('personal-camera-feedback');
  const generation = cameraGeneration;
  const isCurrent = () => video.isConnected && dialog.open && generation === cameraGeneration;
  void navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false}).then(async stream => {
    if (!isCurrent()) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    cameraStream = stream;
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    feedback.textContent = 'Arahkan kamera ke QR milikmu yang tampil di layar lain.';
    let lastRead = 0;
    let lastCode = '';
    let busy = false;
    function tick(time) {
      if (!isCurrent()) return;
      if (!busy && time-lastRead >= 200 && video.readyState >= 2) {
        lastRead = time;
        const code = decodeQR(video,video.videoWidth,video.videoHeight);
        if (code && code !== lastCode) {
          lastCode = code;
          busy = true;
          void acceptPersonalCode(key,code,'camera',person,role,isCurrent).then(outcome => {
            if (isCurrent()) showScanReceipt(key,outcome);
          }).catch(error => {
            if (isCurrent()) feedback.textContent = error.message;
          }).finally(() => {busy = false;});
        }
      }
      if (isCurrent()) cameraFrame = requestAnimationFrame(tick);
    }
    cameraFrame = requestAnimationFrame(tick);
  }).catch(() => {
    if (isCurrent()) {
      stopCamera();
      feedback.textContent = 'Kamera tidak bisa dibuka. Kembali ke QR dan pilih Scan dari galeri.';
    }
  });
}

function downloadBackup() {
  const file = new Blob([JSON.stringify({version:1,data:db})],{type:'application/json'});
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href=url;
  anchor.download='Himawari-backup-'+localToday()+'.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  toast('Cadangan JSON diunduh.');
}
function backupForm() {
  formDialog('Pulihkan Cadangan','Data demo yang sedang dipakai akan diganti oleh isi cadangan.','restore',
    groupField('Berkas cadangan','<input type="file" name="backup" accept=".json,application/json" required>',true),{label:'Periksa isi cadangan'});
}
const staffData = () => ({
  title:'Data Tutor',headers:['Nama','Posisi','Mata pelajaran','Mulai','Kontak','Ketersediaan','Status'],
  rows:[
    ...db.tutors.map(item => [item.name,item.position,subjectsForTutor(item).join(' · '),formatDate(item.started),item.contact,item.availability,item.status]),
  ],
});
function payrollData() {
  const rows = tutorPayroll(state.period);
  const final = db.payroll[state.period];
  const legacy = final && !usesAttendanceRates(final.rates);
  const summary = [['Periode',monthLabel(state.period)],['Status',final ? 'Final' : 'Draf'],
    ['Dasar honor',legacy ? 'Tarif per sesi' : 'Tarif per siswa hadir']];
  const missing = payrollMissingRates(rows);
  if (missing) summary.push(['Perlu diperiksa',missing+' pertemuan belum punya tarif']);
  return {
    title:'Penggajian Pengajar',headers:['Pengajar','Mata pelajaran','Masa kerja akhir bulan','Target sesi','Sesi siang','Sesi malam','Kehadiran siswa','Extra (menit)','Honor (Rp)'],
    currencyColumns:[8],summary,
    rows:rows.map(item => [item.name,item.subject,payrollTenures[item.senior ? 'senior' : 'standard'],
      item.day+item.night+' / '+TUTOR_MONTH_TARGET,item.day,item.night,payrollAttendance(item) ?? '—',item.extra,item.total]),
  };
}
function exportSheet(data, slug) {
  try {
    const sheet = XLSX.utils.aoa_to_sheet([data.headers,...data.rows]);
    sheet['!cols'] = data.headers.map((header,i) => ({wch:Math.min(44,Math.max(header.length+3,...data.rows.map(row => String(row[i] ?? '').length+2)))}));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook,sheet,'Rekap');
    if (data.summary) XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['Indikator','Nilai'],...data.summary]),'Ringkasan');
    XLSX.writeFile(workbook,slug+'-'+state.period+'.xlsx');
    toast('File Excel diunduh.');
  } catch {
    toast('File Excel tidak dapat dibuat.',true);
  }
}
async function printData(data, subtitle = monthLabel(state.period)) {
  byId('print-view').innerHTML = `<h1>${clean(data.title)}</h1><p>Bimbel Himawari · ${clean(subtitle)} · Data demo</p>${data.summary ? definition(data.summary) : ''}${table(data.headers.map(clean),data.rows.map(row => row.map(clean)))}
    ${paymentImage(data.proof) ? `<img class="payment-proof" src="${data.proof}" alt="Foto bukti pembayaran">` : ''}`;
  const proof = byId('print-view').querySelector('.payment-proof');
  if (proof) await proof.decode().catch(() => {});
  document.body.classList.add('printing');
  window.print();
  document.body.classList.remove('printing');
}
window.addEventListener('afterprint',() => document.body.classList.remove('printing'));

function formError(message, scope = dialog) {
  const area = scope.querySelector('[data-form-error]');
  if (!area) return toast(message,true);
  area.textContent = message;
  area.hidden = false;
}
function requireInput(condition, message) {
  if (!condition) throw new Error(message);
}
function upsert(items, key, values) {
  const existing = items.find(item => item.id === key);
  if (existing) return Object.assign(existing,values);
  const added = {...values,id:id()};
  items.unshift(added);
  return added;
}
const roomKey = room => room.trim().replace(/\s+/g,' ').toLowerCase();
function validateSession(item, key = '', pool = db.sessions) {
  const tutor = db.tutors.find(t => t.id === item.tutor && t.status === 'Aktif');
  requireInput(item.title && item.room && validDate(item.date) && validSessionTime(item.start) && validSessionTime(item.end) && item.start < item.end,'Isi ruang dan jam mulai. Jam selesai dihitung otomatis dan tidak boleh melewati tengah malam.');
  requireInput(tutor,'Pilih pengajar yang masih aktif.');
  const roster = new Set(sessionRoster(item));
  for (const other of pool) {
    if (other.cancellation || other.id === key || other.date !== item.date || !timesOverlap(withExtensions(other),withExtensions(item))) continue;
    const reason = other.tutor === item.tutor ? 'Pengajar '+showName('tutors',item.tutor)+' sudah mengajar' :
      roomKey(other.room) === roomKey(item.room) ? 'Ruang '+other.room.replace(/^ruang\s+/i,'')+' sudah terpakai' :
      activeRoster(other).some(student => roster.has(student)) ? 'Ada siswa yang sudah terjadwal' : '';
    if (reason) throw new Error(reason+' di kelas '+other.title+' ('+other.start+'–'+agendaEnd(other)+' WIB).');
  }
}
function submitStudent(data,key) {
  requireInput(data.name && data.grade && data.school && data.parent && data.contact,'Lengkapi semua informasi siswa.');
  const student = db.students.find(item => item.id === key);
  const left = data.status === 'Nonaktif' ? student?.left || localToday() : '';
  upsert(db.students,key,{...data,...formPrograms(data),left});
  auditAndRender((key ? 'Profil diperbarui · ' : 'Siswa ditambahkan · ')+data.name,'user-round');
}
function submitApplicant(data) {
  requireInput(data.name && data.grade && data.school && data.parent && data.contact,'Lengkapi semua informasi calon siswa.');
  upsert(db.applicants,'',{...data,...formPrograms(data),status:'Menunggu'});
  auditAndRender('Pendaftaran dicatat · '+data.name,'user-round-plus');
}
function validatePublicAdmission(data) {
  requireInput(data.name && data.grade && data.school && data.parent,'Lengkapi data siswa dan wali.');
  const selected = formPrograms(data);
  const number = value => value.replace(/[^0-9]/g,'').replace(/^62/,'0');
  const contact = number(data.contact);
  requireInput(contact.length >= 8 && contact.length <= 16,'Masukkan nomor kontak wali yang valid.');
  return {selected,number,contact};
}
function reviewPublicAdmission(data) {
  if (state.page !== 'enrollment') return;
  const {selected} = validatePublicAdmission(data);
  showDialog('Tinjau pendaftaran','Cek kembali data siswa dan kontak wali.',
    definition([['Siswa',data.name],['Jenjang',data.grade],['Sekolah',data.school],
      ['Program',programsLabel(selected)],['Wali',data.parent],['Kontak',data.contact]])+
    dialogActions(button('Kirim pendaftaran','arrow-right','admission-confirm','primary')));
  dialog.querySelector('[data-action="admission-confirm"]').addEventListener('click',async event => {
    const submit = event.currentTarget;
    submit.disabled = true;
    try {
      await withLatestDemoData(() => submitPublicAdmission(data));
      dismiss();
      byId('enrollment-heading')?.focus({preventScroll:true});
    } catch (error) {
      toast(error.message,true);
      submit.disabled = false;
    }
  });
}
function submitPublicAdmission(data) {
  if (state.page !== 'enrollment' || state.enrollmentReceipt) return;
  const {selected,number,contact} = validatePublicAdmission(data);
  const existing = db.applicants.find(item => ['Menunggu','Ditinjau'].includes(item.status) &&
    item.name.toLowerCase() === data.name.toLowerCase() && item.grade.toLowerCase() === data.grade.toLowerCase() &&
    number(item.contact) === contact && programsLabel(item) === programsLabel(selected));
  if (existing) return showEnrollmentReceipt(existing);
  const message = 'Pendaftaran online diterima · '+data.name;
  const date = localToday();
  const applicant = {id:id(),...data,...selected,date,status:'Menunggu',source:'online'};
  db.applicants.unshift(applicant);
  db.activity.unshift({text:message,icon:'user-round-plus',date});
  state.unread = true;
  save();
  showEnrollmentReceipt(applicant);
}
function showEnrollmentReceipt(applicant) {
  state.enrollmentReceipt = {name:applicant.name,program:programsLabel(applicant),number:'HM-'+applicant.id.slice(0,8).toUpperCase()};
  render(false);
  byId('enrollment-heading').setAttribute('tabindex','-1');
  byId('enrollment-heading').focus({preventScroll:true});
}
function submitTutor(data,key) {
  requireInput(data.name && data.position && data.contact && data.availability,'Lengkapi semua informasi tutor.');
  const assigned = [...new Set(data.subjects ?? [data.subject])].filter(item => subjects.includes(item));
  requireInput(assigned.length,'Pilih minimal satu program yang diajar.');
  const upcomingPrograms = db.sessions.filter(item => item.tutor === key && sessionTimes(item).end > Date.now()).map(item => item.subject);
  requireInput(data.status !== 'Nonaktif' || !upcomingPrograms.length,
    'Alihkan pertemuan yang masih terjadwal sebelum menonaktifkan pengajar.');
  const previous = subjectsForTutor(pick('tutors',key));
  requireInput(upcomingPrograms.every(item => assigned.includes(item) || !previous.includes(item)),'Pindahkan kelas mendatang sebelum menghapus program pengajarnya.');
  upsert(db.tutors,key,{...data,subject:assigned[0],subjects:assigned});
  auditAndRender((key ? 'Profil tutor diperbarui · ' : 'Tutor ditambahkan · ')+data.name,'graduation-cap',true);
}
function submitEmployee(data,key) {
  requireInput(data.name && data.position && data.contact,'Lengkapi nama, posisi, dan kontak karyawan.');
  upsert(db.employees,key,data);
  auditAndRender((key ? 'Profil karyawan diperbarui · ' : 'Karyawan ditambahkan · ')+data.name,'contact-round',true);
}
const getSession = key => db.sessions.find(item => item.id === key);
function submitSession(data,key) {
  const existing = getSession(key);
  const {reason,students = [],classId,...record} = data;
  const group = classById(existing?.classId || classId);
  requireInput(!classId || group,'Kelas pilihan sudah tidak tersedia.');
  if (group) {
    const roster = existing ? sessionRoster(existing) : group.students.filter(key => pick('students',key)?.status === 'Aktif');
    Object.assign(record,{classId:group.id,title:existing?.title ?? group.name,subject:group.subject,level:group.level,schoolGrade:group.schoolGrade ?? '',student:roster[0],students:roster});
  } else if (!existing) {
    record.students = [...new Set(students)];
    record.student = record.students[0];
  } else if (existing.students) {
    record.students = [...new Set([record.student,...existing.students.filter(student => student !== existing.student)])];
  }
  requireInput(subjects.includes(record.subject) && sessionLevels.includes(record.level) && shifts.includes(record.shift),
    'Pilih program, jenjang, dan shift kelas.');
  if (!record.title) record.title = record.subject+' '+record.level;
  record.end = nominalEnd(record.start,record.subject);
  requireInput(!existing || (!sessionLocked(existing) && reason),'Isi alasan perubahan. Pertemuan yang absensinya sudah berjalan tidak bisa diubah.');
  const roster = sessionRoster(record);
  requireInput(roster.length,'Pilih minimal satu siswa untuk pertemuan ini.');
  requireInput(roster.every(key => db.students.some(item => item.id === key && item.status === 'Aktif') || existing && sessionRoster(existing).includes(key)),
    'Ada peserta yang sudah nonaktif. Hapus dari daftar, lalu simpan lagi.');
  requireInput(validDate(record.date) && record.date <= addDays(localToday(),364) && sessionTimes(record).start > Date.now(),
    'Tanggal dan jam pertemuan harus setelah sekarang dan paling jauh satu tahun ke depan.');
  if (syncWeeklySchedules(record.date)) save();
  validateSession(record,key);
  if (existing) {
    const before = datedSession(existing)+' · '+sessionLevel(existing)+' · '+sessionShift(existing)+' · '+existing.room+' · '+showName('tutors',existing.tutor);
    const previous = {...existing};
    const after = datedSession(record)+' · '+sessionLevel(record)+' · '+sessionShift(record)+' · '+record.room+' · '+showName('tutors',record.tutor);
    requireInput(before !== after || previous.student !== record.student || previous.title !== record.title || previous.subject !== record.subject || previous.level !== record.level,'Belum ada yang berubah. Ganti tanggal, jam, ruang, atau pengajar dulu, lalu simpan.');
    db.changes.unshift({id:id(),session:key,date:localToday(),before,after,reason,admin:actorName()});
    const message = record.title+' dijadwal ulang ke '+datedSession(record);
    notify(record,message);
    if (previous.tutor !== record.tutor || previous.student !== record.student) notify(previous,previous.title+' mengalami pergantian penugasan.');
  }
  if (existing) {
    Object.assign(record,{weeklyWeek:existing.weeklyWeek,weeklySlot:existing.weeklySlot});
  }
  const rule = existing?.attendancePlan ?? group?.qr;
  record.attendancePlan = newQrPlan(rule?.before,rule?.after);
  for (const student of roster) enrollProgram(pick('students',student),record.subject);
  const saved = upsert(db.sessions,key,record);
  if (!existing) {
    state.date = record.date;
    notify(saved,'Pertemuan '+saved.title+' ditambahkan pada '+datedSession(saved));
  }
  auditAndRender(existing ? 'Perubahan jadwal disimpan.' : 'Pertemuan ditambahkan.','calendar-days');
}
function submitCover(data,key) {
  const session = getSession(key);
  requireInput(session && !attendanceStarted(session) && data.reason,'Isi alasan pergantian. Pengajar tidak bisa diganti setelah absensi pertemuan dibuka.');
  requireInput(data.substitute !== session.tutor,'Pilih pengajar pengganti yang berbeda.');
  const record = {...session,tutor:data.substitute};
  validateSession(record,key);
  if (session.attendancePlan) session.attendancePlan = newQrPlan(session.attendancePlan.before,session.attendancePlan.after);
  db.covers.unshift({id:id(),session:key,tutor:session.tutor,substitute:data.substitute,date:session.date,reason:data.reason,admin:actorName()});
  db.extras.filter(item => item.session === key).forEach(item => {item.tutor = data.substitute;});
  notify(session,'Penugasan '+session.title+' dialihkan ke pengajar pengganti.');
  session.tutor = data.substitute;
  notify(session,'Kamu ditugaskan mengajar '+session.title+' · '+datedSession(session));
  auditAndRender('Pengajar pengganti ditugaskan.','repeat-2');
}
function submitExtra(data,key) {
  const session = getSession(key);
  const bill = Number(data.bill);
  const minutes = Number(data.minutes);
  requireInput(session && !session.cancellation && activeRoster(session).includes(data.student) && Number.isInteger(minutes) && minutes > 0 && Number.isInteger(bill) && bill >= 0 && data.reason,'Isi durasi extra (lebih dari 0 menit), alasan, dan biaya (boleh 0). Siswa harus peserta pertemuan ini.');
  requireInput(!db.payroll[session.date.slice(0,7)],'Penggajian periode ini sudah final.');
  requireInput(!movesInto(session,data.student)?.minutes,'Extra reschedule dicatat otomatis setelah siswa scan QR selesai dari akunnya.');
  const invoice = db.invoices.find(item => item.student === data.student && item.period === session.date.slice(0,7));
  if (bill && invoice) invoice.total += bill;
  else if (bill) createBillingInvoices([data.student],{period:session.date.slice(0,7),due:addDays(localToday(),14),total:bill,kind:'special'});
  db.extras.unshift({id:id(),session:key,student:data.student,tutor:session.tutor,date:session.date,minutes,bill,reason:data.reason,approver:actorName()});
  state.period = session.date.slice(0,7);
  auditAndRender('Extra jam dicatat.'+(bill ? invoice ? ' Biaya ditambahkan ke tagihan '+monthLabel(invoice.period)+'.' : ' Tagihan biaya khusus dibuat otomatis.' : ''),'timer');
}
function submitPoints(data) {
  requireInput(data.reason,'Isi alasan perubahan poin.');
  const amount = Number(data.amount)*(data.direction === 'minus' ? -1 : 1);
  requireInput(Number.isInteger(amount) && amount !== 0 && pointsBalance(data.student)+amount >= 0,'Jumlah poin harus valid dan saldo tidak boleh kurang dari nol.');
  const {direction,...record} = data;
  upsert(db.points,'',{...record,amount,admin:actorName()});
  auditAndRender('Transaksi poin dicatat.','star');
}
function submitInvoice(data) {
  return withBillingWrite(() => {
    const terms = invoiceTerms(data);
    requireInput(db.students.some(item => item.id === data.student && item.status === 'Aktif'),'Pilih siswa aktif untuk tagihan.');
    requireInput(!db.invoices.some(item => item.student === data.student && billingMatch(item,terms)),'Siswa ini sudah memiliki tagihan untuk periode tersebut.');
    createBillingInvoices([data.student],terms);
    updateBillingList(terms.period);
    auditAndRender('Tagihan dibuat untuk '+showName('students',data.student)+'.','receipt');
  });
}
async function submitPayment(data,key) {
  const actor = billingActor();
  requireInput(paymentMethods.includes(data.method) && validDate(data.date) && validSessionTime(data.time ?? ''),
    'Isi tanggal, jam pembayaran, dan metode pembayaran.');
  const proof = requiresPaymentImage(data.method) ? await preparePaymentImage(data.proof) : '';
  return withBillingWrite(() => {
    requireInput(billingActor() === actor,'Buka kembali pembayaran dari akun yang sama.');
    const invoice = db.invoices.find(item => item.id === key);
    const amount = Number(data.amount);
    requireInput(invoice && Number.isSafeInteger(amount) && amount > 0 && amount <= invoice.total-moneyPaid(invoice),'Nominal harus lebih dari 0 dan tidak melebihi sisa tagihan'+(invoice ? ' ('+rupiah(invoice.total-moneyPaid(invoice))+')' : '')+'.');
    requireInput(data.method !== 'Tunai' || data.admin,'Isi nama admin yang menerima pembayaran tunai.');
    const payment = {amount,date:data.date,time:data.time,method:data.method,note:'',admin:data.method === 'Tunai' ? data.admin.slice(0,65) : actorName(),
      program:paymentProgram(invoice),...(proof ? {proof} : {})};
    invoice.payments.push(payment);
    const message = 'Pembayaran dicatat · '+studentRecord(invoice);
    activity(message,'wallet');
    try {
      localStorage.setItem(DB_KEY,JSON.stringify(db));
    } catch {
      invoice.payments.pop();
      db.activity.shift();
      throw new Error('Pembayaran belum tersimpan karena penyimpanan browser penuh atau dibatasi.');
    }
    dismiss();
    render(false);
    toast(message);
  });
}
const backupArrays = ['students','tutors','sessions','attendance','invoices','applicants','points','changes','covers','extras','notifications','activity'];
const shape = {
  employees:{name:'s',position:'s',started:'d',contact:'s',status:'s'},
  students:{name:'s',grade:'s',program:'s',parent:'s',school:'s',contact:'s',joined:'d',status:'s'},
  tutors:{name:'s',subject:'s',started:'d',availability:'s',contact:'s',position:'s',status:'s'},
  sessions:{title:'s',subject:'s',tutor:'s',student:'s',date:'d',start:'s',end:'s',room:'s'},
  attendance:{type:'s',person:'s',session:'s',date:'d',time:'s',status:'s',source:'s',corrections:'a'},
  invoices:{student:'s',period:'m',total:'n',due:'d',payments:'a'},
  applicants:{name:'s',grade:'s',program:'s',school:'s',parent:'s',contact:'s',date:'d',status:'s',note:'s'},
  points:{student:'s',amount:'n',date:'d',reason:'s',admin:'s'},
  changes:{session:'s',date:'d',before:'s',after:'s',reason:'s',admin:'s'},
  covers:{session:'s',tutor:'s',substitute:'s',date:'d',reason:'s'},
  extras:{session:'s',student:'s',tutor:'s',date:'d',minutes:'n',reason:'s',approver:'s',bill:'n'},
  notifications:{text:'s',date:'d',tutor:'s',student:'s'},
  activity:{text:'s',icon:'s',date:'d'},
};
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(dateAt(value).valueOf()) && dateAt(value).toISOString().slice(0,10) === value;
const validMonth = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const hasType = (item,type) => ({s:() => typeof item === 'string',d:() => validDate(item),a:() => Array.isArray(item),m:() => validMonth(item),n:() => Number.isSafeInteger(item),b:() => typeof item === 'boolean'})[type]();
const matchesShape = (item,fields) => item && Object.entries(fields).every(([field,type]) => hasType(item[field],type));
const allowedSymbols = new Set(['scan-line','wallet','user-round-plus','user-round','graduation-cap','calendar-days','repeat-2','timer','clipboard-check','star','receipt','banknote','database-backup','contact-round']);
function validBackup(restored) {
  if (!restored || !restored.rates || !restored.payroll) return false;
  if (restored.expenses !== undefined && (!Array.isArray(restored.expenses) || !restored.expenses.every(item =>
    matchesShape(item,{id:'s',date:'d',time:'s',kind:'s',amount:'n',description:'s',actor:'s',tutor:'s'}) &&
    reportExpenseTypes.includes(item.kind) && validSessionTime(item.time) && item.amount > 0 &&
    (item.kind !== 'Honor Pengajar' || restored.tutors?.some(tutor => tutor.id === item.tutor))))) return false;
  if (restored.admins !== undefined && (!Array.isArray(restored.admins) ||
    !restored.admins.every(item => matchesShape(item,{id:'s',name:'s',email:'s',status:'s',created:'d'}) && ['Aktif','Dicabut'].includes(item.status)) ||
    new Set(restored.admins.map(item => item.id)).size !== restored.admins.length ||
    new Set(restored.admins.map(item => item.email.toLowerCase())).size !== restored.admins.length)) return false;
  if (!backupArrays.every(key => Array.isArray(restored[key]) && restored[key].every(item =>
    matchesShape(item,shape[key]) && (!['notifications','activity'].includes(key) ? typeof item.id === 'string' : true)))) return false;
  if (restored.employees !== undefined && (!Array.isArray(restored.employees) || !restored.employees.every(item =>
    matchesShape(item,shape.employees) && typeof item.id === 'string'))) return false;
  if (![...restored.students,...restored.applicants].every(item => item.programs === undefined || Array.isArray(item.programs) && item.programs.length > 0 && item.programs.every(program => subjects.includes(program)))) return false;
  if (!restored.students.every(item => item.subjectDetails === undefined || item.subjectDetails &&
    typeof item.subjectDetails === 'object' && !Array.isArray(item.subjectDetails) &&
    Object.entries(item.subjectDetails).every(([subject,details]) => subjects.includes(subject) &&
      details && schoolGrades[details.level]?.includes(details.schoolGrade)))) return false;
  if (!restored.tutors.every(item => item.subjects === undefined || Array.isArray(item.subjects) && item.subjects.length &&
    item.subjects.every(subject => subjects.includes(subject)))) return false;
  if (!restored.invoices.every(item => item.payments.every(payment => matchesShape(payment,{amount:'n',date:'d',method:'s',note:'s'}) &&
    (payment.proof === undefined || paymentImage(payment.proof))))) return false;
  if (!restored.attendance.every(item => item.corrections.every(change => matchesShape(change,{date:'d',admin:'s',before:'s',after:'s',reason:'s'})))) return false;
  if (!validSavedPayrollRates(restored.rates)) return false;
  if (Array.isArray(restored.payroll) || typeof restored.payroll !== 'object') return false;
  if (!Object.entries(restored.payroll).every(([period,item]) => validMonth(period) && matchesShape(item,{date:'d',rows:'a'}) &&
    item.rows.every(row => matchesShape(row,{id:'s',name:'s',subject:'s',senior:'b',day:'n',night:'n',extra:'n',total:'n'}) &&
      (!usesAttendanceRates(item.rates) || matchesShape(row,{extraFee:'n',meetings:'a'}) &&
        row.meetings.every(meeting => matchesShape(meeting,{id:'s',date:'d',title:'s',category:'s',senior:'b',present:'n',fee:'n'}) &&
          (meeting.rate === null || validPayrollRate(meeting.rate))))))) return false;
  return validClasses(restored) && validAttendanceExtensions(restored) && restored.activity.every(item => allowedSymbols.has(item.icon));
}
async function restoreBackup(data) {
  const file = data.backup;
  requireInput(file.size > 0 && file.size < 5000000,'Pilih file cadangan JSON Himawari berukuran kurang dari 5 MB.');
  let parsed;
  try { parsed = JSON.parse(await file.text()); } catch { throw new Error('Berkas cadangan bukan JSON yang valid.'); }
  requireInput(parsed?.version === 1 && validBackup(parsed.data),'Format cadangan belum sesuai dengan versi demo ini.');
  requireInput(isOwner(),'Pemulihan data hanya tersedia untuk Owner.');
  const restored = parsed.data;
  showDialog('Periksa dampak pemulihan','Simpan cadangan data saat ini sebelum mengganti isi demo.',
    definition([['Siswa',db.students.length+' → '+restored.students.length],['Pertemuan',db.sessions.length+' → '+restored.sessions.length],
      ['Tagihan',db.invoices.length+' → '+restored.invoices.length]])+
    dialogActions(button('Cadangkan dan pulihkan','database-backup','restore-confirm','primary')));
  dialog.querySelector('[data-action="restore-confirm"]').addEventListener('click',() => {
    if (!isOwner()) return;
    const current = db;
    downloadBackup();
    db = {...restored,rates:normalizePayrollRates(restored.rates),admins:restored.admins ?? demoAdmins(),employees:restored.employees ?? [],moves:restored.moves ?? []};
    try {
      completeRestore();
    } catch (error) {
      db = current;
      toast(error.message || 'Cadangan belum dapat dipulihkan.',true);
    }
  },{once:true});
}

function completeRestore() {
  addAgendaExamples(db);
  initializeQrSchedules(db);
  settleRoomAttendance();
  state.reportStudent = db.students[0]?.id || '';
  auditAndRender('Cadangan berhasil dipulihkan.','database-backup',true);
}

const ownerManagement = new Set([
  'admin-form','admin-add','admin-access-form','admin-access','assign-applicant',
  'tutor-form','tutor-detail','tutor','employee-form','employee-detail','employee','staff-export','staff-pdf',
  'report-expense','rates-form','rates','payroll-final','finalize','backup-export','backup-form','restore',
  'reset-dialog','reset',
]);
const canUseManagement = action => ownerManagement.has(action) ? isOwner() : canEdit();
const managementForms = {
  'invoice-bulk-review':submitBulkInvoiceReview,
  'student-leave':submitStudentLeave,
  'report-expense':submitReportExpense,
  'cancel-session':submitSessionCancellation,
  'invoice-bulk-publish':publishBillingBatch,
  'admin-add':submitAdmin,
  'admin-access':submitAdminAccess,
  'place-student':submitPlaceStudent,
  'assign-applicant':submitAssignApplicant,
  'class-create':submitClass,
  'choose-class-plan':data => classPlanForm(data.classId),
  'class-roster':submitClassRoster,
  'class-plan':submitClassPlan,
  'class-plan-publish':publishClassPlan,
  'class-settings':submitClassSettings,
  'class-revise':submitClassRevision,
  'student-subject':submitStudentSubject,
  'class-admit':submitClassAdmission,
  'move-source':data => studentMoveForm(data.session),
  'move-student':submitStudentMove,
  roster:submitSessionRoster,
  student:submitStudent,applicant:submitApplicant,tutor:submitTutor,employee:submitEmployee,session:submitSession,cover:submitCover,
  extra:submitExtra,'qr-plan':submitQrPlan,'attendance-correction':submitAttendanceCorrection,points:submitPoints,invoice:submitInvoice,payment:submitPayment,restore:restoreBackup,
  review:(data,key) => {
    const item = db.applicants.find(entry => entry.id === key);
    requireInput(item && ['Menunggu','Ditinjau'].includes(item.status),'Pendaftaran sudah diproses.');
    requireInput(['Menunggu','Ditinjau','Ditolak'].includes(data.status),'Pilih status pendaftaran yang valid.');
    Object.assign(item,{status:data.status,note:data.note});
    auditAndRender('Status pendaftaran diperbarui.','user-round-plus');
  },
  rates:data => {
    const rateKeys = [...payrollRateKeys,'extra'];
    const rates = Object.fromEntries(rateKeys.map(key => [key,Number(data[key])]));
    requireInput(rateKeys.every(key => data[key] && validPayrollRate(rates[key]) && rates[key] <= MAX_PAYROLL_RATE),'Masukkan nominal tarif yang valid.');
    db.rates = rates;
    auditAndRender('Tarif penggajian diperbarui.','banknote',true);
  },
  'select-session':(data,key) => ({extra:extraForm,cover:coverForm,move:item => sessionForm(item,true)})[key]?.(getSession(data.session)),
};
const processingForms = new WeakSet();
async function handleSubmit(event) {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  if (processingForms.has(form)) return;
  const lastError = form.querySelector('[data-form-error]');
  if (lastError) lastError.hidden = true;
  const data = Object.fromEntries(Array.from(new FormData(form),([key,value]) => [key,typeof value === 'string' ? value.trim() : value]));
  const action = form.dataset.form;
  const submit = form.querySelector('button[type="submit"]');
  processingForms.add(form);
  if (submit) submit.disabled = true;
  try {
    if (['student','applicant','public-admission-review'].includes(action)) data.programs = new FormData(form).getAll('programs');
    if (action === 'public-admission-review') return reviewPublicAdmission(data);
    if (action === 'self-move' && state.role === 'student') return await submitStudentMove(data,form.dataset.key);
    if (!canUseManagement(action)) return formError('Akun ini tidak memiliki akses untuk menyimpan perubahan.',form);
    if (action === 'tutor') data.subjects = new FormData(form).getAll('subjects');
    if (['session','roster','class-roster'].includes(action)) data.students = new FormData(form).getAll('students');
    const submitAction = () => {
      requireInput(canUseManagement(action),'Akun ini tidak memiliki akses untuk menyimpan perubahan.');
      return managementForms[action]?.(data,form.dataset.key || '');
    };
    if (['admin-add','admin-access','assign-applicant','class-admit','place-student','student-subject','class-revise','class-plan','class-plan-publish',
        'class-roster','class-settings','class-create','review','cover','session','attendance-correction','student-leave','cancel-session','report-expense','rates'].includes(action)) await withLatestDemoData(submitAction);
    else await submitAction();
  } catch (error) {
    formError(error.message || 'Data belum dapat disimpan.',form);
  } finally {
    processingForms.delete(form);
    if (submit?.isConnected) submit.disabled = false;
  }
}
const pick = (collection,key) => db[collection].find(item => item.id === key);
const managementActions = {
  'admin-form':adminForm,
  'admin-access-form':adminAccessForm,
  'class-form':classForm,
  'class-detail':classDetail,
  'class-roster':classRosterForm,
  'class-plan':key => classPlanForm(key),
  'class-settings':classSettings,
  'class-revise':classReviseForm,
  'student-subject':studentSubjectForm,
  'class-plan-edit':() => {
    const form = dialog.querySelector('[data-form="class-plan-publish"]');
    if (form) {
      const {reviewed,...draft} = Object.fromEntries(new FormData(form));
      classPlanForm(form.dataset.key,draft);
    }
  },
  'student-form':key => studentForm(pick('students',key)),
  'student-detail':key => studentDetail(pick('students',key)),
  'place-student':key => placeStudentForm(key),
  'assign-applicant':assignApplicantForm,
  'applicant-form':applicantForm,
  'applicant-detail':key => applicantDetail(pick('applicants',key)),
  'activate-form':key => activateForm(pick('applicants',key)),
  'applicant-review':key => {
    const item = pick('applicants',key);
    if (item) formDialog('Tinjau Pendaftaran',clean(item.name),'review',selectField('status','Status',['Menunggu','Ditinjau','Ditolak'],item.status)+notesField('note','Catatan',item.note,true),{key});
  },
  'tutor-form':key => tutorForm(pick('tutors',key)),
  'tutor-detail':key => tutorDetail(pick('tutors',key)),
  'employee-form':key => employeeForm(pick('employees',key)),
  'employee-detail':key => employeeDetail(pick('employees',key)),
  'staff-export':() => exportSheet(staffData(),'Himawari-data-tutor'),
  'staff-pdf':() => exportPDF(staffData(),'Himawari-data-tutor','Daftar tutor'),
  'session-form':() => sessionForm(),
  'schedule-class':assignMeetingForm,
  'move-form':key => sessionForm(getSession(key),true),
  'move-select':() => selectSession('move'),
  'move-student-form':studentMoveForm,
  'roster-form':key => sessionRosterForm(getSession(key)),
  'cover-form':key => coverForm(getSession(key)),
  'cancel-session':cancelSessionForm,
  'cover-select':() => selectSession('cover'),
  'change-menu':() => showDialog('Catat perubahan jadwal','Pilih jenis perubahan. Jadwal di akun pengajar dan siswa ikut diperbarui.',
    `<div class="choice-list">${[
      ['calendar-clock','Ubah jadwal satu pertemuan','Ganti tanggal, jam, atau ruang untuk semua peserta.','move-select'],
      ['repeat-2','Reschedule','Satu siswa ikut pertemuan lain sebagai pengganti.','move-student-form'],
      ['graduation-cap','Tunjuk pengajar pengganti','Pengajar lain mengisi satu pertemuan.','cover-select'],
      ['timer','Catat extra jam','Tambahan waktu belajar di luar durasi reguler.','extra-select'],
    ].map(([symbol,label,caption,action]) => `<button type="button" class="choice-row" data-action="${action}">${tile(symbol)}<span><strong>${label}</strong><small>${caption}</small></span>${icon('chevron-right')}</button>`).join('')}</div>`),
  'extra-form':key => extraForm(getSession(key)),
  'extra-select':() => selectSession('extra'),
  'qr-plan-form':qrPlanDialog,
  'attendance-correction':attendanceCorrectionForm,
  'student-leave':studentLeaveForm,
  'report-expense':reportExpenseForm,
  'point-form':pointForm,
  'invoice-bulk-form':() => bulkInvoiceForm(),
  'invoice-bulk-edit':() => bulkInvoiceForm(billingBatch),
  'invoice-form':invoiceForm,
  'pay-form':key => payForm(pick('invoices',key)),
  'rates-form':ratesForm,
  'payroll-rates':viewPayrollRates,
  'payroll-detail':payrollDetail,
  'payroll-final':payrollFinal,
  finalize:finalizePayroll,
  'payroll-export':() => exportSheet(payrollData(),'Himawari-penggajian'),
  'payroll-pdf':() => exportPDF(payrollData(),'Himawari-penggajian'),
  'report-export':() => {
    if (state.page === 'reports' && isOwner()) return exportOwnerReport(state.period);
    const report = getReport();
    if (report) exportSheet(report,state.page === 'parent-reports' ? 'Himawari-laporan-orang-tua' : 'Himawari-laporan-owner');
  },
  'report-pdf':() => {
    const report = getReport();
    if (report) exportPDF(report,state.page === 'parent-reports' ? 'Himawari-laporan-orang-tua' : 'Himawari-laporan-owner');
  },
  'backup-export':downloadBackup,
  'backup-form':backupForm,
  'reset-dialog':() => showDialog('Reset Data Demo','Semua perubahan di browser ini akan diganti dengan data awal.',
    dialogActions(button('Reset data demo','rotate-ccw','reset','danger'))),
  reset:() => {
    db = addAgendaExamples(demoSeed());
    addWeeklyDemoClasses(db);
    addCampusDemo(db);
    updateDemoTutorSchedules(db);
    syncWeeklySchedules();
    initializeQrSchedules(db);
    state.reportStudent = db.students[0].id;
    auditAndRender(null);
    toast('Data demo kembali ke kondisi awal.');
  },
};
const generalActions = {
  sidebar:() => {state.sidebar = !state.sidebar;refreshChrome();icons();},
  'close-sidebar':() => {state.sidebar = false;refreshChrome();icons();},
  profile:() => togglePopover('profile'),
  'profile-details':profileDetails,
  'sign-out':signOut,
  notifications:() => togglePopover('notifications'),
  'mark-read':() => {state.unread = false;byId('unread-dot').hidden = true;},
  'notice-item':key => showDialog('Notifikasi','',`<p>${clean(key)}</p>${dialogActions()}`),
  dismiss:() => dismiss(),
  demo:demoDialog,
  role:changeRole,
  'demo-accounts':demoAccountPicker,
  'demo-account':changeDemoAccount,
  search:openSearch,
  'search-route':(_key,el) => {dismiss();if (el.getAttribute('href') === location.hash) viewFromHash();},
  'analytics-period':key => {
    if (state.role !== 'owner' || !validMonth(key)) return;
    state.period = key;
    state.analyticsPeriod = key;
    render(false);
    main.querySelector('.finance-group[aria-pressed="true"]')?.focus({preventScroll:true});
  },
  'enroll-again':() => {
    state.enrollmentReceipt = null;
    render(false);
    byId('form-enrollment-title')?.focus();
  },
  paginate:key => {state.pageIndex += Number(key);render(false);},
  tab:key => {Object.assign(state,{tab:key,pageIndex:0,q:'',filter:'',attendanceFocus:''});render(false);},
  week:key => {state.date = addDays(state.date,Number(key));state.pageIndex = 0;render(false);},
  'choose-date':key => {state.date = key;state.pageIndex = 0;render(false);},
  'clear-date':() => {state.dateOnly = false;state.pageIndex = 0;render(false);},
  'session-detail':key => sessionDetail(getSession(key)),
  'class-members':classMembersDetail,
  'session-attendance':key => sessionAttendanceDetail(getSession(key)),
  'invoice-detail':key => invoiceDetail(pick('invoices',key)),
  'receipt-detail':(key,el) => receiptDetail(pick('invoices',key),Number(el.dataset.index)),
  'receipt-print':(key,el) => {
    const invoice = pick('invoices',key);
    if (!canViewInvoice(invoice)) return;
    const index = Number(el.dataset.index);
    const data = paymentReceipt(invoice,index);
    if (data) printData({title:'Bukti Pembayaran',headers:['Keterangan','Detail'],rows:data,proof:invoice.payments[index].proof},monthLabel(invoice.period));
  },
  'personal-preview':previewPersonalAttendance,
  'self-move-form':key => { if (state.role === 'student') studentMoveForm(key); },
  'personal-qr':openPersonalQr,
  'personal-camera':startPersonalCamera,
};
function togglePopover(key) {
  state.popover = state.popover === key ? '' : key;
  refreshPopover();
  icons();
}
function handleAction(event) {
  const target = event.target.closest('[data-action]');
  for (const menu of document.querySelectorAll('details.menu[open]')) {
    if (!menu.querySelector('summary').contains(event.target)) menu.open = false;
  }
  if (state.popover && !event.target.closest('.header-actions')) {
    state.popover = '';
    refreshPopover();
  }
  if (state.sidebar && event.target.closest('.nav-link, .brand')) {
    state.sidebar = false;
    document.body.classList.remove('sidebar-open');
    document.querySelector('.menu-toggle').setAttribute('aria-expanded','false');
  }
  if (!target || target.disabled) return;
  const {action,key=''} = target.dataset;
  if (Object.hasOwn(generalActions,action)) generalActions[action](key,target);
  else if (Object.hasOwn(managementActions,action) && canUseManagement(action)) managementActions[action](key,target);
}
