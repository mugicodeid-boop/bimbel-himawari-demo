const payrollCategories = {pd:'PD',sd:'SD',smp:'SMP',sma:'SMA',language:'Bahasa'};
const payrollTenures = {standard:'≤ 2 tahun',senior:'> 2 tahun'};
const payrollRateKey = (category,tenure) => category+'-'+tenure;
const payrollRateKeys = Object.keys(payrollCategories).flatMap(category =>
  Object.keys(payrollTenures).map(tenure => payrollRateKey(category,tenure)));
const MAX_PAYROLL_RATE = 100000000;
const validPayrollRate = value => Number.isSafeInteger(value) && value >= 0;

function demoPayrollRates(extra = 50000) {
  return {
    'pd-standard':4000,'pd-senior':5000,
    'sd-standard':5000,'sd-senior':6000,
    'smp-standard':6000,'smp-senior':7000,
    'sma-standard':7000,'sma-senior':8000,
    'language-standard':8000,'language-senior':9000,
    extra,
  };
}

const usesAttendanceRates = rates => payrollRateKeys.every(key => validPayrollRate(rates?.[key]));
const validSavedPayrollRates = rates => validPayrollRate(rates?.extra) &&
  (usesAttendanceRates(rates) || ['day','night','seniorDay','seniorNight'].every(key => validPayrollRate(rates[key])));
function normalizePayrollRates(rates) {
  const extra = validPayrollRate(rates?.extra) ? rates.extra : undefined;
  return usesAttendanceRates(rates) ? {...rates,extra:extra ?? demoPayrollRates().extra} : demoPayrollRates(extra);
}

function seniorOn(tutor,date) {
  const anniversary = dateAt(tutor.started);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear()+2);
  return date > anniversary;
}

function payrollCategory(session) {
  if (session.subject === 'Bahasa Inggris') return 'language';
  const level = sessionLevel(session);
  if (level === 'SMA/SMK' || level === 'UTBK') return 'sma';
  const category = level.toLowerCase();
  return Object.hasOwn(payrollCategories,category) ? category : '';
}

function tutorPayroll(period) {
  const snapshot = db.payroll[period];
  if (snapshot) return snapshot.rows;
  const periodEnd = dateAt(period+'-01');
  periodEnd.setUTCMonth(periodEnd.getUTCMonth()+1,0);
  const sessions = db.sessions.filter(session => session.date.startsWith(period) && !session.cancellation).sort(bySchedule);
  return db.tutors.map(tutor => {
    const meetings = [];
    let day = 0;
    let night = 0;
    let baseFee = 0;
    for (const session of sessions) {
      if (session.tutor !== tutor.id) continue;
      const entry = tutorSessionEntry(session);
      if (!wasPresent(entry) || entry.preview) continue;
      const present = [...new Set(activeRoster(session))].filter(student => {
        const attendance = studentSessionEntry(session,student);
        return wasPresent(attendance) && !attendance.preview;
      }).length;
      const category = payrollCategory(session);
      const senior = seniorOn(tutor,dateAt(session.date));
      const rate = db.rates[payrollRateKey(category,senior ? 'senior' : 'standard')] ?? null;
      const fee = present === 0 ? 0 : rate === null ? null : present*rate;
      if (present) {
        if (sessionShift(session) === 'Siang') day++;
        else night++;
      }
      baseFee += fee ?? 0;
      meetings.push({id:session.id,date:session.date,title:session.title,category,senior,present,rate,fee});
    }
    const extra = extraTutorMinutes(tutor.id,period);
    const extraFee = Math.round(extra/60*db.rates.extra);
    return {id:tutor.id,name:tutor.name,subject:subjectsForTutor(tutor).join(' · '),senior:seniorOn(tutor,periodEnd),
      day,night,extra,extraFee,meetings,total:baseFee+extraFee};
  });
}

const payrollAttendance = row => row.meetings?.reduce((total,meeting) => total+meeting.present,0);
const payrollMissingRates = rows => rows.flatMap(row => row.meetings ?? []).filter(meeting => meeting.fee === null).length;
