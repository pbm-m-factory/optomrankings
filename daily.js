// Replay the same editorial choices from dated public records, never from visitor state.
function dailyStatistics(archive,end,region){
  const dates=Object.keys(archive.days).filter(d=>d<=end).sort();
  const number=new Intl.NumberFormat('en-GB').format;
  const formatter=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const stamp=d=>formatter.format(new Date(d));
  const day=d=>Date.parse(d)/86400000;
  const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
  const wording=new Map(),prior=new Map(),people=new Map(),topics=new Map(),out=[];
  const schedule=['individual','overall','history','place','milestone','individual','overall','history','individual','unusual',
                  'place','individual','history','overall','individual','milestone','place','history','overall','individual'];
  const table=d=>{
    const list=archive.days[d];
    if(list?.length!==200)return [];
    const rows=list.map(([i,h,p,c],j)=>{
      const [id,name,inst,country]=archive.profiles[i];
      return {id,name,inst,country,h,p,c,rank:j+1};
    });
    if(new Set(rows.map(r=>r.id)).size!==200||rows.some(r=>!/^\d+$/.test(r.id)||!r.name||![r.h,r.p,r.c].every(v=>Number.isSafeInteger(v)&&v>=0)))return [];
    return rows;
  };
  const units={p:'papers',c:'citations'};
  const group=(rows,key)=>{
    const counts=new Map();
    for(const r of rows)counts.set(r[key],1+(counts.get(r[key])||0));
    return [...counts].sort((a,b)=>b[1]-a[1]);
  };
  const compare='./history.html#compare';
  // Earlier editions retain their original selection and wording.
  const first=new Map(),topTen=new Map();
  let previous=[],last,lastFeature=-Infinity,recordH=0;
  const start='2026-12-30';
  const join=names=>names.length===1?names[0]:names.slice(0,-1).join(', ')+' and '+names.at(-1);
  const general=['overall','history','place','unusual','overall','place','history'];
  const fullDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  for(const d of dates){

    const rows=table(d);
    if(!rows.length)continue;
    const oldRecord=recordH;
    recordH=Math.max(recordH,rows[0].h);
    const leaders=new Set(rows.slice(0,10).map(r=>r.id));
    for(const id of topTen.keys())if(!leaders.has(id))topTen.delete(id);
    for(const r of rows){
      if(!first.has(r.id))first.set(r.id,{date:d,rank:r.rank});
      if(r.rank<=10)topTen.set(r.id,(topTen.get(r.id)||0)+1);
    }
    if(d<'2026-11-25')continue;
    const today=day(d),pool=[],features=[],legacy=d<start;
    const eligible=!legacy&&today-lastFeature>=4;
    // Calculate the maximum over the entire comparison group before applying any exclusions.
    function best(group,metric,minimum,key,topic,priority,describe){
      if(!eligible||!group.length||today-(prior.get(key)??-Infinity)<90||today-(topics.get(topic)??-Infinity)<14)return;
      const value=Math.max(...group.map(metric));
      if(value<minimum)return;
      const winners=group.filter(r=>metric(r)===value);
      if(winners.length>3||winners.some(r=>today-(people.get(r.id)??-Infinity)<60))return;
      const ids=winners.map(r=>r.id),single=ids.length===1;
      const text=join(winners.map(r=>r.name))+describe(value,winners[0],single);
      if(today-(wording.get(text)??-Infinity)<90)return;
      features.push({kind:'leader',priority,key,topic,text,ids,id:single?ids[0]:'',
        href:single?'./history.html#person/'+ids[0]:compare,label:single?'Researcher history':'Compare rankings'});
    }
    const add=(kind,key,topic,text,href,label,id='')=>{
      if(today-(prior.get(key)??-Infinity)<90||today-(topics.get(topic)??-Infinity)<6)return;
      if(id&&today-(people.get(id)??-Infinity)<60)return;
      if(!legacy&&today-(wording.get(text)??-Infinity)<90)return;
      pool.push({kind,key,topic,text,href,label,id});
    };
    const person=(kind,topic,r,text)=>add(kind,topic+r.id,topic,r.name+text,'./history.html#person/'+r.id,'Researcher history',r.id);
    const before=new Map(previous.map(r=>[r.id,r]));
    const thresholds={h:[30,35,40,45,50,55,60,65,70,75,80,85,90,95,100],p:[100,150,200,250,300,350,400,450,500],c:[2000,3000,4000,5000,7500,10000,15000,20000,25000,30000]};
    for(const k of ['h','p','c']){
      const values=rows.map(r=>r[k]).sort((a,b)=>a-b);
      const median=(values[99]+values[100])/2;
      const href=k==='h'?'#distribution':'#rankings';
      const label=k==='h'?'Explore h-indices':'View rankings';
      const metric=k==='h'?'h-index':k==='p'?'number of papers':'citation count';
      add('overall','median'+k,'median','The median '+metric+' among the Top 200 is '+number(median)+'.',href,label);
      if(k!=='h'){
        const total=values.reduce((a,b)=>a+b,0);
        add('overall','sum'+k,'sum','Together, the 200 Scopus profiles record '+number(total)+' '+units[k]+'. A shared paper counts towards each co-author’s total.',href,label);
      }
      for(const t of thresholds[k]){
        const n=values.filter(v=>v>=t).length;
        if(n<2||n>185)continue;
        const desc=k==='h'?'an h-index of '+t+' or higher':'at least '+number(t)+' '+units[k];
        add('overall',k+t,'threshold'+k,(n%10===0?n/2+'% of the Top 200':n+' researchers in the Top 200')+' have '+desc+'.',href,label);
      }
      if(legacy)for(const r of rows){
        if(today-(people.get(r.id)??-Infinity)<60)continue;
        const old=before.get(r.id);
        if(old&&today-day(last)===1){
          const t=thresholds[k].filter(v=>old[k]<v&&r[k]>=v).at(-1);
          if(t)person('milestone','cross'+k,r,' has reached '+(k==='h'?'an h-index of '+r.h:'the '+number(t)+'-'+(k==='p'?'paper':'citation')+' milestone')+'.');
        }
        if(k==='h')person('individual','profile',r,' has an h-index of '+r.h+', with '+number(r.p)+' papers indexed in Scopus.');
        if(k==='p'&&r.p>=100)person('individual','papers',r,' has '+number(r.p)+' indexed papers and '+number(r.c)+' citations.');
        if(k==='c'&&r.p>=100&&r.c/r.p>=20)person('individual','average',r,' averages '+number(Math.round(r.c/r.p*10)/10)+' citations per paper across '+number(r.p)+' indexed papers.');
      }
    }
    const countries=group(rows,'country'),institutions=group(rows,'inst');
    for(const [groups,key] of [[countries,'countries'],[institutions,'institutions']]){
      const link='#'+key,label='Explore '+key;
      add('place',key,key+'Total','The Top 200 includes researchers affiliated with '+groups.length+' '+key+'.',link,label);
      for(const [name,n] of groups){
        if(n<2||!name)continue;
        const place=key==='countries'?region(name):name;
        add('place',key+name,key+'Spot',place+' is represented by '+n+' researchers in the Top 200.',link,label);
      }
      for(const t of [2,3,4,5,8,10]){
        const n=groups.filter(([,count])=>count>=t).length;
        if(n>=2)add('place',key+t,key+'Count',n+' '+key+' are represented by at least '+t+' researchers each in the Top 200.',link,label);
      }
    }
    for(const [a,b] of [[10,25],[25,50],[50,100],[100,150],[150,200]]){
      const gap=rows[a-1].h-rows[b-1].h;
      if(gap>1)add('unusual','gap'+a,'gap',gap+' h-index points separate positions '+a+' and '+b+' in the Top 200.','#rankings','View rankings');
    }
    const modes=group(rows,'h');
    if(modes.length>1&&modes[0][1]>modes[1][1])add('unusual','mode','mode','The most common h-index is '+modes[0][0]+', shared by '+modes[0][1]+' researchers.','#distribution','Explore h-indices');
    add('unusual','distinct','distinct','The Top 200 spans '+modes.length+' different h-index values, from '+rows[199].h+' to '+rows[0].h+'.','#distribution','Explore h-indices');
    for(const [h,n] of modes)if(n>=6)add('unusual','same'+h,'same',n+' researchers share an h-index of '+h+'.','#distribution','Explore h-indices');
    if(!legacy){
      for(const n of [3,5,10]){
        const share=institutions.slice(0,n).reduce((sum,g)=>sum+g[1],0);
        if(institutions.length>n&&institutions[n-1][1]>institutions[n][1])
          add('place','share'+n,'share','The '+n+' most represented institutions account for '+share+' of the Top 200.','#institutions','Explore institutions');
      }
      for(const n of [5,10,20,25,50]){
        const band=rows.slice(0,n);
        const count=new Set(band.map(r=>r.country)).size;
        if(count>1)add('place','reach'+n,'reach','The first '+n+' researchers in the ranking represent '+count+' countries.','#countries','Explore countries');
        const gap=rows[200-n].h-rows[199].h;
        if(gap>0)add('unusual','edge'+n,'edge','Just '+gap+' h-index '+(gap===1?'point separates':'points separate')+' the researchers ranked '+(201-n)+' and 200.','#rankings','View rankings');
      }
    }
    if(eligible){
      const milestone=Math.floor(recordH/10)*10;
      if(milestone>oldRecord&&last&&today-day(last)===1){
        const reached=rows.filter(r=>r.h>=milestone);
        best(reached,()=>1,1,'firstH'+milestone,'firstH',100,(_,r,one)=>
          (one?' is the first researcher':' are the first researchers')+' in the available Top 200 archive to reach an h-index of at least '+milestone+'.');
      }
      best(rows.filter(r=>r.p>=100),r=>r.c/r.p,1,'averageLeader','averageLeader',42,(v,r,one)=>
        (one?' has':' share')+' the highest average number of citations per paper among Top 200 researchers with at least 100 indexed papers ('+number(Math.round(v*10)/10)+').');
      best(rows,r=>r.rank<=10?topTen.get(r.id):0,30,'topTenRun','topTenRun',46,(v,r,one)=>
        (one?' has':' have')+' appeared in the top 10 in each of the last '+number(v)+' archived rankings, the longest current run.');
      best(rows,r=>first.get(r.id).rank-r.rank,20,'firstClimb','firstClimb',49,(v,r,one)=>
        (one?' has':' have')+' climbed '+v+' places since '+(one?'first appearing on '+stamp(first.get(r.id).date):'their first recorded appearances')+', the largest rise from a first recorded position among the current Top 200.');
    }
    for(const span of [30,90,180,365]){
      const earlier=new Date((today-span)*86400000).toISOString().slice(0,10);
      const past=table(earlier);
      if(!past.length)continue;
      const index=new Map(past.map(r=>[r.id,r]));
      const both=rows.filter(r=>index.has(r.id));
      const improved=both.filter(r=>index.get(r.id).h<r.h);
      const since=' since '+stamp(earlier)+'.';
      if(improved.length>1)add('history','growth'+span,'growth',improved.length+' of the '+both.length+' researchers in both rankings have increased their h-index'+since,compare,'Compare rankings');
      if(both.length<200)add('history','both'+span,'both',both.length+' researchers appear in both this ranking and the one from '+stamp(earlier)+'.',compare,'Compare rankings');
      const uniquePlaces=new Set(both.map(r=>r.country)).size;
      if(uniquePlaces>1)add('history','places'+span,'places','Researchers appearing in both this ranking and the one from '+stamp(earlier)+' now represent '+uniquePlaces+' countries.',compare,'Compare rankings');
      if(!legacy&&both.length>=175){
        const range=' between '+fullDate.format(new Date(earlier))+' and '+fullDate.format(new Date(d));
        const scope=' among the '+both.length+' researchers in both rankings.';
        const entrants=rows.filter(r=>first.get(r.id).date>earlier);
        if(entrants.length>=2)best(entrants,r=>201-r.rank,1,'entry'+span,'entry',52,(_,r)=>
          ' holds the highest rank ('+r.rank+') among the '+entrants.length+' current researchers who first appeared in the archive'+range+'.');
        for(const [k,min,weight,metric] of [['h',2,80,'h-index'],['rank',5,70,'ranking'],['p',5,60,'the number of indexed papers'],['c',100,55,'citation count']]){
          const gain=r=>(r[k]-index.get(r.id)[k])*(k==='rank'?-1:1);
          best(both,gain,min,'leader'+k+span,'leader'+k,weight+(span===30?4:0),(v,r,one)=>{
            const was=index.get(r.id)[k];
            if(k==='rank')return ' climbed '+v+' places'+(one?' (from '+was+' to '+r.rank+')':'')+range+', the largest rise'+scope;
            if(k==='h'&&one)return "’s h-index rose from "+was+' to '+r.h+range+', the largest increase'+scope;
            const unit=k==='h'?'points':k==='p'?'papers':'citations';
            return (one?' recorded':' each recorded')+' an increase in '+metric+
              (one?' (from '+number(was)+' to '+number(r[k])+')':' ('+number(v)+' '+unit+')')+range+', the largest gain'+scope;
          });
        }
        const doubled=both.filter(r=>index.get(r.id).c>0&&r.c>=2*index.get(r.id).c).length;
        if(doubled>=2)add('history','double'+span,'double',doubled+' of the '+both.length+' researchers in both rankings have at least twice as many recorded citations as on '+stamp(earlier)+'.',compare,'Compare rankings');
        const earlierCounts=new Map(group(past,'country'));
        const more=countries.filter(([code,count])=>count>(earlierCounts.get(code)||0)).length;
        if(more>1)add('history','more'+span,'more',more+' countries have more researchers in the Top 200 than on '+stamp(earlier)+'.',compare,'Compare rankings');
      }
      if(legacy)for(const r of both){
        if(today-(people.get(r.id)??-Infinity)<60)continue;
        const old=index.get(r.id);
        if(r.h>old.h)person('history','gainH',r,' has risen from an h-index of '+old.h+' to '+r.h+since);
        for(const k of ['p','c'])if(r[k]-old[k]>=(k==='p'?5:100))person('history','gain'+k,r,' has added '+number(r[k]-old[k])+' '+(k==='p'?'indexed papers':'citations')+since);
      }
    }
    const choose=kind=>pool.filter(x=>x.kind===kind);
    let options=[];
    if(legacy){
      if(today-(topics.get('milestone')??-Infinity)>=7)options=choose('milestone');
      if(!options.length)options=choose(schedule[out.length%schedule.length]);
      if(!options.length)options=choose('individual');
    }else{
      const highest=Math.max(...features.map(f=>f.priority));
      options=features.filter(f=>f.priority===highest);
      if(!options.length)options=choose(general[out.length%general.length]);
    }
    if(!options.length)options=pool;
    if(options.length){
      const item=options[hash(d)%options.length];
      wording.set(item.text,today);prior.set(item.key,today);topics.set(item.topic,today);
      if(item.kind==='milestone')topics.set(item.kind,today);
      if(item.ids){
        for(const id of item.ids)people.set(id,today);
        lastFeature=today;
      }else if(item.id)people.set(item.id,today);
      out.push({...item,date:d});
    }
    previous=rows;last=d;
  }
  return out.slice(-31).reverse();
}

function showDaily(archive,end,dateText){
  const records=archive.days[end];
  const matches=records?.length===200&&records.every(([i,h,p,c],j)=>{
    const r=rows[j];
    return r.id===archive.profiles[i][0]&&r.h===h&&r.papers===p&&r.citations===c;
  });
  if(!matches){
    $('#pastStatus').textContent='The archive and ranking are out of sync. Refresh in a few minutes to see the latest statistics.';
    return;
  }
  const [latest,...previous]=dailyStatistics(archive,end,countryName);
  if(latest?.date!==end)return;
  const sentence=(item,old=false)=>{
    const p=document.createElement('p');
    const link=document.createElement('a');
    link.href=old&&!item.id?'./history.html#compare':({'#countries':'./countries.html','#institutions':'./institutions.html'}[item.href]||item.href);
    link.textContent=(old&&!item.id&&!item.ids?'Explore history':item.label)+' →';
    // Style leading counts only at display time so the daily choice stays unchanged.
    const text=item.text.replace(/^(\d+)(%?)(?= )/,(_,digits,percent)=>
      sentenceCount(Number(digits))+(percent?' per cent':''));
    p.append(text,' ',link);
    return p;
  };
  const dateLabel=item=>{
    const label=document.createElement('time');
    label.dateTime=item.date;label.textContent=dateText(item.date);
    return label;
  };
  $('#dailyTitle').after(dateLabel(latest));
  $('#dailyFact').replaceChildren(sentence(latest));
  const list=$('#pastFacts');
  list.replaceChildren(...previous.map(item=>{
    const li=document.createElement('li');
    li.append(dateLabel(item),sentence(item,true));
    return li;
  }));
  $('#daily').dataset.ready='yes';
  $('#daily').hidden=page()!=='rankings';
  $('#pastStatus').textContent='Each figure uses the Top 200 on the date shown. Dates without a verified ranking are omitted.'+
    (previous.some(x=>x.date<'2026-12-29')?' Statistics before 29 December 2026 were reconstructed from the archive.':'');
}

// An open ranking may span the evening release. Offer a refresh without interrupting a search.
function watchDaily(end){
  const london=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
  let checked=0;
  async function check(){
    if(document.hidden||!navigator.onLine||!$('#refreshRanking').hidden||Date.now()-checked<240000)return;
    const parts=Object.fromEntries(london.formatToParts(new Date()).map(p=>[p.type,p.value]));
    const expected=new Date(Date.UTC(+parts.year,parts.month-1,+parts.day-(+parts.hour<21?1:0))).toISOString().slice(0,10);
    if(end>=expected)return;
    checked=Date.now();
    try{
      const response=await fetch('./snapshot.js',{cache:'no-cache'});
      if(!response.ok)return;
      const stamp=(await response.text()).match(/^const snapshot = \{updated:"([^"]+)"/)?.[1];
      if(Date.parse(stamp)>date.getTime())$('#refreshRanking').hidden=false;
    }catch{/* Keep the verified copy available offline. */}
  }
  $('#refreshRanking').onclick=()=>location.reload();
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
  setInterval(check,60000);
  check();
}
