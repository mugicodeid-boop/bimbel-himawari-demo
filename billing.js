const canViewInvoice = invoice => Boolean(invoice && (canEdit() || state.role === 'student' && invoice.student === currentActor()));
const myInvoices = () => state.role === 'student' ? db.invoices.filter(item => item.student === currentActor()) : [];
const billingActor = () => [state.role,currentActor()].join('|');
let billingBatch = null;
const billingKinds = [['monthly','Iuran bulanan gabungan'],...subjects.map(program => [program,program]),['special','Biaya khusus']];
const billingKind = invoice => invoice.kind ?? 'monthly';
const billingKindLabel = invoice => billingKinds.find(([key]) => key === billingKind(invoice))?.[1] ?? 'Iuran bulanan gabungan';
const billingKindField = chosen => selectField('kind','Jenis tagihan',billingKinds,chosen);
const billingMatch = (invoice,terms) => invoice.period === terms.period && billingKind(invoice) === terms.kind;

function invoiceTerms(data) {
  const total = Number(data.total);
  requireInput(validMonth(data.period) && validDate(data.due),'Isi periode dan tanggal jatuh tempo.');
  requireInput(Number.isSafeInteger(total) && total > 0 && total <= 100000000,'Isi nominal tagihan antara Rp1 dan Rp100.000.000.');
  const kind = data.kind || 'monthly';
  requireInput(billingKinds.some(([key]) => key === kind),'Pilih jenis tagihan yang tersedia.');
  return {period:data.period,due:data.due,total,kind};
}

function draftBillingBatch(data) {
  const terms = invoiceTerms(data);
  const group = data.scope ? classById(data.scope) : null;
  requireInput(!data.scope || group,'Kelas penerima sudah tidak tersedia. Pilih kembali penerimanya.');
  const memberIds = group ? new Set(group.students) : null;
  const eligible = activeStudents().filter(person => (!memberIds || memberIds.has(person.id)) &&
    (!subjects.includes(terms.kind) || programsFor(person).includes(terms.kind)));
  const existing = new Set(db.invoices.filter(item => billingMatch(item,terms)).map(item => item.student));
  const recipients = eligible.filter(person => !existing.has(person.id)).sort((a,b) => a.name.localeCompare(b.name,'id'));
  return {terms,scope:data.scope || '',label:group?.name ?? 'Semua siswa aktif',recipients,skipped:eligible.length-recipients.length};
}

function bulkInvoiceForm(existing=null) {
  const defaults = existing?.terms ?? {period:localToday().slice(0,7),total:'',due:''};
  billingBatch = null;
  formDialog('Buat Tagihan Massal','Satu nominal untuk setiap siswa dalam kelompok penerima.','invoice-bulk-review',
    groupField('Penerima',`<select name="scope" aria-label="Penerima">
      ${optionList([['','Semua siswa aktif']],existing?.scope ?? '')}
      ${(db.classes ?? []).length ? `<optgroup label="Kelas">${optionList((db.classes ?? []).map(group => [group.id,group.name]),existing?.scope)}</optgroup>` : ''}
    </select>`,true)+
    billingKindField(defaults.kind)+textField('period','Periode tagihan',defaults.period,{type:'month'})+
    dateField('due','Jatuh tempo',defaults.due)+
    numberField('total','Nominal per siswa (Rp)',defaults.total,1),
    {label:'Tinjau tagihan',footer:'<p>Siswa yang sudah punya tagihan sejenis di periode ini dilewati. Untuk nominal berbeda, buat kelompok terpisah atau gunakan Tagihan satu siswa.</p>'});
}

function showBillingBatchReview(draft,message='') {
  const {terms,label,recipients,skipped} = draft;
  const ids = recipients.map(person => person.id).sort();
  billingBatch = {...draft,ids,actor:billingActor(),key:id()};
  const list = recipients.length ? `<details class="batch-recipients"><summary>Lihat ${recipients.length} penerima</summary><ul>
    ${recipients.map(person => `<li>${clean(person.name)} <small>${clean(person.grade)}</small></li>`).join('')}
    </ul></details>` : '<p>Belum ada siswa aktif yang memerlukan tagihan untuk periode dan kelompok ini.</p>';
  formDialog('Tinjau Tagihan Massal',clean(label)+' · '+monthLabel(terms.period),'invoice-bulk-publish','',{
    key:billingBatch.key,label:`Terbitkan ${recipients.length} tagihan`,submitDisabled:!recipients.length,
    before:(message ? `<div class="inline-note" role="status">${clean(message)}</div>` : '')+
      definition([['Siswa yang akan menerima',recipients.length],['Sudah punya tagihan',skipped],
        ['Jenis tagihan',billingKindLabel(terms)],['Nominal per siswa',rupiah(terms.total)],['Total tagihan baru',rupiah(terms.total*recipients.length)],
        ['Jatuh tempo',formatDate(terms.due)]])+list+
        `<div class="actions start">${button('Ubah pengaturan','arrow-left','invoice-bulk-edit','soft')}</div>`,
  });
}

function submitBulkInvoiceReview(data) {
  showBillingBatchReview(draftBillingBatch(data));
}

function withBillingWrite(operation) {
  return withLatestDemoData(() => {
    requireInput(canEdit(),'Akun ini tidak memiliki akses pembayaran.');
    return operation();
  });
}

function publishBillingBatch(_data,key) {
  return withBillingWrite(() => {
    const review = billingBatch;
    requireInput(review && review.key === key && review.actor === billingActor(),'Tinjau kembali tagihan sebelum menerbitkan.');
    const draft = draftBillingBatch({...review.terms,scope:review.scope});
    const nextIds = draft.recipients.map(person => person.id).sort();
    if (review.ids.length !== nextIds.length || review.ids.some((person,index) => person !== nextIds[index])) {
      return showBillingBatchReview(draft,'Daftar penerima berubah. Periksa lagi jumlah dan nama siswa sebelum terbit.');
    }
    requireInput(nextIds.length,'Semua penerima sudah memiliki tagihan di periode tersebut.');
    billingBatch = null;
    createBillingInvoices(nextIds,draft.terms);
    updateBillingList(draft.terms.period);
    auditAndRender(`${nextIds.length} tagihan ${monthLabel(draft.terms.period)} terbit${draft.skipped ? ` · ${draft.skipped} tagihan sudah ada` : ''}.`,'receipt');
  });
}

function createBillingInvoices(students,terms) {
  const invoices = students.map(student => ({id:id(),student,...terms,payments:[]}));
  const date = localToday();
  const message = 'Tagihan '+monthLabel(terms.period)+' tersedia · '+rupiah(terms.total)+' · jatuh tempo '+formatDate(terms.due);
  db.invoices.unshift(...invoices);
  db.notifications.unshift(...students.map(student => ({student,tutor:'',date,text:message,route:'my-billing'})));
}

function updateBillingList(period) {
  Object.assign(state,{period,tab:'',q:'',filter:'',pageIndex:0});
  if (state.page === 'billing') history.replaceState(null,'','#billing/'+period);
}

function studentBillingPage() {
  const invoices = myInvoices().sort((a,b) => b.period.localeCompare(a.period));
  const open = invoices.filter(item => moneyPaid(item) < item.total);
  const balance = open.reduce((sum,item) => sum+item.total-moneyPaid(item),0);
  const next = open.slice().sort((a,b) => a.due.localeCompare(b.due))[0];
  return pageTitle('Tagihan Saya','Lihat tagihan per bulan, sisa pembayaran, dan bukti yang sudah tercatat.')+
    `<div class="metrics personal-metrics">
      ${metric('Sisa tagihan',rupiah(balance),'wallet','',null,1)}
      ${metric('Tagihan belum lunas',open.length,'receipt','t-violet',null,2)}
      ${metric('Jatuh tempo terdekat',next ? formatDate(next.due) : '—','calendar-days','t-amber',null,3)}
    </div><section class="panel animate" style="--order:4">
      ${panelHead('Daftar Tagihan')}
      ${invoices.length ? dataRows(invoices,['Periode','Jenis tagihan','Jatuh tempo','Nominal','Sisa tagihan','Status','Aksi'],item => [
        monthLabel(item.period),clean(billingKindLabel(item)),formatDate(item.due),rupiah(item.total),rupiah(item.total-moneyPaid(item)),chip(invoiceStatus(item)),
        openButton('Lihat tagihan','invoice-detail',item.id),
      ]) : empty('Belum ada tagihan','Tagihan dari administrasi akan muncul di sini.')}
    </section>`;
}
