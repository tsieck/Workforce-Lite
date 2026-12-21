import {kinds,shift} from './domain.js'
export function eventFor(r){
  // Calendar entries deliberately omit names, reasons and point totals.
  return {id:'af01'+String(r.id).padStart(6,'0')+r.date.replaceAll('-',''),summary:'Workforce Lite • '+kinds[r.type]+' #'+r.id,start:{date:r.date},end:{date:shift(r.date,1)}}
}
export function calendarFile(rows){
  const date=d=>d.replaceAll('-','')
  const now=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const result=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Workforce Lite//Demo//EN','CALSCALE:GREGORIAN']
  for(const e of new Map(rows.map(eventFor).map(e=>[e.id,e])).values()){
    result.push('BEGIN:VEVENT','UID:'+e.id+'@workforce.invalid','DTSTAMP:'+now,'DTSTART;VALUE=DATE:'+date(e.start.date),'DTEND;VALUE=DATE:'+date(e.end.date),'SUMMARY:'+e.summary,'END:VEVENT')
  }
  return result.concat('END:VCALENDAR','').join('\r\n')
}
