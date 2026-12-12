const menuItems = [
  ['dashboard','Dashboard','layout-dashboard'],['teaching','Rekap Mengajar','calendar-check'],['class-team','Kelas & Tim','users-round'],
  ['classes','Kelas','panels-top-left'],['schedule','Jadwal Kelas','calendar-days'],['attendance','Absensi','scan-line'],
  ['students','Data Siswa','users-round'],['admissions','Pendaftaran','user-round-plus'],['points','Poin Siswa','star'],
  ['parent-reports','Laporan Orang Tua','file-text'],['billing','Pembayaran','wallet'],['my-billing','Tagihan Saya','wallet'],['payroll','Penggajian','banknote'],
  ['reports','Laporan','chart-no-axes-combined'],['settings','Pengaturan','shield-check'],['tutors','Tutor','graduation-cap'],
  ['backup','Backup Data','database-backup'],['access','Akses Demo','shield'],
];
const pageCatalog = Object.fromEntries(menuItems.map(([key,label,symbol]) => [key,{label,symbol}]));
const academicNav = ['Akademik',[['schedule','Jadwal'],['classes','Kelas'],['attendance','Absensi']]];
const studentNav = ['Siswa',[['admissions','Pendaftaran'],['students','Data siswa'],['points','Poin'],['parent-reports','Laporan orang tua']]];
const adminPages = ['dashboard','schedule','classes','attendance','admissions','students','points','parent-reports','billing','payroll'];
const roles = {
  owner:{label:'Owner',title:'Pemilik bimbel',name:'Owner Himawari',avatar:'OH',icon:'crown',description:'Analitik, keputusan, dan akses Admin',
    pages:[...adminPages,'reports','tutors','settings','backup'],
    nav:[['',[['dashboard','Ringkasan']]],academicNav,studentNav,
      ['Keuangan',[['billing','Pembayaran'],['payroll','Penggajian'],['reports','Laporan bulanan']]],
      ['Pengaturan',[['tutors','Tutor'],['settings','Akses admin'],['backup','Cadangan data']]]]},
  admin:{label:'Admin',title:'Administrator',icon:'shield-check',description:'Jadwal, siswa, absensi, dan tagihan',pages:adminPages,
    nav:[['',[['dashboard','Beranda']]],academicNav,studentNav,['Keuangan',[['billing','Pembayaran'],['payroll','Penggajian']]]]},
  tutor:{label:'Pengajar',title:'Pengajar',icon:'graduation-cap',description:'Jadwal mengajar dan QR pribadi',pages:['dashboard','schedule','class-team','attendance','teaching'],
    nav:[['',[['dashboard','Hari ini'],['schedule','Jadwal mengajar'],['class-team','Kelas & tim'],['attendance','Absensi saya'],['teaching','Rekap mengajar']]]]},
  student:{label:'Siswa',title:'Peserta bimbel',icon:'book-open',description:'Jadwal belajar, QR, poin, dan tagihan',pages:['dashboard','schedule','attendance','points','my-billing'],
    nav:[['',[['dashboard','Hari ini'],['schedule','Jadwal saya'],['attendance','Absensi saya'],['my-billing','Tagihan saya'],['points','Poin saya']]]]},
  guest:{label:'Akses Demo',title:'Akun tidak aktif',name:'Tamu',avatar:'T',pages:['access'],nav:[['',[['access']]]]},
};
const navItems = role => roles[role].nav.flatMap(([,items]) => items);
const demoRoles = ['owner','admin','tutor','student'];
const DB_KEY = 'himawari-demo-v3';
try { for (const old of ['himawari-demo-v1','himawari-demo-v2']) localStorage.removeItem(old); } catch {}
const DEMO_ROLE_KEY = 'himawari-demo-role';
const demoAccountKey = role => 'himawari-demo-account-'+role;
const byId = id => document.getElementById(id);
const main = byId('view');
const publicView = byId('public-view');
const dialog = byId('dialog');
const clean = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}" aria-hidden="true"></i>`;
const icons = () => window.lucide?.createIcons();
const id = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2);
const dateAt = date => new Date(date + 'T12:00:00+07:00');
const jakartaCalendar = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
const localToday = () => {
  const parts = jakartaCalendar.formatToParts(new Date());
  const value = type => parts.find(part => part.type === type).value;
  return [value('year'),value('month'),value('day')].join('-');
};
const localTime = () => new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
const formatDate = (date, options = {day:'numeric',month:'short',year:'numeric'}) => date ? new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',...options}).format(dateAt(date)) : '—';
const shortDate = date => formatDate(date,{day:'numeric',month:'short'});
const monthLabel = period => formatDate(period + '-01',{month:'long',year:'numeric'});
const addDays = (date, count) => {
  const time = dateAt(date);
  time.setUTCDate(time.getUTCDate() + count);
  return time.toISOString().slice(0,10);
};
const rupiah = number => 'Rp' + new Intl.NumberFormat('id-ID').format(number);
const compactMoney = number => number < 1e6 ? rupiah(number) : 'Rp' + new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(number / 1e6) + ' jt';
const moneyPaid = invoice => invoice.payments.reduce((total, payment) => total + payment.amount, 0);
const OVERDUE = 'Lewat jatuh tempo';
const invoiceStatuses = ['Lunas','Belum dibayar',OVERDUE];
const invoiceStatus = invoice => moneyPaid(invoice) >= invoice.total ? 'Lunas' : invoice.due < localToday() ? OVERDUE : 'Belum dibayar';
const percent = (a, b) => b ? Math.round(a * 100 / b) : 0;
const showName = (category, key) => db[category].find(person => person.id === key)?.name ?? '—';
const displayTime = session => `${session.start}–${session.end}`;
const datedSession = session => `${formatDate(session.date)}, ${displayTime(session)}`;
const initials = name => name.split(' ').slice(0,2).map(word => word[0]).join('').toUpperCase();
const isOwner = () => state.role === 'owner';
const currentAdmin = () => {
  const key = state.demoAccounts.admin || DEFAULT_ADMIN;
  return db.admins.find(person => person.id === key && person.status === 'Aktif');
};
const canEdit = () => isOwner() || state.role === 'admin' && Boolean(currentAdmin());
const accountLists = {admin:'admins',student:'students',tutor:'tutors'};
const selectableDemoAccounts = ['admin','tutor','student'];
const actorName = () => accountLists[state.role] ? showName(accountLists[state.role],currentActor()) : roles[state.role].name;
const pageLabel = key => navItems(state.role).find(([page]) => page === key)?.[1] ?? pageCatalog[key].label;
const currentActor = () => {
  if (state.role === 'admin') return currentAdmin()?.id ?? '';
  const collection = accountLists[state.role];
  const fallback = state.role === 'student' ? 's1' : 't1';
  if (!collection) return fallback;
  const accounts = db[collection];
  const active = key => accounts.find(person => person.id === key && person.status === 'Aktif');
  const selected = selectableDemoAccounts.includes(state.role) ? active(state.demoAccounts[state.role]) : null;
  return selected?.id ?? active(fallback)?.id ?? accounts.find(person => person.status === 'Aktif')?.id ?? '';
};
const activeStudents = () => db.students.filter(student => student.status === 'Aktif');
const wasPresent = item => item && ['Hadir','Terlambat'].includes(item.status);
const attendanceDay = () => {
  const today = localToday();
  return db.sessions.some(session => session.date === today) ? today : DEMO_DAY;
};
function tutorDailyRecords(entries) {
  const daily = new Map();
  const priority = item => !item.session ? 2 : Number(wasPresent(item));
  for (const item of entries) {
    if (item.type !== 'tutor') continue;
    const key = item.person+'|'+item.date;
    const current = daily.get(key);
    if (!current || priority(item) > priority(current) || (priority(item) === priority(current) && item.time < current.time)) {
      daily.set(key,item);
    }
  }
  return [...daily.values()];
}

function readStore() {
  try {
    const stored = JSON.parse(localStorage.getItem(DB_KEY));
    return stored && Array.isArray(stored.students) ?
      addAttendanceDemoScenarios({...stored,rates:normalizePayrollRates(stored.rates),employees:stored.employees ?? demoEmployees(),admins:stored.admins ?? demoAdmins()}) : demoSeed();
  } catch {
    return demoSeed();
  }
}
let db = readStore();
function getDemoRole() {
  try {
    const role = sessionStorage.getItem(DEMO_ROLE_KEY);
    if (Object.hasOwn(roles,role)) return role;
  } catch {
    // The demo still works when browser storage is disabled.
  }
  return 'guest';
}
function setDemoRole(role) {
  state.role = role;
  try {
    sessionStorage.setItem(DEMO_ROLE_KEY,role);
  } catch {
    // State in the current tab stays available.
  }
}
const state = {
  role:getDemoRole(), page:'dashboard', agendaTutor:'', agendaLevel:'', attendanceFocus:'', teamTutor:'', sidebar:false, popover:'', q:'', pageIndex:0, filter:'', tab:'',
  date:DEMO_DAY, period:DEMO_MONTH, reportStudent:'s1', unread:true, dateOnly:false, analyticsAttendance:'student', analyticsPeriod:DEMO_MONTH, section:'', enrollmentProgram:'', enrollmentReceipt:null,
  demoAccounts:Object.fromEntries(selectableDemoAccounts.map(role => {
    try { return [role,sessionStorage.getItem(demoAccountKey(role))]; } catch { return [role,'']; }
  })),
};
function save() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    toast('Penyimpanan browser penuh atau dibatasi. Perubahan berlaku selama tab ini terbuka.', true);
  }
}
function storedDemoData() {
  try { return Boolean(localStorage.getItem(DB_KEY)); } catch { return false; }
}
function withLatestDemoData(operation) {
  const execute = () => {
    if (storedDemoData()) db = readStore();
    return operation();
  };
  return navigator.locks ? navigator.locks.request('himawari-data-write',execute) : execute();
}
function activity(text, symbol, ownerOnly = false) {
  db.activity.unshift({text,icon:symbol,date:localToday(),actor:actorName(),actorId:currentActor(),role:state.role,ownerOnly});
  state.unread = true;
}
function notify(session, text) {
  const students = sessionRoster(session);
  for (const student of students.length ? students : ['']) db.notifications.unshift({text,date:localToday(),tutor:session.tutor,student});
}
function auditAndRender(message, symbol, ownerOnly = false) {
  if (message) activity(message,symbol,ownerOnly);
  save();
  dismiss();
  render(false);
  if (message) toast(message);
}

const button = (label, symbol, action, cls = '', attrs = '') => `<button type="button" class="button ${cls}" data-action="${action}" ${attrs}>${symbol ? icon(symbol) : ''}<span>${label}</span></button>`;
const openButton = (label, action, key) => button(label,'',action,'small',`data-key="${clean(key)}"`);
const linkButton = (label, url) => `<a class="link-button" href="#${url}">${label} ${icon('arrow-right')}</a>`;
const exportMenu = (excel, pdf) => `<details class="menu"><summary class="button">${icon('download')}<span>Unduh</span>${icon('chevron-down')}</summary>
  <div class="menu-list"><button type="button" data-action="${excel}">${icon('sheet')} Excel (.xlsx)</button><button type="button" data-action="${pdf}">${icon('file-text')} PDF</button></div></details>`;
const actionList = (title, items) => items.length ? `<section class="action-list"><h3 class="dialog-subheading">${title}</h3><div>${items.map(([symbol,label,action,key,tone = '']) =>
  `<button type="button" class="action-row ${tone}" data-action="${action}" data-key="${clean(key ?? '')}">${icon(symbol)}<span>${label}</span></button>`).join('')}</div></section>` : '';
const tile = (symbol, color = '') => `<span class="tile-icon ${color}">${icon(symbol)}</span>`;
const badgeColors = {'Sakit':'amber','Dibatalkan':'red','Aktif':'green','Hadir':'green','Lunas':'green','Disetujui':'green','Final':'green','Menunggu':'blue','Izin':'blue','Ditinjau':'violet','Terlambat':'amber','Alpa':'red','Ditolak':'red','Belum dibayar':'amber','Lewat jatuh tempo':'red','Dijadwal ulang':'blue','Absensi dibuka':'green','Absensi ditutup':'','Terjadwal':'blue','Nonaktif':'','Draft':''};
const chip = (label, color = badgeColors[label] || '', symbol = '') => `<span class="chip ${color}">${symbol ? icon(symbol) : ''}${clean(label)}</span>`;
const empty = (title = 'Belum ada data', detail = 'Data akan tampil di sini setelah tersedia.') => `<div class="empty">${tile('inbox')}<strong>${clean(title)}</strong>${clean(detail)}</div>`;
const personCell = (name, sub = '', i = 0) => `<div class="cell-person"><span class="profile-avatar v${i % 4}">${clean(initials(name))}</span><span><strong>${clean(name)}</strong>${sub ? `<small>${clean(sub)}</small>` : ''}</span></div>`;
const pageTitle = (title, caption, actions = '') => `<div class="page-heading animate"><div><h1>${title}</h1><p>${caption}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
const panelHead = (title, caption = '', action = '') => `<header class="panel-head"><div><h2>${title}</h2>${caption ? `<p>${caption}</p>` : ''}</div>${action}</header>`;
const definition = pairs => `<dl class="detail-list">${pairs.map(([label,value]) => `<div><dt>${clean(label)}</dt><dd>${clean(value)}</dd></div>`).join('')}</dl>`;
const pills = (tabs, selected) => `<div class="tabs">${tabs.map(([value,label]) => `<button class="tab" type="button" data-action="tab" data-key="${value}" aria-pressed="${selected === value}">${label}</button>`).join('')}</div>`;
const optionList = (values, selected) => values.map(entry => {
  const [value,label] = Array.isArray(entry) ? entry : [entry,entry];
  return `<option value="${clean(value)}"${String(value) === String(selected) ? ' selected' : ''}>${clean(label)}</option>`;
}).join('');
const dropdown = (name, label, values, chosen) => `<select class="select-button" data-control="${name}" aria-label="${clean(label)}">${optionList(values,chosen)}</select>`;
const searchBox = placeholder => `<label class="input-search">${icon('search')}<input type="search" data-control="q" aria-label="${placeholder}" placeholder="${placeholder}" value="${clean(state.q)}"></label>`;
const toolbar = (left='', right='') => `<div class="toolbar"><div class="toolbar-side">${left}</div><div class="toolbar-side">${right}</div></div>`;
const queryMatches = (...fields) => fields.join(' ').toLowerCase().includes(state.q.trim().toLowerCase());
const availablePeriods = (records = []) => Array.from(new Set([DEMO_MONTH, state.period, ...records.map(item => (item.period || item.date || '').slice(0, 7)).filter(Boolean)])).sort().reverse();
const periodControl = records => dropdown('period','Periode laporan',availablePeriods(records).map(period => [period,monthLabel(period)]),state.period);
const metric = (label, value, symbol, color, tag, order, title = null) => `<article class="metric animate" style="--order:${order}"><div class="metric-top">${tile(symbol,color)}${tag || ''}</div><strong class="metric-value"${title ? ` title="${clean(title)}"` : ''}>${clean(value)}</strong><span class="metric-label">${label}</span></article>`;
const table = (heads, rows) => `<div class="table-scroll"><table><thead><tr>${heads.map(head => `<th scope="col">${head}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${heads.length}">${empty('Tidak ada hasil','Coba ubah pencarian, filter, atau periode.')}</td></tr>`}</tbody></table></div>`;
const PAGE_SIZE = 9;
function dataRows(items, heads, makeRow) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  state.pageIndex = Math.min(state.pageIndex, pages - 1);
  const start = state.pageIndex * PAGE_SIZE;
  return table(heads,items.slice(start,start + PAGE_SIZE).map((item, index) => makeRow(item, start + index))) + `<div class="data-footer"><span>${items.length ? `${start + 1}–${Math.min(start + PAGE_SIZE,items.length)} dari ${items.length} data` : '0 data'}</span><span class="pagination"><button class="icon-button" data-action="paginate" data-key="-1" aria-label="Halaman sebelumnya" ${state.pageIndex === 0 ? 'disabled' : ''}>${icon('chevron-left')}</button><span>${state.pageIndex + 1} / ${pages}</span><button class="icon-button" data-action="paginate" data-key="1" aria-label="Halaman berikutnya" ${state.pageIndex + 1 >= pages ? 'disabled' : ''}>${icon('chevron-right')}</button></span></div>`;
}
function toast(message, error = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.innerHTML = icon(error ? 'circle-alert' : 'circle-check') + `<span>${clean(message)}</span>`;
  const region = byId('toasts');
  if (region.childElementCount >= 2) region.firstElementChild.remove();
  region.append(el);
  icons();
  setTimeout(() => el.remove(), 3800);
}
function viewFromHash() {
  if (state.role === 'admin' && !currentAdmin()) setDemoRole('guest');
  const hash = location.hash.slice(1);
  const [route,parameter,subview,detail] = hash.split('/');
  if (route === 'bukti-pembayaran') {
    if (state.role === 'guest') {
      Object.assign(state,{page:'demo-entry',section:'',pendingProof:hash});
      render(true);
      return;
    }
    const invoice = db.invoices.find(item => encodeURIComponent(item.id) === parameter);
    const index = /^\d+$/.test(subview) ? Number(subview) : -1;
    const target = canEdit() ? 'billing'+(invoice ? '/'+invoice.period : '') : state.role === 'student' ? 'my-billing' : 'dashboard';
    history.replaceState(null,'','#'+target);
    viewFromHash();
    if (canViewInvoice(invoice) && paymentImage(invoice.payments[index]?.proof)) receiptDetail(invoice,index);
    else toast('Gambar bukti tidak tersedia untuk akun atau data browser ini.',true);
    return;
  }
  state.pendingProof = '';
  if (['demo','demo-qr','masuk'].includes(route) || state.role === 'guest' && route !== 'access' &&
      !['','beranda','program','cara-daftar','daftar'].includes(route)) {
    if (!['demo','masuk'].includes(route)) history.replaceState(null,'','#demo');
    Object.assign(state,{page:'demo-entry',section:'',sidebar:false,popover:''});
    render(true);
    return;
  }
  if (['workflows','operations'].includes(route) || route === 'class-team' && canEdit()) {
    history.replaceState(null,'',route === 'class-team' ? '#schedule/beban' : '#dashboard');
    return viewFromHash();
  }
  if (route === 'attendance' && parameter === 'ruang') {
    history.replaceState(null,'','#attendance');
    return viewFromHash();
  }
  if (['','beranda','program','cara-daftar','daftar'].includes(route)) {
    const isEnrollment = route === 'daftar';
    const program = isEnrollment ? subjects.find(item => encodeURIComponent(item) === parameter) ?? '' : '';
    if (state.page !== 'enrollment' || program !== state.enrollmentProgram) state.enrollmentReceipt = null;
    Object.assign(state,{page:isEnrollment ? 'enrollment' : 'landing',section:['program','cara-daftar'].includes(route) ? route : '',
      enrollmentProgram:program,sidebar:false,popover:''});
    render(true);
    return;
  }
  const allowed = roles[state.role].pages;
  const page = allowed.includes(route) ? route : allowed[0];
  if (page !== route || page === 'dashboard' && parameter === 'owner') history.replaceState(null,'','#'+page);
  const permitted = allowed.includes(route);
  const periodLink = permitted && ['attendance','billing','payroll','reports','parent-reports','teaching'].includes(page) && validMonth(parameter);
  const agendaLink = ['attendance','schedule'].includes(page) && validDate(parameter);
  const tabLink = permitted && canEdit() && page === 'schedule' && ['changes','covers','extras'].includes(parameter) ? 'changes' :
    permitted && page === 'schedule' && (parameter === 'hari-ini' || agendaLink && subview === 'room' && canEdit()) ? 'daily' :
    permitted && canEdit() && page === 'schedule' && parameter === 'beban' ? 'workload' :
    permitted && page === 'class-team' && parameter === 'pengajar' ? 'team' : '';
  const teamTutor = permitted && page === 'schedule' && (canEdit() || state.role === 'tutor') && parameter === 'tim' &&
    db.tutors.some(tutor => tutor.id === subview && tutor.status === 'Aktif') ? subview : '';
  const operationalLink = permitted && (
    page === 'students' && parameter === 'unplaced' ||
    page === 'classes' && parameter === 'needs-schedule' ||
    page === 'admissions' && parameter === 'assigned' ||
    page === 'settings' && parameter === 'activity' ||
    page === 'schedule' && parameter === 'beban');
  const filterLink = !permitted ? '' : page === 'billing' && subview === 'unsettled' ? OVERDUE : page === 'billing' && subview === 'overdue-asof' && isOwner() ? subview :
    page === 'admissions' && parameter === 'pending' ? 'pending' : page === 'students' && parameter === 'active' ? 'Aktif' :
    page === 'schedule' && canEdit() ? ({covers:'cover',extras:'extra'})[parameter] ?? '' : '';
  if (page !== state.page || teamTutor !== state.teamTutor || parameter === 'hari-ini' || periodLink || agendaLink || tabLink || filterLink ||
    (['schedule','billing','admissions','students','class-team'].includes(page) && !parameter && (state.tab || state.filter)) ||
    (page === 'attendance' && !parameter) || operationalLink ||
    (!parameter && (state.studentScope || state.classScope || state.admissionAssignee || state.adminActivity || state.scheduleWorkload))) {
    const attendanceTab = page === 'attendance' && periodLink ? (subview === 'tutor' && canEdit() ? 'tutor' : 'student') : '';
    const date = teamTutor && validDate(detail) ? detail : agendaLink ? parameter : ['attendance','schedule'].includes(page) ? localToday() : DEMO_DAY;
    const linkedRoom = agendaLink && subview === 'room' && canEdit() ? db.sessions.find(item => encodeURIComponent(roomKey(item.room)) === detail) : null;
    Object.assign(state,{page,q:'',pageIndex:0,filter:filterLink,teamTutor,
      studentScope:page === 'students' && operationalLink ? parameter : '',
      classScope:page === 'classes' && operationalLink ? parameter : '',
      admissionAssignee:page === 'admissions' && parameter === 'assigned' ? (subview || currentActor()) : '',
      scheduleWorkload:page === 'schedule' && parameter === 'beban',
      adminActivity:page === 'settings' && parameter === 'activity' ? (subview || 'all') : '',
      agendaTutor:'',agendaLevel:'',agendaRoom:linkedRoom ? roomKey(linkedRoom.room) : '',agendaShift:'',agendaGroup:linkedRoom ? 'room' : '',
      studentProgram:'',studentLevel:'',studentClass:'',attendanceFocus:page === 'attendance' && ['review','active'].includes(subview) && canEdit() ? subview : '',
      tab:tabLink || attendanceTab,date,dateOnly:false,
      period:periodLink ? parameter : ['attendance','parent-reports','teaching'].includes(page) ? localToday().slice(0,7) : (page === 'dashboard' && isOwner() ? state.analyticsPeriod : DEMO_MONTH)});
  }
  state.personalSession = !canEdit() && page === 'attendance' && parameter === 'sesi' ? subview : '';
  state.sidebar = false;
  state.popover = '';
  render(true);
}
function navigate(page) {
  if (location.hash === '#' + page) viewFromHash();
  else location.hash = page;
}
function refreshChrome() {
  const role = roles[state.role];
  byId('nav').innerHTML = role.nav.map(([heading,items]) => `<section class="nav-group">${heading ? `<h2>${heading}</h2>` : ''}${items.map(([key,label]) => {
    const count = navCount(key);
    return `<a class="nav-link" href="#${key}"${key === state.page ? ' aria-current="page"' : ''}>${icon(pageCatalog[key].symbol)}<span>${label ?? pageCatalog[key].label}</span>${count ? `<span class="nav-count">${count}</span>` : ''}</a>`;
  }).join('')}</section>`).join('');
  byId('current-page').textContent = pageLabel(state.page);
  byId('profile-name').textContent = actorName();
  byId('profile-role').textContent = role.label;
  byId('profile-initials').textContent = accountLists[state.role] ? initials(actorName()) : role.avatar;
  byId('unread-dot').hidden = !state.unread;
  document.body.classList.toggle('sidebar-open',state.sidebar);
  document.querySelector('.menu-toggle').setAttribute('aria-expanded',String(state.sidebar));
  refreshPopover();
}
const navCount = key => key === 'admissions' && canEdit() ? db.applicants.filter(isOpenApplicant).length : 0;
const views = {dashboard,teaching:teachingPage,'class-team':classTeamPage,classes:classLanding,students,admissions,tutors,schedule,attendance,points,billing,'my-billing':studentBillingPage,payroll,
  reports,'parent-reports':reports,settings:settingsPage,backup,access:unavailableAccount};
function render(full, keepControl) {
  const scroll = window.scrollY;
  document.body.dataset.role = state.role;
  const publicPage = ['landing','enrollment','demo-entry'].includes(state.page);
  if (!publicPage && syncWeeklySchedules(['schedule','attendance'].includes(state.page) ? state.date : localToday())) save();
  byId('workspace-shell').hidden = publicPage;
  publicView.hidden = !publicPage;
  document.body.classList.toggle('public-mode',publicPage);
  if (publicPage) {
    if (state.page === 'enrollment' || publicView.dataset.page !== state.page) {
      publicView.innerHTML = state.page === 'landing' ? landingPage() : state.page === 'demo-entry' ? demoEntryPage() : enrollmentPage();
      publicView.dataset.page = state.page;
      icons();

    }
    if (state.section) byId(state.section)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    else window.scrollTo(0,0);
    return;
  }
  delete publicView.dataset.page;
  const expected = keepControl?.dataset.control;
  const selection = expected === 'q' ? [keepControl.selectionStart,keepControl.selectionEnd] : null;
  refreshChrome();
  main.classList.toggle('static-update',!full);
  main.innerHTML = views[state.page]();
  icons();
  updatePersonalPanel();
  if (full) window.scrollTo(0,0);
  else window.scrollTo(0,scroll);
  if (expected) {
    const field = main.querySelector('[data-control="' + expected + '"]');
    field?.focus({preventScroll:true});
    if (field && selection && selection[0] !== null) field.setSelectionRange(...selection);
  }
}
function userNotifications() {
  if (isOwner()) return db.activity.filter(item => item.ownerOnly);
  if (canEdit()) return db.activity.filter(item => !item.ownerOnly);
  return db.notifications.filter(item => item[state.role] === currentActor());
}
function refreshPopover() {
  document.querySelector('.profile-trigger').setAttribute('aria-expanded', String(state.popover === 'profile'));
  document.querySelector('.notice-trigger').setAttribute('aria-expanded', String(state.popover === 'notifications'));
  const list = userNotifications();
  const content = state.popover === 'profile'
    ? `<div class="popover-title profile-menu-heading"><span>${clean(actorName())}<small>${roles[state.role].label}</small></span></div><div class="popover-body">
      <button type="button" data-action="profile-details">${icon('user-round')} Profil saya</button>
      <button type="button" data-action="sign-out">${icon('log-out')} Keluar</button></div>`
    : `<div class="popover-title">Notifikasi${button('Tandai dibaca','','mark-read','ghost small')}</div><div class="popover-body">${list.length ? list.slice(0,6).map(item => item.route === 'my-billing' && state.role === 'student' ?
      `<a href="#my-billing">${icon('receipt')}<span>${clean(item.text)}</span></a>` :
      `<button type="button" data-action="notice-item" data-key="${clean(item.text)}">${icon(item.icon || 'bell')}<span>${clean(item.text)}</span></button>`).join('') : empty('Belum ada notifikasi','Perubahan akun dan jadwal akan tampil di sini.')}</div>`;
  byId('popover').innerHTML = state.popover ? `<div class="popover">${content}</div>` : '';
}
function showDialog(title, caption, html) {
  stopCamera();
  state.popover = '';
  refreshPopover();
  dialog.setAttribute('aria-labelledby','modal-title');
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="modal-title">${title}</h2>${caption ? `<p>${caption}</p>` : ''}</div><button type="button" class="icon-button" aria-label="Tutup dialog" data-action="dismiss">${icon('x')}</button></div><div class="dialog-body">${html}</div>`;
  if (!dialog.open) dialog.showModal();
  icons();
}
function dismiss() {
  billingBatch = null;
  stopCamera();
  if (dialog.open) dialog.close();
}
function handleControl(e) {
  const control = e.target.dataset.control;
  if (!control || (control === 'q') !== (e.type === 'input')) return;
  const value = e.target.value;
  if (control === 'period' && !validMonth(value)) return;
  if (control === 'period' && state.page === 'dashboard' && state.role === 'owner') state.analyticsPeriod = value;
  if (control === 'date') {
    if (!value && state.page === 'schedule') return;
    state.dateOnly = Boolean(value) && !(state.page === 'attendance' && canEdit() && state.tab === '');
    if (value && state.page === 'attendance') state.period = value.slice(0,7);
  }
  state[control] = value || (control === 'date' ? DEMO_DAY : '');
  if (control === 'period' && ['reports','payroll'].includes(state.page)) history.replaceState(null,'','#'+state.page+'/'+value);
  state.pageIndex = 0;
  render(false,e.target);
}
window.addEventListener('hashchange', () => {
  if (dialog.open) dismiss();
  viewFromHash();
  if (!dialog.open) (publicView.hidden ? main : publicView).focus({preventScroll:true});
});
document.addEventListener('input',handleControl);
document.addEventListener('change',handleControl);
document.addEventListener('change',readPersonalGallery);
document.addEventListener('click',handleAction);
document.addEventListener('submit',handleSubmit);
document.addEventListener('keydown',e => {
  if (publicView.hidden && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
  if (e.key === 'Escape' && !dialog.open && (state.popover || state.sidebar)) {
    state.popover = '';
    state.sidebar = false;
    refreshChrome();
    icons();
  }
});
window.addEventListener('pagehide',stopCamera);
dialog.addEventListener('close',stopCamera);
dialog.addEventListener('cancel',() => {
  stopCamera();
  billingBatch = null;
});
dialog.addEventListener('click',e => {
  if (e.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dismiss();
});
const addAgenda = !db.agendaExampleAdded;
addAgendaExamples(db);
const sampleClassesAdded = addWeeklyDemoClasses(db);
const campusAdded = addCampusDemo(db);
const tutorSchedulesChanged = updateDemoTutorSchedules(db);
const recurringAdded = syncWeeklySchedules();
const schedulesAdded = initializeQrSchedules(db);
const schedulesClosed = settleRoomAttendance();
if (addAgenda || sampleClassesAdded || campusAdded || tutorSchedulesChanged || recurringAdded || schedulesAdded || schedulesClosed) save();
const proofParams = new URLSearchParams(location.search);
const proofLink = proofParams.get('bukti-pembayaran')?.match(/^(.+)\/(\d+)$/);
if (proofLink) history.replaceState(null,'',location.pathname+'#bukti-pembayaran/'+encodeURIComponent(proofLink[1])+'/'+proofLink[2]);
viewFromHash();
window.addEventListener('storage',event => {
  if (event.key !== DB_KEY || !event.newValue) return;
  const previousNotice = state.role === 'student' ? userNotifications()[0]?.text : null;
  db = readStore();
  if (state.role === 'student' && userNotifications()[0]?.text !== previousNotice) state.unread = true;
  if (state.role === 'admin' && !currentAdmin()) {
    dismiss();
    viewFromHash();
    return;
  }
  if (settleRoomAttendance()) save();
  if (!dialog.open) render(false);
  updatePersonalPanel();
});
setInterval(refreshAttendanceWorkflow,1000);
