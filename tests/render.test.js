import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('standalone build renders navigation, queue, policy, detail and case study templates',async()=>{
  const tmp=mkdtempSync(join(tmpdir(),'workforce-test-'))
  try{
    const file=join(tmp,'demo.html')
    execFileSync(process.execPath,['standalone.js',file])
    const html=readFileSync(file,'utf8')
    const js=html.match(/<script[^>]*>([\s\S]*)<\/script>/)[1]
    const app={},drawer={close(){},showModal(){}},events={}
    const environment={structuredClone,console,window:{scrollTo(){}},document:{
      querySelector:s=>s==='#app'?app:s==='#drawer'?drawer:null,
      body:{classList:{remove(){}}},addEventListener:(name,fn)=>events[name]=fn
    }}
    runInNewContext(js,environment)
    assert.match(app.innerHTML,/Attendance overview/)
    const click=action=>events.click({target:{closest:()=>({dataset:{do:action}})}})
    for(let i=0;i<7;i++){
      await click('go:'+i)
      assert.doesNotMatch(app.innerHTML,/undefined|NaN|\[object Object\]/)
    }
    await click('go:3')
    const id=app.innerHTML.match(/data-do="review:(\d+)"/)[1]
    await click('review:'+id)
    assert.match(drawer.innerHTML,/Confirm incident/)
    await click('draft:'+id)
    assert.match(drawer.innerHTML,/Policy v1/)
    await click('case')
    assert.match(drawer.innerHTML,/Reported results/)
  }finally{rmSync(tmp,{recursive:true,force:true})}
})
