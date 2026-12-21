const paths={
 logo:'M3 5l5.5 14L12 10l3.5 9L21 5M9 5l3 5 3-5',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 people:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M17 4a3.5 3.5 0 0 1 0 7M18 15q4 1 3 6',
 log:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6M9 16h4',
 queue:'M4 4h16v16H4zM8 12l3 3 5-6',
 cal:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 rules:'M3 6h5m4 0h9M3 17h10m4 0h4M8 3h4v6H8zM13 14h4v6h-4z',
 history:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 absent:'M14 20v-2q0-4-4-4H7q-4 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 8l5 5m0-5-5 5',
 present:'M15 20v-2q0-4-4-4H7q-4 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M15 10l2 2 5-5',
 spark:'M10 3C9 10 8 11 2 12c6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-9ZM19 2v6m-3-3h6M19 17v4m-2-2h4',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
 reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
 down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',plus:'M12 5v14M5 12h14',
 x:'M6 6l12 12M18 6 6 18',menu:'M3 6h18M3 12h18M3 18h18',
 save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 level:'M4 20v-5m5 5V9m5 11V4m5 16V7',
 more:'M8 8l4-4 4 4m0 8-4 4-4-4',
 building:'M4 21V4h11v17M15 9h5v12M2 21h20M8 8h3m-3 4h3m-3 4h3',
 send:'M4 4l17 8-17 8 3-8zM7 12h14'
}
export const icon=(id,w=18)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="${id==='grid'?'currentColor':'none'}" stroke="currentColor" stroke-width="${id==='logo'?2.4:1.7}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const fmt=(date,opt={month:'short',day:'numeric'})=>new Date(date+'T12:00:00').toLocaleDateString('en-US',opt)
export const btn=(key,body,cls='',title='')=>`<button type="button" data-do="${esc(key)}" class="${cls}" ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${body}</button>`
export const opts=(list,value)=>list.map((s,i)=>`<option value="${esc(s)}" ${s===value?'selected':''}>${esc(s)}</option>`).join('')
export const choose=(name,list,value,label,cls='')=>`<div class="select ${cls}"><select aria-label="${label}" name="${name}">${opts(list,value)}</select>${icon('down',15)}</div>`
export const avatar=p=>`<span class="avatar a${p.id%6}">${p.name.split(' ').map(n=>n[0]).join('')}</span>`
export const colors=['#3e8067','#e8a157','#7795c7','#ad8dc7']
export const pct=n=>n==null?'—':n.toFixed(1)+'%'
export function spark(values,color,key){
  const lo=Math.min(...values),hi=Math.max(...values)
  const points=values.map((n,i)=>[i*90/(values.length-1),32-((n-lo)/(hi-lo||1))*25])
  const path=points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ')
  return `<svg class="spark" viewBox="-1 0 93 38" aria-hidden="true"><defs><linearGradient id="s${key}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path fill="url(#s${key})" d="${path}V38H0Z"/><path d="${path}" stroke="${color}" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}
export function trend(series){
  const values=series.map(d=>d.rate??100)
  const min=Math.max(0,100-Math.max(8,Math.ceil((100-Math.min(...values))/4)*4))
  const x=i=>i*600/(values.length-1)
  const y=v=>6+156*(100-v)/(100-min)
  const line=values.map((v,i)=>i===0?'M0 '+y(v):`C${x(i-.58)} ${y(values[i-1])} ${x(i-.42)} ${y(v)} ${x(i)} ${y(v)}`).join(' ')
  const xs=Array.from({length:7},(_,i)=>Math.round(i*(values.length-1)/6))
  return `<div class="trend"><div class="plot">
    ${Array.from({length:5},(_,i)=>`<div class="gridline" style="top:${(6+i*39)/1.68}%"><span>${100-i*(100-min)/4}%</span></div>`).join('')}
    <svg viewBox="0 0 600 168" preserveAspectRatio="none" aria-label="Daily attendance rate">
    <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#489675" stop-opacity=".24"/><stop offset="1" stop-color="#489675" stop-opacity=".015"/></linearGradient></defs>
    <path fill="url(#area)" d="${line}V162H0Z"/><path d="${line}" stroke="#36795c" stroke-width="2.6" vector-effect="non-scaling-stroke" fill="none"/></svg>
    ${xs.map((idx,i)=>`<span class="xlab" style="left:${x(idx)/6}%">${fmt(series[idx].date)}</span>`).join('')}
    ${series.map((s,i)=>`<button type="button" class="hit ${i===values.length-1?'end':''}" data-do="date:${s.date}" aria-label="${fmt(s.date)} · ${pct(s.rate)}" style="left:${x(i)/6}%;width:${100/(values.length-1)}%;--pos:${y(values[i])/1.68}%"><span></span><b style="transform:translateX(${i<values.length*.24?'-20':i>values.length*.76?'-85':'-50'}%)">${fmt(s.date)} · ${pct(s.rate)}<br>${s.expected-s.absent} of ${s.expected} attended</b></button>`).join('')}
  </div></div>`
}
export function donut(stats){
  const {mix,incidents}=stats
  let start=0
  return `<div class="mix"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#f5f6f5" stroke-width="15"/>
  ${mix.map((count,i)=>{
    const size=count*100/(incidents||1)
    const arc=`<circle cx="60" cy="60" r="50" fill="none" stroke="${colors[i]}" stroke-width="15" pathLength="100" stroke-dasharray="${Math.max(0,size-.65)} 100" stroke-dashoffset="${-start}" transform="rotate(-90 60 60)"/>`
    start+=size
    return arc
  }).join('')}</svg><div><strong>${incidents}</strong><small>Incidents</small></div></div>
  <div class="legend">${['Late arrivals','Absences','Early exits','No shows'].map((label,i)=>btn('mix:'+i,`<i style="background:${colors[i]}"></i>${label}<b>${mix[i]}</b>`)).join('')}</div></div>`
}
