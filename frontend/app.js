const $=s=>document.querySelector(s), main=$("#main");
let view="submit", charts=[], D={stats:null,subs:[]}, F={band:null,q:"",sort:"id",dir:-1};
const esc=t=>String(t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const band=s=>s>=8?["Excellent","ok"]:s>=6?["Good","ok"]:s>=4?["Fair","mid"]:["Needs work","bad"];
const NAMES={correct:"Correct",partial:"Partly right",wrong:"Wrong"};
async function api(path,opt={}){opt.headers={...(opt.headers||{}),"X-Admin-Key":$("#key").value};
 const r=await fetch(path,opt),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.detail||r.statusText);return j}
const stopSpeech=()=>{speechSynthesis.cancel();document.querySelectorAll(".srow.speaking").forEach(x=>x.classList.remove("speaking"))};
const ring=v=>{const c=2*Math.PI*52,k=band(v)[1];return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="Score ${v} out of 10"><circle cx="60" cy="60" r="52" class="rt"/><circle cx="60" cy="60" r="52" class="rv ${k}" stroke-dasharray="${c*v/10} ${c}" transform="rotate(-90 60 60)"/><text x="60" y="62" text-anchor="middle" class="rn">${v}</text><text x="60" y="80" text-anchor="middle" class="rs">out of 10</text></svg>`};

function mountResult(el,r){
 const cnt={correct:0,partial:0,wrong:0};r.labels.forEach(l=>cnt[l]=(cnt[l]||0)+1);
 const [verdict,k]=band(r.final),tot=r.hit.length+r.missed.length,cov=tot?Math.round(100*r.hit.length/tot):0;
 const bar=(n,v)=>`<div class="mrow"><span>${n}</span><div class="bar"><i style="width:${v*10}%"></i></div><b>${v}</b></div>`;
 const list=(a,e)=>a&&a.length?`<ul>${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:`<p class="mute">${e}</p>`;
 el.innerHTML=`<div class="box top">${ring(r.final)}<div><h3 class="verdict ${k}">${verdict}</h3><p>${esc(r.feedback||"")}</p>
  ${r.method==="ocr"?'<span class="chip n">Scanned (OCR)</span> <small>Check for misread words.</small>':""}</div>
  <div class="mets">${bar("Keywords",r.kw)}${bar("Meaning",r.meaning)}${bar("Framing",r.framing)}</div></div>
  <div class="two"><div class="box"><h4>What worked</h4>${list(r.strengths,"Not reported for this submission.")}</div>
  <div class="box"><h4>What to improve</h4>${list(r.improvements,"Not reported for this submission.")}</div></div>
  <div class="box"><h4>Keyword coverage <small>${cov}% · ${r.hit.length} of ${tot} found</small></h4>
  ${r.hit.map(x=>`<span class="chip h">${esc(x)}</span>`).join("")}${r.missed.map(x=>`<span class="chip m">missing: ${esc(x)}</span>`).join("")}</div>
  <div class="box"><div class="hd"><h4>Marked answer</h4><div class="seg">${[["all","All",r.labels.length],["correct","Correct",cnt.correct],["partial","Partly right",cnt.partial],["wrong","Wrong",cnt.wrong]]
   .map(([f,n,c],i)=>`<button data-f="${f}" class="${i?"":"on"}">${n} ${c}</button>`).join("")}</div>
  <div><button class="btn ghost ra">Read aloud</button> <button class="btn ghost st">Stop</button></div></div>
  ${r.sents.map((s,i)=>`<div class="srow ${r.labels[i]}" data-i="${i}"><span class="tag">${NAMES[r.labels[i]]}</span><p>${esc(s)}</p></div>`).join("")}</div>`;
 const rows=[...el.querySelectorAll(".srow")],btns=[...el.querySelectorAll(".seg button")];
 btns.forEach(b=>b.onclick=()=>{btns.forEach(x=>x.classList.toggle("on",x===b));rows.forEach(x=>x.hidden=b.dataset.f!=="all"&&!x.classList.contains(b.dataset.f))});
 el.querySelector(".st").onclick=stopSpeech;
 el.querySelector(".ra").onclick=()=>{speechSynthesis.cancel();r.sents.forEach((t,i)=>{const u=new SpeechSynthesisUtterance(t);
  u.onstart=()=>rows.forEach(x=>x.classList.toggle("speaking",+x.dataset.i===i));speechSynthesis.speak(u)})}}

async function openSub(id){const r=await api("/api/admin/submissions/"+id);$("#dtitle").textContent=r.filename;mountResult($("#dbody"),r);
 $("#drawer").classList.remove("hidden");$("#scrim").classList.remove("hidden")}
const closeSub=()=>{stopSpeech();$("#drawer").classList.add("hidden");$("#scrim").classList.add("hidden")};
$("#dclose").onclick=closeSub;$("#scrim").onclick=closeSub;document.addEventListener("keydown",e=>e.key==="Escape"&&closeSub());

function drawCharts(s){
 charts.forEach(c=>c.destroy());charts=[];const g=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
 const c={acc:g("--acc"),ok:g("--ok"),mid:g("--mid"),bad:g("--bad"),mute:g("--mute"),line:g("--line")};
 Chart.defaults.font.family='"Public Sans",system-ui';Chart.defaults.color=c.mute;Chart.defaults.borderColor=c.line;
 const mk=(id,cfg)=>{cfg.options={maintainAspectRatio:false,...cfg.options};charts.push(new Chart($(id),cfg))}, P=s.points;
 mk("#c1",{type:"bar",data:{labels:s.hist.map(h=>h.label),datasets:[{data:s.hist.map(h=>h.n),backgroundColor:[c.bad,c.bad,c.mid,c.ok,c.ok],borderRadius:4}]},
  options:{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}},onClick:(e,el)=>{if(el.length){F.band=el[0].index;renderTable()}}}});
 mk("#c2",{type:"line",data:{labels:P.map(p=>"#"+p.id),datasets:[{label:"Score",data:P.map(p=>p.score),borderColor:c.acc,backgroundColor:c.acc,pointRadius:5,tension:.25},
  {label:"Pass mark",data:P.map(()=>s.pass_mark),borderColor:c.bad,borderDash:[6,4],pointRadius:0}]},
  options:{scales:{y:{min:0,max:10}},onClick:(e,el)=>{if(el.length&&el[0].datasetIndex===0)openSub(P[el[0].index].id)}}});
 const pts=m=>P.filter(p=>(p.method==="ocr")===m).map(p=>({x:p.words,y:p.score,id:p.id,f:p.filename}));
 mk("#c3",{type:"scatter",data:{datasets:[{label:"Typed",data:pts(false),backgroundColor:c.acc,pointRadius:6},{label:"Scanned (OCR)",data:pts(true),backgroundColor:c.mid,pointRadius:6}]},
  options:{scales:{x:{title:{display:true,text:"Words"}},y:{min:0,max:10,title:{display:true,text:"Score"}}},plugins:{tooltip:{callbacks:{label:t=>`${t.raw.f}: ${t.raw.y}/10, ${t.raw.x} words`}}},
  onClick:(e,el)=>{if(el.length)openSub(charts[2].data.datasets[el[0].datasetIndex].data[el[0].index].id)}}});
 mk("#c4",{type:"doughnut",data:{labels:["Correct","Partly right","Wrong"],datasets:[{data:[s.mix.correct,s.mix.partial,s.mix.wrong],backgroundColor:[c.ok,c.mid,c.bad],borderWidth:0}]},options:{cutout:"62%"}});
 mk("#c5",{type:"radar",data:{labels:Object.keys(s.comps),datasets:[{label:"Average",data:Object.values(s.comps),borderColor:c.acc,backgroundColor:c.acc+"33"}]},
  options:{scales:{r:{min:0,max:10,ticks:{stepSize:2,backdropColor:"transparent"}}},plugins:{legend:{display:false}}}});
 mk("#c6",{type:"bar",data:{labels:s.missed.map(m=>m[0]),datasets:[{label:"Times missed",data:s.missed.map(m=>m[1]),backgroundColor:c.bad,borderRadius:4}]},
  options:{indexAxis:"y",plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{precision:0}}}}})}

function renderTable(){
 let l=D.subs.filter(x=>x.filename.toLowerCase().includes(F.q.toLowerCase())&&(F.band==null||Math.min(Math.floor(x.score/2),4)===F.band));
 l.sort((a,b)=>(a[F.sort]>b[F.sort]?1:-1)*F.dir);const H=(k,n)=>`<th data-k="${k}">${n}${F.sort===k?(F.dir>0?" ▲":" ▼"):""}</th>`;
 $("#tbl").innerHTML=(F.band!=null?`<p><span class="chip n">Score ${D.stats.hist[F.band].label}</span> <button class="btn ghost" id="clr">Clear filter</button></p>`:"")+
  (l.length?`<table><tr>${H("filename","File")}${H("score","Score")}${H("method","Source")}${H("words","Words")}${H("created","Submitted")}</tr>${l.map(s=>
  `<tr class="click" data-id="${s.id}"><td>${esc(s.filename)}</td><td><b>${s.score}</b>/10</td><td>${s.method==="ocr"?"Scanned (OCR)":"Typed"}</td><td>${s.words??"–"}</td><td>${s.created}</td></tr>`).join("")}</table>`:"<p>No matching submissions.</p>");
 document.querySelectorAll("#tbl th").forEach(th=>th.onclick=()=>{F.dir=F.sort===th.dataset.k?-F.dir:1;F.sort=th.dataset.k;renderTable()});
 document.querySelectorAll("#tbl tr.click").forEach(tr=>tr.onclick=()=>openSub(tr.dataset.id));const x=$("#clr");if(x)x.onclick=()=>{F.band=null;renderTable()}}

async function exportCsv(){const r=await fetch("/api/admin/export.csv",{headers:{"X-Admin-Key":$("#key").value}});
 const a=document.createElement("a");a.href=URL.createObjectURL(await r.blob());a.download="submissions.csv";a.click()}

const views={
 async submit(){main.innerHTML=`<div class="head"><h2>Submit your assignment</h2></div><label class="drop" id="dz"><input type="file" id="f" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff">
  <b id="fn">Drop a file here or click to choose</b><br><small>PDF, DOCX, TXT, or a scan/photo of your answer sheet</small></label>
  <p><button class="btn" id="go">Grade it</button> <span id="e" class="err"></span></p><div id="out"></div>`;
  const dz=$("#dz"),f=$("#f");f.onchange=()=>$("#fn").textContent=f.files[0]?f.files[0].name:"Drop a file here or click to choose";
  ["dragover","dragleave","drop"].forEach(t=>dz.addEventListener(t,e=>{e.preventDefault();dz.classList.toggle("over",t==="dragover");if(t==="drop"){f.files=e.dataTransfer.files;f.onchange()}}));
  $("#go").onclick=async()=>{if(!f.files[0])return $("#e").textContent="Choose a file first.";const b=$("#go");b.disabled=true;b.textContent="Grading… the first run can take a minute";
   $("#e").textContent="";const fd=new FormData();fd.append("file",f.files[0]);
   try{const el=document.createElement("div");$("#out").replaceChildren(el);mountResult(el,await api("/api/submit",{method:"POST",body:fd}))}catch(e){$("#e").textContent=e.message}
   b.disabled=false;b.textContent="Grade it"}},
 async dash(){const[s,subs]=await Promise.all([api("/api/admin/stats"),api("/api/admin/submissions")]);D={stats:s,subs};F.band=null;
  const k=(n,v,sub)=>`<div class="kpi"><span>${n}</span><b>${v??"–"}</b><small>${sub}</small></div>`;
  main.innerHTML=`<div class="head"><div><h2>Dashboard</h2></div><div><button class="btn ghost" onclick="show('dash')">Refresh</button><button class="btn" onclick="exportCsv()">Export CSV</button></div></div>
  <p class="mute">Active reference: <b>${esc(s.reference||"none yet, upload one")}</b></p>
  <div class="kpis">${k("Submissions",s.n,s.n?"graded so far":"none yet")}${k("Average score",s.avg,s.n?`range ${s.worst} to ${s.best}`:"")}${k("Median",s.median,"middle score")}
  ${k("Pass rate",s.pass_rate==null?null:s.pass_rate+"%","pass mark "+s.pass_mark)}${k("Scanned (OCR)",s.ocr,"read from images")}${k("Avg grading time",s.avg_time==null?null:s.avg_time+"s","per submission")}</div>
  ${s.n?`<div class="grid"><div class="box"><h4>Score distribution <small>click a bar to filter</small></h4><div class="chart"><canvas id="c1"></canvas></div></div>
  <div class="box"><h4>Scores over time <small>click a point to open</small></h4><div class="chart"><canvas id="c2"></canvas></div></div>
  <div class="box"><h4>Length vs score <small>click a point to open</small></h4><div class="chart"><canvas id="c3"></canvas></div></div>
  <div class="box"><h4>Sentence quality across all answers</h4><div class="chart"><canvas id="c4"></canvas></div></div>
  <div class="box"><h4>Average by component</h4><div class="chart"><canvas id="c5"></canvas></div></div>
  <div class="box"><h4>Most missed keywords</h4><div class="chart"><canvas id="c6"></canvas></div></div></div>`:
  '<div class="box"><p>No submissions yet. Charts appear after the first graded upload.</p></div>'}
  <div class="box" style="margin-top:16px"><div class="tools"><h4 style="margin:0">All submissions</h4><input id="q" placeholder="Search by file name" value=""></div><div id="tbl"></div></div>`;
  if(s.n)drawCharts(s);$("#q").oninput=e=>{F.q=e.target.value;renderTable()};F.q="";renderTable()},
 async ref(){const r=await api("/api/admin/reference");
  main.innerHTML=`<div class="head"><h2>Reference answer</h2></div><label class="drop"><input type="file" id="f" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff"><b id="fn">Choose the approved answer sheet</b><br><small>Text is extracted, keywords are suggested, and you can edit them</small></label>
  <p><button class="btn" id="up">Upload and analyze</button> <span id="e" class="err"></span></p><div id="cur"></div>`;
  $("#f").onchange=()=>$("#fn").textContent=$("#f").files[0].name;
  const show=r=>{$("#cur").innerHTML=r.id?`<div class="box"><h3>${esc(r.name)} ${r.method==="ocr"?'<span class="chip n">Scanned (OCR)</span>':""}</h3><p>Keywords (comma-separated, edit freely):</p><textarea id="kw">${esc(r.keywords.join(", "))}</textarea>
   <p><button class="btn" id="sv">Save keywords</button> <button class="btn ghost" id="ra">Read aloud</button> <button class="btn ghost" onclick="speechSynthesis.cancel()">Stop</button> <span id="ok" class="mute"></span></p></div>
   <div class="box"><h4>Extracted text</h4><p style="white-space:pre-wrap">${esc(r.text)}</p></div>`:'<div class="box"><p>No reference uploaded yet.</p></div>';
   if(r.id){$("#ra").onclick=()=>{speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(r.text))};
    $("#sv").onclick=async()=>{await api(`/api/admin/reference/${r.id}/keywords`,{method:"PUT",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({keywords:$("#kw").value.split(",").map(x=>x.trim()).filter(Boolean)})});$("#ok").textContent="Saved"}}};
  show(r);$("#up").onclick=async()=>{const f=$("#f").files[0];if(!f)return $("#e").textContent="Choose a file first.";const b=$("#up");b.disabled=true;b.textContent="Analyzing…";
   const fd=new FormData();fd.append("file",f);try{show(await api("/api/admin/reference",{method:"POST",body:fd}))}catch(e){$("#e").textContent=e.message}b.disabled=false;b.textContent="Upload and analyze"}}};
async function show(v){view=v;stopSpeech();document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("on",b.dataset.v===v));$("#keyMsg").textContent="";
 try{await views[v]()}catch(e){main.innerHTML=`<div class="box"><p class="err">${esc(e.message)}</p></div>`;if(/key/i.test(e.message))$("#keyMsg").textContent="Enter the admin key"}}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>show(b.dataset.v));$("#key").onchange=()=>show(view);show("submit");