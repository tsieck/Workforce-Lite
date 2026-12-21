import {score,summarize,teams,draft,pending,byNewest,shift,kinds} from './domain.js'

// Compact multinomial Naive Bayes model for routing. Only named read tools are callable.
const examples={
 review_queue:'which employees have attendance records that need review this week pending reviews open queue waiting pending unresolved outstanding who needs attention manager approval awaiting review list pending',
 department_trends:'summarize attendance trends across departments over the last days department statistics attendance trends compare rates report breakdown team performance patterns how many absences late arrivals',
 prepare_draft:'draft the documentation for this incident using our current attendance policy draft prepare corrective action letter write warning generate document documentation form draft',
 employee_points:'how many points does have total points score occurrences balance record history employee points rolling count employee record',
 explain_policy:'what is our current attendance policy explain policy rules weights threshold final warning how much does count late worth window'
}
export const toolNames=Object.keys(examples)
const tokens=s=>s.toLowerCase().match(/[a-z]+/g)||[]
const training=Object.fromEntries(toolNames.map(k=>[k,tokens(examples[k])]))
const vocab=new Set(Object.values(training).flat())
export function classify(q){
  const words=tokens(q).filter(w=>vocab.has(w)&&w.length>3&&!['this','that','have','does','many','current','using','over','last','days','attendance','week','employee','employees'].includes(w))
  if(!words.length)return null
  return toolNames.map(k=>{
    const data=training[k]
    const value=words.reduce((v,w)=>v+Math.log((1+data.filter(t=>t===w).length)/(data.length+vocab.size)),0)
    return {k,value}
  }).sort((a,b)=>b.value-a.value)[0].k
}
export function ask(db,people,q,context,choice){
  const low=q.toLowerCase()
  const team=teams.find(t=>low.includes(t.toLowerCase()))
  if(team) people=people.filter(p=>p.team===team)
  const ids=new Set(people.map(p=>p.id))
  const events=db.events.filter(r=>ids.has(r.person)).sort(byNewest)
  const user=people.find(p=>low.includes(p.name.toLowerCase()))
  const ref=low.match(/(?:#|incident\s+)(\d+)/)?.[1]
  const tool=toolNames.includes(choice)?choice:classify(q)
  const reply=(answer,links=[],body='')=>({tool,answer,links,body})
  const link=r=>({id:r.id,label:db.people.find(x=>x.id===r.person).name+' · '+kinds[r.type]+' · '+r.date})
  const p=db.policy
  const days=Math.min(90,Math.max(1,Number(low.match(/(\d+)\s*days?/)?.[1]||(/week/.test(low)?7:90))))
  if(/\b(approve|confirm|excuse|fire|terminate|delete|change|send|submit|dismiss|discipline)\b/i.test(low))return reply('I can retrieve records and prepare drafts. A manager must make decisions in the review queue.')
  switch(tool){
    case 'review_queue':{
      const week=new Date(db.today).getUTCDay()
      const start=low.includes('this week')?shift(db.today,-((week+6)%7)):low.includes('today')?db.today:low.match(/days|week/)?shift(db.today,1-days):'0000'
      const list=events.filter(r=>pending(r)&&r.date>=start&&(!user||r.person===user.id))
      const count=new Set(list.map(r=>r.person)).size
      return reply(count+' employee'+(count===1?'':'s')+' with '+list.length+' open review'+(list.length===1?'':'s')+(start==='0000'?'':' for incidents since '+start)+'. Pending incidents do not add points until confirmed.',list.map(link))
    }
    case 'department_trends':{
      const rate=x=>x.rate==null?'—':x.rate.toFixed(1)+'%'
      const trend=group=>{
        const s=summarize(group,events,db.today,days), b=summarize(group,events,shift(db.today,-days),days)
        const delta=s.rate!=null&&b.rate!=null?s.rate-b.rate:null
        return rate(s)+' attended'+(delta===null?'':' ('+(delta>0?'+':'')+delta.toFixed(1)+' pp)')+', '+s.absent+' absent, '+s.late+' late.'
      }
      return reply('Last '+days+' days vs. the prior '+days+' days, in percentage points.\n\nOverall · '+trend(people)+'\n\n'+teams.filter(t=>people.some(x=>x.team===t)).map(t=>t+' · '+trend(people.filter(x=>x.team===t))).join('\n\n'))
    }
    case 'prepare_draft':{
      const id=ref?+ref:user?events.find(r=>r.person===user.id&&r.status!=='Excused')?.id:context
      const r=events.find(e=>e.id===id)
      if(!r)return reply('Select a record for the draft or include an incident number.',events.filter(pending).map(link))
      if(r.status==='Excused')return reply('This record was excused. No corrective document is available.',[link(r)])
      return reply('Draft for manager review. Nothing has been submitted.',[link(r)],draft(db,r))
    }
    case 'employee_points':{
      if(!user)return reply('Include the full employee name from the directory to check a balance.')
      const s=score(db,user.id)
      return reply(user.name+' has '+s.points+' points from '+s.count+' confirmed incidents since '+s.start+'. Current band: '+s.level+'.',s.records.map(link))
    }
    case 'explain_policy':return reply('Policy v'+p.version+' counts confirmed incidents over '+p.days+' calendar days. Review begins at '+p.review+' points, final review at '+p.final+'.\n\n'+kinds.map((k,i)=>k+' · '+p.weights[i]).join('\n')+'\n\nPending and excused records contribute zero.')
    default:return reply('Try asking about open reviews, department trends, an employee’s points, attendance policy or an incident draft.')
  }
}
