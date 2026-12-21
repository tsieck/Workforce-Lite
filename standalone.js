import {readFileSync,writeFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('./docs/'+name,import.meta.url),'utf8')
const source=['domain','assistant','calendar','ui','app'].map(name=>read(name+'.js').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>').replace('<script type="module" src="app.js"></script>',()=>'<script type="module">'+source+'</script>')
writeFileSync(process.argv[2]||'Workforce-Lite.html',html)
