// Use a single validated archive for both dates. No long-list data or live API access.
function achievementsFor(archive, current, end) {
  const dates=Object.keys(archive.days).filter(d=>d<=end).sort();
  const target=new Date(end);
  const day=target.getUTCDate();
  target.setUTCDate(0);
  target.setUTCDate(Math.min(day,target.getUTCDate()));
  const distance=d=>Math.abs(Date.parse(d)-target.getTime());
  const start=dates.filter(d=>d<end).sort((a,b)=>distance(a)-distance(b)||b.localeCompare(a))[0];
  if(!start || distance(start)>4*86400000) return null;
  function list(d){
    const a=archive.days[d].map(([i,h],n)=>{
      const [id,name]=archive.profiles[i];
      if(!/^\d+$/.test(id)||!Number.isInteger(h))throw Error('Invalid record');
      return {id,name,h,rank:n+1};
    });
    const map=new Map(a.map(r=>[r.id,r]));
    if(map.size!==200||a.length!==200)throw Error('Incomplete ranking');
    return map;
  }
  const first=list(start),last=list(end);
  if(current.length!==200||current.some(r=>last.get(r.id)?.rank!==r.rank||last.get(r.id)?.h!==r.h))
    throw Error('Snapshot mismatch');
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
    for(let h=30;h<=100;h+=10)if(previousHigh.get(r.id)<h&&h<=r.h)landmarks.push({...change,threshold:h});
  }
  gains.sort((a,b)=>b.points-a.points);
  rises.sort((a,b)=>b.places-a.places);
  return {start,end,newcomers,returns,gains,rises,landmarks,cutoff:[...first.values()].at(-1).h,latest:current.at(-1).h};
}

(async()=>{
  const status=$('#monthStatus');
  const unavailable=()=>{status.textContent='A full monthly comparison is unavailable for this snapshot. You can still explore the archived rankings.'};
  if(location.protocol==='file:'){
    status.innerHTML='<a href="https://pbm-m-factory.github.io/optomrankings/#achievements">Open the online monthly comparison →</a>';
    return;
  }
  const parts=new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/London'}).formatToParts(date);
  const end=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
  const dateText=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  let result;
  try{
    const response=await fetch('./history.html',{cache:'no-cache'});
    if(!response.ok)throw Error();
    const raw=(await response.text()).split('<script id="archive" type="application/json">')[1].split('</script>')[0];
    result=achievementsFor(JSON.parse(raw),rows,end);
  }catch{unavailable();return}
  if(!result){unavailable();return}
  const {start,newcomers,returns,gains,rises,landmarks,cutoff,latest}=result;
  const range=dateText(start)+' – '+dateText(end);
  const link=r=>'<a href="./history.html#person/'+r.id+'">'+escapeHTML(r.name)+'</a>';
  const join=arr=>new Intl.ListFormat('en-GB').format(arr);
  const people=arr=>join(arr.map(link));
  const move=(a,b)=>'from '+a+' to '+b;
  const units=(n,s)=>n+' '+s+(n===1?'':'s');
  const milestoneList=arr=>join([...new Set(arr.map(r=>r.threshold))].map(h=>
    people(arr.filter(r=>r.threshold===h))+' on reaching an h-index of '+h));
  const bullets=[];
  if(newcomers.length||returns.length){
    const clauses=[];
    if(newcomers.length)clauses.push(people(newcomers)+' on entering the Top 200');
    if(returns.length)clauses.push(people(returns)+' on returning to the Top 200');
    bullets.push(clauses.join(', and '));
  }
  if(gains.length){
    const n=gains[0].points,leaders=gains.filter(r=>r.points===n);
    bullets.push(people(leaders)+' on the largest h-index increase of the month, '+units(n,'point')+
      (leaders.length===1?' ('+move(leaders[0].old.h,leaders[0].h)+')':' each'));
  }
  if(rises.length){
    const n=rises[0].places,leaders=rises.filter(r=>r.places===n);
    const places=leaders.length===1?people(leaders):join(leaders.map(r=>link(r)+' <span class="positions">('+r.old.rank+' → '+r.rank+')</span>'));
    bullets.push(places+' on climbing '+units(n,'place')+(leaders.length===1?', '+move(leaders[0].old.rank,leaders[0].rank):' each')+', the biggest rise in the Top 200');
  }
  if(landmarks.length)bullets.push(milestoneList(landmarks));
  $('#rangeNote').textContent=range;
  $('#headlines').innerHTML=bullets.map(s=>'<li>'+s+'.</li>').join('');
  const toggle=$('#monthToggle');
  let compact=false;
  try{compact=localStorage.getItem('optomrankings-compact')==='yes'}catch{}
  function fold(){
    $('#monthCopy').hidden=compact;
    toggle.setAttribute('aria-expanded',String(!compact));
    toggle.textContent=compact?'Show':'Hide';
  }
  toggle.onclick=()=>{
    compact=!compact;fold();
    try{localStorage.setItem('optomrankings-compact',compact?'yes':'no')}catch{}
  };
  fold();
  $('#honours').hidden=page()!=='rankings'||!bullets.length;
  const section=(heading,arr,detail)=>arr.length?'<h2>'+heading+'</h2><ul>'+arr.map(r=>'<li>'+link(r)+'<span>'+detail(r)+'</span></li>').join('')+'</ul>':'';
  const tenth=rises[9]?.places||1;
  const best=rises.filter(r=>r.places>=tenth);
  status.textContent=range;
  $('#monthDetail').innerHTML=
    section('First appearances',newcomers,r=>'Rank '+r.rank)+
    section('Welcome back',returns,r=>'Rank '+r.rank)+
    section('h-index milestones',landmarks,r=>'Reached '+r.threshold)+
    section('Celebrating h-index increases',gains,r=>r.old.h+' → '+r.h+'  (+'+r.points+')')+
    section('Largest rises in the Top 200'+(best.length>10?' · including ties':''),best,r=>'Rank '+r.old.rank+' → '+r.rank+'  (↑'+r.places+')')+
    '<h2>About this month’s rankings</h2><p>The h-index at rank 200 '+(latest===cutoff?'remained at '+latest:'changed '+move(cutoff,latest))+'.</p>'+
    '<p>We compare the latest Top 200 with the closest ranking to one calendar month earlier, within four days. First appearances and returns refer to researchers in the latest list who were absent on the comparison date. We use earlier archived Scopus IDs to recognise returners.</p>'+
    '<p>Increases and rank rises require an appearance on both dates. We show the ten largest rises, including everyone tied for tenth. Milestones mark the first recorded crossing of each multiple of ten from 30 to 100 in our archive. Changes can reflect new citations, corrections or merged Scopus profiles.</p>'+
    '<p><a href="./history.html#compare">Explore the full ranking history →</a></p>';
})();
