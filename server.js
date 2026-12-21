import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {openStore} from './src/store.js'
import {route,syncEvent} from './src/integrations.js'
import {roles} from './docs/domain.js'

const {WORKFORCE_ROLE:role='Manager',OLLAMA_MODEL:model,GOOGLE_CALENDAR_ID:calendar,GOOGLE_CALENDAR_TOKEN:token}=process.env
if(!roles.includes(role))throw Error('Unknown WORKFORCE_ROLE')
const port=Number(process.env.PORT||4173)
const host='127.0.0.1:'+port
const store=openStore('demo.sqlite')
const files=['index.html','style.css','app.js','domain.js','ui.js','calendar.js','assistant.js']
const server=createServer(async(req,res)=>{
  const send=(status,data,type='application/json')=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'})
    res.end(typeof data==='string'?data:JSON.stringify(data))
  }
  try{
    if(req.headers.host!==host)return send(403,{error:'Unexpected host.'})
    const name=req.url==='/'?'index.html':req.url.slice(1)
    if(req.method==='GET'&&files.includes(name)){
      let data=readFileSync(new URL('./docs/'+name,import.meta.url),'utf8')
      if(name==='index.html')data=data.replace('<head>','<head><meta name="local-server" content="yes">')
      return send(200,data,name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html')
    }
    if(req.method==='GET'&&name==='api/state')return send(200,{db:store.read(),role,capabilities:{model:!!model,calendar:!!(token&&calendar)}})
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{error:'Local app requests only.'})
    let input=''
    req.setEncoding('utf8')
    for await(const chunk of req){input+=chunk;if(input.length>24000)return send(413,{error:'Input too large.'})}
    const data=JSON.parse(input)
    if(name==='api/command')return send(200,{db:store.mutate(data.command,role,data.revision)})
    if(name==='api/route')return send(200,{tool:await route(data.q,model)})
    if(name==='api/calendar'&&role==='Manager'){
      const record=store.read().events.find(e=>e.id===data.id)
      return send(200,{message:await syncEvent(record,calendar,token)})
    }
    send(404,{error:'Unknown operation.'})
  }catch(e){
    send(400,{error:e instanceof SyntaxError||e instanceof TypeError?'Invalid request or unavailable integration.':e.message})
  }
})
server.listen(port,'127.0.0.1',()=>console.log('Workforce Lite · http://'+host))
