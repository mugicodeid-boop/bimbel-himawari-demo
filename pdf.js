const pdfText = value => String(value ?? '')
  .replace(/[–—]/g,'-')
  .replaceAll('≤','<=')
  .replaceAll('≥','>=');

function exportPDF(data,slug,subtitle=monthLabel(state.period)) {
  try {
    const pdf = buildHimawariPDF(window.jspdf.jsPDF,window.autoTable,data,subtitle);
    pdf.save(slug+'-'+state.period+'.pdf');
    toast('File PDF diunduh.');
  } catch (error) {
    console.error('Gagal mengekspor PDF.',error);
    toast('File PDF tidak dapat dibuat.',true);
  }
}

function buildHimawariPDF(PDF,autoTable,data,subtitle) {
  const pdf = new PDF({orientation:data.headers.length > 6 ? 'landscape' : 'portrait',unit:'mm',format:'a4',compress:true});
  const width = pdf.internal.pageSize.getWidth(), height = pdf.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = width - margin*2;
  const blue = [30,80,199], ink = [28,44,73], slate = [82,101,134];
  pdf.setProperties({title:pdfText(data.title),subject:pdfText(subtitle),author:'Bimbel Himawari'});
  pdf.setFont('helvetica','bold').setFontSize(21);
  const titleLines = pdf.splitTextToSize(pdfText(data.title),contentWidth);
  const bottomHeader = 40 + (titleLines.length-1)*9;
  const tableTop = bottomHeader + 6;

  function paper() {
    pdf.setFillColor(255,255,255).rect(0,0,width,height,'F');
  }

  function drawHeader() {
    pdf.setFillColor(...blue).rect(0,0,width,2.5,'F');
    pdf.setTextColor(...blue).setFont('helvetica','bold').setFontSize(9);
    pdf.text('BIMBEL HIMAWARI',margin,14);
    pdf.setTextColor(...ink).setFontSize(21);
    pdf.text(titleLines,margin,26);
    pdf.setTextColor(...slate).setFont('helvetica','normal').setFontSize(9);
    pdf.text(pdfText(subtitle)+' · Data demo',margin,bottomHeader-4);
    pdf.setDrawColor(220,230,244).line(margin,bottomHeader,width-margin,bottomHeader);
  }

  paper();
  let startY = tableTop;
  const bodyStyles = {font:'helvetica',fontSize:9,cellPadding:3,textColor:ink,overflow:'linebreak',valign:'middle'};
  if (data.summary?.length) {
    autoTable(pdf,{
      startY, margin:{left:margin,right:margin},theme:'plain',styles:bodyStyles,
      columnStyles:{0:{textColor:slate},1:{fontStyle:'bold',halign:'right'}},
      alternateRowStyles:{fillColor:[241,246,255]},
      body:data.summary.map(row => row.map(pdfText)),
    });
    startY = pdf.lastAutoTable.finalY + 6;
  }
  const currency = data.currencyColumns || [];
  autoTable(pdf,{
    startY, margin:{top:tableTop,left:margin,right:margin,bottom:17},
    head:[data.headers.map(pdfText)],
    body:data.rows.length ? data.rows.map(row => row.map((cell,index) => currency.includes(index) ? rupiah(cell) : pdfText(cell))) :
      [[{content:'Belum ada data pada periode ini.',colSpan:data.headers.length}]],
    styles:bodyStyles, headStyles:{fillColor:blue,textColor:255,fontStyle:'bold'},
    columnStyles:Object.fromEntries(currency.map(index => [index,{halign:'right'}])),
    alternateRowStyles:{fillColor:[246,249,254]}, rowPageBreak:'avoid',
    willDrawPage:({pageNumber}) => {
      if (pageNumber > 1) paper();
      drawHeader();
    },
  });

  const pages = pdf.getNumberOfPages();
  for (let page=1;page<=pages;page++) {
    pdf.setPage(page);
    pdf.setDrawColor(220,230,244).line(margin,height-13,width-margin,height-13);
    pdf.setTextColor(...slate).setFont('helvetica','normal').setFontSize(8);
    pdf.text('Bimbel Himawari',margin,height-7.5);
    pdf.text('Halaman '+page+' / '+pages,width-margin,height-7.5,{align:'right'});
  }
  return pdf;
}
