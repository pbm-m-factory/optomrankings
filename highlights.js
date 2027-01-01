// Use a single validated archive for both dates. No long-list data or live API access.
function monthEnds(now){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'numeric'}).formatToParts(now);
  const part=k=>Number(parts.find(p=>p.type===k).value);
  return [2,1].map(offset=>new Date(Date.UTC(part('year'),part('month')-offset,0)).toISOString().slice(0,10));
}
function achievementsFor(archive, current, end, period='month', fixedStart=null, now=new Date()) {
  if(period==='month'){
    const [before,after]=monthEnds(now).map(boundary=>Object.keys(archive.days)
      .filter(d=>d<=end&&d<=boundary&&Date.parse(boundary)-Date.parse(d)<=4*86400000).sort().at(-1));
    if(!before||!after)return null;
    fixedStart=before;
    if(after!==end)current=null;
    end=after;
  }
  const dates=Object.keys(archive.days).filter(d=>d<=end).sort();
  const target=new Date(end);
  const day=target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth()-(period==='five'?60:12)+1,0);
  target.setUTCDate(Math.min(day,target.getUTCDate()));
  const distance=d=>Math.abs(Date.parse(d)-target.getTime());
  const start=fixedStart||dates.filter(d=>d<end).sort((a,b)=>distance(a)-distance(b)||b.localeCompare(a))[0];
  const tolerance=period==='five'?183:31;
  if(!start||start>=end||(!fixedStart&&distance(start)>tolerance*86400000)) return null;
  function list(d){
    const a=archive.days[d].map(([i,h],n)=>{
      const [id,name]=archive.profiles[i];
      if(!/^\d+$/.test(id)||!Number.isInteger(h)||h<0||h>10000)throw Error('Invalid record');
      return {id,name,h,rank:n+1};
    });
    const map=new Map(a.map(r=>[r.id,r]));
    if(map.size!==200||a.length!==200)throw Error('Incomplete ranking');
    return map;
  }
  const first=list(start),last=list(end);
  if(current&&(current.length!==200||current.some(r=>last.get(r.id)?.rank!==r.rank||last.get(r.id)?.h!==r.h)))
    throw Error('Snapshot mismatch');
  const currentSize=[...last.keys()].filter(id=>first.has(id)).length;
  const previousHigh=new Map();
  for(const d of dates){
    if(d>start)break;
    for(const [i,h] of archive.days[d]){
      const id=archive.profiles[i][0];
      previousHigh.set(id,Math.max(previousHigh.get(id)??0,h));
    }
  }
  const newcomers=[],returns=[],gains=[],rises=[],landmarks=[];
  for(const r of last.values()){
    const old=first.get(r.id);
    if(!old){(previousHigh.has(r.id)?returns:newcomers).push(r);continue}
    const change={...r,old,points:r.h-old.h,places:old.rank-r.rank};
    if(change.points>0)gains.push(change);
    if(change.places>0)rises.push(change);
    for(let h=30;h<=r.h;h+=10)if(previousHigh.get(r.id)<h)landmarks.push({...change,threshold:h});
  }
  gains.sort((a,b)=>b.points-a.points);
  rises.sort((a,b)=>b.places-a.places);
  return {start,end,newcomers,returns,gains,rises,landmarks,cutoff:[...first.values()].at(-1).h,latest:[...last.values()].at(-1).h,matched:currentSize};
}

(async()=>{
  const status=$('#monthStatus');
  const unavailable=()=>{status.textContent='A verified comparison is unavailable for these dates. Please check the historical rankings.'};
  if(location.protocol==='file:'){
    status.innerHTML='<a href="https://pbm-m-factory.github.io/optomrankings/achievements.html">Open the online monthly comparison →</a>';
    return;
  }
  const parts=new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/London'}).formatToParts(date);
  const end=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
  const dateText=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  if(typeof watchDaily==='function')watchDaily(end);
  let archive;
  try{
    const response=await fetch('./history.html',{cache:'no-cache'});
    if(!response.ok)throw Error();
    const raw=(await response.text()).split('<script id="archive" type="application/json">')[1].split('</script>')[0];
    archive=JSON.parse(raw);
  }catch{unavailable();return}
  try{showDaily(archive,end,dateText)}catch(error){console.warn('Daily statistics unavailable',error)}
  const link=r=>'<a href="./history.html#person/'+r.id+'">'+escapeHTML(r.name)+'</a>';
  const join=arr=>new Intl.ListFormat('en-GB').format(arr);
  const people=arr=>join(arr.map(link));
  const move=(a,b)=>'from '+a+' to '+b;
  const units=(n,s)=>n+' '+s+(n===1?'':'s');
  const milestoneList=arr=>join([...new Set(arr.map(r=>r.threshold))].map(h=>
    people(arr.filter(r=>r.threshold===h))+' on reaching an h-index of '+h));
  const periods={
    month:['In the past month…','Monthly achievements','one month'],
    year:['In the past year…','Annual achievements','one year'],
    five:['In the past five years…','Five-year achievements','five years']
  };
  const days=Object.keys(archive.days).filter(d=>d<=end).sort();
  const years=[...new Set(days.map(d=>d.slice(0,4)))].reverse();
  const saved=new Map();
  const previousYear=()=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric'}).format(new Date()))-1;
  function annualResult(year){
    const entry=calendar(String(year));
    if(!entry.last?.startsWith(year+'-12'))return null;
    return entry.result&&{...entry.result,coverage:entry.label};
  }
  function comparePeriod(key){
    if(!saved.has(key))saved.set(key,key==='year'?annualResult(previousYear()):achievementsFor(archive,rows,end,key));
    return saved.get(key);
  }
  function calendar(year){
    const annual=days.filter(d=>d.startsWith(year+'-'));
    const last=annual.at(-1);
    if(!last)return {result:null};
    const prior=days.filter(d=>d.startsWith((Number(year)-1)+'-12')).at(-1);
    const first=prior||annual[0];
    const result=first===last?null:achievementsFor(archive,last===end?rows:null,last,'year',first);
    const label=!result?'One archived ranking':!prior?'Partial year':last===end&&!last.endsWith('12-31')?'Year to date':
      last.endsWith('12-31')&&first.endsWith('12-31')?'Calendar year':'Partial year';
    return {result,label,last};
  }
  const monthLabel=r=>new Date(r.end).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  const range=r=>dateText(r.start)+' – '+dateText(r.end);
  function eligible(r){
    const out={...r};
    for(const field of ['newcomers','returns','gains','rises','landmarks'])
      out[field]=typeof deceasedIds==='undefined'?[]:r[field].filter(x=>!marked(x));
    return out;
  }
  function headlines(r,monthly){
    const {newcomers,returns,gains,rises,landmarks}=eligible(r);
    const bullets=[];
    if(monthly&&(newcomers.length||returns.length)){
      const clauses=[];
      if(newcomers.length)clauses.push(people(newcomers)+' on entering the Top 200');
      if(returns.length)clauses.push(people(returns)+' on returning to the Top 200');
      bullets.push(clauses.join(', and '));
    }
    if(gains.length&&gains[0].points===r.gains[0].points){
      const n=gains[0].points,leaders=gains.filter(x=>x.points===n);
      bullets.push(people(leaders)+' on the largest h-index increase, '+units(n,'point')+
        (leaders.length===1?' ('+move(leaders[0].old.h,leaders[0].h)+')':' each'));
    }
    if(rises.length&&rises[0].places===r.rises[0].places){
      const n=rises[0].places,leaders=rises.filter(x=>x.places===n);
      const places=leaders.length===1?people(leaders):join(leaders.map(x=>link(x)+' <span class="positions">('+x.old.rank+' → '+x.rank+')</span>'));
      bullets.push(places+' on climbing '+units(n,'place')+(leaders.length===1?', '+move(leaders[0].old.rank,leaders[0].rank):' each')+', the biggest rise in the Top 200');
    }
    if(landmarks.length){
      const high=Math.max(...landmarks.map(x=>x.threshold));
      bullets.push(milestoneList(monthly?landmarks:landmarks.filter(x=>x.threshold===high)));
    }
    return bullets.map(s=>'<li>'+s+'.</li>').join('');
  }
  const toggle=$('#monthToggle');
  let compact=false,selected='month';
  try{
    compact=localStorage.getItem('optomrankings-compact')==='yes';
    const pref=localStorage.getItem('optomrankings-period');
    if(Object.hasOwn(periods,pref))selected=pref;
  }catch{}
  function fold(){
    $('#monthCopy').hidden=compact;
    toggle.setAttribute('aria-expanded',String(!compact));
    toggle.textContent=compact?'Show':'Hide';
  }
  toggle.onclick=()=>{
    compact=!compact;fold();
    try{localStorage.setItem('optomrankings-compact',compact?'yes':'no')}catch{}
  };
  const href=k=>'./achievements.html'+(k==='month'?'':'#achievements/'+k);
  function renderHome(){
    const r=comparePeriod(selected);
    const calendarView=selected!=='five';
    const label=r&&(selected==='month'?monthLabel(r):r.end.slice(0,4));
    const partial=selected==='year'&&r&&(r.start!==(Number(label)-1)+'-12-31'||r.end!==label+'-12-31');
    const note=$('#rangeNote');
    note.textContent=!r?'Comparison unavailable':partial?'Partial year · '+range(r):calendarView?'':range(r);
    note.hidden=!note.textContent;
    $('#headlines').innerHTML=r?headlines(r,selected==='month'):'';
    const hasStories=$('#headlines').childElementCount>0;
    $('#monthTitle').textContent=calendarView&&hasStories?'For '+label+', we congratulate…':calendarView?periods[selected][1]:periods[selected][0];
    $('#monthCopy strong').hidden=calendarView&&hasStories;
    $('#monthCopy strong').textContent=hasStories?'We congratulate:':'Explore the archive for more achievements.';
    $('#allAchievements').textContent='All '+periods[selected][1].toLowerCase()+' →';
    $('#allAchievements').href=href(selected);
    all('#periodPicks button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.span===selected)));
    $('#honours').dataset.ready='true';
    $('#honours').hidden=page()!=='rankings';
    fold();
  }
  all('#periodPicks button').forEach(b=>b.onclick=()=>{
    selected=b.dataset.span;
    if(compact)toggle.click();
    try{localStorage.setItem('optomrankings-period',selected)}catch{}
    renderHome();
  });
  const section=(heading,arr,detail)=>arr.length?'<h2>'+heading+'</h2><ul>'+arr.map(r=>'<li>'+link(r)+'<span>'+detail(r)+'</span></li>').join('')+'</ul>':'';
  function details(r,key){
    const {newcomers,returns,gains,rises,landmarks,cutoff,latest}=eligible(r);
    const best=rises.filter(x=>x.places>=(r.rises[9]?.places||1));
    const monthly=key==='month';
    const milestones=landmarks.slice().sort((a,b)=>b.threshold-a.threshold);
    return (monthly?section('First appearances',newcomers,x=>'Rank '+x.rank)+section('Welcome back',returns,x=>'Rank '+x.rank):'')+
      section('Largest rises in the Top 200'+(best.length>10?' · including ties':''),best,x=>'Rank '+x.old.rank+' → '+x.rank+'  (↑'+x.places+')')+
      section('h-index milestones',milestones,x=>'Reached '+x.threshold)+
      section('Celebrating h-index increases',gains,x=>x.old.h+' → '+x.h+'  (+'+x.points+')')+
      '<h2>About this comparison</h2><p>'+r.matched+' researchers appeared on both dates. '+r.gains.length+' of them increased their h-index. '+
      (monthly?'The h-index at rank 200 '+(latest===cutoff?'remained at '+latest:'changed '+move(cutoff,latest))+'. ':'')+'</p>'+
      '<p>'+(key==='roll'||key==='year'?'The comparison runs from the last ranking in December of the previous year to the last available ranking of the selected year. If the December ranking is missing, the first record of the selected year provides the baseline. The dates show the shorter period.':
       monthly?'The comparison uses the last available rankings for two consecutive calendar months ('+range(r)+'). Both must be within four days of month end.':
       'The comparison uses the latest Top 200 and the ranking closest to '+periods[key][2]+' earlier. The dates reflect the available records.')+
      (monthly?' First appearances and returns refer to researchers absent at the start. Earlier Scopus IDs distinguish returning researchers.':'')+'</p>'+
      '<p>Scopus IDs identify the same researchers on both dates. The ten largest rises include all ties. Milestones are multiples of ten from 30 onwards reached by the end date for the first time in the available records. Archive gaps, corrections and profile mergers can affect recorded changes.</p>'+
      '<p><a href="./history.html#compare">Explore the full ranking history →</a></p>';
  }
  function renderDetail(){
    if(page()!=='achievements')return;
    const [,slug,y]=location.hash.split('/');
    const key=slug==='roll'?'roll':Object.hasOwn(periods,slug)?slug:'month';
    const roll=key==='roll',year=years.includes(y)?y:years[0];
    const entry=roll?calendar(year):null;
    const result=roll?entry.result:comparePeriod(key);
    const title=roll?year+' Roll of Honour':periods[key][1];
    $('h1').textContent=title;document.title=title+' | OptomRankings';
    $('#copyStatus').textContent='';
    const yearBar=$('#yearLinks');
    yearBar.hidden=!roll;
    yearBar.innerHTML=roll?years.map(v=>'<a href="./achievements.html#achievements/roll/'+v+'"'+(v===year?' aria-current="page"':'')+'>'+v+'</a>').join(''):'';
    all('#detailPeriods a').forEach(a=>{
      if(a.getAttribute('href')===href(key))a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    $('#shareHonours').onclick=()=>copyText(new URL(href(key)+(roll?'/'+year:''),location.href).href,$('#copyStatus'));
    $('#printHonours').onclick=()=>window.print();
    $('#rollStory').replaceChildren();$('#monthDetail').replaceChildren();
    if(!result){
      if(roll){
        status.textContent=entry.label+' · '+dateText(entry.last);
        $('#monthDetail').innerHTML='<p>This year has only one usable ranking and no previous December baseline. A comparison requires two dates.</p><a href="./history.html#yearly">See the annual h-index table →</a>';
      }else unavailable();
      return;
    }
    status.textContent=key==='month'?monthLabel(result):key==='year'?result.end.slice(0,4)+' · '+result.coverage+' · '+range(result):(roll?entry.label+' · ':'')+range(result);
    const story=headlines(result,key==='month');
    if(story)$('#rollStory').innerHTML='<strong>We congratulate:</strong><ul>'+story+'</ul>';
    $('#monthDetail').innerHTML=details(result,key);
  }
  try{renderHome();renderDetail()}catch{unavailable()}
  window.addEventListener('hashchange',renderDetail);
  window.addEventListener('sectionchange',renderDetail);
  let boundary=monthEnds(new Date())[1];
  function checkMonth(){
    const next=monthEnds(new Date())[1];
    if(next===boundary)return;
    boundary=next;
    saved.delete('month');
    saved.delete('year');
    try{renderHome();renderDetail()}catch{unavailable()}
  }
  window.addEventListener('pageshow',checkMonth);
  document.addEventListener('visibilitychange',checkMonth);
  setInterval(checkMonth,60000);
})();
