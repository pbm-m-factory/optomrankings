"use strict";
// Small uncompressed ZIP writer for the five XML parts of an Excel workbook.
function workbook(table){
  const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const base='http://schemas.openxmlformats.org/';
  const rel=base+'officeDocument/2006/relationships';
  const main=base+'spreadsheetml/2006/main';
  const link=(type,target)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
  const content=table.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1);
    return '<c r="'+ref+'" '+(typeof v==='number'?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t>'+xml(v)+'</t></is>')+'</c>';
  }).join('')+'</row>').join('');
  const files={
    '[Content_Types].xml':'<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':link('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Top 200" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="15" customWidth="1"/><col min="2" max="2" width="32" customWidth="1"/><col min="3" max="3" width="55" customWidth="1"/><col min="4" max="11" width="16" customWidth="1"/><col min="12" max="13" width="24" customWidth="1"/><col min="14" max="14" width="65" customWidth="1"/><col min="15" max="15" width="25" customWidth="1"/></cols><sheetData>'+content+'</sheetData><autoFilter ref="A1:O'+table.length+'"/></worksheet>'
  };
  const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)];
  const encoder=new TextEncoder(),parts=[],directory=[];
  let offset=0;
  for(const [path,text] of Object.entries(files)){
    const name=encoder.encode(path),bytes=encoder.encode(text);
    let crc=-1;
    for(const byte of bytes){
      crc^=byte;
      for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const fields=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(name.length),0,0];
    const header=new Uint8Array([80,75,3,4,...fields,...name]);
    parts.push(header,bytes);
    directory.push(80,75,1,2,20,0,...fields,...Array(10).fill(0),...u32(offset),...name);
    offset+=header.length+bytes.length;
  }
  const count=Object.keys(files).length;
  return new Blob([...parts,new Uint8Array([...directory,80,75,5,6,0,0,0,0,...u16(count),...u16(count),...u32(directory.length),...u32(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function exportTable(format,table,date){
  if(format==='print')return window.print();
  const safe=v=>typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v;
  if(format==='copy')return navigator.clipboard.writeText(table.map(row=>row.map(safe).join('\t')).join('\n'));
  const blob=format==='xlsx'?workbook(table):new Blob(['\ufeff',table.map(row=>row.map(v=>'"'+String(safe(v)).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='optomrankings-'+date+'.'+format;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
