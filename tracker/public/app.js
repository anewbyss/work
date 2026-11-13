(function(){
const STORE_KEY='planTrackerV1';
const AREAS={comm:'Prompt communication and coordination',admin:'Organization, admin and project follow-through',staff:'Staff accountability and development',jd:'Role routines from the job description'};
const SRC={plan:'Coaching plan',pip:'Carried over from PIP',jd:'Job description',email:'From your email patterns'};
// kind: min = reach target or more; zero = must be 0 (needs confirming). per: day | week | month
const ITEMS=[
 {id:'inbox',per:'day',area:'comm',src:'plan',label:'Inbox checks: start, middle and end of day',kind:'min',target:3,hint:'Plan: reply within 1–2 business days.'},
 {id:'overdue',per:'day',area:'comm',src:'plan',label:'Partner or provider emails waiting more than 2 business days',kind:'zero',hint:'Count what is still unanswered at end of day. Elevate to Kat if unsure how to respond.'},
 {id:'cal',per:'day',area:'admin',src:'plan',label:'Calendar updated and accurate',kind:'min',target:1},
 {id:'oneone',per:'week',area:'staff',src:'plan',label:'1:1s held and documented',kind:'min',target:'staff',hint:'Check-in, past action items, barriers, coaching, next steps (PIP structure).'},
 {id:'expect',per:'week',area:'staff',src:'plan',label:'Deliverables set with a due date and written down',kind:'min',target:1},
 {id:'followup',per:'week',area:'staff',src:'plan',label:'Staff action items past due with no follow-up from me',kind:'zero'},
 {id:'concern',per:'week',area:'staff',src:'plan',label:'Performance concerns not yet shared with Kat (or HR)',kind:'zero',hint:'Plan: share promptly and bring HR in when coaching is not working.'},
 {id:'escalate',per:'week',area:'comm',src:'pip',label:'Operational or safety issues not escalated within 24 hours',kind:'zero'},
 {id:'timesheet',per:'week',area:'admin',src:'plan',label:'Timesheets reviewed and approved on time',kind:'min',target:1},
 {id:'concur',per:'week',area:'admin',src:'plan',label:'Concur submissions reviewed and approved on time',kind:'min',target:1},
 {id:'proj',per:'week',area:'admin',src:'plan',label:'Open projects and new assignments advanced without a reminder',kind:'min',target:1},
 {id:'remind',per:'week',area:'admin',src:'plan',label:'Reminders needed from Kat to finish an assignment',kind:'zero'},
 {id:'backup',per:'week',area:'admin',src:'plan',label:'Backup plan in place for upcoming time off (or none needed)',kind:'min',target:1},
 {id:'kitchen',per:'week',area:'jd',src:'plan',label:'Kitchen sanitation and facility check completed',kind:'min',target:1,hint:'Named in the plan as a routine oversight example.'},
 {id:'van',per:'week',area:'jd',src:'jd',label:'Van upkeep and supply inventory checked',kind:'min',target:1},
 {id:'outreach',per:'week',area:'jd',src:'jd',label:'Outreach and wraparound team activity reviewed',kind:'min',target:1},
 {id:'social',per:'week',area:'jd',src:'jd',label:'Social media content reviewed',kind:'min',target:1},
 {id:'event',per:'month',area:'jd',src:'jd',label:'Community-building event planned or held',kind:'min',target:1},
 {id:'report',per:'month',area:'jd',src:'jd',label:'Monthly statistics and funder report submitted',kind:'min',target:1},
 {id:'budget',per:'month',area:'jd',src:'jd',label:'Program budget reviewed',kind:'min',target:1},
 {id:'school',per:'month',area:'jd',src:'jd',label:'School, district or partner touchpoint',kind:'min',target:1}
];
const LOGTYPES=['Coaching conversation','Expectation set with deadline','Follow-up on action item','Escalated to Kat','HR consulted','Partner or provider follow-up','Admin deadline met','Project milestone','Recognition or win','Other'];

const pad=n=>String(n).padStart(2,'0');
const fmt=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const monday=d=>{const x=new Date(d);const k=(x.getDay()+6)%7;x.setDate(x.getDate()-k);x.setHours(0,0,0,0);return x};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const nice=s=>{const d=parse(s);return DOW[d.getDay()]+' '+(d.getMonth()+1)+'/'+d.getDate()};
const today=new Date();today.setHours(0,0,0,0);

function defaultReminders(){return[
 {id:'r1',label:'Start of day: check inbox and update your calendar',time:'08:45',days:[1,2,3,4,5],on:true},
 {id:'r2',label:'Midday inbox check: reply or elevate to Kat if unsure',time:'12:30',days:[1,2,3,4,5],on:true},
 {id:'r3',label:'End of day: last inbox check, then record today on the checklist',time:'16:30',days:[1,2,3,4,5],on:true},
 {id:'r4',label:'Monday plan: 1:1s, deliverables and backup coverage for the week',time:'08:30',days:[1],on:true},
 {id:'r5',label:'Approve timesheets and Concur, and share any staff concerns with Kat or HR',time:'14:00',days:[5],on:true}]}
function blank(){return{v:2,updatedAt:0,settings:{staff:4,start:'2026-09-01',end:'2026-11-30',tz:Intl.DateTimeFormat().resolvedOptions().timeZone},counts:{},log:[],team:[],oneones:{},tasks:[],reminders:defaultReminders(),fired:{},senderCats:{},custom:[]}}
function norm(o){const b=blank();if(!o||typeof o!=='object')return b;return{v:2,updatedAt:o.updatedAt||0,settings:Object.assign(b.settings,o.settings||{}),counts:o.counts||{},log:Array.isArray(o.log)?o.log:[],team:Array.isArray(o.team)?o.team:[],oneones:o.oneones||{},tasks:Array.isArray(o.tasks)?o.tasks:[],reminders:Array.isArray(o.reminders)?o.reminders:b.reminders,fired:o.fired||{},senderCats:o.senderCats||{},custom:Array.isArray(o.custom)?o.custom:[]}}
let S=blank();
try{const raw=localStorage.getItem(STORE_KEY);if(raw)S=norm(JSON.parse(raw))}catch(e){}

let tab='today';
let sel=fmt(today.getDay()===0?addDays(today,-2):today.getDay()===6?addDays(today,-1):today);
let filterArea='all';
let sumText='';

// ---------- persistence (server sync with offline cache) ----------
let saveTimer=null,serverAt=0;
function setStatus(t){const e=document.getElementById('status');if(e)e.textContent=t}
function cacheLocal(){try{localStorage.setItem(STORE_KEY,JSON.stringify(S))}catch(e){}}
async function api(path,opts){
  opts=opts||{};
  const init={method:opts.method||'GET',credentials:'same-origin',headers:{'content-type':'application/json'}};
  if(opts.body!==undefined)init.body=JSON.stringify(opts.body);
  const r=await fetch('/api'+path,init);
  if(r.status===401){showLogin();throw new Error('auth')}
  return r;
}
function save(){
  S.updatedAt=Date.now();
  cacheLocal();
  clearTimeout(saveTimer);
  setStatus('Saving…');
  saveTimer=setTimeout(pushState,600);
}
async function pushState(){
  try{
    const r=await api('/state',{method:'PUT',body:{state:S,base:serverAt}});
    const d=await r.json();
    if(r.status===409){S=norm(d.state);serverAt=d.updatedAt;cacheLocal();render();setStatus('Updated from another device');return}
    serverAt=d.updatedAt;setStatus('Saved');
  }catch(e){
    if(e.message==='auth')return;
    setStatus('Offline. Saved on this device and will retry.');
    clearTimeout(saveTimer);saveTimer=setTimeout(pushState,15000);
  }
}
async function initStore(){
  try{
    const r=await api('/state');const d=await r.json();
    serverAt=d.updatedAt||0;
    if(d.state){
      const remote=norm(d.state);
      if(remote.updatedAt>=S.updatedAt){S=remote;cacheLocal()}else{pushState()}
    }else if(S.updatedAt){pushState()}
    if(!S.settings.tz)S.settings.tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
    setStatus('Saved');
    render();
  }catch(e){if(e.message!=='auth')setStatus('Offline. Showing the copy saved on this device.')}
}
function showLogin(){document.getElementById('login').hidden=false;document.getElementById('app').hidden=true}
function hideLogin(){document.getElementById('login').hidden=true;document.getElementById('app').hidden=false}
function saveFile(name,text,mime){
  const url=URL.createObjectURL(new Blob([text],{type:mime||'text/plain'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
const urlB64=k=>{const p='='.repeat((4-k.length%4)%4),b=(k+p).replace(/-/g,'+').replace(/_/g,'/'),r=atob(b);return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))};
async function enablePush(){
  if(!('serviceWorker' in navigator)||!('PushManager' in window))return 'Push is not available in this browser. On iPhone, add the app to your Home Screen and open it from there.';
  const perm=await Notification.requestPermission();
  if(perm!=='granted')return 'Notifications are blocked. Allow them in your device settings, then try again.';
  const reg=await navigator.serviceWorker.ready;
  const k=await (await api('/push/key')).json();
  if(!k.key)return 'The server has no push key yet. Follow step 4 of the setup guide.';
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64(k.key)});
  await api('/push/subscribe',{method:'POST',body:{subscription:sub.toJSON()}});
  return 'Push is on for this device.';
}

// ---------- item logic ----------
const keyFor=(per,dateStr)=>per==='day'?'d:'+dateStr:per==='week'?'w:'+fmt(monday(parse(dateStr))):'m:'+dateStr.slice(0,7);
const getN=(per,dateStr,id)=>{if(id==='oneone'&&S.team.length)return oneoneCount(dateStr);const c=S.counts[keyFor(per,dateStr)];return c&&c[id]!==undefined?c[id]:undefined};
function setN(per,dateStr,id,v){const k=keyFor(per,dateStr);S.counts[k]=S.counts[k]||{};S.counts[k][id]=Math.max(0,v);save()}
const targetOf=it=>it.kind==='zero'?0:(it.target==='staff'?(S.team.length||S.settings.staff):it.target);
function status(it,n){
  const t=targetOf(it);
  if(it.kind==='zero'){if(n===undefined)return{k:'none',t:'Not recorded'};return n===0?{k:'met',t:'Confirmed none'}:{k:'bad',t:'Action needed'}}
  if(n===undefined||n===0)return{k:'none',t:'Not recorded'};
  return n>=t?{k:'met',t:'Met'}:{k:'short',t:'Short by '+(t-n)}
}
const chipCls={met:'good',short:'warn',bad:'bad',none:'plain'};

// ---------- checklist view ----------
function dayDone(ds){return ITEMS.filter(i=>i.per==='day').every(i=>status(i,getN('day',ds,i.id)).k==='met')}
function renderRow0(it,ds){
  const n=getN(it.per,ds,it.id),st=status(it,n),t=targetOf(it);
  let ctl;
  if(it.id==='oneone'&&S.team.length){ctl=`<button class="btn" data-act="goteam">${n} / ${t} · open Team tab</button>`}
  else if(it.kind==='min'&&t===1){
    ctl=`<button class="check" role="checkbox" aria-checked="${n>=1}" aria-label="${esc(it.label)}" data-act="toggle" data-id="${it.id}">${n>=1?'✓':''}</button>`;
  }else{
    const shown=n===undefined?'–':n;
    ctl=`<div class="stepper"><button aria-label="Decrease" data-act="dec" data-id="${it.id}">−</button><span>${shown}${it.kind==='min'?' / '+t:''}</span><button aria-label="Increase" data-act="inc" data-id="${it.id}">+</button></div>`;
    if(it.kind==='zero'&&n===undefined)ctl=`<button class="btn" data-act="zero" data-id="${it.id}">Confirm none</button>`+ctl;
  }
  return `<div class="row"><div class="lab"><b>${esc(it.label)}</b><div class="meta">${esc(SRC[it.src])}${it.hint?' · '+esc(it.hint):''}</div></div><div class="ctl">${ctl}<span class="chip ${chipCls[st.k]}">${st.t}</span></div></div>`;
}
function renderCheck(){
  const mon=monday(parse(sel));
  const days=[0,1,2,3,4].map(i=>addDays(mon,i));
  const dayBtns=days.map(d=>{const ds=fmt(d);const done=dayDone(ds);const any=ITEMS.some(i=>i.per==='day'&&getN('day',ds,i.id)!==undefined);
    return `<button data-act="day" data-d="${ds}" aria-pressed="${ds===sel}"><span class="dot ${done?'good':any?'warn':''}"></span>${DOW[d.getDay()]}<small>${d.getMonth()+1}/${d.getDate()}</small></button>`}).join('');
  const sect=(title,per,sub)=>{
    const list=ITEMS.filter(i=>i.per===per);
    const met=list.filter(i=>status(i,getN(per,sel,i.id)).k==='met').length;
    return `<section class="group"><h3>${title} <span class="chip ${met===list.length?'good':'plain'}">${met} of ${list.length} met</span></h3><div class="meta" style="margin:2px 0 8px">${sub}</div>${list.map(i=>renderRow(i,sel)).join('')}</section>`};
  const wk=fmt(mon), mo=parse(sel).toLocaleString('en-US',{month:'long',year:'numeric'});
  return `<div class="bar"><button class="btn" data-act="prevwk">← Previous week</button><button class="btn" data-act="today">This week</button><button class="btn" data-act="nextwk">Next week →</button><span class="sub">Week of ${nice(wk)}</span></div>
  <div class="days">${dayBtns}</div>
  ${sect('Daily · '+nice(sel),'day','Counts for the selected day.')}
  ${sect('This week','week','Counts for the whole week of '+nice(wk)+'.')}
  ${sect('This month · '+mo,'month','Counts for the calendar month.')}`;
}

// ---------- log view ----------
function renderLog(){
  const entries=S.log.filter(e=>filterArea==='all'||e.area===filterArea).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created));
  const areaOpts=Object.entries(AREAS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
  return `<form id="logform" class="card"><h2 style="margin-bottom:10px">Record an event</h2>
    <div class="grid2">
      <label class="f">Date<input id="lg-date" type="date" value="${fmt(today)}" required></label>
      <label class="f">Plan area<select id="lg-area">${areaOpts}</select></label>
      <label class="f">Type<select id="lg-type">${LOGTYPES.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="f">Who was involved (optional)<input id="lg-who" type="text" placeholder="Name or role"></label>
    </div>
    <label class="f" style="margin-top:10px">What happened and what expectation was set or met<textarea id="lg-text" required></textarea></label>
    <label class="f" style="margin-top:10px">Outcome, next step or where the proof lives (optional)<input id="lg-out" type="text" placeholder="e.g. follow-up due Fri; note saved in Lattice"></label>
    <div class="bar" style="margin:12px 0 0"><button class="btn primary" type="submit">Add to log</button><span class="sub">Each entry keeps the time you recorded it.</span></div>
  </form>
  <div class="bar"><label class="f" style="flex-direction:row;align-items:center;gap:8px">Show <select id="lg-filter" style="width:auto"><option value="all">All areas</option>${areaOpts}</select></label><span class="sub">${entries.length} entr${entries.length===1?'y':'ies'}</span></div>
  <div class="card">${entries.length?entries.map(e=>`<div class="entry"><div><span class="chip">${esc(e.type)}</span> <span class="sub">${nice(e.date)} · ${esc(AREAS[e.area]||'')}${e.who?' · '+esc(e.who):''}</span><p>${esc(e.text)}</p>${e.outcome?`<p class="sub">Next/proof: ${esc(e.outcome)}</p>`:''}<div class="meta">Recorded ${esc(new Date(e.created).toLocaleString())}</div></div><button class="x" data-act="dellog" data-id="${esc(e.id)}">Delete</button></div>`).join(''):'<div class="empty">No events yet. Log coaching conversations, expectations you set, escalations, and wins as they happen.</div>'}</div>`;
}

// ---------- summary ----------
function periodsFor(it,from,to){
  const out=[];
  if(it.per==='day'){for(let d=new Date(from);d<=to;d=addDays(d,1)){if(d.getDay()%6!==0){const ds=fmt(d);out.push({ds,end:d})}}}
  else if(it.per==='week'){for(let d=monday(from);d<=to;d=addDays(d,7)){out.push({ds:fmt(d),end:addDays(d,6)})}}
  else{for(let d=new Date(from.getFullYear(),from.getMonth(),1);d<=to;d=new Date(d.getFullYear(),d.getMonth()+1,1)){out.push({ds:fmt(d),end:new Date(d.getFullYear(),d.getMonth()+1,0)})}}
  return out;
}
function computeSummary(from,to){
  const cutoff=to<today?to:today;
  return ITEMS.map(it=>{
    let met=0,miss=0,none=0,total=0;
    periodsFor(it,from,to>today?today:to).forEach(p=>{
      const st=status(it,getN(it.per,p.ds,it.id));
      if(st.k==='met'){met++;total++}
      else if(p.end>=cutoff){/* period still open: leave out */}
      else{total++;if(st.k==='none')none++;else miss++}
    });
    return{it,met,miss,none,total};
  });
}
function buildSummary(from,to){
  const rows=computeSummary(from,to);
  const L=[];
  L.push('# Coaching plan progress summary');
  L.push('Period: '+fmt(from)+' to '+fmt(to)+' · generated '+fmt(today));
  L.push('Direct reports: '+S.settings.staff);
  L.push('');
  const tot=rows.reduce((a,r)=>({m:a.m+r.met,t:a.t+r.total}),{m:0,t:0});
  L.push('Overall: '+tot.m+' of '+tot.t+' completed check periods met ('+(tot.t?Math.round(100*tot.m/tot.t):0)+'%).');
  L.push('Periods still in progress are left out of the totals unless already met.');
  Object.entries(AREAS).forEach(([ak,an])=>{
    const rs=rows.filter(r=>r.it.area===ak);
    L.push('');L.push('## '+an);
    L.push('| Expectation | Basis | Cadence | Met | Missed | Not recorded |');
    L.push('|---|---|---|---|---|---|');
    rs.forEach(r=>L.push('| '+r.it.label+' | '+SRC[r.it.src]+' | '+r.it.per+' | '+r.met+' of '+r.total+' | '+r.miss+' | '+r.none+' |'));
  });
  const ev=S.log.filter(e=>e.date>=fmt(from)&&e.date<=fmt(to)).sort((a,b)=>a.date.localeCompare(b.date)||a.created.localeCompare(b.created));
  L.push('');L.push('## Event log ('+ev.length+' entries)');
  const byType={};ev.forEach(e=>byType[e.type]=(byType[e.type]||0)+1);
  Object.entries(byType).forEach(([t,n])=>L.push('- '+t+': '+n));
  L.push('');
  ev.forEach(e=>{L.push('- '+e.date+' · '+e.type+' · '+(AREAS[e.area]||'')+(e.who?' · '+e.who:'')+': '+e.text.replace(/\s*\n\s*/g,' ')+(e.outcome?' (Next/proof: '+e.outcome+')':'')+' [recorded '+e.created.slice(0,10)+']')});
  return L.join('\n');
}
function renderSum(){
  const from=parse(S.settings.start), to=parse(S.settings.end)<today?parse(S.settings.end):today;
  const rows=computeSummary(from,to);
  const body=rows.map(r=>{const pct=r.total?Math.round(100*r.met/r.total):null;const cls=pct===null?'plain':pct>=90?'good':pct>=60?'warn':'bad';
    return `<tr><td>${esc(r.it.label)}<div class="meta">${esc(AREAS[r.it.area])} · ${r.it.per}</div></td><td class="n">${r.met}/${r.total}</td><td class="n">${r.none}</td><td><span class="chip ${cls}">${pct===null?'–':pct+'%'}</span></td></tr>`}).join('');
  return `<div class="card"><h2 style="margin-bottom:6px">Progress by expectation</h2><div class="sub" style="margin-bottom:10px">${S.settings.start} to ${fmt(to)}. Unfinished days, weeks and months are left out unless already met.</div>
  <div class="tablewrap"><table><thead><tr><th>Expectation</th><th class="n">Met</th><th class="n">Not recorded</th><th>Rate</th></tr></thead><tbody>${body}</tbody></table></div></div>
  <div class="card"><h2 style="margin-bottom:8px">Written summary</h2>
  <div class="grid2"><label class="f">From<input id="sm-from" type="date" value="${S.settings.start}"></label><label class="f">To<input id="sm-to" type="date" value="${fmt(to)}"></label></div>
  <div class="bar" style="margin:12px 0"><button class="btn primary" data-act="gen">Generate summary</button><button class="btn" data-act="copy">Copy text</button><button class="btn" data-act="dl">Save as file</button><span class="sub" id="sm-msg"></span></div>
  <textarea id="sm-out" class="out" readonly aria-label="Generated summary" placeholder="Choose a date range and generate. The summary lists each expectation with how many periods you met it, plus every logged event with the date it was recorded."></textarea></div>
  <div class="card"><h2 style="margin-bottom:6px">Backup</h2><div class="sub" style="margin-bottom:10px">Save a copy of everything in this tracker, or restore one. Restoring replaces what is here now.</div>
  <div class="bar"><button class="btn" data-act="export">Save backup file</button><label class="f" style="flex-direction:row;align-items:center;gap:8px">Restore from file <input id="bk-file" type="file" accept=".json,application/json" style="width:auto"></label></div></div>`;
}

// ---------- team, tasks, reminders, today ----------
const uid=()=>'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const wkKey=ds=>fmt(monday(parse(ds)));
const toMin=t=>{const p=String(t).split(':').map(Number);return p[0]*60+(p[1]||0)};
const KEYDATES=[{d:'2026-10-01',t:'30-day check-in with Kat'},{d:'2026-10-31',t:'60-day check-in and skip-level meeting with your team'},{d:'2026-11-30',t:'90-day review, end of plan period'}];
let notifMsg='';
const notified=new Set();
function renderRow(it,ds){return renderRow0(it,ds).replace(/data-id="/g,'data-ds="'+ds+'" data-id="')}
function oneoneCount(ds){const m=S.oneones[wkKey(ds)]||{};return S.team.filter(p=>m[p.id]).length}
function toggleOneone(ds,pid){const k=wkKey(ds);S.oneones[k]=S.oneones[k]||{};S.oneones[k][pid]=S.oneones[k][pid]?'':fmt(today);save()}
function last1(pid){let best='';Object.values(S.oneones).forEach(m=>{if(m&&m[pid]&&m[pid]>best)best=m[pid]});return best}
function weekProgress(ds){
  const mon=monday(parse(ds));let met=0,tot=0;
  for(let i=0;i<5;i++){const d=addDays(mon,i);if(d>today)break;ITEMS.filter(x=>x.per==='day').forEach(it=>{tot++;if(status(it,getN('day',fmt(d),it.id)).k==='met')met++})}
  ITEMS.filter(x=>x.per==='week').forEach(it=>{tot++;if(status(it,getN('week',ds,it.id)).k==='met')met++});
  return{met,tot};
}
function streak(){
  let n=0,d=new Date(today);
  if(d.getDay()%6===0||!dayDone(fmt(d)))d=addDays(d,-1);
  for(let i=0;i<90;i++){
    if(d<parse(S.settings.start))break;
    if(d.getDay()%6===0){d=addDays(d,-1);continue}
    if(dayDone(fmt(d))){n++;d=addDays(d,-1)}else break;
  }
  return n;
}
function overall(){
  const end=parse(S.settings.end),to=end<today?end:today;
  const t=computeSummary(parse(S.settings.start),to).reduce((a,r)=>({m:a.m+r.met,t:a.t+r.total}),{m:0,t:0});
  return{m:t.m,t:t.t,pct:t.t?Math.round(100*t.m/t.t):null};
}
function activeAlerts(){
  const now=new Date(),ds=fmt(now),dow=now.getDay(),mins=now.getHours()*60+now.getMinutes(),out=[];
  S.reminders.forEach(r=>{
    if(!r.on||!r.days.includes(dow))return;
    const m=toMin(r.time);if(m>mins||mins-m>180)return;
    const f=S.fired[ds+'|'+r.id];
    if(f&&(f.done||(f.snooze&&f.snooze>now.getTime())))return;
    out.push({key:ds+'|'+r.id,title:r.label,sub:'Reminder for '+r.time,snooze:true});
  });
  const wd=dow%6!==0;
  if(wd&&mins>=15*60+30){
    const un=ITEMS.filter(i=>i.per==='day'&&getN('day',ds,i.id)===undefined).length;
    const f=S.fired[ds+'|n1'];
    if(un>0&&!(f&&f.done))out.push({key:ds+'|n1',title:un+' of today\'s daily items are still not recorded',sub:'Record them before you log off.',go:'today'});
  }
  const od=S.tasks.filter(t=>!t.done&&t.due&&t.due<ds).length;
  if(od>0&&!(S.fired[ds+'|n2']&&S.fired[ds+'|n2'].done))out.push({key:ds+'|n2',title:od+' overdue task'+(od===1?'':'s'),sub:'Finish them, move the due date, or delete them.',go:'tasks'});
  return out;
}
function renderAlerts(){
  const el=document.getElementById('alerts');if(!el)return;
  const a=activeAlerts();
  el.innerHTML=a.map(x=>`<div class="alert"><div><b>${esc(x.title)}</b><div class="meta">${esc(x.sub)}</div></div><div class="ctl">${x.snooze?`<button class="btn" data-act="snooze" data-key="${esc(x.key)}">Snooze 15 min</button>`:''}${x.go?`<button class="btn" data-act="gotab" data-tab="${x.go}">Open</button>`:''}<button class="btn" data-act="dismiss" data-key="${esc(x.key)}">Done</button></div></div>`).join('');
  a.forEach(x=>{
    const nk=x.key+'|'+((S.fired[x.key]&&S.fired[x.key].snooze)||'');
    if(x.snooze&&!notified.has(nk)){notified.add(nk)}
  });
}
function renderToday(){
  const ds=fmt(today),wk=weekProgress(ds),wpct=wk.tot?Math.round(100*wk.met/wk.tot):0,ov=overall(),st=streak();
  const left=Math.round((parse(S.settings.end)-today)/864e5);
  const kd=KEYDATES.map(k=>{const n=Math.round((parse(k.d)-today)/864e5);
    return `<div class="entry"><div>${esc(k.t)}<div class="meta">${nice(k.d)}</div></div><div class="ctl"><span class="chip ${n<0?'plain':n<=7?'warn':''}">${n<0?'Past':n===0?'Today':'In '+n+' days'}</span></div></div>`}).join('');
  const due=S.tasks.filter(t=>!t.done&&t.due&&t.due<=ds).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,6);
  const weekday=today.getDay()%6!==0;
  const unmet=weekday?ITEMS.filter(i=>i.per==='day'&&status(i,getN('day',ds,i.id)).k!=='met'):[];
  const m=S.oneones[wkKey(ds)]||{},pending=S.team.filter(p=>!m[p.id]);
  return `<div class="card"><h2>This week</h2>
    <div class="progress" style="margin-top:10px" role="progressbar" aria-valuenow="${wpct}" aria-valuemin="0" aria-valuemax="100"><div style="width:${wpct}%"></div></div>
    <div class="tiles">
      <div class="tile"><b>${wpct}%</b><span>Week so far (${wk.met} of ${wk.tot} met)</span></div>
      <div class="tile"><b>${ov.pct===null?'–':ov.pct+'%'}</b><span>Plan to date</span></div>
      <div class="tile"><b>${st}</b><span>Day streak, all daily items met</span></div>
      <div class="tile"><b>${Math.max(left,0)}</b><span>Days to the 90-day review</span></div>
    </div></div>
  <div class="card"><h2 style="margin-bottom:8px">Needs attention</h2>
    ${weekday?`<h3 style="margin:10px 0 6px">Daily items not yet met</h3>${unmet.length?unmet.map(i=>renderRow(i,ds)).join(''):'<div class="empty">All of today\'s daily items are met.</div>'}`:'<div class="empty">Weekend. Nothing is due on the daily checklist.</div>'}
    <h3 style="margin:14px 0 6px">Tasks due or overdue</h3>
    ${due.length?due.map(t=>`<div class="entry"><div>${esc(t.text)}<div class="meta">Due ${nice(t.due)}${t.who?' · '+esc(t.who):''}</div></div><div class="ctl"><span class="chip ${t.due<ds?'bad':'warn'}">${t.due<ds?'Overdue':'Due today'}</span><button class="btn" data-act="taskdone" data-id="${t.id}">Mark done</button></div></div>`).join(''):'<div class="empty">Nothing due or overdue.</div>'}
    ${S.team.length?`<h3 style="margin:14px 0 6px">1:1s still to hold this week</h3>${pending.length?`<div class="entry"><div>${pending.map(p=>esc(p.name)).join(', ')}</div><div class="ctl"><button class="btn" data-act="goteam">Open Team</button></div></div>`:'<div class="empty">All 1:1s marked for this week.</div>'}`:`<div class="meta" style="margin-top:12px">Add your direct reports in the Team tab to track weekly 1:1s by person.</div>`}
  </div>
  <div class="card"><h2 style="margin-bottom:6px">Key dates</h2><div class="sub" style="margin-bottom:6px">Counted 30, 60 and 90 days from September 1. Confirm exact dates with Kat.</div>${kd}</div>`;
}
function renderTasks(){
  const ds=fmt(today);
  const open=S.tasks.filter(t=>!t.done).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
  const done=S.tasks.filter(t=>t.done).sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,15);
  const row=t=>{const od=!t.done&&t.due&&t.due<ds,dt=!t.done&&t.due===ds;
    return `<div class="entry"><div><label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" style="width:auto;margin-top:5px" data-act="taskdone" data-id="${t.id}" ${t.done?'checked':''}><span><b style="font-weight:500">${esc(t.text)}</b><div class="meta">${t.due?'Due '+nice(t.due):'No due date'}${t.who?' · '+esc(t.who):''} · ${esc(AREAS[t.area]||'')}${t.done&&t.doneAt?' · done '+t.doneAt.slice(0,10):''}</div></span></label></div><div class="ctl">${od?'<span class="chip bad">Overdue</span>':dt?'<span class="chip warn">Due today</span>':''}${t.pri==='high'&&!t.done?'<span class="chip">High</span>':''}<button class="x" data-act="deltask" data-id="${t.id}">Delete</button></div></div>`};
  const areaOpts=Object.entries(AREAS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
  return `<form id="taskform" class="card"><h2 style="margin-bottom:10px">Add a task or action item</h2>
    <label class="f">What needs to happen<input id="tk-text" type="text" required placeholder="e.g. Staff to send outreach schedule"></label>
    <div class="grid2" style="margin-top:10px">
      <label class="f">Due date<input id="tk-due" type="date"></label>
      <label class="f">Owner or who you are waiting on (optional)<input id="tk-who" type="text" placeholder="Name"></label>
      <label class="f">Plan area<select id="tk-area">${areaOpts}</select></label>
      <label class="f">Priority<select id="tk-pri"><option value="normal">Normal</option><option value="high">High</option></select></label>
    </div>
    <div class="bar" style="margin:12px 0 0"><button class="btn primary" type="submit">Add task</button><span class="sub">Putting a staff member's name as owner counts it toward their open action items on the Team tab.</span></div></form>
  <div class="card"><h2 style="margin-bottom:6px">Open (${open.length})</h2>${open.length?open.map(row).join(''):'<div class="empty">No open tasks. Add action items from 1:1s here so follow-up has a due date.</div>'}</div>
  <div class="card"><h2 style="margin-bottom:6px">Recently completed</h2>${done.length?done.map(row).join(''):'<div class="empty">Completed tasks show here.</div>'}</div>`;
}
function renderTeam(){
  const wk=wkKey(sel),m=S.oneones[wk]||{};
  const rows=S.team.map(p=>{
    const l=last1(p.id),days=l?Math.round((today-parse(l))/864e5):null;
    const open=S.tasks.filter(t=>!t.done&&t.who&&t.who.toLowerCase()===p.name.toLowerCase()).length;
    return `<div class="row"><div class="lab"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" style="width:auto" data-act="onetoggle" data-pid="${p.id}" ${m[p.id]?'checked':''}><b>${esc(p.name)}</b></label><div class="meta">${l?'Last 1:1 marked '+l+' ('+days+' day'+(days===1?'':'s')+' ago)':'No 1:1 marked yet'} · ${open} open action item${open===1?'':'s'}</div></div><div class="ctl">${days!==null&&days>7?'<span class="chip warn">Over a week</span>':''}<button class="x" data-act="delperson" data-pid="${p.id}">Remove</button></div></div>`}).join('');
  return `<div class="bar"><button class="btn" data-act="prevwk">← Previous week</button><button class="btn" data-act="today">This week</button><button class="btn" data-act="nextwk">Next week →</button><span class="sub">Week of ${nice(wk)} · ${oneoneCount(sel)} of ${S.team.length||0} 1:1s marked</span></div>
  <div class="card"><h2 style="margin-bottom:6px">Direct reports</h2><div class="sub" style="margin-bottom:10px">Tick a name when the 1:1 was held and documented in Lattice. The checklist's 1:1 count and target follow this list.</div>${rows||'<div class="empty">No team members yet. Add each direct report below.</div>'}</div>
  <form id="teamform" class="card"><h2 style="margin-bottom:10px">Add a direct report</h2><div class="bar"><input id="tm-name" type="text" required placeholder="Name" style="max-width:280px"><button class="btn primary" type="submit">Add</button></div><div class="sub">Names stay in your tracker only.</div></form>`;
}
function renderRem(){
  const perm=window.Notification?Notification.permission:'unsupported';
  const rows=S.reminders.map(r=>`<div class="row"><div class="lab"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" style="width:auto" data-act="remon" data-id="${r.id}" ${r.on?'checked':''}><b>${esc(r.label)}</b></label><div class="meta">${r.days.map(d=>DOW[d]).join(', ')}</div></div><div class="ctl"><input type="time" value="${esc(r.time)}" data-act="remtime" data-id="${r.id}" aria-label="Reminder time" style="width:auto"><button class="x" data-act="remdel" data-id="${r.id}">Delete</button></div></div>`).join('');
  return `<div class="card"><h2 style="margin-bottom:6px">Push notifications</h2><p class="sub" style="margin:0 0 10px">Your reminders are sent by the server at the times below, so they reach this device even when the app is closed. Turn push on once for each device. On iPhone, add the app to your Home Screen first and open it from there.</p>
    <div class="bar"><button class="btn primary" data-act="notify">${perm==='granted'?'Re-check push on this device':'Turn on push'}</button><button class="btn" data-act="pushtest">Send a test</button><span class="sub">${esc(notifMsg)}</span></div>
    <div class="meta" style="margin-top:8px">Times use the ${esc(S.settings.tz||'device')} time zone. Reminders also show as a banner at the top of the app while it is open.</div></div>
  <div class="card"><h2 style="margin-bottom:6px">Your reminders</h2>${rows||'<div class="empty">No reminders.</div>'}</div>
  <form id="remform" class="card"><h2 style="margin-bottom:10px">Add a reminder</h2>
    <div class="grid2"><label class="f">What to remind you<input id="rm-label" type="text" required></label><label class="f">Time<input id="rm-time" type="time" required value="09:00"></label></div>
    <div class="days7" style="margin-top:10px">${[1,2,3,4,5,6,0].map(d=>`<label><input type="checkbox" id="rm-d${d}" ${d>=1&&d<=5?'checked':''}>${DOW[d]}</label>`).join('')}</div>
    <div class="bar" style="margin:12px 0 0"><button class="btn primary" type="submit">Add reminder</button></div></form>`;
}

// ---------- forwarded email tracker (metadata only) ----------
let MAIL=[],mailAt=0;
async function loadMail(force){
  mailAt=Date.now();
  try{const r=await api('/emails');const d=await r.json();MAIL=d.emails||[]}catch(e){}
  if(tab==='mail'||tab==='map')render();
}
function bizSince(ms){
  const a=new Date(ms);a.setHours(12,0,0,0);const b=new Date();b.setHours(12,0,0,0);
  let n=0,d=new Date(a);
  while(d<b){d=addDays(d,1);if(d.getDay()%6!==0)n++}
  return n;
}
function fmtHours(h){return h<1?Math.max(1,Math.round(h*60))+' min':h<48?Math.round(h)+' h':Math.round(h/24)+' days'}
function renderMail(){
  const open=MAIL.filter(m=>!m.replied_at),done=MAIL.filter(m=>m.replied_at);
  const late=open.filter(m=>bizSince(m.received_at)>2);
  const recent=done.filter(m=>Date.now()-m.replied_at<30*864e5);
  const avg=recent.length?recent.reduce((a,m)=>a+(m.replied_at-m.received_at)/36e5,0)/recent.length:null;
  const queue=[...open].sort((a,b)=>a.received_at-b.received_at);
  const who=m=>esc(m.from_name||m.from_addr);
  const row=m=>{
    const bd=bizSince(m.received_at),isLate=!m.replied_at&&bd>2;
    const chip=m.replied_at?`<span class="chip good">Replied in ${fmtHours((m.replied_at-m.received_at)/36e5)}</span>`:isLate?`<span class="chip bad">Overdue, ${bd} business days</span>`:`<span class="chip ${bd>=1?'warn':'plain'}">${bd===0?'Today':bd+' business day'+(bd===1?'':'s')}</span>`;
    return `<div class="entry"><div><b style="font-weight:500">${who(m)}</b><div class="meta">${esc(m.subject||'(no subject)')} · ${esc(CAT(mailCat(m)).label)}${m.due?' · due '+nice(m.due):''} · received ${new Date(m.received_at).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</div></div><div class="ctl">${chip}${m.replied_at?`<button class="x" data-act="mailreopen" data-id="${m.id}">Reopen</button>`:`<button class="btn" data-act="mailreplied" data-id="${m.id}">Mark replied</button>`}<button class="x" data-act="maildel" data-id="${m.id}">Delete</button></div></div>`};
  const slow={};recent.forEach(m=>{const k=m.from_addr;(slow[k]=slow[k]||{n:0,h:0,name:m.from_name||m.from_addr});slow[k].n++;slow[k].h+=(m.replied_at-m.received_at)/36e5});
  const slowest=Object.values(slow).filter(x=>x.n>=2).sort((a,b)=>b.h/b.n-a.h/a.n).slice(0,3);
  return renderDrop()+`<div class="card"><h2>Email response</h2><div class="sub">Plan target: reply within 1–2 business days. Only sender, subject and time are stored, never the message text.</div>
    <div class="tiles"><div class="tile"><b>${open.length}</b><span>Waiting for a reply</span></div><div class="tile"><b>${late.length}</b><span>Past 2 business days</span></div><div class="tile"><b>${avg===null?'–':fmtHours(avg)}</b><span>Average reply time, last 30 days</span></div><div class="tile"><b>${recent.length}</b><span>Replied, last 30 days</span></div></div></div>
  <div class="card"><h2 style="margin-bottom:6px">Reply order</h2><div class="sub" style="margin-bottom:6px">Oldest first, so the most overdue gets answered before newer messages.</div>${queue.length?queue.slice(0,8).map(row).join(''):'<div class="empty">Nothing waiting. Forward an email to your tracker address and it appears here.</div>'}</div>
  ${slowest.length?`<div class="card"><h2 style="margin-bottom:6px">Where replies run slow</h2>${slowest.map(x=>`<div class="entry"><div>${esc(x.name)}</div><div class="ctl"><span class="chip warn">${fmtHours(x.h/x.n)} on average</span><span class="sub">${x.n} replies</span></div></div>`).join('')}</div>`:''}
  <form id="mailform" class="card"><h2 style="margin-bottom:10px">Add one by hand</h2><div class="grid2"><label class="f">From (name or address)<input id="ml-from" type="text" required></label><label class="f">Subject (optional)<input id="ml-subj" type="text"></label></div><div class="bar" style="margin:12px 0 0"><button class="btn primary" type="submit">Add</button><span class="sub">Use this for emails you did not forward.</span></div></form>
  <div class="card"><h2 style="margin-bottom:6px">All tracked emails (${MAIL.length})</h2>${MAIL.length?MAIL.slice(0,40).map(row).join(''):'<div class="empty">No emails yet.</div>'}</div>`;
}

// ---------- drop, triage and admin map ----------
let PENDING=[],dropMsg='';
const CAT=id=>Triage.CATS.find(c=>c.id===id)||Triage.CATS[Triage.CATS.length-1];
const mailCat=m=>m.category||Triage.classifyBasic(m.subject,m.from_addr,S.senderCats).cat;
function addPending(raw,label){
  const r=Triage.analyze(raw,{senderCats:S.senderCats,now:new Date()});
  PENDING.push(Object.assign({pid:uid(),file:label,track:true,mk:(r.isRequest||!!r.due)&&r.cat!=='other',taskText:r.action},r));
}
async function handleFiles(files){
  dropMsg='';
  for(const f of [...files]){
    const nm=f.name||'email';
    if(/\.msg$/i.test(nm)){dropMsg+=nm+': Outlook .msg files cannot be read here. In Outlook use Save As and choose .eml, or paste the text. ';continue}
    if(f.size>6e6){dropMsg+=nm+' is too large. ';continue}
    try{addPending(await f.text(),nm)}catch(e){dropMsg+=nm+' could not be read. '}
  }
  if(!PENDING.length&&!dropMsg)dropMsg='No emails found.';
  tab='mail';render();
}
function renderDrop(){
  const canRead=!!(navigator.clipboard&&navigator.clipboard.readText);
  return `<div class="card paste"><h2 style="margin-bottom:4px">Paste an email</h2><div class="sub" style="margin-bottom:10px">Open the email, select all and copy, then paste here. Copy the header lines too (From, Sent, Subject) so the sender and time are kept. You can also paste anywhere on this page.</div>
  <textarea id="paste-raw" aria-label="Pasted email" placeholder="Paste the email here"></textarea>
  <div class="bar" style="margin:10px 0 0">${canRead?'<button class="btn primary" data-act="pasteclip">Paste from clipboard</button>':''}<button class="btn" data-act="pasteadd">Read text</button><span class="sub">Read in this browser only. The message text is cleared and never uploaded or saved.</span></div>
  ${dropMsg?`<div class="meta" style="margin-top:8px" role="status">${esc(dropMsg)}</div>`:''}</div>
  ${renderPending()}
  <details class="drop-more"><summary>Have .eml files instead?</summary><div class="drop" id="dropzone"><div><b>Drop .eml files here</b></div><label class="btn" style="margin-top:8px">Choose files<input id="pick" type="file" multiple accept=".eml,.txt,message/rfc822" hidden></label></div></details>`;
}
function readPasted(text,label){
  if(!text||!text.trim()){dropMsg='Nothing to read. Copy the email first.';render();return}
  if(text.length>2e5)text=text.slice(0,2e5);
  addPending(text,label||'Pasted email');
  const p=PENDING[PENDING.length-1];
  dropMsg='Read 1 email'+(p.from?' from '+(p.name||p.addr):'')+'. The text was not saved.'+(p.from?'':' No sender found; add it below or copy the header lines too.');
  tab='mail';render();
}
function renderPending(){
  if(!PENDING.length)return '';
  const opts=sel=>Triage.CATS.map(c=>`<option value="${c.id}" ${c.id===sel?'selected':''}>${esc(c.label)}</option>`).join('');
  const cards=PENDING.map(p=>{
    const c=CAT(p.cat),it=ITEMS.find(i=>i.id===c.item);
    return `<div class="pcard"><div class="meta" style="margin:0 0 8px">${esc(p.file)} · received ${p.date?esc(new Date(p.date).toLocaleDateString()):'date unknown'} · <span class="chip ${p.confidence==='high'||p.confidence==='learned'?'good':p.confidence==='medium'?'warn':'plain'}">${p.confidence==='learned'?'Known sender':p.confidence+' confidence'}</span>${p.duePhrase?` · found "${esc(p.duePhrase)}"`:''}</div>
    <div class="grid2"><label class="f">From<input data-pid="${p.pid}" data-pf="from" type="text" value="${esc(p.from)}"></label><label class="f">Subject<input data-pid="${p.pid}" data-pf="subject" type="text" value="${esc(p.subject)}"></label>
    <label class="f">Category<select data-pid="${p.pid}" data-pf="cat">${opts(p.cat)}</select></label><label class="f">Due date<input data-pid="${p.pid}" data-pf="due" type="date" value="${esc(p.due)}"></label></div>
    <label class="f" style="margin-top:8px">Task to create<input data-pid="${p.pid}" data-pf="taskText" type="text" value="${esc(p.taskText)}"></label>
    <div class="meta" style="margin:6px 0">Maps to: ${it?esc(it.label)+' ('+it.per+')':'no checklist item yet'} · ${esc(AREAS[c.area]||'')}</div>
    <div class="bar" style="margin:0"><label class="c"><input type="checkbox" data-pid="${p.pid}" data-pf="track" ${p.track?'checked':''}>Track for reply time</label><label class="c"><input type="checkbox" data-pid="${p.pid}" data-pf="mk" ${p.mk?'checked':''}>Create a task</label><button class="x" data-act="pdrop" data-pid="${p.pid}">Remove</button></div></div>`}).join('');
  return `<div class="card" style="margin-top:10px"><h2 style="margin-bottom:4px">Review ${PENDING.length} email${PENDING.length===1?'':'s'}</h2><div class="sub" style="margin-bottom:10px">Check the guesses, fix anything wrong, then save. Saving teaches the app which category each sender usually falls in.</div>${cards}<div class="bar" style="margin:0"><button class="btn primary" data-act="psave">Save selected</button><button class="btn" data-act="pclear">Discard all</button></div></div>`;
}
async function savePending(){
  let stored=0,dups=0,tasks=0;
  for(const p of PENDING){
    const a=Triage.parseAddr(p.from||'');
    let isNew=true;
    if(p.track){
      try{const r=await api('/emails',{method:'POST',body:{from:p.from||'unknown',subject:p.subject,date:p.date,messageId:p.messageId,category:p.cat,item:CAT(p.cat).item,due:p.due}});const d=await r.json();isNew=!!d.stored;d.stored?stored++:dups++}catch(e){if(e.message==='auth')return}
    }
    if(p.mk&&p.taskText&&isNew){S.tasks.push({id:uid(),text:p.taskText,due:p.due||'',who:'',area:CAT(p.cat).area||'admin',pri:'normal',cat:p.cat,fromEmail:true,done:false,created:new Date().toISOString()});tasks++}
    if(a.addr&&p.cat&&a.addr.includes('@'))S.senderCats[a.addr]=p.cat;
  }
  PENDING=[];save();
  dropMsg='Saved '+stored+' email'+(stored===1?'':'s')+(dups?', '+dups+' already tracked':'')+(tasks?', '+tasks+' task'+(tasks===1?'':'s')+' created':'')+'.';
  await loadMail(true);
}
function renderMap(){
  const ds=fmt(today),d30=Date.now()-30*864e5;
  const rows=Triage.CATS.filter(c=>c.id!=='other').map(c=>{
    const ms=MAIL.filter(m=>mailCat(m)===c.id),openT=S.tasks.filter(t=>!t.done&&t.cat===c.id);
    const dues=ms.filter(m=>!m.replied_at&&m.due&&m.due>=ds).map(m=>m.due).concat(openT.filter(t=>t.due&&t.due>=ds).map(t=>t.due)).sort();
    return{c,total:ms.length,recent:ms.filter(m=>m.received_at>=d30).length,open:ms.filter(m=>!m.replied_at).length,tasks:openT.length,next:dues[0]||'',rec:Triage.recurrence(ms)};
  });
  const active=rows.filter(r=>r.total||r.tasks);
  if(!active.length)return `<div class="card"><h2 style="margin-bottom:6px">Admin map</h2><div class="empty">Nothing mapped yet. Drop emails on the Email tab. Each one is sorted into a category, matched to your checklist, and its deadlines and repeat patterns show up here.</div></div>`;
  const maxR=Math.max(1,...rows.map(r=>r.recent));
  const bars=rows.filter(r=>r.recent).sort((a,b)=>b.recent-a.recent).map(r=>`<div class="bar1"><div>${esc(r.c.label)}</div><div><i style="width:${Math.round(100*r.recent/maxR)}%"></i></div><span>${r.recent}</span></div>`).join('');
  const up=[];
  MAIL.filter(m=>!m.replied_at&&m.due&&m.due>=ds&&!S.tasks.some(t=>!t.done&&t.fromEmail&&t.cat===mailCat(m)&&t.due===m.due)).forEach(m=>up.push({d:m.due,t:m.subject||m.from_addr,k:'Email',c:mailCat(m)}));
  S.tasks.filter(t=>!t.done&&t.due&&t.due>=ds).forEach(t=>up.push({d:t.due,t:t.text,k:'Task',c:t.cat||''}));
  up.sort((a,b)=>a.d.localeCompare(b.d));
  const overdue=MAIL.filter(m=>!m.replied_at&&m.due&&m.due<ds).length+S.tasks.filter(t=>!t.done&&t.due&&t.due<ds).length;
  const table=active.map(r=>{
    const it=ITEMS.find(i=>i.id===r.c.item),cu=ITEMS.find(i=>i.id==='c_'+r.c.id);
    const mapped=it?`${esc(it.label)} <span class="meta">(${it.per})</span>`:cu?`${esc(cu.label)} <span class="meta">(${cu.per}, added)</span>`:'<span class="meta">Not on your checklist</span>';
    let act='';
    if(cu)act=`<button class="x" data-act="rmcustom" data-cat="${r.c.id}">Remove</button>`;
    else if(!it&&(r.rec||r.total>=3))act=`<button class="btn" data-act="addcustom" data-cat="${r.c.id}" data-per="${r.rec?r.rec.per:'month'}">Add ${r.rec?r.rec.per+'ly':'monthly'} item</button>`;
    return `<tr><td>${esc(r.c.label)}<div class="meta">${esc(AREAS[r.c.area]||'')}</div></td><td>${mapped}</td><td class="n">${r.recent}</td><td class="n">${r.open}</td><td>${r.next?nice(r.next):'–'}</td><td>${r.rec?`<span class="chip">About every ${r.rec.days} days</span>`:''} ${act}</td></tr>`}).join('');
  return `<div class="card"><h2>Admin map</h2><div class="sub">Built from the emails you tracked and the tasks you made from them. Categories come from the subject and message, and you can correct them when you drop an email.</div>
    <div class="tiles"><div class="tile"><b>${MAIL.length}</b><span>Emails tracked</span></div><div class="tile"><b>${active.length}</b><span>Categories in use</span></div><div class="tile"><b>${up.length}</b><span>Upcoming deadlines</span></div><div class="tile"><b>${overdue}</b><span>Past their due date</span></div></div></div>
  ${bars?`<div class="card"><h2 style="margin-bottom:8px">Last 30 days by category</h2><div class="bars">${bars}</div></div>`:''}
  <div class="card"><h2 style="margin-bottom:6px">Upcoming deadlines</h2>${up.length?up.slice(0,12).map(u=>`<div class="entry"><div>${esc(u.t)}<div class="meta">${esc(u.k)}${u.c?' · '+esc(CAT(u.c).label):''}</div></div><div class="ctl"><span class="chip ${u.d===ds?'warn':''}">${nice(u.d)}</span></div></div>`).join(''):'<div class="empty">No dated deadlines yet.</div>'}</div>
  <div class="card"><h2 style="margin-bottom:6px">Where each kind of work lands</h2><div class="sub" style="margin-bottom:8px">Add a repeating item to your checklist so it gets tracked like the rest of your plan.</div><div class="tablewrap"><table><thead><tr><th>Category</th><th>Checklist item</th><th class="n">30 days</th><th class="n">Open</th><th>Next due</th><th></th></tr></thead><tbody>${table}</tbody></table></div></div>`;
}

// ---------- shell ----------

function syncCustom(){for(let i=ITEMS.length-1;i>=0;i--)if(ITEMS[i].custom)ITEMS.splice(i,1);S.custom.forEach(c=>ITEMS.push(Object.assign({custom:true},c)))}
function render(){
  syncCustom();
  const v=document.getElementById('view');
  v.innerHTML=({today:renderToday,check:renderCheck,tasks:renderTasks,team:renderTeam,rem:renderRem,mail:renderMail,map:renderMap,log:renderLog,sum:renderSum}[tab])();
  renderAlerts();
  if((tab==='mail'||tab==='map')&&Date.now()-mailAt>20000)loadMail();
  document.querySelectorAll('nav.tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));
  const si=document.getElementById('staff');si.value=S.team.length||S.settings.staff;si.disabled=S.team.length>0;
  const end=parse(S.settings.end);const left=Math.round((end-today)/864e5);
  document.getElementById('countdown').textContent=left>=0?left+' days to the 90-day review':'review date passed';
  if(tab==='log'){const f=document.getElementById('lg-filter');if(f)f.value=filterArea}
  if(tab==='sum'&&sumText){const o=document.getElementById('sm-out');if(o)o.value=sumText}
}
document.querySelector('nav.tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){tab=b.dataset.tab;render()}});
document.getElementById('staff').addEventListener('change',e=>{const n=parseInt(e.target.value,10);if(n>0){S.settings.staff=n;save();render()}});

const view=document.getElementById('view');
async function onClick(e){
  const b=e.target.closest('[data-act]');if(!b)return;
  const act=b.dataset.act,id=b.dataset.id,it=id&&ITEMS.find(i=>i.id===id),ds=b.dataset.ds||sel;
  if(it){const cur=getN(it.per,ds,id);
    if(act==='toggle')setN(it.per,ds,id,cur>=1?0:1);
    else if(act==='inc')setN(it.per,ds,id,(cur||0)+1);
    else if(act==='dec')setN(it.per,ds,id,(cur||0)-1);
    else if(act==='zero')setN(it.per,ds,id,0);
    render();return}
  if(act==='day'){sel=b.dataset.d;render()}
  else if(act==='goteam'){tab='team';render()}
  else if(act==='gotab'){tab=b.dataset.tab;render()}
  else if(act==='taskdone'){const t=S.tasks.find(x=>x.id===id);if(t){t.done=!t.done;t.doneAt=t.done?new Date().toISOString():'';save();render()}}
  else if(act==='deltask'){S.tasks=S.tasks.filter(x=>x.id!==id);save();render()}
  else if(act==='onetoggle'){toggleOneone(sel,b.dataset.pid);render()}
  else if(act==='delperson'){S.team=S.team.filter(p=>p.id!==b.dataset.pid);save();render()}
  else if(act==='remon'){const r=S.reminders.find(x=>x.id===id);if(r){r.on=!r.on;save();render()}}
  else if(act==='remdel'){S.reminders=S.reminders.filter(x=>x.id!==id);save();render()}
  else if(act==='dismiss'){S.fired[b.dataset.key]={done:true};save();renderAlerts()}
  else if(act==='snooze'){S.fired[b.dataset.key]={snooze:Date.now()+15*60000};save();renderAlerts()}
  else if(act==='notify'){try{notifMsg=await enablePush()}catch(err){notifMsg=err.message==='auth'?'':'Could not turn on push: '+err.message}render()}
  else if(act==='pushtest'){try{const r=await api('/push/test',{method:'POST'});const d=await r.json();notifMsg=d.sent?'Test sent. It should arrive in a moment.':'No device accepted the push yet. Turn push on first.'}catch(err){notifMsg='Test failed.'}render()}
  else if(act==='mailreplied'){await api('/emails/'+id+'/replied',{method:'POST'});await loadMail(true)}
  else if(act==='mailreopen'){await api('/emails/'+id+'/reopen',{method:'POST'});await loadMail(true)}
  else if(act==='maildel'){await api('/emails/'+id,{method:'DELETE'});await loadMail(true)}
  else if(act==='pdrop'){PENDING=PENDING.filter(x=>x.pid!==b.dataset.pid);render()}
  else if(act==='pclear'){PENDING=[];render()}
  else if(act==='psave'){await savePending()}
  else if(act==='pasteadd'){const el=document.getElementById('paste-raw');const t=el.value;el.value='';readPasted(t)}
  else if(act==='pasteclip'){try{readPasted(await navigator.clipboard.readText())}catch(err){dropMsg='The browser blocked clipboard access. Paste into the box instead.';render()}}
  else if(act==='addcustom'){const c=CAT(b.dataset.cat),per=b.dataset.per==='week'?'week':'month';if(!S.custom.find(x=>x.id==='c_'+c.id)){S.custom.push({id:'c_'+c.id,area:c.area,per,src:'email',label:c.label+' handled on time',kind:'min',target:1,hint:'Added from your email patterns.'});save()}render()}
  else if(act==='rmcustom'){S.custom=S.custom.filter(x=>x.id!=='c_'+b.dataset.cat);save();render()}
  else if(act==='logout'){await fetch('/api/logout',{method:'POST'});location.reload()}
  else if(act==='export'){saveFile('tracker-backup-'+fmt(today)+'.json',JSON.stringify(S,null,2),'application/json')}
  else if(act==='prevwk'){sel=fmt(addDays(monday(parse(sel)),-7));render()}
  else if(act==='nextwk'){sel=fmt(addDays(monday(parse(sel)),7));render()}
  else if(act==='today'){sel=fmt(today.getDay()===0?addDays(today,-2):today.getDay()===6?addDays(today,-1):today);render()}
  else if(act==='dellog'){S.log=S.log.filter(x=>x.id!==id);save();render()}
  else if(act==='gen'||act==='copy'||act==='dl'){
    const f=document.getElementById('sm-from').value,t=document.getElementById('sm-to').value,msg=document.getElementById('sm-msg');
    if(!f||!t||f>t){msg.textContent='Choose a valid date range.';return}
    if(act==='gen'||!sumText){sumText=buildSummary(parse(f),parse(t));document.getElementById('sm-out').value=sumText}
    if(act==='copy'){try{await navigator.clipboard.writeText(sumText);msg.textContent='Copied.'}catch(err){const o=document.getElementById('sm-out');o.removeAttribute('readonly');o.select();msg.textContent='Select and copy the text.'}}
    if(act==='dl'){saveFile('plan-summary-'+fmt(today)+'.md',sumText,'text/markdown');msg.textContent='Saved to your downloads.'}
  }
}
view.addEventListener('click',onClick);
document.getElementById('alerts').addEventListener('click',onClick);
view.addEventListener('submit',e=>{
  const fid=e.target.id,gv=i=>document.getElementById(i).value.trim();
  if(fid==='taskform'){e.preventDefault();if(!gv('tk-text'))return;S.tasks.push({id:uid(),text:gv('tk-text'),due:gv('tk-due'),who:gv('tk-who'),area:gv('tk-area'),pri:gv('tk-pri'),done:false,created:new Date().toISOString()});save();render();return}
  if(fid==='mailform'){e.preventDefault();const f=gv('ml-from');if(!f)return;api('/emails',{method:'POST',body:{from:f,subject:gv('ml-subj')}}).then(()=>loadMail(true));return}
  if(fid==='teamform'){e.preventDefault();const n=gv('tm-name');if(!n)return;S.team.push({id:uid(),name:n});save();render();return}
  if(fid==='remform'){e.preventDefault();const days=[0,1,2,3,4,5,6].filter(d=>document.getElementById('rm-d'+d).checked),l=gv('rm-label'),t=gv('rm-time');if(!l||!t||!days.length)return;S.reminders.push({id:uid(),label:l,time:t,days,on:true});save();render();return}
  if(fid!=='logform')return;e.preventDefault();
  const g=i=>document.getElementById(i).value.trim();
  if(!g('lg-text')||!g('lg-date'))return;
  S.log.push({id:'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),date:g('lg-date'),area:g('lg-area'),type:g('lg-type'),who:g('lg-who'),text:g('lg-text'),outcome:g('lg-out'),created:new Date().toISOString()});
  save();render();
});
view.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.pf){const p=PENDING.find(x=>x.pid===t.dataset.pid);if(p){const f=t.dataset.pf;p[f]=t.type==='checkbox'?t.checked:t.value;if(f==='cat')render()}}
  else if(t.id==='pick'&&t.files&&t.files.length){handleFiles(t.files);t.value=''}
  else if(t.id==='lg-filter'){filterArea=t.value;render()}
  else if(t.dataset&&t.dataset.act==='remtime'){const r=S.reminders.find(x=>x.id===t.dataset.id);if(r&&t.value){r.time=t.value;save();renderAlerts()}}
  else if(t.id==='bk-file'&&t.files&&t.files[0]){const rd=new FileReader();rd.onload=()=>{try{S=norm(JSON.parse(rd.result));save();sumText='';render();setStatus('Backup imported')}catch(err){setStatus('That file is not a valid backup')}};rd.readAsText(t.files[0])}
});

async function boot(){
  try{await api('/session');hideLogin();const h=location.hash.slice(1);if(['today','check','tasks','team','rem','mail','map','log','sum'].includes(h))tab=h;render();initStore()}
  catch(e){if(e.message!=='auth')setStatus('Offline')}
}
document.getElementById('loginform').addEventListener('submit',async e=>{
  e.preventDefault();const msg=document.getElementById('login-msg');msg.textContent='';
  const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:document.getElementById('pw').value})});
  if(r.ok){document.getElementById('pw').value='';boot()}else{const d=await r.json().catch(()=>({}));msg.textContent=d.error||'Could not sign in.'}
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
['dragenter','dragover'].forEach(ev=>document.addEventListener(ev,e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();document.body.classList.add('dragging')}}));
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dragging')});
document.addEventListener('drop',e=>{document.body.classList.remove('dragging');if(e.dataTransfer&&e.dataTransfer.files.length){e.preventDefault();if(!document.getElementById('app').hidden)handleFiles(e.dataTransfer.files)}});
// Paste an email anywhere in the app (outside other fields) or into the paste box.
document.addEventListener('paste',e=>{
  if(document.getElementById('app').hidden)return;
  const t=e.target,inBox=t&&t.id==='paste-raw';
  if(!inBox&&t&&t.closest&&t.closest('input,textarea,select,[contenteditable]'))return;
  const text=e.clipboardData&&e.clipboardData.getData('text/plain');
  if(!text)return;
  e.preventDefault();
  if(!inBox&&text.trim().length<40&&!/\n/.test(text.trim()))return;
  readPasted(text);
});
boot();
setInterval(renderAlerts,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderAlerts()});
})();
