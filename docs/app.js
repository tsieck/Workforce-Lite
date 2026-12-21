import {seed,apply,shift,localDay,kinds,teams,roles,sites,score,pending,weight,level,summarize,scheduled,byNewest,inWindow,draft,fullDay} from './domain.js'
import {ask} from './assistant.js'
import {calendarFile} from './calendar.js'
import {icon,esc,fmt,btn,opts,choose,avatar,colors,pct,spark,trend,donut} from './ui.js'

const root=document.querySelector('#app'), dialog=document.querySelector('#drawer')
const key='workforce.demo.1'
const server=document.querySelector('meta[name="local-server"]')!==null
let db, capabilities={}, actor='Manager', page='Overview', site='All sites', team='All departments', days=30
let within=false, limit=30, search='', filter='', month, context, conversation=[], timer, busy=false
const pages=['Overview','Employees','Attendance','Review queue','Calendar','Policies','Audit history']
const symbols=['grid','people','log','queue','cal','rules','history']
const person=id=>db.people.find(p=>p.id===id)
const incident=id=>db.events.find(r=>r.id===id)
const heading=()=>page==='Overview'?'Attendance overview':page
const badge=(s,cls='')=>`<span class="badge ${cls||s.toLowerCase().replaceAll(' ','-')}">${s}</span>`
const bySite=()=>db.people.filter(p=>site===p.site||site==='All sites')
const scoped=()=>bySite().filter(p=>team==='All departments'||p.team===team)
function rowsFor(people){
  const ids=new Set(people.map(p=>p.id))
  return db.events.filter(r=>ids.has(r.person)).sort(byNewest)
}
const empty=s=>`<div class="empty">${s}</div>`
const more=n=>n>limit?btn('more','Show more · '+(n-limit)+' remaining','more'):''
function toast(s){
  const t=document.querySelector('#toast')
  t.textContent=s;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),3800)
}
async function api(url,body){
  const response=await fetch('/api/'+url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Request failed.')
  return result
}
async function start(){
  if(server){
    const state=await api('state')
    db=state.db; capabilities=state.capabilities;actor=state.role
  }else{
    try{db=JSON.parse(localStorage.getItem(key))}catch{}
    if(!db)db=seed()
  }
  month=db.today.slice(0,7)
  render()
}
async function change(command){
  if(busy)return
  busy=true
  try{
    if(server){
      const result=await api('command',{command,revision:db.revision})
      db=result.db
    }else{
      let prior
      try{prior=JSON.parse(localStorage.getItem(key))}catch{}
      if(prior&&prior.revision!==db.revision){db=prior;render();throw Error('Workspace updated in another tab. Reopen this form.')}
      const next=command.action==='reset'?seed():structuredClone(db)
      if(command.action!=='reset')apply(next,command,actor)
      else next.revision=db.revision+1
      try{localStorage.setItem(key,JSON.stringify(next))}catch{toast('Storage unavailable. Changes last until you close this page.')}
      db=next
    }
    conversation=[]
    dialog.close()
    if(command.action==='reset'){site='All sites';team='All departments';month=db.today.slice(0,7);go('Overview')}
    else render()
    toast(command.action==='reset'?'Demo restored':db.audit[0].action)
    if(command.action==='decide'&&command.status==='Confirmed')review(command.id)
  }catch(e){warn(e.message)}finally{busy=false}
}
function go(to){
  page=to;within=false;filter='';limit=30;search='';dialog.close();document.body.classList.remove('nav-open')
  render();window.scrollTo(0,0)
}
function render(){
  document.title=heading()+' · Workforce Lite'
  const group=scoped(), events=rowsFor(group), open=events.filter(pending)
  const n=rowsFor(bySite()).filter(pending).length
  const nav=pages.map((name,i)=>(i===5?'<div class="navtitle">Management</div>':'')+btn('go:'+i,icon(symbols[i])+name+(i===3?'<span class="count">'+n+'</span>':''),'navitem '+(name===page?'active':''))).join('')
  const isMain=pages.indexOf(page)<5
  root.innerHTML=`<div class="shade" data-do="menu"></div><aside>
    <div class="brand"><span>${icon('logo',23)}</span>Workforce<em>lite</em></div>
    ${btn('workspace',`<span class="building">${icon('building',19)}</span><span><b>Northline</b><small>${site}</small></span>${icon('more',16)}`,'workspace')}
    <div class="navtitle">Workspace</div>${nav}
    <div class="bottom">${btn('case',icon('book')+'Case study','navitem')}${btn('reset',icon('reset')+'Reset demo','navitem')}
    ${btn('role',`<span class="avatar a0">JD</span><span><b>Jordan Dale</b><small>${actor}</small></span>${icon('more',16)}`,'profile')}</div>
    </aside>
    <main><header>${btn('menu',icon('menu'),'mobile','Navigation')}<span class="crumb">Workspace <i>/</i> <strong>${page}</strong></span>
    ${btn('search',icon('search',17)+'<span>Search employees</span><kbd>Ctrl K</kbd>','search','Search employees')}
    <span class="demo">Demo</span>${btn('assistant',icon('spark',17)+'Ask assistant','ask')}</header>
    <article><div class="top"><div><h1>${heading()}</h1>
    <div class="sub">${isMain?icon('cal',15)+fmt(db.today,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+(site==='All sites'?'':' · '+site):page==='Policies'?'Applies to both sites · Version '+db.policy.version:'Both sites · Newest first'}</div></div>
    ${isMain&&actor!=='Viewer'?btn('log',icon('plus')+'Log incident','primary'):''}</div>
    ${isMain?`<div class="controls">${choose('team',['All departments',...teams],team,'Department')}
      ${page==='Overview'?`<div class="period">${icon('cal',16)}${choose('period',[7,14,30,90].map(d=>'Last '+d+' days'),'Last '+days+' days','Date range')}</div>`:''}
      ${page==='Employees'||page==='Attendance'||page==='Review queue'?`<label class="inlineSearch">${icon('search',16)}<input name="filter" value="${esc(search)}" placeholder="Filter by name" aria-label="Filter by name"></label>`:''}
      ${page==='Attendance'?choose('status',['All records','Pending','Confirmed','Excused',...kinds,'All late arrivals','All absences',...(filter.startsWith('On ')?[filter]:[])],filter||'All records','Filter records'):''}
      ${team!=='All departments'||filter?btn('clear','Clear filters','link'):''}</div>`:''}
    <div id="view">${view(group,events,open)}</div>
    <footer>Workforce Lite <span>Fictional data · ${server?'SQLite demo':'Browser demo'}</span></footer></article></main>`
}
function view(group,events,open){
  const match=p=>p.name.toLowerCase().includes(search.toLowerCase())
  if(page==='Overview')return overview(group,events,open)
  if(page==='Employees'){
    const list=group.filter(match).sort((a,b)=>a.name.localeCompare(b.name))
    return card('Employee directory',list.length,table(['Employee','Department','Site','Shift','Points','Policy band'],list.slice(0,limit).map(p=>{
      const s=score(db,p.id)
      return ['person:'+p.id,identity(p),p.team,p.site,p.shift,s.points,badge(s.level)]
    }))+more(list.length))
  }
  if(page==='Attendance'||page==='Review queue'){
    const queue=page==='Review queue'
    const list=(queue?open:events).filter(r=>match(person(r.person))&&(!within||inWindow(r.date,db.today,days))&&(!filter||filter===r.status||filter===kinds[r.type]||filter==='On '+r.date||filter==='All late arrivals'&&[0,4].includes(r.type)||filter==='All absences'&&fullDay(r)))
    return recordTable(list,queue,limit)
  }
  if(page==='Calendar')return calendar(events)
  if(page==='Policies')return policies()
  return historyView()
}
function overview(group,events,open){
  const s=summarize(group,events,db.today,days),prev=summarize(group,events,shift(db.today,-days),days)
  const countLabel=(n,word)=>n+' '+word+(n===1?'':'s')
  const stats=[['Attendance rate','rate','present','info'],['Missed shifts','absent','absent','absences'],['Late arrivals','late','clock','late'],['Pending review','pending','queue','go:3']]
  const metrics=stats.map(([label,k,ico,key],i)=>{
    const rate=i===0,value=rate?pct(s.rate):i===3?open.length:s[k]
    const delta=+(s[k]-prev[k]).toFixed(1)
    const series=s.series.slice(-14).map(d=>d[k]||0)
    return btn(key,`<div class="metric-label">${icon(ico,17)}${label}</div><div class="value">${value}${i<3?spark(series,[colors[0],colors[1],colors[2]][i],i):''}</div>
      <small>${i===3?countLabel(open.filter(r=>r.status==='Pending').length,'incident')+' · '+countLabel(open.filter(r=>r.document?.status==='Submitted').length,'document'):`<b class="${delta===0?'':(rate?delta>0:delta<0)?'good':'bad'}">${delta>0?'+':''}${delta}${rate?' pp':''}</b> vs prior ${days} days`}</small>`,'metric')
  }).join('')
  return `<section class="metrics">${metrics}</section><div class="charts">
  <section class="chart"><div class="sectionHead"><h2>Attendance trend</h2><div class="chartlabel"><i></i>Daily rate</div></div>${trend(s.series)}</section>
  <section class="chart"><div class="sectionHead"><h2>Incident mix</h2><span class="muted">${days} days</span></div>${donut(s)}</section></div>
  ${recordTable(open,true,5,true)}`
}
function table(headers,lines){
  if(!lines.length)return empty('No matching records.')
  return `<div class="tableScroll"><table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}<th></th></tr></thead><tbody>${lines.map(([key,...cells])=>`<tr data-do="${key}">${cells.map((c,i)=>'<td>'+(i===0?btn(key,c,'cell'):c)+'</td>').join('')}<td>${icon('right',16)}</td></tr>`).join('')}</tbody></table></div>`
}
const identity=p=>avatar(p)+`<span>${p.name}</span>`
function card(title,n,body,action=''){
  return `<section><div class="sectionHead"><h2>${title} <span class="count">${n}</span></h2>${action}</div>${body}</section>`
}
function recordTable(list,queue,max,compact=false){
  const labels=queue?['Employee','Department','Incident','Date','Points','Review type']:['Employee','Department','Incident','Date','Points','Status']
  const lines=list.slice(0,max).map(r=>{
    const p=person(r.person), s=queue?score(db,p.id):null
    return ['review:'+r.id,identity(p),p.team,kinds[r.type],fmt(r.date),queue?`<strong>${s.points}</strong> <span class="muted">/ ${db.policy.final}</span>`:weight(r,db.policy),
      queue?badge(r.status==='Pending'?'Incident':'Document',r.status==='Pending'?'pending':'submitted'):badge(r.document?.status||r.status)]
  })
  return card(queue?'Review queue':'Attendance records'+(within?' · Last '+days+' days':''),list.length,(queue&&!list.length?empty('All caught up. No reviews are waiting.'):table(labels,lines))+(compact?'':more(list.length)),compact?btn('go:3','View all','link'):btn('info','How points work','link'))
}
function policies(){
  const p=db.policy, enabled=actor==='Manager'
  const number=(name,title,v,min=.5,max=100,step=.5)=>`<label>${title}<input type="number" name="${name}" required min="${min}" max="${max}" step="${step}" value="${v}"></label>`
  return `<section class="pad"><form id="policy"><fieldset ${enabled?'':'disabled'}><h2>Rolling policy</h2>
    <p>Confirmed incidents count through the last calendar day of the window. Pending and excused incidents carry zero points.</p>
    <div class="fields">${number('days','Window in days',p.days,7,180,1)}${number('review','Review at',p.review)}${number('final','Final review at',p.final)}</div>
    <h2>Points per incident</h2><div class="fields">${kinds.map((k,i)=>number('w'+i,k,p.weights[i],0)).join('')}</div>
    <p>Saving recalculates existing balances across both sites. Submitted documents under older policies must be returned for revision. Approved copies stay unchanged.</p>
    ${enabled?'<button class="primary">Save policy</button>':'Only managers can edit the policy.'}</fieldset></form></section>`
}
function historyView(){
  return card('Audit history',db.audit.length,table(['Activity','Record','Role','When'],db.audit.slice(0,limit).map((a,i)=>['audit:'+i,esc(a.action),a.event?person(incident(a.event).person).name:'Both sites',a.actor,new Date(a.at).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})]))+more(db.audit.length))
}
function calendar(events){
  const first=month+'-01',start=shift(first,-new Date(first).getUTCDay())
  const days=Array.from({length:42},(_,i)=>shift(start,i))
  const count=events.filter(r=>r.date.startsWith(month)).length
  return `<section><div class="sectionHead"><div class="row">${btn('prev',icon('left'),'','Previous month')}<h2>${fmt(first,{month:'long',year:'numeric'})}</h2>${btn('next',icon('right'),'','Next month')}</div>${count?btn('ics',icon('save',16)+'Export .ics','secondary'):''}</div>
  <div class="calendar">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<b>'+d+'</b>').join('')}${days.map(d=>{
    const list=events.filter(r=>r.date===d)
    return btn('date:'+d,`<span>${+d.slice(-2)}</span>${list.length?'<b>'+list.length+'<span> incident'+(list.length===1?'':'s')+'</span></b>':''}`,(d.startsWith(month)?'':'outside ')+(d===db.today?'today':''),fmt(d)+' · '+list.length+' incidents')
  }).join('')}</div></section>`
}
function panel(title,content,small=false){
  dialog.className=small?'small':''
  dialog.innerHTML=`<div class="dialogHead"><h2 id="dialogTitle">${title}</h2>${btn('close',icon('x',21),'','Close')}</div><div class="inner">${content}<div role="alert" id="warning"></div></div>`
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function warn(msg){
  if(dialog.open)dialog.querySelector('#warning').textContent=msg
  else toast(msg)
}
function profile(p){
  const s=score(db,p.id)
  return `<div class="bio">${avatar(p)}<div><h2>${p.name}</h2><small>WL-${p.id} · ${p.team} · ${p.site} · ${p.shift}</small></div></div>
  <div class="summary"><div><strong>${s.points} points</strong>${badge(s.level)}</div><p>${s.count} confirmed in ${db.policy.days} days · ${fmt(s.start)} – ${fmt(db.today)}</p>
  <div class="track"><span style="width:${Math.min(100,100*s.points/db.policy.final)}%"></span></div>
  <small>Review at ${db.policy.review} · Final review at ${db.policy.final}</small></div>`
}
function detail(id){
  const p=person(id)
  panel('Employee record',profile(p)+(actor!=='Viewer'?btn('log:'+id,icon('plus')+'Log incident','primary'):'')+`<h3>Shift history · 180 days</h3>`+db.events.filter(e=>e.person===id&&inWindow(e.date,db.today,180)).sort(byNewest).map(r=>btn('review:'+r.id,`<span>${kinds[r.type]}<small>${fmt(r.date)} · ${r.status} · ${inWindow(r.date,db.today,db.policy.days)?weight(r,db.policy)+' pts':'Outside window'}</small></span>${icon('right',15)}`,'listItem')).join(''))
}
function review(id){
  const r=incident(id), p=person(r.person), doc=r.document, active=r.status==='Pending', manager=actor==='Manager'
  const current=score(db,p.id).points
  const add=inWindow(r.date,db.today,db.policy.days)?db.policy.weights[r.type]:0
  const draftButton=btn('draft:'+id,icon('spark',16)+'Prepare draft','secondary')
  panel('Incident #'+id,profile(p)+`<div class="row spread"><h2>${kinds[r.type]}</h2>${badge(r.status)}</div>
    <p>${fmt(r.date,{dateStyle:'long'})} · ${db.policy.weights[r.type]} policy points</p><p class="wrap">${esc(r.note)||'No incident note.'}</p>
    ${active?`<p class="notice">If confirmed today, the rolling total becomes <strong>${current+add} points</strong> (${level(current+add,db.policy)}).${add===0?' This record adds no current points.':''}</p>`:`<h3>Manager note</h3><p class="wrap">${esc(r.reason||'Historical demo review.')}</p>`}
    ${active&&manager?`<form id="decide" data-id="${id}"><label>Review note<textarea name="reason" maxlength="500" required placeholder="Record what you verified"></textarea></label><div class="row"><button name="decision" value="Confirmed" class="primary">Confirm incident</button><button name="decision" value="Excused" class="secondary">Mark excused</button></div></form>`:active?'<p>Waiting for manager review.</p>':''}
    ${doc?`<h3>Corrective action · ${doc.status}</h3><p class="paper">${esc(doc.body)}</p>${doc.version!==db.policy.version?'<p>Created under policy v'+doc.version+'.</p>':''}
    ${doc.status==='Submitted'&&manager?`<div class="row">${btn('approve:'+id,'Approve document','primary')}${btn('return:'+id,'Return for edits','secondary')}</div>`:''}${btn('print:'+id,'Print / Save PDF','secondary')}`:''}
    <div class="actions">${r.status!=='Excused'&&(!doc||doc.status==='Returned')?draftButton:''}${btn('person:'+p.id,'Employee history','secondary')}
    ${btn('ics:'+id,'Calendar file','secondary')}${capabilities.calendar&&manager?btn('google:'+id,'Add to Google Calendar','secondary'):''}</div>`)
}
function draftPanel(id){
  const r=incident(id),answer=ask(db,db.people,'Draft documentation for this incident',id)
  const allowed=r.status==='Confirmed'&&actor!=='Viewer'&&(!r.document||r.document.status==='Returned')
  panel('Corrective action draft',`<p>Prepared from incident #${id} and policy v${db.policy.version}. ${allowed?'Edit and submit for manager review.':'Preview only. Submission requires a confirmed incident and editing access.'}</p>
  <form id="submit" data-id="${id}"><textarea name="body" aria-label="Draft text" maxlength="4000" rows="18" required ${allowed?'':'readonly'}>${esc(r.document?.status==='Returned'&&r.document.version===db.policy.version?r.document.body:answer.body||answer.answer)}</textarea>
  <div class="row">${allowed?'<button class="primary">Submit for review</button>':''}${btn('review:'+id,'Back to incident','secondary')}</div></form>`)
}
function logForm(id){
  const people=(id?bySite():scoped()).sort((a,b)=>a.name.localeCompare(b.name))
  const date=db.today
  const first=id||people.find(p=>available(p.id,date))?.id||people[0].id
  panel('Log incident',`<form id="log"><label>Employee<select name="person">${people.map(p=>`<option value="${p.id}" ${first===p.id?'selected':''}>${p.name} · ${p.team}</option>`).join('')}</select></label>
    <label>Shift date<input type="date" name="date" required value="${date}" max="${date}" min="${shift(date,-179)}"></label>
    <div id="availability"></div>
    <label>Incident type<select name="type">${opts(kinds,kinds[0])}</select></label>
    <label>Incident note<textarea name="note" maxlength="500" placeholder="Fictional details only" rows="4"></textarea></label>
    <p>New incidents go to the review queue. Only a manager can confirm or excuse an incident.</p><button class="primary">Log incident</button></form>`)
  availability()
}
function available(id,date){
  return scheduled(id,date)&&!db.events.some(r=>r.person===id&&r.date===date)
}
function availability(){
  const f=dialog.querySelector('#log'),id=+f.person.value,date=f.date.value
  const free=available(id,date)
  const last=Array.from({length:180},(_,i)=>shift(db.today,-i)).find(d=>available(id,d))
  f.querySelector('#availability').innerHTML=free?'':`<p>${scheduled(id,date)?'Already recorded.':'Off shift.'} ${last?btn('available:'+last,'Use '+fmt(last),'link'):''}</p>`
  f.querySelector('.primary').disabled=!free
}
function assistant(){
  const current=rowsFor(scoped()).find(pending)
  context=current?.id
  const prompts=['Which employees need review this week?','Summarize attendance trends across departments over the last 90 days.',current?'Draft documentation for incident #'+context:'Explain the current policy.']
  panel(icon('spark',21)+' Attendance assistant',`<p>${capabilities.model?'Local language model with offline fallback':'Local intent model'} · ${site} · ${team}. I can check records and draft documents. Decisions stay with managers.</p>
    <div class="prompts">${prompts.map(p=>btn('prompt',p,'prompt')).join('')}</div>
    <div id="thread">${conversation.map(chatHTML).join('')}</div>
    <form id="chat"><input required name="question" aria-label="Ask the assistant" maxlength="500" placeholder="Ask about attendance…"><button class="primary" aria-label="Send question">${icon('send')}</button></form>`)
  dialog.querySelector('input').focus()
}
function chatHTML({q,res,model}){
  return `<p class="query">${esc(q)}</p><div class="reply"><small>${model?'Local LLM':'Offline'} · ${res.tool||'Help'}</small><p class="wrap">${esc(res.answer)}</p>${res.body?'<p class="paper">'+esc(res.body)+'</p>':''}${res.links.map(l=>btn('review:'+l.id,esc(l.label)+icon('right',15),'listItem')).join('')}</div>`
}
async function askQuestion(q){
  const thread=dialog.querySelector('#thread')
  if(!thread||busy)return
  busy=true
  const f=dialog.querySelector('#chat');f.reset();f.querySelector('button').disabled=true
  try{
    let choice
    if(capabilities.model)try{choice=(await api('route',{q})).tool}catch{}
    const res=ask(db,scoped(),q,context,choice)
    const turn={q,res,model:!!choice}
    conversation.push(turn);thread.insertAdjacentHTML('beforeend',chatHTML(turn))
    f.scrollIntoView({block:'end'});f.question.focus()
  }finally{busy=false;f.querySelector('button').disabled=false}
}
function explain(){
  const stats=summarize(scoped(),db.events,db.today,days),p=db.policy
  panel('How the numbers work',`<h3>Attendance · last ${days} days</h3>
    <p>${stats.expected-stats.absent} attended shifts ÷ ${stats.expected} scheduled shifts = ${pct(stats.rate)}. Each employee works five days in a rotating seven-day schedule. A full absence or no-show counts as missed even if excused. Late arrivals and early exits still count as attended.</p>
    <p>The comparison covers the preceding ${days} days. “pp” means percentage points. Mini charts show up to 14 recent days.</p>
    <h3>Rolling points · policy v${p.version}</h3><p>Only confirmed records in the last ${p.days} days count. The queue shows current employee points against the ${p.final}-point final review threshold. All unresolved items stay in the queue regardless of date range.</p>
    ${btn('go:5','View policy','secondary')}`)
}
function caseStudy(){
  panel('Case study',`<div class="eyebrow">Operations automation</div><h1>From callout to review</h1>
  <p>Across two manufacturing sites, managers had to reconcile reported absences with shift calendars, prior incidents and corrective-action paperwork. A single callout could mean checking several spreadsheet tabs and recreating the same information in a document.</p>
  <h3>Original implementation</h3><p>A Google Apps Script workflow connected form submissions to a rolling points ledger. It routed attendance summaries by department, skipped duplicate calendar entries and generated a document from the selected record. Reminders flagged outstanding paperwork for managers.</p>
  <h3>Reported results</h3><p>Managers reported spending less time on attendance administration and seeing attendance improve over six months. The workflow replaced repeated data entry with a single review step. Original figures and employee records are omitted from this public demo.</p>
  <h3>Workforce Lite</h3><p>Open a pending record, check its projected points, then confirm or excuse it. A confirmed record can become a document for a separate manager decision. Every record here is fictional. No company spreadsheets or employee details were imported.</p>
  ${btn('go:3','Explore review queue','primary')}`)
}
function saveCalendar(id){
  const list=id?[incident(id)]:rowsFor(scoped()).filter(r=>r.date.startsWith(month))
  const url=URL.createObjectURL(new Blob([calendarFile(list)],{type:'text/calendar;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='Workforce-'+(id||month)+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function setFilter(value,dated=false){
  go('Attendance');filter=value
  within=dated
  render()
}
function auditPanel(i){
  const a=db.audit[i]
  const details=p=>`<h3>Version ${p.version}</h3><p>${p.days} days · Review ${p.review} · Final ${p.final}<br>${kinds.map((k,j)=>k+' · '+p.weights[j]).join('<br>')}</p>`
  panel('Audit entry',`<h2>${esc(a.action)}</h2><p>${esc(a.actor)} · ${new Date(a.at).toLocaleString()}</p><p class="wrap">${esc(a.detail)}</p>${a.event?btn('review:'+a.event,'Open incident #'+a.event,'secondary'):''}${a.previous?details(a.previous)+details(a.current):''}${a.document?'<p class="paper">'+esc(a.document.body)+'</p>':''}`)
}
function findPeople(q=''){
  const results=bySite().filter(p=>p.name.toLowerCase().includes(q.toLowerCase())||('WL-'+p.id).toLowerCase()===q.toLowerCase())
  return results.map(p=>btn('person:'+p.id,identity(p)+'<small>'+p.team+'</small>','listItem find')).join('')||empty('No employees found.')
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]')
  if(!b)return
  const [key,arg]=b.dataset.do.split(':'),id=Number(arg)
  switch(key){
    case 'menu':document.body.classList.toggle('nav-open');break
    case 'close':dialog.close();break
    case 'go':go(pages[id]);break
    case 'more':limit+=40;render();break
    case 'workspace':panel('Northline',`<p>Filter the workspace by site.</p>${['All sites',...sites].map(s=>btn('site:'+s,s+(s===site?' · Selected':''),'listItem')).join('')}`,true);break
    case 'site':site=arg;team='All departments';conversation=[];go(page);break
    case 'role':panel('Demo profile',`<h2>Jordan Dale · ${actor}</h2><p>Managers decide incidents and approve documents. Coordinators log incidents and prepare documents. Viewers have read-only access.</p>${server?'<p>Role set by the local server.</p>':roles.map(s=>btn('switch:'+s,s+(s===actor?' · Selected':''),'listItem')).join('')}`,true);break
    case 'switch':actor=arg;dialog.close();render();break
    case 'search':panel('Search employees','<input aria-label="Search directory" name="directory" placeholder="Name or employee ID" autofocus><div id="results">'+findPeople()+'</div>');break
    case 'person':detail(id);break
    case 'review':review(id);break
    case 'log':logForm(id);break
    case 'available':dialog.querySelector('#log').date.value=arg;availability();break
    case 'draft':draftPanel(id);break
    case 'approve':case 'return':await change({action:key,id});break
    case 'print':{
      const doc=incident(id).document
      document.querySelector('#printout')?.remove()
      const article=document.createElement('div');article.id='printout';article.textContent='Workforce Lite · Fictional demo · '+doc.status+'\n\n'+doc.body;document.body.append(article)
      window.print();break
    }
    case 'info':explain();break
    case 'assistant':assistant();break
    case 'prompt':await askQuestion(b.textContent);break
    case 'case':caseStudy();break
    case 'audit':auditPanel(id);break
    case 'reset':panel('Reset demo?',actor==='Manager'?`<p>This replaces all local records, drafts, policies and history with a fresh fictional workspace.</p><div class="row">${btn('restore','Reset demo','primary')}${btn('close','Cancel','secondary')}</div>`:'<p>Only managers can reset the demo.</p>',true);break
    case 'restore':await change({action:'reset'});break
    case 'mix':setFilter(['All late arrivals',kinds[1],kinds[2],kinds[3]][id],true);break
    case 'absences':setFilter('All absences',true);break
    case 'late':setFilter('All late arrivals',true);break
    case 'date':setFilter('On '+arg);break
    case 'clear':team='All departments';conversation=[];go(page);break
    case 'prev':case 'next':month=shift(month+'-01',key==='prev'?-1:32).slice(0,7);render();break
    case 'ics':saveCalendar(id);break
    case 'google':panel('Google Calendar',`<p>Add a fictional all-day event for incident #${id}? No employee name or note is included.</p>${btn('sync:'+id,'Add event','primary')}`,true);break
    case 'sync':try{const result=await api('calendar',{id});dialog.close();toast(result.message)}catch(err){warn(err.message)}break
  }
})
document.addEventListener('input',e=>{
  if(e.target.name==='directory')document.querySelector('#results').innerHTML=findPeople(e.target.value)
  if(e.target.name==='filter'){
    search=e.target.value;limit=30
    const g=scoped(),events=rowsFor(g)
    document.querySelector('#view').innerHTML=view(g,events,events.filter(pending))
  }
})
document.addEventListener('change',e=>{
  const {name,value}=e.target
  if(['date','person'].includes(name))availability()
  if(name==='team'){team=value;limit=30;conversation=[];render()}
  if(name==='period'){days=Number(value.split(' ')[1]);render()}
  if(name==='status'){filter=value==='All records'?'':value;within=false;limit=30;render()}
})
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const f=e.target,data=Object.fromEntries(new FormData(f)),id=+f.dataset.id
  if(f.id==='chat')return askQuestion(data.question)
  if(f.id==='log')return change({action:'log',person:+data.person,date:data.date,type:kinds.indexOf(data.type),note:data.note})
  if(f.id==='decide')return change({action:'decide',id,status:e.submitter.value,reason:data.reason})
  if(f.id==='submit')return change({action:'submit',id,body:data.body})
  if(f.id==='policy')return change({action:'policy',days:+data.days,review:+data.review,final:+data.final,weights:kinds.map((_,i)=>+data['w'+i])})
})
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();root.querySelector('[data-do="search"]').click()}
  if(e.key==='Escape')document.body.classList.remove('nav-open')
})
start().catch(e=>{root.textContent='Unable to load this demo. '+e.message})
