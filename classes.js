const CLASS_PREVIEW_WEEKS = 8;
const classById = key => (db.classes ?? []).find(group => group.id === key);
const classCapacity = level => level === 'UTBK' ? 6 : 12;
const classMatches = (person,group) => person?.status === 'Aktif' && programsFor(person).includes(group.subject) && studentFitsLevel(person,group.level);
const classSessions = group => db.sessions.filter(session => session.classId === group.id).sort(bySchedule);
const isEditableClassSession = session => !sessionLocked(session) && roomNow(session) < (roomGate(session)?.opened ?? sessionTimes(session).start);
const classSlotDays = [[0,'Senin'],[1,'Selasa'],[2,'Rabu'],[3,'Kamis'],[4,'Jumat'],[5,'Sabtu'],[6,'Minggu']];

function upcomingClassSessions() {
  const upcoming = new Map();
  for (const session of db.sessions) {
    if (!session.classId || sessionTimes(session).end <= Date.now()) continue;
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
  const canLoadSample = !db.scaleDemoLoaded && db.students.length < 500;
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
          chip(group.students.length+'/'+group.capacity+' siswa',group.students.length === group.capacity ? 'amber' : 'blue'),
          clean(classTutorNames(group)),group.weekly?.issue ? chip('Pola perlu dicek','amber') :
            next ? clean(datedSession(next))+' WIB' : 'Belum dijadwalkan',
          openButton(needsClassSchedule(group,upcoming) ? 'Atur jadwal' : 'Kelola kelas',needsClassSchedule(group,upcoming) ? 'class-plan' : 'class-detail',group.id)];
      }) : `<div class="class-empty">${empty('Belum ada kelas','Buat kelas pertama untuk menyimpan peserta dan jadwal bersama.')}
        ${button('Buat kelas','plus','class-form','primary')}
        ${canLoadSample ? button('Muat contoh 500 siswa','users-round','class-demo','soft') : ''}</div>`}
    </section>
    ${groups.length && canLoadSample ? `<div class="class-demo-footer">${button('Muat contoh 500 siswa','users-round','class-demo','small')}</div>` : ''}`;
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
    selectField('level','Jenjang',[['','Pilih jenjang'],...sessionLevels])+
    textField('name','Nama kelas (opsional)','',{optional:true,attrs:'maxlength="65" placeholder="Otomatis dari program dan jenjang"'})+
    selectField('tutor','Pengajar',[['','Pilih pengajar'],...tutorOptions(subjects[0],true)])+
    numberField('capacity','Kapasitas',12,1,40),{label:'Simpan dan pilih siswa',
    footer:'<p>Kelas reguler biasanya 10–12 siswa. UTBK biasanya 3–6 siswa.</p>'});
  const form = dialog.querySelector('form');
  const {subject,level,tutor,capacity} = form.elements;
  subject.addEventListener('change',() => {
    if (subject.value === 'Persiapan UTBK') {
      level.value = 'UTBK';
      capacity.value = classCapacity('UTBK');
    }
    tutor.innerHTML = optionList([['','Pilih pengajar'],...tutorOptions(subject.value,true)],tutor.value);
  });
  level.addEventListener('change',() => {capacity.value = classCapacity(level.value);});
}
function submitClass(data) {
  const capacity = Number(data.capacity);
  requireInput(subjects.includes(data.subject) && sessionLevels.includes(data.level),'Pilih program dan jenjang.');
  requireInput((data.subject === 'Persiapan UTBK') === (data.level === 'UTBK'),'Pilih Persiapan UTBK untuk kelas jenjang UTBK.');
  requireInput(Number.isInteger(capacity) && capacity >= 1 && capacity <= 40,'Kapasitas kelas harus 1–40 siswa.');
  requireInput(tutorOptions(data.subject,true).some(([key]) => key === data.tutor),'Pilih pengajar aktif yang mengampu program ini.');
  const group = {id:id(),name:data.name || data.subject+' '+data.level,subject:data.subject,level:data.level,tutor:data.tutor,capacity,students:[]};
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
  const sessions = classSessions(group);
  const upcoming = sessions.filter(session => sessionTimes(session).end > Date.now());
  showDialog(clean(group.name),clean(group.subject)+' · '+clean(group.level),
    definition([['Pengajar',showName('tutors',group.tutor)],['Anggota tetap',group.students.length+' dari '+group.capacity+' siswa'],
      ['Pertemuan mendatang',upcoming.length],['Jadwal hingga',sessions.length ? formatDate(sessions.at(-1).date) : 'Belum dijadwalkan']])+
    `<div class="actions start">${button('Kelola siswa','users-round','class-roster','soft',`data-key="${clean(key)}"`)}
      ${button(group.pattern ? 'Ubah pola pasca-try out' : 'Atur pola mingguan','calendar-days','class-plan','primary',`data-key="${clean(key)}"`)}
      ${button('Pengaturan kelas','settings-2','class-settings','small',`data-key="${clean(key)}"`)}</div>
    ${group.pattern ? `<h3 class="dialog-subheading">Pola mingguan</h3>
      ${table(['Hari','Jam','Shift','Ruang','Pengajar'],group.pattern.map(slot => [
        classSlotDays[slot.day][1],clean(slot.start+'–'+nominalEnd(slot.start,group.subject)+' WIB'),clean(slot.shift),clean(slot.room),clean(showName('tutors',slot.tutor || group.tutor))
      ]))}
      ${group.weekly?.tryoutDate ? `<p>Try out Himawari ${formatDate(group.weekly.tryoutDate)} · Pola baru berlaku ${formatDate(group.weekly.from)}.</p>` : ''}` : ''}
    ${group.weekly?.issue ? `<div class="inline-note error">${clean(group.weekly.issue)}</div>` : ''}
    <h3 class="dialog-subheading">Pertemuan berikutnya</h3>${upcoming.length ? table(['Hari / jam','Shift','Ruang','Aksi'],upcoming.slice(0,4).map(item => [
      clean(datedSession(item)),clean(sessionShift(item)),clean(item.room),openButton('Detail','session-detail',item.id)
    ])) : empty('Belum ada pertemuan','Atur dua pertemuan mingguan untuk mulai.') }${dialogActions()}`);
}
function classSettings(key) {
  const group = classById(key);
  if (!group) return;
  const qr = group.qr ?? {before:10,after:20};
  formDialog('Pengaturan Kelas',clean(group.name),'class-settings',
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
  const minimum = Math.max(1,group.students.length,...slots.map(item => activeRoster(item).length));
  requireInput(Number.isInteger(capacity) && capacity >= minimum && capacity <= 40,'Kapasitas harus '+minimum+'–40 agar semua peserta tetap tertampung.');
  Object.assign(group,{name:data.name,capacity,qr});
  for (const slot of slots) {
    slot.title = group.name;
    if (roomGate(slot)?.opened > Date.now() && !slot.attendancePlan?.previewStarted) slot.attendancePlan = newQrPlan(qr.before,qr.after);
  }
  auditAndRender('Pengaturan kelas diperbarui.','calendar-days');
  classDetail(key);
}
function classRosterForm(key) {
  const group = classById(key);
  if (!group) return;
  const eligible = db.students.filter(student => classMatches(student,group) || group.students.includes(student.id))
    .sort((a,b) => a.name.localeCompare(b.name,'id'));
  const choices = eligible.map(student => `<label class="roster-choice" data-roster-name="${clean((student.name+' '+student.grade).toLowerCase())}">
    <input type="checkbox" name="students" value="${clean(student.id)}" ${group.students.includes(student.id) ? 'checked' : ''}>
    <span>${clean(student.name)}</span><small>${clean(student.grade)}${student.status !== 'Aktif' ? ' · Nonaktif' : ''}</small></label>`).join('');
  formDialog('Kelola Siswa',clean(group.name),'class-roster','',{key,label:'Simpan siswa',
    before:`<label class="field">Cari siswa<input type="search" id="class-roster-search" placeholder="Nama atau kelas sekolah"></label>
      <div class="inline-note" id="class-roster-count" aria-live="polite">${group.students.length}/${group.capacity} siswa dipilih</div>
      <div class="roster-list" id="class-roster-options">${choices || '<p>Belum ada siswa aktif untuk program dan jenjang ini.</p>'}</div>
      <p>Daftar baru berlaku untuk pertemuan mendatang yang QR-nya belum aktif dan belum punya reschedule siswa.</p>`});
  const form = dialog.querySelector('form');
  const search = byId('class-roster-search');
  search.addEventListener('input',() => {
    const query = search.value.toLowerCase().trim();
    form.querySelectorAll('[data-roster-name]').forEach(item => {item.hidden = !item.dataset.rosterName.includes(query);});
  });
  form.addEventListener('change',() => {
    byId('class-roster-count').textContent = new FormData(form).getAll('students').length+'/'+group.capacity+' siswa dipilih';
  });
}
function validateClassRoster(group,students) {
  requireInput(students.length <= group.capacity,'Kelas hanya memuat '+group.capacity+' siswa.');
  requireInput(students.every(key => classMatches(db.students.find(item => item.id === key),group)),
    'Pilih siswa aktif dengan program dan jenjang yang sesuai.');
}
function applyClassRoster(group,students) {
  const slots = classSessions(group).filter(isEditableClassSession);
  const proposed = new Map(slots.map(session => [session.id,{...session,student:students[0] ?? '',students:[...students]}]));
  requireInput(students.length || !slots.length,'Sisakan minimal satu siswa untuk kelas dengan jadwal mendatang.');
  const pool = db.sessions.map(session => proposed.get(session.id) ?? session);
  for (const slot of proposed.values()) validateSession(slot,slot.id,true,pool);
  group.students = students;
  for (const session of slots) Object.assign(session,proposed.get(session.id));
}
function submitClassRoster(data,key) {
  const group = classById(key);
  requireInput(group,'Kelas belum ditemukan.');
  const students = [...new Set(data.students)];
  validateClassRoster(group,students);
  applyClassRoster(group,students);
  auditAndRender('Daftar siswa kelas diperbarui.','calendar-days');
  if (classSessions(group).length) classDetail(key);
  else classPlanForm(key);
}
function classPlanForm(key, draft = {}) {
  const group = classById(key);
  if (!group) return;
  if (!group.students.length) return classRosterForm(key);
  const start = weekStart(addDays(localToday(),7));
  const defaults = group.pattern ?? [];
  const qr = group.qr ?? {before:10,after:20};
  const teachers = tutorOptions(group.subject,true);
  const slotFields = [0,1].map(i =>
    `<fieldset class="class-slot-field"><legend>Pertemuan ${i+1}</legend><div class="form-grid">
    ${selectField('day'+i,'Hari',classSlotDays,draft['day'+i] ?? defaults[i]?.day ?? (i ? 3 : 0))}
    ${timeField('start'+i,'Jam mulai',draft['start'+i] ?? defaults[i]?.start ?? '09:00')}
    ${selectField('shift'+i,'Shift',[['','Pilih shift'],...shifts],draft['shift'+i] ?? defaults[i]?.shift)}
    ${textField('room'+i,'Ruang',draft['room'+i] ?? defaults[i]?.room ?? '',{attrs:'maxlength="35"'})}
    ${selectField('tutor'+i,'Pengajar pertemuan',[['','Ikuti pengajar utama'],...teachers],draft['tutor'+i] ?? defaults[i]?.tutor,true)}</div></fieldset>`).join('');
  formDialog(defaults.length ? 'Pola Pasca-Try Out' : 'Atur Pola Mingguan',clean(group.name),'class-plan',
    (defaults.length ? dateField('tryout','Tanggal try out Himawari',draft.tryout ?? '') : '')+
    dateField('date','Mulai berlaku',draft.date ?? start)+
    selectField('tutor','Pengajar utama',teachers,draft.tutor ?? group.tutor),
    {key,label:'Periksa jadwal',footer:slotFields+
      `<p>Durasi ${programMinutes(group.subject)} menit per pertemuan. Pilih Siang untuk jadwal pagi hingga sore atau Malam untuk jadwal malam. Fee mengikuti pilihan ini.</p>
      <p>${defaults.length ? 'Pola baru berlaku setelah tanggal try out. Jadwal sebelum tanggal mulai dan pertemuan yang sudah terkait absensi atau perubahan siswa tetap tersimpan.' :
        'Kedua pertemuan berulang setiap minggu. Jadwal pertemuan berikutnya disiapkan otomatis.'}</p>
      <details class="room-demo"><summary>Atur jam buka dan tutup QR</summary><div class="form-grid">
        ${numberField('before','Buka sebelum mulai (menit)',draft.before ?? qr.before,0,180)}
        ${numberField('after','Tutup setelah mulai (menit)',draft.after ?? qr.after,1,180)}
      </div><p>Satu aturan untuk QR siswa dan pengajar di setiap pertemuan.</p></details>`});
}
function createClassSlots(group,monday,weeks,pattern) {
  return Array.from({length:weeks},(_,week) => pattern.map(({day,start,shift,room,tutor},weeklySlot) => ({
    classId:group.id,title:group.name,subject:group.subject,level:group.level,tutor:tutor || group.tutor,student:group.students[0] ?? '',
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
  requireInput(validDate(data.date) && data.date >= localToday(),'Pilih tanggal berlaku hari ini atau setelahnya.');
  requireInput(!group.pattern || validDate(data.tryout) && data.date > data.tryout,
    'Pola baru mulai berlaku setelah tanggal try out Himawari.');
  validateClassRoster(group,group.students);
  const pattern = [0,1].map(i => ({day:Number(data['day'+i]),start:data['start'+i],shift:data['shift'+i],room:data['room'+i],
    ...(data['tutor'+i] ? {tutor:data['tutor'+i]} : {})}));
  requireInput(pattern.every(slot => Number.isInteger(slot.day) && slot.day >= 0 && slot.day <= 6 &&
    validSessionTime(slot.start) && shifts.includes(slot.shift) && slot.room),
    'Isi hari, jam mulai, shift, dan ruang untuk kedua pertemuan.');
  requireInput(pattern[0].day !== pattern[1].day,'Pilih dua hari yang berbeda untuk jadwal mingguan.');
  const qr = classQrSettings(data);
  const tutor = data.tutor || group.tutor;
  const eligible = new Set(tutorOptions(group.subject,true).map(([id]) => id));
  requireInput(eligible.has(tutor) && pattern.every(slot => !slot.tutor || eligible.has(slot.tutor)),
    'Pilih pengajar aktif yang mengampu program ini.');
  const last = classSessions(group).at(-1)?.date ?? data.date;
  const target = weeklyHorizon(data.date);
  const horizon = last > target ? addDays(weekStart(last),6) : target;
  const retained = db.sessions.filter(session => session.classId !== group.id || session.date < data.date ||
    !isEditableClassSession(session) || db.changes.some(item => item.session === session.id) || db.covers.some(item => item.session === session.id));
  const proposed = {...group,tutor,pattern,qr};
  const slots = draftRecurringSessions(proposed,data.date,horizon,retained)
    .filter(session => sessionTimes(session).start - qr.before*60_000 > Date.now());
  const published = validateRecurringSessions(slots,retained,qr);
  requireInput(published.length,'Pilih tanggal yang menghasilkan pertemuan baru.');
  return {group,tutor,pattern,qr,horizon,retained,published,
    preserved:retained.filter(item => item.classId === key && item.date >= data.date).length};
}
function submitClassPlan(data,key) {
  const plan = prepareClassPlan(data,key);
  const hiddenFields = Object.entries(data).map(([name,value]) => `<input type="hidden" name="${clean(name)}" value="${clean(value)}">`).join('');
  formDialog('Pratinjau jadwal',clean(plan.group.name),'class-plan-publish','',{key,label:'Terbitkan jadwal',before:
    hiddenFields+`<input type="hidden" name="reviewed" value="${clean(planSignature(plan))}">`+
    definition([['Mulai berlaku',formatDate(data.date)],['Pertemuan baru',plan.published.length],['Sesi terdampak yang dipertahankan',plan.preserved],['Siswa di kelas',plan.group.students.length]])+
    table(['Tanggal','Waktu','Ruang','Pengajar'],plan.published.slice(0,4).map(item => [
      formatDate(item.date),clean(displayTime(item)+' WIB · '+sessionShift(item)),clean(item.room),clean(showName('tutors',item.tutor))
    ]))+`<div class="actions start">${button('Kembali dan ubah','arrow-left','class-plan-edit','soft')}</div>`});
}
function planSignature(plan) {
  return JSON.stringify([plan.group.students,plan.qr,plan.preserved,
    plan.published.map(item => [item.date,item.start,item.end,item.room,item.tutor,item.shift])]);
}
function publishClassPlan(data,key) {
  const {group,tutor,pattern,qr,horizon,retained,published,preserved} = prepareClassPlan(data,key);
  requireInput(data.reviewed === planSignature({group,qr,published,preserved}),'Jadwal berubah setelah diperiksa. Tutup pratinjau dan periksa kembali.');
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
    if (item.classId !== group.id || item.date < monday || item.date > through) continue;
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
      validateSession(item,'',true,pool);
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
    new Set(group.students).size === group.students.length && group.students.length <= group.capacity &&
    group.students.every(key => data.students.some(person => person.id === key)) && data.tutors.some(tutor => tutor.id === group.tutor) &&
    (group.qr === undefined || matchesShape(group.qr,{before:'n',after:'n'}) && group.qr.before >= 0 && group.qr.before <= 180 &&
      group.qr.after >= 1 && group.qr.after <= 180) &&
    (group.weekly === undefined || matchesShape(group.weekly,{from:'d',through:'d'}) &&
      group.weekly.through >= addDays(group.weekly.from,-1) &&
      (group.weekly.tryoutDate === undefined || validDate(group.weekly.tryoutDate) && group.weekly.tryoutDate < group.weekly.from) &&
      (group.weekly.issue === undefined || typeof group.weekly.issue === 'string')) &&
    (!group.pattern || Array.isArray(group.pattern) && group.pattern.length === 2 && group.pattern.every(slot =>
      matchesShape(slot,{day:'n',start:'s',shift:'s',room:'s'}) && slot.day >= 0 && slot.day <= 6 && shifts.includes(slot.shift) && validSessionTime(slot.start) &&
      (slot.tutor === undefined || data.tutors.some(tutor => tutor.id === slot.tutor)))));
}

function classDemoDialog() {
  const missing = 500 - db.students.length;
  formDialog('Muat Contoh 500 Siswa','Coba pencarian, jadwal, dan absensi dengan data fiktif.','class-demo','',{
    label:'Muat data contoh',before:`<p>Demo menambahkan ${missing} siswa beserta kelas dan pola jadwal mingguan. Data yang sudah ada tetap tersimpan.</p>`,
  });
}
function demoClassSizes(count,target) {
  if (!count) return [];
  const groups = Math.max(1,Math.round(count/target));
  const base = Math.floor(count/groups);
  return Array.from({length:groups},(_,index) => base + Number(index < count%groups));
}
function loadClassScaleDemo() {
  const missing = 500 - db.students.length;
  requireInput(!db.scaleDemoLoaded && missing > 0,'Data skala demo sudah tersedia.');
  const utbk = Math.round(missing*0.11);
  const groups = [], students = [], sessions = [];
  const date = localToday();
  const monday = weekStart(addDays(date,7));
  const tracks = [
    ['SD','5 SD','Matematika'],['SMP','8 SMP','Matematika'],['SMA/SMK','11 SMA','Bahasa Inggris'],
    ['SD','6 SD','Bahasa Inggris'],['SMP','9 SMP','IPA'],['SMA/SMK','11 SMK','Matematika'],
  ];
  const sizes = [...demoClassSizes(missing-utbk,11),...demoClassSizes(utbk,5)];
  const tutors = Array.from({length:Math.min(8,sizes.length)},(_,index) => ({
    id:id(),name:'Pengajar Contoh '+(index+1),subject:subjects[0],subjects:[...subjects],position:'Tutor',
    started:index%2 ? '2023-02-01' : '2025-06-01',status:'Aktif',contact:'—',availability:'Ikuti jadwal kelas contoh',
  }));
  const first = ['Adel','Adit','Aksa','Anisa','Arka','Aulia','Bayu','Damar','Dewi','Elin','Faris','Hana','Irfan','Kayla','Laras','Mira','Nara','Nisa','Rafi','Rara','Rizki','Safa','Tara','Yoga'];
  const last = ['Pratama','Lestari','Wijaya','Ananda','Kusuma','Permata','Saputra','Wibowo','Hidayat','Safitri','Nugraha','Putri','Utami','Pramesti','Raharja','Ramadhan','Santoso','Pertiwi','Maulana','Nirmala','Cahyani'];
  let regularLeft = missing-utbk;
  for (const [index,size] of sizes.entries()) {
    const [level,grade,subject] = regularLeft > 0 ? tracks[index%tracks.length] : ['UTBK','12 SMA','Persiapan UTBK'];
    if (regularLeft > 0) regularLeft -= size;
    const roomIndex = index%tutors.length;
    const wave = Math.floor(index/tutors.length);
    const start = ['09:00','12:00','18:30'][wave%3];
    const shift = wave%3 === 2 ? 'Malam' : 'Siang';
    const room = 'Ruang Contoh '+(roomIndex+1);
    const day = Math.floor(wave/3);
    const pattern = [day,day+3].map(value => ({day:value,start,shift,room}));
    const group = {id:id(),name:subject+' '+level+' · Contoh '+String(index+1).padStart(2,'0'),
      subject,level,tutor:tutors[roomIndex].id,capacity:classCapacity(level),students:[],pattern,
      weekly:{from:monday,through:weeklyHorizon(monday)}};
    for (let i=0;i<size;i++) {
      const number = students.length;
      const name = first[number%first.length]+' '+last[Math.floor(number/first.length)];
      const student = {id:id(),name,grade,program:subject,programs:[subject],parent:'Wali '+name,school:'Sekolah Contoh',
        contact:'—',joined:date,status:'Aktif'};
      students.push(student);
      group.students.push(student.id);
    }
    groups.push(group);
    sessions.push(...createClassSlots(group,monday,CLASS_PREVIEW_WEEKS,pattern).map(session => ({...session,id:id(),attendancePlan:newQrPlan()})));
  }
  db.students.push(...students);
  db.tutors.push(...tutors);
  db.sessions.push(...sessions);
  (db.classes ??= []).push(...groups);
  db.scaleDemoLoaded = true;
  auditAndRender('Data contoh siap. Total '+db.students.length+' siswa.','calendar-days');
}

function addWeeklyDemoClasses(data) {
  if (data.weeklyDemoAdded || data.classes?.length) return false;
  const samples = [
    ['Matematika SMP A','Matematika','SMP','t1',['s1','s4','s16','s24','s31'],0,3,'09:00','Siang','Ruang A'],
    ['Matematika SD A','Matematika','SD','t1',['s9','s22','s28'],0,3,'12:00','Siang','Ruang A'],
    ['Matematika SMP B','Matematika','SMP','t7',['s14','s29'],1,4,'19:00','Malam','Ruang A'],
    ['Bahasa Inggris SMP','Bahasa Inggris','SMP','t2',['s1','s5','s26'],1,4,'14:00','Siang','Ruang B'],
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
