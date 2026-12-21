import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,score,apply,shift,scheduled,pending,summarize,draft,defaults,level} from '../docs/domain.js'
import {ask,classify} from '../docs/assistant.js'
import {calendarFile,eventFor} from '../docs/calendar.js'
import {route,syncEvent} from '../src/integrations.js'
import {openStore} from '../src/store.js'
import {esc} from '../docs/ui.js'

const today='2026-09-07'
const demo=()=>seed(today)
const log=db=>({action:'log',date:db.today,person:db.people.find(p=>scheduled(p.id,db.today)&&!db.events.some(r=>r.date===db.today&&r.person===p.id)).id,type:0,note:'Fixture'})
const confirm=id=>({id,action:'decide',status:'Confirmed',reason:'Shift record checked'})
test('generated shifts are unique, scheduled and distributed over both sites',()=>{
  const db=demo()
  assert.equal(new Set(db.people.map(p=>p.name)).size,128)
  assert.equal(new Set(db.people.map(p=>p.site)).size,2)
  assert.equal(new Set(db.events.map(r=>r.date+'-'+r.person)).size,db.events.length)
  assert(db.events.every(r=>scheduled(r.person,r.date)))
  assert.equal(db.events.filter(pending).length,6)
})
test('rolling windows include today and 89 previous dates, exclude future, excused and unresolved',()=>{
  const db=demo()
  db.events=[-90,-89,-3,-2,0,1].map((n,i)=>({date:shift(today,n),person:1,type:0,status:['Confirmed','Confirmed','Excused','Pending','Confirmed','Confirmed'][i]}))
  assert.equal(score(db,1).points,1)
  assert.equal(score(db,1).count,2)
  assert.equal(level(3,defaults),'Review')
  assert.equal(level(5,defaults),'Final review')
})
test('incident intake rejects duplicates, future dates, unscheduled shifts and invalid types',()=>{
  const db=demo(),cmd=log(db)
  assert.throws(()=>apply(db,{...cmd,type:10},'Coordinator'))
  assert.throws(()=>apply(db,{...cmd,date:shift(today,1)},'Coordinator'))
  assert.throws(()=>apply(db,{...cmd,person:db.people.find(p=>!scheduled(p.id,today)).id},'Coordinator'))
  apply(db,cmd,'Coordinator')
  assert.throws(()=>apply(db,cmd,'Coordinator'))
  assert.equal(db.revision,1)
})
test('a manager decision moves points exactly once',()=>{
  const db=demo(),cmd=log(db)
  const original=score(db,cmd.person).points
  const entry=apply(db,cmd,'Coordinator')
  assert.equal(score(db,cmd.person).points,original)
  assert.throws(()=>apply(db,confirm(entry.event),'Coordinator'))
  apply(db,confirm(entry.event),'Manager')
  assert.equal(score(db,cmd.person).points,original+.5)
  assert.throws(()=>apply(db,confirm(entry.event),'Manager'))
})
test('excused records affect attendance but never point totals',()=>{
  const db=demo(), r=db.events.find(r=>r.status==='Pending'&&r.type===1)
  const stats=()=>summarize(db.people,db.events,today,7)
  const s=stats(), old=score(db,r.person).points
  apply(db,{...confirm(r.id),status:'Excused'},'Manager')
  assert.equal(stats().rate,s.rate)
  assert.equal(score(db,r.person).points,old)
  assert.equal(s.mix.reduce((a,b)=>a+b),s.incidents)
  assert.equal(s.mix[1]+s.mix[3],s.absent)
  assert.throws(()=>apply(db,{action:'submit',id:r.id,body:'Draft'},'Manager'))
})
test('policy and role validation leave state untouched',()=>{
  const db=demo(),before=structuredClone(db)
  for(const c of [{review:6},{days:181},{weights:[0,0,0,0,.1]}])assert.throws(()=>apply(db,{...defaults,...c,action:'policy'},'Manager'))
  assert.throws(()=>apply(db,log(db),'Viewer'))
  assert.throws(()=>apply(db,{...defaults,action:'policy'},'Coordinator'))
  assert.deepEqual(db,before)
})
test('document approvals require current policy, preserve history and freeze approved text',()=>{
  const db=demo(),r=db.events.find(r=>r.status==='Pending'),id=r.id
  const submit=()=>apply(db,{action:'submit',id,body:draft(db,r)},'Coordinator')
  const accept=role=>apply(db,{action:'approve',id},role)
  assert.throws(submit)
  apply(db,confirm(id),'Manager')
  submit()
  assert.throws(()=>accept('Coordinator'))
  apply(db,{action:'policy',...defaults,days:30},'Manager')
  assert.throws(()=>accept('Manager'))
  apply(db,{action:'return',id},'Manager')
  submit()
  accept('Manager')
  assert.equal(r.document.status,'Approved')
  assert(!pending(r))
  assert.equal(db.audit[1].document.status,'Submitted')
  assert.match(r.document.body,/Policy v2/)
  assert.throws(submit)
})
test('assistant routes sample prompts and cannot write',()=>{
  const db=demo(),snapshot=structuredClone(db)
  const q=(s,people=db.people)=>ask(db,people,s,db.events.at(-1).id)
  assert.equal(q('Which employees have attendance records that need review this week?').links.length,3)
  assert.match(q('Summarize attendance trends across departments over the last 90 days.').answer,/Production/)
  assert.match(q('Draft the documentation for this incident using our current attendance policy.').body,/Policy v1/)
  assert.match(q('Approve this incident').answer,/manager/)
  assert.equal(classify('What are the policy thresholds?'),'explain_policy')
  assert.match(q('How many points does '+db.people[0].name+' have?').answer,/points/)
  assert.equal(q('Draft for #'+db.events.at(-1).id,[]).body,'')
  assert.deepEqual(db,snapshot)
})
test('model route accepts only whitelisted tool calls and transmits no employee database',async()=>{
  let input
  const mock=name=>async(url,options)=>{
    input=JSON.parse(options.body)
    return Response.json({message:{tool_calls:[{function:{name}}]}})
  }
  assert.equal(await route('open reviews','local',mock('review_queue')),'review_queue')
  assert(!JSON.stringify(input).includes(demo().people[0].name))
  assert.equal(await route('approve','local',mock('approve')),null)
})
test('calendar output deduplicates events and excludes employee information',async()=>{
  const r=demo().events.at(-1), text=calendarFile([r,r])
  assert.equal(text.match(/BEGIN:VEVENT/g).length,1)
  assert(!text.includes(r.note))
  assert.equal(eventFor(r).end.date,shift(today,1))
  const mock=async(url,opts)=>{
    assert.deepEqual(JSON.parse(opts.body),eventFor(r))
    assert(url.endsWith('events?sendUpdates=none'))
    return new Response(null,{status:409})
  }
  assert.match(await syncEvent(r,'sandbox','fixture',mock),/already exists/)
})
test('SQLite commits related changes, rejects stale writers and rolls back invalid decisions',()=>{
  const store=openStore()
  try{
    const d=store.read(), cmd=log(d)
    const id=store.mutate(cmd,'Coordinator',0).events.at(-1).id
    assert.throws(()=>store.mutate(confirm(id),'Coordinator',1))
    assert.throws(()=>store.mutate(confirm(id),'Manager',0))
    assert.equal(store.read().revision,1)
    store.mutate(confirm(id),'Manager',1)
    store.mutate({action:'submit',id,body:'Synthetic test'},'Coordinator',2)
    store.mutate({action:'approve',id},'Manager',3)
    store.mutate({...defaults,action:'policy',days:45},'Manager',4)
    assert.equal(store.read().events.at(-1).document.status,'Approved')
    assert.equal(store.read().policy.days,45)
    assert.equal(store.read().audit[1].action,'Document approved')
    assert.throws(()=>store.mutate({action:'reset'},'Viewer',5))
    assert.equal(store.mutate({action:'reset'},'Manager',5).revision,6)
  }finally{store.close()}
})
test('notes are encoded before insertion',()=>assert.equal(esc('<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;'))
