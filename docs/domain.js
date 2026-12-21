export const kinds = ['Late arrival','Absence','Early departure','No call / no show','Late over 1 hour']
export const teams = ['Production','Packaging','Warehouse','Quality','Maintenance']
export const sites = ['Cedar Mill','Lakeview']
export const roles = ['Manager','Coordinator','Viewer']
export const defaults = {days:90, weights:[0.5,1,1,5,1], review:3, final:5, version:1}
export const dateKey = d => d.toISOString().slice(0,10)
export const localDay = () => {
  const now = new Date()
  return dateKey(new Date(+now - now.getTimezoneOffset()*60000))
}
export const shift = (day,n) => dateKey(new Date(Date.parse(day)+86400000*n))
export const range = (day,n) => Array.from({length:n},(_,i)=>shift(day,i+1-n))
export const inWindow = (date,end,n) => date <= end && date >= shift(end,1-n)
export const scheduled = (id,day) => (Math.floor(Date.parse(day)/86400000)+id)%7<5
export const fullDay = r => r.type===1 || r.type===3
export const byNewest = (a,b) => b.date.localeCompare(a.date)||b.id-a.id
export const pending = r => r.status==='Pending' || r.document?.status==='Submitted'
export const weight = (r,p) => r.status==='Confirmed' ? p.weights[r.type] : 0
export function score(db,id,end=db.today){
  const p=db.policy, start=shift(end,1-p.days)
  const records=db.events.filter(e=>e.person===id && e.date>=start && e.date<=end && e.status==='Confirmed')
  const points=records.reduce((n,r)=>n+weight(r,p),0)
  return {points,count:records.length,start,level:level(points,p),records:records.sort(byNewest)}
}
export const level = (v,p) => v>=p.final?'Final review':v>=p.review?'Review':'Standard'
export function summarize(people,events,end,n){
  const days=range(end,n), selected=new Set(people.map(e=>e.id))
  const rows=events.filter(e=>selected.has(e.person)&&e.date>=days[0]&&e.date<=end)
  const series=days.map(date=>{
    const list=rows.filter(e=>e.date===date)
    const expected=people.filter(p=>scheduled(p.id,date)).length
    const absent=list.filter(fullDay).length
    return {date,expected,absent,incidents:list.length,late:list.filter(e=>[0,4].includes(e.type)).length,rate:expected?100*(1-absent/expected):null}
  })
  const sum=k=>series.reduce((n,s)=>n+s[k],0)
  const expected=sum('expected'), absent=sum('absent')
  return {series,rows,expected,absent,late:sum('late'),incidents:rows.length,rate:expected?100*(1-absent/expected):null,
    mix:[sum('late'),...([1,2,3].map(t=>rows.filter(e=>e.type===t).length))]}
}

// Names, shift rotations and events are generated here, without reading any external files.
export function seed(today=localDay()){
  const first='Maya Owen Lena Mateo Iris Noah Chloe Ezra Sofia Arlo Nora Eli Ada Caleb June Leo Amara Julian Zoe Kit Anya Theo Mira Nico Jade Kai Sienna Luca Layla Hugo Cora Milo Elena Miles Tess Avery Naomi Jasper Quinn Asher Remi Rowan Joy Max Bea Rhea Felix Nia'.split(' ')
  const last='Bennett Torres Park Brooks Chen Hayes Ellis Patel Reed Ortiz Quinn Carter Foster Shah Kim Bell Miller Nguyen Price Singh Morris Rivera Walsh Lewis Flores Wright Lin Scott Dixon Reyes Davis Gomez'.split(' ')
  const people=Array.from({length:128},(_,i)=>({
    id:i+1,name:first[i%48]+' '+last[(i*7+Math.floor(i/48)*5)%32],
    team:teams[i%5],site:sites[Math.floor(i/5)%2],shift:['Morning','Afternoon','Night'][i%3]
  }))
  let randomState=73
  const rand=()=>((randomState=Math.imul(1664525,randomState)+1013904223>>>0)/4294967296)
  const events=[]
  const pattern=[2,3,2,4,3,2,1,2,3,2,5,4,3,2,3,1,2,3,4,2,3,5,3,2,1,2,4,3,2,1]
  for(const [i,date] of range(today,180).entries()){
    const pool=people.filter(p=>scheduled(p.id,date)).map(p=>[p.id,rand()]).sort((a,b)=>a[1]-b[1])
    const absent=pattern[i%30]+(i<150?Math.floor(rand()*3)-1:0)
    const total=absent+2+Math.floor(rand()*5)
    for(let j=0;j<total;j++){
      const type=j<absent?(rand()<0.085?3:1):rand()<0.28?2:rand()<0.1?4:0
      const status= i===179&&j<3 || i===178&&j<2 || i===177&&j===0 ?'Pending':rand()<0.44?'Excused':'Confirmed'
      events.push({id:events.length+1,person:pool[j][0],date,type,status,note:['Clock-in after scheduled start.','Reported out for the full shift.','Clock-out before shift end.','No check-in recorded for this shift.','Clock-in more than one hour after start.'][type]})
    }
  }
  const audit=events.slice().reverse().map(r=>({at:r.date+'T12:00:00',actor:r.status==='Pending'?'Coordinator':'Manager',action:r.status==='Pending'?'Incident logged':'Incident '+r.status.toLowerCase(),detail:kinds[r.type],event:r.id}))
  const db={today,people,events,audit,policy:structuredClone(defaults),revision:0}
  // One open item demonstrates the second stage of manager review.
  const sample=events.find(e=>e.status==='Pending')
  sample.status='Confirmed'
  sample.reason='Shift log checked against the posted schedule.'
  sample.document={body:draft(db,sample),status:'Submitted',version:1,submittedBy:'Coordinator'}
  const original=audit.find(a=>a.event===sample.id)
  const at=sample.date+'T13:00:00'
  audit.splice(audit.indexOf(original),0,
    {at,actor:'Coordinator',event:sample.id,action:'Document submitted',detail:'Corrective action · v1',document:{...sample.document}},
    {at:sample.date+'T12:30:00',actor:'Manager',event:sample.id,action:'Incident confirmed',detail:sample.reason})
  return db
}
export function draft(db,r){
  const p=db.people.find(x=>x.id===r.person), policy=db.policy
  const s=score(db,r.person,r.date)
  const extra=r.status==='Pending'?policy.weights[r.type]:0
  return ['Attendance review • '+p.name+' • WL-'+p.id,
    p.team+' / '+p.site+' • Incident #'+r.id+' • '+r.date,
    kinds[r.type]+' ('+r.status.toLowerCase()+'). '+r.note,
    'Policy v'+policy.version+' • '+policy.days+' days ending '+r.date+'. '+s.count+' confirmed occurrence(s), '+s.points+' points.'+(extra?' If confirmed, this incident adds '+extra+' for a total of '+(s.points+extra)+'.':''),
    'Policy band: '+level(s.points+extra,policy)+(extra?' if confirmed':'')+'. Review starts at '+policy.review+' points and final review at '+policy.final+'.',
    'Manager follow-up: Verify the shift record and any applicable exceptions with the employee. Document corrections and agreed next steps before closing the review.'].join('\n\n')
}
function check(ok,msg){if(!ok)throw new Error(msg)}
function clean(v,max=500){check(typeof v==='string' && v.trim().length<=max,'Check the text length.');return v.trim()}
const increment=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100&&Number.isInteger(n*2)
export function apply(db,cmd,actor,now=new Date().toISOString()){
  check(roles.includes(actor)&&actor!=='Viewer','This role is read-only.')
  const manager=actor==='Manager'
  const r=db.events.find(e=>e.id===cmd.id)
  let entry={at:now,actor,event:r?.id||null}
  switch(cmd.action){
    case 'log': {
      const {person,date,type}=cmd
      check(db.people.some(p=>p.id===person)&&Number.isInteger(type)&&!!kinds[type],'Select a person and incident type.')
      check(typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date)&&shift(date,0)===date&&inWindow(date,db.today,180),'Choose a date in the last 180 days.')
      check(scheduled(person,date),'This employee is off that day. Choose a scheduled shift.')
      check(!db.events.some(x=>x.person===person&&x.date===date),'A record already exists for this shift.')
      const id=db.events.length+1
      db.events.push({id,person,date,type,note:clean(cmd.note),status:'Pending'})
      Object.assign(entry,{event:id,action:'Incident logged',detail:kinds[type]+' · '+date})
      break
    }
    case 'decide': {
      check(manager&&r?.status==='Pending'&&['Confirmed','Excused'].includes(cmd.status),'Only managers may resolve pending records.')
      const reason=clean(cmd.reason)
      check(reason,'Enter a review note.')
      r.status=cmd.status
      r.reason=reason
      Object.assign(entry,{action:'Incident '+r.status.toLowerCase(),detail:reason+' · '+weight(r,db.policy)+' points · v'+db.policy.version})
      break
    }
    case 'policy': {
      const {weights,days,review,final}=cmd
      check(manager,'Manager access required.')
      check(Array.isArray(weights)&&weights.length===kinds.length&&weights.every(increment)&&Number.isInteger(days)&&days>=7&&days<=180&&increment(review)&&review>0&&increment(final)&&final>review,'Use a 7–180 day window and half-point increments up to 100. Final review must exceed review.')
      const previous=db.policy
      db.policy={weights:[...weights],days,review,final,version:previous.version+1}
      Object.assign(entry,{event:null,action:'Policy updated',detail:'v'+previous.version+' → v'+db.policy.version,previous,current:db.policy})
      break
    }
    case 'submit':{
      check(r?.status==='Confirmed' && (!r.document||r.document.status==='Returned'),'Confirm the incident first or check its document status.')
      const body=clean(cmd.body,4000)
      check(body,'Enter document text.')
      r.document={body,status:'Submitted',version:db.policy.version,submittedBy:actor}
      Object.assign(entry,{action:'Document submitted',detail:'Corrective action · v'+db.policy.version,document:{...r.document}})
      break
    }
    case 'approve':case 'return':{
      check(manager&&r?.document?.status==='Submitted','Only managers can review a submitted document.')
      if(cmd.action==='approve')check(r.document.version===db.policy.version,'Policy changed. Return and regenerate the draft.')
      r.document.status=cmd.action==='approve'?'Approved':'Returned'
      Object.assign(entry,{action:'Document '+r.document.status.toLowerCase(),detail:'Corrective action · v'+r.document.version})
      break
    }
    default:throw new Error('Unknown operation.')
  }
  db.audit.unshift(entry)
  db.revision++
  return entry
}
