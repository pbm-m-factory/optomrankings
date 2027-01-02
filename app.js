"use strict";
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const escapeHTML = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const {rows,updated}=snapshot;
const marked=r=>typeof deceasedIds!=='undefined'&&deceasedIds.has(String(r.id));
const marker=r=>marked(r)?'<sup aria-hidden="true">*</sup><span class="sr"> (deceased)</span>':'';
const date = new Date(updated);
const time = $('time');
time.dateTime=updated;
time.textContent=date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' · '+updated.slice(11,16)+' UTC';
function freshness(){
  $('#late').hidden=Date.now()-date.getTime()<=36*60*60*1000;
}
freshness();
document.addEventListener('visibilitychange',freshness);
setInterval(freshness,15*60*1000);
// Check only the public snapshot. Keep the current view when there is no newer ranking.
const refreshStatus=$('#refreshStatus');
const refreshControls=[$('#checkRanking'),$('#late'),$('#refreshRanking')];
const pendingKey='optomrankings-refresh-time';
let clearFeedback;
function feedback(message){
  clearTimeout(clearFeedback);
  refreshStatus.textContent=message;
  clearFeedback=setTimeout(()=>{refreshStatus.textContent=''},10000);
}
try{
  const pending=sessionStorage.getItem(pendingKey);
  sessionStorage.removeItem(pendingKey);
  if(pending)feedback(date.getTime()>=Number(pending)?'Ranking refreshed.':'The new ranking is still loading. Please try again shortly.');
}catch{}
async function refreshPublishedRanking(){
  if(refreshControls[0].disabled)return;
  if(!navigator.onLine){feedback('You are offline. Reconnect to refresh the ranking.');return}
  refreshControls.forEach(button=>button.disabled=true);
  clearTimeout(clearFeedback);
  refreshStatus.textContent='Checking for a newer ranking…';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch('./snapshot.js?refresh='+Date.now(),{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error();
    const match=(await response.text()).match(/^const snapshot = \{updated:"([^"]+)",rows:(\[[\s\S]*\])\};\s*$/);
    const latest=match&&Date.parse(match[1]);
    if(!Number.isFinite(latest)||latest<date.getTime())throw Error();
    const records=JSON.parse(match[2]);
    if(records.length!==200||!records.every((row,i)=>row.rank===i+1&&row.id&&row.name))throw Error();
    if(latest===date.getTime()){
      freshness();
      feedback($('#late').hidden?'The ranking is up to date.':'No newer ranking has been published yet.');
      return;
    }
    try{sessionStorage.setItem(pendingKey,String(latest))}catch{}
    refreshStatus.textContent='Loading the new ranking…';
    location.reload();
  }catch{
    feedback('Unable to check for updates. The displayed ranking is unchanged. Please try again.');
  }finally{
    clearTimeout(timer);
    refreshControls.forEach(button=>button.disabled=false);
  }
}
refreshControls.forEach(button=>button.addEventListener('click',refreshPublishedRanking));
const regions=new Intl.DisplayNames('en-GB',{type:'region'});
const countryName=c=> c==='HK'?'Hong Kong':regions.of(c==='UK'?'GB':c);
const labels={rank:'Rank',name:'Researcher',institution:'Institution',country:'Country',h:'h-index',papers:'Papers',citations:'Citations',coauthors:'Co-authors',first:'First',last:'Last'};
const keys=Object.keys(labels);
const unique=k=>[...new Set(rows.map(r=>r[k]))];
const display=(k,v)=>k==='country'?countryName(v):v;
const compare=(a,b)=>String(a).localeCompare(String(b),'en',{sensitivity:'base',numeric:true});
const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const aliases={"7102337139": ["Jack  Greiner", "Jack Greiner"], "7004108096": ["Michael Kalloniatas", "Michael Kalloniatis"], "55688420400": ["Stephen Anderson", "Steve Anderson"], "6601948787": ["Wendy Marsch-Tootle", "Wendy Marsh-Tootle"], "6602729508": ["Kathryn Dumbleton", "Kathy Dumbleton"]};
const cutoff=rows.at(-1).h;
const country=$('#country'), institution=$('#institution'), low=$('#low'), high=$('#high');
const query=$('#query'), choice=$('#sortChoice'), filters=$('#filters');
const narrow=matchMedia('(max-width:900px)');
const curators=['Philip Morgan (UK)','George Morgan (UK)','Lyndon Jones (Canada)','Jason Nichols (US)','Nathan Efron (Australia)'];
const credit=new Intl.ListFormat('en-GB').formatToParts(curators);
const pages={
  rankings:['Global Optometrist Top\u00a0200 Research Ranking','Curated by '+credit.map(part=>part.value).join('')],
  statistics:['Previous daily statistics','The 30 most recent ranking days before the current edition.'],
  achievements:['Monthly achievements','Celebrating researchers in the Global Optometrist Top 200.'],
  countries:['Countries','Select a country to see its researchers. Country follows the research affiliation.'],
  institutions:['Institutions','Select an institution to see its researchers in global rank order.'],
  distribution:['Scopus h-index distribution','Select a range to see researchers with those h-indices. Both endpoints are included.'],
  methodology:['Methodology','Eligibility, ranking criteria and interpretation of the Scopus data.'],
  contribute:['Nominations and corrections','Both forms send submissions to the curators of the live ranking.']
};
// Public section URLs share an interface so chart selections and filters survive navigation.
const sections=['countries','institutions','methodology','achievements','statistics'];
function sectionOf(url){
  const key=url.hash.slice(1).split('/')[0];
  if(key==='analysis')return 'countries';
  if(Object.hasOwn(pages,key))return key;
  const file=url.pathname.split('/').pop().replace(/\.html$/,'');
  return sections.includes(file)?file:'rankings';
}
const page=()=>sectionOf(location);
function sectionURL(key,hash){
  if(sections.includes(key))return './'+key+'.html'+(key==='achievements'&&hash.startsWith('#achievements/')?hash:'');
  return (location.protocol==='file:'?'./index.html':'./')+(key==='rankings'?'':'#'+key);
}
function navigate(key,hash=''){
  const path=sectionURL(key,hash);
  if(location.protocol==='file:'){location.hash=hash||key;return}
  history.pushState(null,'',path);
  window.dispatchEvent(new Event('sectionchange'));
}
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');
  if(!a||a.target||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const raw=a.getAttribute('href');
  if(!sections.some(k=>raw.split('#')[0]==='./'+k+'.html')&&!['#rankings','#distribution','#contribute'].includes(raw))return;
  if(location.protocol==='file:'&&raw.startsWith('./'))return;
  e.preventDefault();
  navigate(sectionOf(a),a.hash);
});
const number=n=>n.toLocaleString('en-GB');
const profile=r=>'https://www.scopus.com/authid/detail.uri?authorId='+encodeURIComponent(r.id);
const span=r=>r.last-r.first;
const total=rows.length;
const indices=unique('h').sort((a,b)=>a-b);
$('#stats').innerHTML='<span><b>'+total+'</b> researchers</span><a href="./institutions.html"><b>'+unique('institution').length+'</b> institutions</a><a href="./countries.html"><b>'+unique('country').length+'</b> countries</a><a href="#distribution">Scopus h-index <b>'+cutoff+'–'+indices.at(-1)+'</b></a><a href="./methodology.html">Methodology</a>';
// The published Top 200 determines this count, independent of the current filters.
function countInWords(n){
  const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens='zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  if(n<20)return small[n];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?'-'+small[n%10]:'');
  return small[Math.floor(n/100)]+' hundred'+(n%100?' and '+countInWords(n%100):'');
}
function sentenceCount(n){
  const words=countInWords(n);
  return words[0].toUpperCase()+words.slice(1);
}
function thresholdText(h,count){
  return 'The current h-index threshold for inclusion in the Top 200 is '+h+'. '+
    sentenceCount(count)+(count===1?' researcher in the Top 200 has':' researchers in the Top 200 have')+
    ' this h-index. Other researchers with the same h-index may fall below rank 200 after tie-breaking.';
}
$('#cutoff').textContent=thresholdText(cutoff,rows.filter(r=>r.h===cutoff).length);

function options(select,list,first){
  const previous=select.value;
  select.replaceChildren(new Option(first,''),...list.map(([v,text])=>new Option(text,v)));
  if([...select.options].some(o=>o.value===previous))select.value=previous;
}
function groupsFor(key,set){
  const counts=new Map();
  for(const r of set)counts.set(r[key],(counts.get(r[key])||0)+1);
  return [...counts].sort(([a],[b])=>compare(display(key,a),display(key,b)));
}
function places(key,set){
  return groupsFor(key,set).map(([v,n])=>[v,display(key,v)+' ('+n+')']);
}
options(country,places('country',rows),'All countries');
function institutions(){
  options(institution,places('institution',rows.filter(r=>!country.value||r.country===country.value)),'All institutions');
}
institutions();
const range=Array.from({length:indices.at(-1)-cutoff+1},(_,i)=>cutoff+i);
for(const select of [low,high]){
  options(select,range.map(n=>[n,n]),select===low?'Min':'Max');
}
let sort='rank', direction=1, results=[];
$('thead tr').innerHTML=keys.map(k=>'<th scope="col"><button data-key="'+k+'">'+labels[k]+'</button></th>').join('')+'<th scope="col" aria-label="Details"></th>';
for(const k of keys){
  for(const d of [1,-1])choice.add(new Option((k==='rank'?'Global rank':labels[k])+(d===1?' ↑':' ↓'),k+':'+d));
}
choice.onchange=()=>{const [k,d]=choice.value.split(':');sort=k;direction=Number(d);render()};
all('th button').forEach(b=>b.onclick=()=>{
  const k=b.dataset.key;
  direction=sort===k?-direction:['name','country','institution','rank'].includes(k)?1:-1;
  sort=k;render();
});
function linkedName(name){
  // Keep the arrow with the last word or hyphenated part. Long names can still wrap.
  const end=name.match(/[^\s-]{1,8}$/u)?.[0]||name.slice(-1);
  return escapeHTML(name.slice(0,-end.length))+'<span class="nameEnd">'+escapeHTML(end)+'</span>';
}
function cell(r,k){
  if(k==='name')return '<a target="_blank" rel="noopener" href="'+profile(r)+'">'+linkedName(r.name)+marker(r)+'<span class="sr"> on Scopus</span></a>';
  if(k==='country')return '<abbr title="'+escapeHTML(countryName(r.country))+'">'+r.country+'</abbr>';
  if(k==='h')return '<b>'+r.h+'</b>';
  return escapeHTML(['papers','citations','coauthors'].includes(k)?number(r[k]):r[k]);
}
function render(){
  const terms=normal(query.value).split(/\s+/);
  const min=Number(low.value),max=Number(high.value)||Infinity;
  results=rows.filter(r=>{
    const text=normal([r.name,...(aliases[r.id]||[]),r.institution,countryName(r.country),r.country,r.id].join(' '));
    return (!country.value||country.value===r.country)&&(!institution.value||institution.value===r.institution)
      &&r.h>=min&&r.h<=max&&terms.every(t=>text.includes(t));
  }).sort((a,b)=>direction*compare(display(sort,a[sort]),display(sort,b[sort]))||a.rank-b.rank);
  $('#deceasedNote').hidden=!results.some(marked);
  choice.value=sort+':'+direction;
  for(const b of all('th button')){
    const th=b.parentElement;
    if(sort===b.dataset.key)th.setAttribute('aria-sort',direction===1?'ascending':'descending');
    else th.removeAttribute('aria-sort');
  }
  const active=[country.value&&countryName(country.value),institution.value,
    min||high.value?'h-index '+(min||cutoff)+'–'+(high.value||indices.at(-1)):''].filter(Boolean);
  $('#toggle').textContent='Filters'+(active.length?' ('+active.length+')':'');
  const summary=[results.length+' of '+total+' researchers',...active];
  if(query.value.trim())summary.push('“'+query.value.trim()+'”');
  $('#status').textContent=summary.join(' · ');
  const order=document.createElement('span');
  order.className='order';
  order.textContent=' · '+(sort==='rank'?'Global rank':labels[sort])+(direction===1?' ↑':' ↓');
  $('#status').append(order);
  $('#message').textContent='';
  all('.reset').forEach(b=>b.hidden=!(active.length||query.value||sort!=='rank'||direction!==1));
  $('#empty').hidden=!!results.length;
  all('[data-format]').forEach(b=>b.disabled=!results.length);
  const heading=$('th [data-key="rank"]');
  const metric=direction===-1&&['papers','citations','coauthors','h'].includes(sort);
  heading.textContent=results.length!==total?'Position':sort==='rank'&&direction===1?'Rank':metric?labels[sort]+' rank':'Position';
  heading.title='Sort by global rank';
  heading.setAttribute('aria-label',heading.textContent+'. Sort by global rank');
  $('tbody').innerHTML=results.map((r,i)=>'<tr>'+keys.map(k=>'<td>'+(k==='rank'?i+1:cell(r,k))+'</td>').join('')+
    '<td><button class="expand" aria-expanded="false" aria-label="Details for '+escapeHTML(r.name)+'" data-rank="'+r.rank+'"></button></td></tr>').join('');
}
$('tbody').onclick=e=>{
  const b=e.target.closest('.expand');if(!b)return;
  const tr=b.closest('tr'),r=rows[Number(b.dataset.rank)-1];
  const open=b.getAttribute('aria-expanded')==='true';
  b.setAttribute('aria-expanded',String(!open));
  if(open){tr.nextElementSibling.remove();return}
  const items=[['Global rank',r.rank],['Institution',r.institution],['Country',countryName(r.country)],['h-index',r.h],
    ['Papers',number(r.papers)],['Citations',number(r.citations)],['Co-authors',number(r.coauthors)],
    ['Publication years',r.first+'–'+r.last],['Publication span',span(r)+' years'],['Scopus ID',r.id]];
  const former=(aliases[r.id]||[]).filter(n=>n!==r.name);
  if(former.length)items.push(['Earlier recorded names',former.join(' · ')]);
  const projection = !marked(r) && typeof deceasedIds!=='undefined' && typeof projectionNames !== 'undefined' && projectionNames.has(String(r.id))
    ? ' · <a href="./projections.html?author='+encodeURIComponent(r.id)+'">View h-index projection</a>'
    : '';
  tr.insertAdjacentHTML('afterend','<tr class="detail"><td colspan="11"><dl>'+items.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+escapeHTML(v)+'</dd></div>').join('')+'</dl><a target="_blank" rel="noopener" href="'+profile(r)+'">View Scopus profile ↗</a> · <a href="./history.html#person/'+r.id+'">View ranking history</a>'+projection+' · <a href="'+escapeHTML(correction(r))+'" target="_blank" rel="noreferrer">Suggest a correction ↗</a> · <button class="textAction" data-link>Copy researcher link</button> · <button class="textAction" data-pdf>Print profile / PDF</button> <span role="status"></span></td></tr>');
};
function correction(r){
 const url=new URL('https://docs.google.com/forms/d/e/1FAIpQLSfyhawNv83rzcGVoQ82TY1fQdVmTSy0k882s49EFm5w7saJRw/viewform');
 url.searchParams.set('entry.1172805914',r.name+' · Scopus ID '+r.id+' · '+r.institution+'\nSuggested change: ');
 return url.href;
}
async function copyText(value,status){
 try{await navigator.clipboard.writeText(value);status.textContent='Copied.'}
 catch{status.textContent='Copy this text manually: '+value}
}
$('#cite').onclick=()=>copyText($('#cite').previousElementSibling.textContent+' https://doi.org/10.1080/08164622.2021.1878863',$('#citationStatus'));
$('tbody').addEventListener('click',e=>{
 const btn=e.target.closest('[data-link],[data-pdf]');if(!btn)return;
 const tr=btn.closest('tr'),r=rows[+tr.previousElementSibling.querySelector('.expand').dataset.rank-1];
 const url=new URL('./history.html#person/'+r.id,location.href).href;
 if(btn.hasAttribute('data-link'))return copyText(url,tr.querySelector('[role=status]'));
 const el=document.createElement('div');el.id='profilePrint';
 el.innerHTML='<h2>OptomRankings · Global Top 200</h2><h1>'+escapeHTML(r.name)+(marked(r)?' <small>(deceased)</small>':'')+'</h1><p>'+updated.slice(0,10)+' UTC</p>'+tr.querySelector('dl').outerHTML+'<p>'+escapeHTML(url)+'</p>'+$('.disclaimer').outerHTML;
 document.body.append(el);document.body.classList.add('printOne');
 const clean=()=>{el.remove();document.body.classList.remove('printOne')};
 window.addEventListener('afterprint',clean,{once:true});window.print();
});
function clearSelection(){
  query.value=country.value=low.value=high.value=institution.value='';
  institutions();sort='rank';direction=1;
}
all('.reset').forEach(b=>b.onclick=()=>{clearSelection();render();query.focus()});
query.oninput=render;
country.onchange=()=>{institutions();render()};
institution.onchange=render;
for(const select of [low,high])select.onchange=()=>{
  if(low.value&&high.value&&Number(low.value)>Number(high.value)){
    (select===low?high:low).value='';
  }
  render();
};
function showFilters(open){
  $('#toggle').setAttribute('aria-expanded',String(open));
  filters.hidden=page()!=='rankings'||(narrow.matches&&!open);
}
function moveFilters(){
  if(narrow.matches)$('#mobileFilters').append(filters);
  else $('.help').before(filters);
  showFilters(false);
}
$('#toggle').onclick=()=>{
  showFilters(filters.hidden);
  if(!filters.hidden)country.focus({preventScroll:true});
};
narrow.addEventListener('change',moveFilters);
moveFilters();

const menu=$('#exports');
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false});
document.addEventListener('keydown',e=>{if(menu.open&&e.key==='Escape'){menu.open=false;$('summary').focus()}});
all('[data-format]').forEach(b=>b.onclick=async()=>{
  menu.open=false;$('summary').focus();
  if(!results.length)return;
  const head=['Global rank','Researcher','Institution','Country code','h-index','Papers','Citations','Co-authors','First year','Last year','Span (years)','Country','Scopus ID','Scopus profile','Snapshot (UTC)'];
  const table=[head,...results.map(r=>[...keys.map(k=>r[k]),span(r),countryName(r.country),String(r.id),profile(r),updated])];
  try{
    await exportTable(b.dataset.format,table,updated.slice(0,10));
    if(b.dataset.format==='copy')$('#message').textContent='Copied '+(table.length-1)+' rows.';
  }catch(error){$('#message').textContent='Export unavailable. Try CSV instead.';console.error(error)}
});

const chartSearch=$('#chartSearch');
function chart(){
  const view=page(),bins=view==='distribution',key=view==='countries'?'country':'institution';
  let groups=[];
  if(bins){
    for(let n=Math.floor(cutoff/10)*10;n<=indices.at(-1);n+=10){
      const start=Math.max(n,cutoff),end=Math.min(n+9,indices.at(-1));
      groups.push({label:start+'–'+end,count:rows.filter(r=>r.h>=start&&r.h<=end).length,apply(){
        low.value=start;high.value=end;
      }});
    }
  }else{
    groups=groupsFor(key,rows).sort((a,b)=>b[1]-a[1]).map(([value,count])=>({
      value,label:display(key,value),count,apply(){
        if(key==='country'){country.value=value;institutions()}else institution.value=value;
      }
    }));
  }
  const peak=Math.max(...groups.map(g=>g.count));
  const visible=groups.filter(g=>normal(g.label).includes(normal(chartSearch.value)));
  $('.chartTools label').hidden=bins;
  $('#chartLabel').textContent='Find '+(key==='country'?'a country':'an institution');
  $('#groups').textContent=bins?'All '+total+' researchers':visible.length+' of '+groups.length+' '+view;
  $('.axis span').textContent=bins?'h-index range':key==='country'?'Country':'Institution';
  $('#chartNote').textContent='Shares use all '+total+' researchers. '+(bins?'The first and last ranges stop at the observed minimum and maximum.':'Each bar is scaled to the largest group in the full chart.');
  $('#chart').innerHTML=visible.map(g=>'<button class="chartrow" '+(g.count?'':'disabled')+'><span>'+escapeHTML(g.label)+'</span><span class="track"><i style="width:'+100*g.count/peak+'%"></i></span><strong>'+g.count+'</strong><span>'+(100*g.count/total)+'%</span></button>'+(bins?'':'<a class="groupLink" aria-label="Profile for '+escapeHTML(g.label)+'" href="./history.html#groups/'+key+'/'+encodeURIComponent(g.value)+'">Profile &amp; trend →</a>')).join('')||'<p>No matches. Try a shorter search.</p>';
  all('.chartrow').forEach((button,i)=>button.onclick=()=>{
    clearSelection();visible[i].apply();render();navigate('rankings');
  });
}
chartSearch.oninput=chart;
const initialSection=sectionOf({hash:'',pathname:location.pathname});
const description=$('meta[name=description]'),initialDescription=description.content;
function route(){
  const key=page(),analysis=['countries','institutions','distribution'].includes(key);
  // Normalise old bookmarks without dropping annual and Roll of Honour selections.
  if(location.protocol!=='file:'&&location.hash&&location.hash!=='#top'&&location.hash!=='#content'){
    const dest=new URL(sectionURL(key,location.hash),location.href);
    if(dest.pathname!==location.pathname||dest.hash!==location.hash)history.replaceState(null,'',dest);
  }
  const filename=sections.includes(key)?key+'.html':'';
  $('link[rel=canonical]').href='https://optomrankings.com/'+filename;
  for(const id of ['rankings','methodology','contribute','achievements','statistics'])$('#'+id).hidden=key!==id;
  $('#analysis').hidden=!analysis;
  $('#stats').hidden=key!=='rankings';
  $('#daily').hidden=key!=='rankings'||!$('#daily').dataset.ready;
  $('#honours').hidden=key!=='rankings'||!$('#honours').dataset.ready;
  for(const link of all('nav a')){
    if(link.hash==='#'+key||link.getAttribute('href')==='./'+filename)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  $('h1').textContent=pages[key][0];
  document.querySelector('aside').scrollTop=0;
  document.title=pages[key][0]+' | OptomRankings';
  description.content=key===initialSection?initialDescription:pages[key][1];
  if(key==='rankings'){
    $('#intro').replaceChildren('Curated by ',...credit.map(({type,value})=>{
      if(type==='literal')return value;
      const name=document.createElement('span');
      name.textContent=value;
      return name;
    }));
  }else $('#intro').textContent=pages[key][1];
  menu.open=false;showFilters(false);
  if(analysis){chartSearch.value='';chart()}
  window.scrollTo(0,0);
}
function updateSection(){route();$('h1').focus({preventScroll:true})}
window.addEventListener('sectionchange',updateSection);
window.addEventListener('popstate',()=>window.dispatchEvent(new Event('sectionchange')));
window.addEventListener('hashchange',updateSection);
$('.skip').onclick=$('#back').onclick=e=>{e.preventDefault();window.scrollTo(0,0);$('h1').focus({preventScroll:true})};
const memoryKey='optomrankings-filters',remember=$('#remember');
function persist(){
 try{
  if(!remember.checked)localStorage.removeItem(memoryKey);
  else localStorage.setItem(memoryKey,JSON.stringify([country.value,institution.value,low.value,high.value]));
 }catch{remember.checked=false;remember.disabled=true}
}
try{
 const values=JSON.parse(localStorage.getItem(memoryKey));
 if(Array.isArray(values)&&values.length===4){
  remember.checked=true;
  [country,institution,low,high].forEach((el,i)=>{
   if(i===1)institutions();
   if([...el.options].some(o=>o.value===values[i]))el.value=values[i];
  });
 }
}catch{}
filters.addEventListener('change',persist);
all('.reset').forEach(b=>b.addEventListener('click',persist));
render();route();
