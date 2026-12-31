// GoatCounter /count parameters: https://www.goatcounter.com/help/pixel
// Use only fixed labels. Never forward the URL, search text, title or link contents.
(() => {
  'use strict';
  const preview = location.hostname === 'pbm-m-factory.github.io' &&
    location.pathname.startsWith('/optomrankings/');
  const live = ['optomrankings.com','www.optomrankings.com'].includes(location.hostname);
  if ((!preview && !live) || location.protocol !== 'https:' || window.top !== window.self) return;
  const prefix = preview ? 'preview' : 'live';
  const shared=!!document.getElementById('rankings');
  const file = shared?'index.html':location.pathname.split('/').pop() || 'index.html';
  const routes = {
    'index.html':['rankings','achievements','statistics','countries','institutions','distribution','methodology','contribute'],
    'history.html':['overview','compare','yearly','person','groups','notes'],
    'projections.html':['projections'],
    'study-2026.html':['study']
  }[file];
  if (!Array.isArray(routes)) return;

  const preference = 'optomrankings-no-statistics';
  const control = document.getElementById('stats-preference');
  const privacy = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  let disabled = !!privacy;
  try { disabled ||= localStorage.getItem(preference) === 'yes'; } catch { disabled = true; }
  if (control) {
    control.hidden = false;
    const update = () => {
      control.disabled = !!privacy;
      control.textContent = privacy ? 'Statistics off in this browser' :
        disabled ? 'Enable statistics' : 'Turn off statistics';
    };
    update();
    control.onclick = () => {
      if (privacy) return;
      try {
        if (disabled) localStorage.removeItem(preference);
        else localStorage.setItem(preference,'yes');
        disabled = !disabled;
        update();
      } catch {
        disabled = true;
        control.textContent = 'Statistics off · Unable to save preference';
      }
    };
    window.addEventListener('storage', e => {
      if (e.key === preference) { disabled = !!privacy || e.newValue === 'yes'; update(); }
    });
  }

  function send(label,event=false,initial=false) {
    if (disabled || document.prerendering || navigator.webdriver) return;
    const params = new URLSearchParams({p:'/'+prefix+'/'+label,t:label,rnd:Math.random().toString(36).slice(2,10)});
    if (event) params.set('e','true');
    if (initial && document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if (ref.hostname !== location.hostname && ['https:','http:'].includes(ref.protocol))
          params.set('r',ref.origin);
      } catch {}
    }
    fetch('https://optomrankings.goatcounter.com/count?'+params,{
      method:'GET',mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',
      keepalive:true,cache:'no-store'
    }).catch(()=>{});
  }
  function page(){
    const key=location.hash.slice(1).split('/')[0]||(shared?location.pathname.split('/').pop().replace(/\.html$/,''):'');
    if (file==='index.html' && key==='analysis') return 'countries';
    return routes.includes(key) ? key : routes[0];
  }
  window.addEventListener('appinstalled',()=>send('app-installed',true));
  let current=page();
  const first=()=>send(current,false,true);
  if (document.prerendering) document.addEventListener('prerenderingchange',first,{once:true});
  else first();
  for(const event of ['hashchange','sectionchange'])window.addEventListener(event,()=>{
    const next=page();
    if (next!==current) { current=next; send(next); }
  });
  document.addEventListener('click',e=>{
    const target=e.target.closest('button,a');
    if (!target) return;
    if (['installApp','installHelp'].includes(target.id))send('install-help',true);
    if (target.id==='nativeInstall')send('install-request',true);
    const span=target.dataset.span;
    if(['month','year','five'].includes(span))send('choose-'+span,true);
    const period=new Map([['year','annual'],['five','five-year'],['roll','roll']]).get(location.hash.split('/')[1])||'monthly';
    if (target.matches('a') && target.closest('#honours')){
      const view=document.querySelector('#periodPicks [aria-pressed=true]')?.dataset.span;
      send((view==='year'?'annual':view==='five'?'five-year':'monthly')+'-headline-click',true);
    }
    if(target.closest('#monthDetail,#rollStory')&&target.matches('a'))send(period+'-history-click',true);
    if(target.matches('a[href*="#achievements/roll"]'))send('roll-open',true);
    if (target.matches('.expand[aria-expanded="false"]')) send('open-details',true);
    const format=target.dataset.format;
    if (['csv','xlsx','print','copy'].includes(format)) send('export-click-'+format,true);
    const view=target.dataset.page;
    if (['future','method','test'].includes(view) && target.getAttribute('aria-pressed')!=='true')
      send(routes[0]+'-'+view,true);
    if (target.matches('a[href]')) {
      const link=new URL(target.href,location.href);
      if (link.hostname==='forms.gle') {
        if (link.pathname==='/vKcWrpupYq8qrPED7') send('nomination-click',true);
        if (link.pathname==='/DZa6B2jJtx85PZwy6') send('correction-click',true);
      }
      if (link.hostname==='docs.google.com' && link.pathname.startsWith('/forms/')) send('correction-click',true);
      if (link.hostname==='doi.org') send('paper-click',true);
      if (link.hostname==='www.scopus.com') send('scopus-click',true);
      if (link.pathname.endsWith('/projections.html') && link.searchParams.has('author'))
        send('personal-projection-click',true);
    }
  },true);
  document.addEventListener('change',e=>{
    const method=['lifetime','recent','blend'][e.target.selectedIndex];
    if (e.target.id==='model' && method) send('model-'+method,true);
  });
})();
