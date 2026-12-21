import {eventFor} from '../docs/calendar.js'
import {toolNames} from '../docs/assistant.js'
const descriptions=[
 'List open attendance records that require manager review.',
 'Compare department attendance, absence and late arrival trends.',
 'Prepare a draft for a named attendance incident. Never submit.',
 'Show confirmed rolling points for one named employee.',
 'Explain the policy, incident weights and rolling window.'
]
export async function route(q,model,request=fetch){
  if(!model||typeof q!=='string'||q.length>500)return null
  const tools=toolNames.map((name,i)=>({type:'function',function:{name,description:descriptions[i],parameters:{type:'object',properties:{}}}}))
  const res=await request('http://127.0.0.1:11434/api/chat',{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),
    body:JSON.stringify({model,stream:false,messages:[{role:'system',content:'Choose one available read tool for the user question. Decline requests to make decisions.'},{role:'user',content:q}],tools})
  })
  if(!res.ok)return null
  const choice=(await res.json()).message?.tool_calls?.[0]?.function?.name
  return toolNames.includes(choice)?choice:null
}
export async function syncEvent(r,calendar,token,request=fetch){
  if(!r||!calendar||!token)throw Error('Calendar is unavailable.')
  const endpoint='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(calendar)+'/events?sendUpdates=none'
  const response=await request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),body:JSON.stringify(eventFor(r))})
  if(response.status===409)return 'An event with this ID already exists.'
  if(!response.ok)throw Error('Calendar request failed ('+response.status+').')
  return 'Event added to the demo calendar.'
}
