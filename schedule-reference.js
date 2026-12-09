const zahraReference = [
  ["Senin",[
    ["14:00", "Reguler", [[0, [1]]]],
    ["14:30", "Reguler", [[0, [2, 3, 4, 5, 6, 7, 8, 9]]]],
    ["14:30", "Double jam", [[0, [10]]]],
    ["15:00", "Ganti hari · TKA", [[0, [11, 12]]]],
    ["16:00", "Reguler", [[9, [13, 14, 15, 16, 17, 18, 19]], [7, [20, 21, 22, 23]]]],
    ["17:30", "Privat", [[0, [24]]]],
  ]],
  ["Selasa",[
    ["13:30", "Reguler", [[8, [25, 26, 27, 28, 29, 30]], [9, [31, 32, 1]]]],
    ["15:00", "Reguler", [[0, [2, 5, 6, 3, 13, 7, 8, 4, 33]]]],
    ["15:00", "TKA", [[0, [12]]]],
    ["16:30", "Reguler", [[0, [18, 19, 34, 35, 36, 11, 14, 15, 37, 17, 38, 39]]]],
    ["18:00", "Reguler", [[7, [40, 41, 42, 43, 44]], [9, [45, 46, 47, 48, 49, 50, 51, 52]]]],
  ]],
  ["Rabu",[
    ["13:30", "Reguler", [[8, [25, 26, 27, 28, 29, 30]], [9, [32]]]],
    ["14:30", "Double jam", [[0, [10]]]],
    ["14:30", "Reguler", [[0, [9]]]],
    ["15:00", "Reguler", [[9, [53, 54, 55, 56, 57, 58, 59, 60, 35, 36, 11]]]],
    ["16:30", "Reguler", [[8, [61, 62, 63, 64, 65, 66, 67, 10, 68, 69, 70, 71, 72]]]],
    ["18:00", "Reguler", [[7, [40, 41, 42, 43, 44]], [8, [73, 74, 75]], [9, [47, 48, 49, 50, 51, 76]]]],
  ]],
  ["Kamis",[
    ["15:00", "TKA", [[0, [53, 77, 78, 79, 8, 1, 12]]]],
    ["15:00", "Reguler", [[0, [53, 54, 55, 56, 60, 57, 59, 58]]]],
    ["16:30", "Reguler", [[8, [61, 62, 63, 64, 65, 66, 67, 10, 69, 70, 71, 72]]]],
    ["16:30", "ASAS Bahasa Indonesia", [[0, [24]]]],
    ["18:00", "Reguler", [[7, [80]], [8, [73, 74, 81, 82, 75]], [9, [42, 83, 84, 85, 52, 86]]]],
    ["18:00", "TKA", [[0, [47, 48]]]],
  ]],
  ["Jumat",[
    ["12:30", "Privat", [[0, [24]]]],
    ["14:00", "Reguler", [[7, [20, 21, 22]], [9, [33, 39, 38, 34]], [8, [29]]]],
    ["14:00", "Double jam", [[0, [87]]]],
    ["14:00", "TKA", [[0, [88, 64, 10, 32]]]],
    ["15:30", "TKA", [[0, [55, 54, 56, 33, 89, 90, 78, 91, 71, 34, 35, 12, 11]]]],
    ["17:00", "TKA", [[0, [38, 39, 3, 7, 47, 48, 50, 49, 51]]]],
    ["18:30", "Reguler", [[7, [80, 41]], [8, [81, 82]], [9, [42, 83, 84, 85, 86, 46, 45, 76]]]],
  ]],
  ["Sabtu",[
    ["09:00", "Reguler", [[8, [92, 93, 68]], [9, [38, 39, 34]], [7, [41]]]],
    ["09:00", "Double jam", [[0, [94, 87, 95]]]],
    ["09:00", "TKA", [[0, [96, 10, 85, 60]]]],
    ["10:30", "TKA", [[0, [36, 35, 12, 91, 38, 39, 8, 34, 79, 90, 58]]]],
    ["12:00", "TKA", [[0, [97, 13, 53, 19, 18, 98, 45, 46, 32, 76]]]],
    ["13:30", "TKA", [[0, [99, 6, 100, 101, 2, 102, 5, 103, 3, 4, 104, 105, 7, 106]]]],
  ]],
];

const canViewZahraReference = () => canEdit() || state.role === 'tutor' && currentActor() === ZAHRA_TUTOR;
function zahraReferencePage() {
  const dayIndex = Number.isInteger(state.referenceDay) && state.referenceDay >= 0 && state.referenceDay < zahraReference.length ? state.referenceDay : 0;
  const [day,entries] = zahraReference[dayIndex];
  const schedule = new Map();
  for (const [time,category,groups] of entries) {
    if (!schedule.has(time)) schedule.set(time,[]);
    schedule.get(time).push({category,groups});
  }
  const coincident = [...schedule.values()].filter(items => items.length > 1).length;
  const total = zahraReference.reduce((sum,[,items]) => sum+items.length,0);
  const categoryColor = {'TKA':'blue','Ganti hari · TKA':'blue','Double jam':'amber','Privat':'violet','ASAS Bahasa Indonesia':'green'};
  return pageTitle('Referensi jadwal Miss Zahra','Roster Senin–Sabtu dari contoh jadwal, dengan identitas siswa disamarkan.',
    workspaceLink(state.role === 'tutor' ? 'Jadwal mengajar' : 'Kalender Miss Zahra',state.role === 'tutor' ? 'schedule' : 'schedule/tim/'+ZAHRA_TUTOR,'calendar-days'))+
    `<section class="panel animate reference-panel">
      <header class="reference-head">
        <div>${tile('calendar-range')}<div><h2>Susunan per hari</h2><p>${total} entri · Senin–Sabtu · WIB</p></div></div>
        ${chip('Referensi','blue')}
      </header>
      <nav class="team-nav reference-days" aria-label="Hari pada jadwal referensi">${zahraReference.map(([name,items],index) =>
        `<a href="#schedule/referensi/${index}"${index === dayIndex ? ' aria-current="page"' : ''}>${name} <span class="nav-count">${items.length}</span></a>`).join('')}</nav>
      <div class="reference-content">
        <div class="reference-day-heading"><h3>${day}</h3><span>${entries.length} entri${coincident ? ' · '+coincident+' jam dengan beberapa entri' : ''}</span></div>
        <p class="reference-note">Jam di bawah mengikuti catatan awal. Entri pada jam yang sama perlu dicek pembagian pengajar atau ruangnya sebelum dipublikasikan.</p>
        ${[...schedule].map(([time,items]) => `<section class="reference-timeblock">
          <div class="reference-time"><strong>${time.replace(':','.')} WIB</strong>${items.length > 1 ? chip(items.length+' entri','amber') : ''}</div>
          <div class="reference-entries">${items.map(({category,groups}) => {
            const count = groups.reduce((sum,[,list]) => sum+list.length,0);
            const levels = [...new Set(groups.map(([grade]) => grade).filter(Boolean))].sort((a,b) => a-b);
            return `<details class="reference-roster">
              <summary>${chip(category,categoryColor[category] ?? '')}<span>${count} siswa${levels.length ? ' · kelas '+levels.join(', ') : ''}</span>${icon('chevron-down')}</summary>
              <div>${groups.map(([grade,list]) => `<p><strong>${grade ? 'Kelas '+grade : 'Peserta'}</strong>
                <span>${list.map(number => 'S-'+String(number).padStart(3,'0')).join(', ')}</span></p>`).join('')}</div>
            </details>`;
          }).join('')}</div></section>`).join('')}
        <aside class="reference-reminder"><h3>Koordinasi jadwal</h3><p>Siswa yang belum tercantum dapat menghubungi Miss Zahra. Perubahan hari akan diinformasikan setelah jadwal pengganti ditetapkan.</p></aside>
      </div>
    </section>`;
}
