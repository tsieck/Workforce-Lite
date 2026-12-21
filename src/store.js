import {DatabaseSync} from 'node:sqlite'
import {seed,apply} from '../docs/domain.js'

const schema=`
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), today TEXT NOT NULL, revision INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS employees (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, team TEXT NOT NULL, site TEXT NOT NULL, shift TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS incidents (
 id INTEGER PRIMARY KEY, person INTEGER NOT NULL REFERENCES employees(id), date TEXT NOT NULL,
 type INTEGER CHECK(type BETWEEN 0 AND 4), status TEXT CHECK(status IN ('Pending','Confirmed','Excused')),
 note TEXT NOT NULL, reason TEXT, UNIQUE(person,date)
);
CREATE INDEX IF NOT EXISTS by_day ON incidents(date);
CREATE TABLE IF NOT EXISTS policies (
 version INTEGER PRIMARY KEY, days INTEGER NOT NULL, weights TEXT NOT NULL, review REAL NOT NULL, final REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
 incident INTEGER PRIMARY KEY REFERENCES incidents(id), version INTEGER REFERENCES policies(version),
 body TEXT NOT NULL, status TEXT CHECK(status IN ('Submitted','Approved','Returned')), submittedBy TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
 sequence INTEGER PRIMARY KEY, event INTEGER REFERENCES incidents(id), at TEXT NOT NULL,
 actor TEXT NOT NULL, action TEXT NOT NULL, payload TEXT NOT NULL
);`
export function openStore(path=':memory:'){
  const sql=new DatabaseSync(path)
  sql.exec(schema)
  const statement=s=>sql.prepare(s)
  const run=(s,...args)=>statement(s).run(...args)
  function transaction(fn){
    sql.exec('BEGIN IMMEDIATE')
    try{const result=fn();sql.exec('COMMIT');return result}
    catch(e){sql.exec('ROLLBACK');throw e}
  }
  function savePolicy(p){
    run('INSERT INTO policies VALUES(?,?,?,?,?)',p.version,p.days,JSON.stringify(p.weights),p.review,p.final)
  }
  const addIncident=statement('INSERT INTO incidents VALUES(?,?,?,?,?,?,?)')
  const insert=r=>addIncident.run(r.id,r.person,r.date,r.type,r.status,r.note,r.reason??null)
  const addAudit=statement('INSERT INTO audit(event,at,actor,action,payload) VALUES(?,?,?,?,?)')
  const append=({event,at,actor,action,...extra})=>addAudit.run(event,at,actor,action,JSON.stringify(extra))
  function initialize(revision){
    const data=seed()
    sql.exec('DELETE FROM audit; DELETE FROM documents; DELETE FROM policies; DELETE FROM incidents; DELETE FROM employees; DELETE FROM workspace;')
    run('INSERT INTO workspace VALUES(1,?,?)',data.today,revision)
    savePolicy(data.policy)
    for(const p of data.people)run('INSERT INTO employees VALUES(?,?,?,?,?)',p.id,p.name,p.team,p.site,p.shift)
    for(const e of data.events){
      insert(e)
      const d=e.document
      if(d)run('INSERT INTO documents VALUES(?,?,?,?,?)',e.id,d.version,d.body,d.status,d.submittedBy)
    }
    for(const a of data.audit.reverse())append(a)
  }
  if(!statement('SELECT id FROM workspace').get())transaction(()=>initialize(0))
  function read(){
    const {today,revision}=statement('SELECT * FROM workspace').get()
    const people=statement('SELECT * FROM employees ORDER BY id').all()
    const events=statement('SELECT * FROM incidents ORDER BY id').all()
    const byId=new Map(events.map(r=>[r.id,r]))
    for(const {incident,...doc} of statement('SELECT * FROM documents').all())byId.get(incident).document=doc
    const policy=statement('SELECT * FROM policies ORDER BY version DESC LIMIT 1').get()
    policy.weights=JSON.parse(policy.weights)
    const audit=statement('SELECT event,at,actor,action,payload FROM audit ORDER BY sequence DESC').all().map(({payload,...entry})=>({...entry,...JSON.parse(payload)}))
    return {today,revision,people,events,policy,audit}
  }
  function mutate(command,actor,revision){
    return transaction(()=>{
      const db=read()
      if(db.revision!==revision)throw Error('Workspace changed. Refresh before continuing.')
      if(command.action==='reset'){
        if(actor!=='Manager')throw Error('Manager access required.')
        initialize(revision+1)
        return read()
      }
      const a=apply(db,command,actor)
      const r=db.events.find(x=>x.id===a.event)
      if(command.action==='log')insert(r)
      else if(command.action==='policy')savePolicy(db.policy)
      else if(command.action==='decide')run('UPDATE incidents SET status=?, reason=? WHERE id=?',r.status,r.reason,r.id)
      else{
        const d=r.document
        run('INSERT OR REPLACE INTO documents VALUES(?,?,?,?,?)',r.id,d.version,d.body,d.status,d.submittedBy)
      }
      append(a)
      run('UPDATE workspace SET revision=? WHERE id=1',db.revision)
      return db
    })
  }
  return {read,mutate,close:()=>sql.close()}
}
