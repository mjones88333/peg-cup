const STORAGE_KEY = 'peg-cup-state-v1';
const stageNames = ['ROUND OF 16', 'QUARTER-FINALS', 'SEMI-FINALS', 'THE FINAL'];
const $ = (s) => document.querySelector(s);
const state = loadState();
let drawMode = 'wheel';
let proposedDraw = null;
let toastTimer;

function loadState(){try{return Object.assign({players:[],drawn:false,rounds:null,loserMatches:null,losersRedrawn:false,champion:null},JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}'));}catch{return {players:[],drawn:false,rounds:null,loserMatches:null,losersRedrawn:false,champion:null};}}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));render();}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function shuffle(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

function render(){
  $('#playerCount').textContent=state.players.length;
  $('#headerStatus').textContent=state.drawn?'TOURNAMENT IN PLAY':'REGISTRATION OPEN';
  $('#drawBtn').disabled=state.players.length<2||state.drawn;
  $('#playerName').disabled=state.drawn||state.players.length>=16;
  $('#playerForm button').disabled=state.drawn||state.players.length>=16;
  $('#registrationHint').textContent=state.drawn?'DRAW LOCKED':state.players.length<2?'ADD AT LEAST 2 TO DRAW':`${16-state.players.length} PLACES REMAINING`;
  $('#playerList').innerHTML=state.players.length?state.players.map((name,i)=>`<div class="player-row"><span class="player-num">${String(i+1).padStart(2,'0')}</span><span class="player-name">${escapeHtml(name)}</span>${state.drawn?'':`<button class="remove-player" data-remove="${i}" aria-label="Remove ${escapeHtml(name)}">×</button>`}</div>`).join(''):'<div class="empty-roster">No names on the team sheet yet.</div>';
  $('#emptyState').classList.toggle('hidden',state.drawn);
  $('#bracketWrap').classList.toggle('hidden',!state.drawn);
  if(state.drawn){renderBracket($('#bracketWrap'),state.rounds,'main');}
  const actualFirst=(state.rounds?.[0]||[]).filter(m=>m.a&&m.b).length;
  const loserCount=(state.rounds?.[0]||[]).filter(m=>m.a&&m.b&&m.winner).length;
  const chanceVisible=state.drawn&&actualFirst>0&&loserCount===actualFirst;
  $('#secondChanceSection').classList.toggle('hidden',!chanceVisible);
  $('#redrawBtn').classList.toggle('hidden',state.losersRedrawn);
  $('#loserBracket').classList.toggle('hidden',!state.losersRedrawn);
  if(state.losersRedrawn)renderBracket($('#loserBracket'),state.loserMatches,'loser');
  $('#finalBanner').classList.toggle('hidden',!state.champion);
  if(state.champion)$('#championName').textContent=state.champion.toUpperCase();
  $('#viewModeBtn').innerHTML=document.body.classList.contains('scoreboard')?'⊞ <span>BRACKET VIEW</span>':'⛶ <span>TV SCOREBOARD</span>';
}
function addPlayer(name){name=name.trim().replace(/\s+/g,' ');if(!name)return;if(state.players.length>=16)return notify('The line-up is full at 16 players.');if(state.players.some(n=>n.toLowerCase()===name.toLowerCase()))return notify('That name is already on the team sheet.');state.players.push(name);$('#playerName').value='';save();}

$('#playerForm').addEventListener('submit',e=>{e.preventDefault();addPlayer($('#playerName').value);});
$('#playerList').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(b&&!state.drawn){state.players.splice(Number(b.dataset.remove),1);save();}});
document.querySelectorAll('.draw-mode').forEach(b=>b.addEventListener('click',()=>{if(state.drawn)return;drawMode=b.dataset.mode;document.querySelectorAll('.draw-mode').forEach(x=>x.classList.toggle('selected',x===b));}));

$('#drawBtn').addEventListener('click',()=>{
  const order=shuffle(state.players);const matches=[];
  for(let i=0;i<16;i+=2){const a=order[i]||null,b=order[i+1]||null;matches.push({a,b,winner:a&&!b?a:null,sa:null,sb:null});}
  const rounds=[matches,...[4,2,1].map(n=>Array.from({length:n},()=>({a:null,b:null,winner:null,sa:null,sb:null})))];
  syncRounds(rounds);
  proposedDraw=rounds;
  showDraw(order,matches);
});
function showDraw(order,matches){
  const dialog=$('#drawDialog');dialog.dataset.mode=drawMode;
  $('#dialogKicker').textContent=drawMode==='wheel'?'SPIN THE WHEEL':'DRAW FROM THE POT';
  $('#dialogTitle').textContent=drawMode==='wheel'?'THE WHEEL HAS SPOKEN':'THE BALLS ARE OUT';
  $('#dialogText').textContent=drawMode==='wheel'?'These are your opening clashes.':'Names drawn into their opening clashes.';
  const results=[];
  matches.forEach((m,i)=>{if(m.a&&m.b)results.push(`<div class="draw-result"><span>${escapeHtml(m.a)} <i>vs</i> ${escapeHtml(m.b)}</span><span>${String(i+1).padStart(2,'0')}</span></div>`);else if(m.a||m.b)results.push(`<div class="draw-result"><span>${escapeHtml(m.a||m.b)} <i>gets a bye</i></span><span>BYE</span></div>`);});
  $('#drawResults').innerHTML=results.join('');$('#confirmDraw').classList.remove('hidden');
  dialog.showModal();
}
$('#closeDraw').addEventListener('click',()=>$('#drawDialog').close());
$('#confirmDraw').addEventListener('click',()=>{if(!proposedDraw)return;state.rounds=proposedDraw;state.drawn=true;state.champion=null;state.loserMatches=null;state.losersRedrawn=false;proposedDraw=null;$('#drawDialog').close();save();notify('The first round is locked in.');});

function syncRounds(rounds){
  for(let r=1;r<rounds.length;r++){
    for(let i=0;i<rounds[r].length;i++){
      const prevA=rounds[r-1][i*2]?.winner||null,prevB=rounds[r-1][i*2+1]?.winner||null,m=rounds[r][i];
      if(m.a!==prevA||m.b!==prevB){m.a=prevA;m.b=prevB;m.sa=null;m.sb=null;m.winner=prevA&&!prevB?prevA:null;}
      else if(prevA&&!prevB){m.winner=prevA;}
    }
  }
}
function setScore(kind,r,i){const rounds=kind==='main'?state.rounds:state.loserMatches;const m=rounds?.[r]?.[i];if(!m?.a||!m?.b)return;
  const form=$('#scoreForm');form.dataset.kind=kind;form.dataset.round=r;form.dataset.match=i;
  $('#scoreTitle').textContent=`${kind==='main'?stageNames[r]:'SECOND CHANCE'} · MATCH ${String(i+1).padStart(2,'0')}`;
  $('#scoreNameA').textContent=m.a;$('#scoreNameB').textContent=m.b;
  $('#scoreA').value=m.sa??'';$('#scoreB').value=m.sb??'';
  $('#scoreDialog').showModal();
}
function renderBracket(root,rounds,kind){
  if(!rounds)return;const labels=kind==='main'?stageNames:['LOSER PLAYOFF','LOSER SEMI-FINALS','LOSER FINAL'];
  if(kind==='main'){
    const columns=[{r:0,ids:[0,1,2,3],side:'outer left'},{r:1,ids:[0,1],side:'left'},{r:2,ids:[0],side:'inner left'},{r:3,ids:[0],side:'center'},{r:2,ids:[1],side:'inner right'},{r:1,ids:[3,2],side:'right'},{r:0,ids:[7,6,5,4],side:'outer right'}];
    root.innerHTML=`<div class="cup-bracket">${columns.map(c=>`<div class="cup-column ${c.side} ${c.r===3?'cup-final':''}"><div class="round-label">${labels[c.r]}${c.r===3?'<small>ONE TO GO</small>':''}</div><div class="cup-matches">${c.ids.map(i=>matchCard(rounds[c.r][i],kind,c.r,i)).join('')}</div></div>`).join('')}</div>`;
    return;
  }
  root.innerHTML=`<div class="bracket-grid" style="--rounds:${rounds.length}">${rounds.map((matches,r)=>`<div class="bracket-round"><div class="round-label">${labels[r]||`ROUND ${r+1}`}<small>${matches.filter(m=>m.a&&m.b).length} MATCH${matches.filter(m=>m.a&&m.b).length===1?'':'ES'}</small></div>${matches.map((m,i)=>matchCard(m,kind,r,i)).join('')}</div>`).join('')}</div>`;
}
function matchCard(m,kind,r,i){
  const byed=m.a&&!m.b||!m.a&&m.b;const played=!!m.winner;const waiting=!m.a&&!m.b;
  return `<div class="match-card ${waiting?'pending':''}"><div class="match-meta"><span>MATCH ${String(i+1).padStart(2,'0')}</span><span>${byed?'BYE':played?'FINAL':'UP NEXT'}</span></div><div class="match-players">${playerSlot(m.a,m,0)}${playerSlot(m.b,m,1)}</div>${byed?'<div class="match-note">ADVANCES AUTOMATICALLY</div>':m.a&&m.b?`<div class="match-actions"><button class="score-btn" data-score="${kind},${r},${i}">${played?'EDIT SCORE':'＋ ENTER SCORE'}</button>${played?`<span class="match-note">${escapeHtml(m.winner)} ADVANCES</span>`:''}</div>`:'<div class="match-note">AWAITING QUALIFIERS</div>'}</div>`;
}
function playerSlot(name,m,index){if(!name)return '<div class="match-player empty"><span class="name">TBD</span><span class="score">–</span></div>';const winner=m.winner===name;return `<div class="match-player ${winner?'winner':''}"><span class="name">${escapeHtml(name)}</span><span class="score">${m.sa===null?'':index===0?m.sa:m.sb}</span>${winner?'<span>✦</span>':''}</div>`;}

const scoreDialog=document.createElement('dialog');scoreDialog.id='scoreDialog';scoreDialog.className='draw-dialog score-dialog';scoreDialog.innerHTML=`<button class="dialog-close" id="closeScore" aria-label="Close">×</button><span class="section-kicker">UPDATE THE SCOREBOARD</span><h2 id="scoreTitle">MATCH SCORE</h2><form id="scoreForm"><div class="score-fields"><label><span id="scoreNameA"></span><input id="scoreA" type="number" min="0" max="999" required inputmode="numeric"></label><span class="score-vs">VS</span><label><span id="scoreNameB"></span><input id="scoreB" type="number" min="0" max="999" required inputmode="numeric"></label></div><p class="score-help">Higher score advances. If tied, enter the final deciding score.</p><button class="primary-btn" type="submit">SAVE RESULT <span>↗</span></button></form>`;document.body.append(scoreDialog);
$('#closeScore').addEventListener('click',()=>scoreDialog.close());

document.body.addEventListener('click',e=>{const b=e.target.closest('[data-score]');if(b){const [k,r,i]=b.dataset.score.split(',');setScore(k,Number(r),Number(i));}});
$('#scoreForm').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,kind=f.dataset.kind,r=Number(f.dataset.round),i=Number(f.dataset.match),rounds=kind==='main'?state.rounds:state.loserMatches,m=rounds[r][i],a=Number($('#scoreA').value),b=Number($('#scoreB').value);if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0)return notify('Enter both scores as zero or more.');if(a===b)return notify('A match needs a winner. Enter the deciding score.');m.sa=a;m.sb=b;m.winner=a>b?m.a:m.b;if(kind==='main'){syncRounds(rounds);const final=rounds.at(-1)?.[0];state.champion=final?.a&&final?.b&&final.winner?final.winner:null;}else syncRounds(rounds);$('#scoreDialog').close();save();if(state.champion)celebrate();});

$('#redrawBtn').addEventListener('click',()=>{const losers=[];for(const m of state.rounds[0])if(m.a&&m.b&&m.winner)losers.push(m.winner===m.a?m.b:m.a);if(!losers.length)return notify('No first-round losers are ready to redraw.');const draw=shuffle(losers),matches=[];for(let i=0;i<draw.length;i+=2){const a=draw[i]||null,b=draw[i+1]||null;matches.push({a,b,winner:a&&!b?a:null,sa:null,sb:null});}const n=Math.max(1,Math.ceil(matches.length/2));const rounds=[matches];while(rounds.at(-1).length>1)rounds.push(Array.from({length:Math.ceil(rounds.at(-1).length/2)},()=>({a:null,b:null,winner:null,sa:null,sb:null})));syncRounds(rounds);state.loserMatches=rounds;state.losersRedrawn=true;save();notify(`${losers.length} first-round loser${losers.length===1?'':'s'} redrawn.`);});
$('#resetBtn').addEventListener('click',()=>{if(!confirm('Reset this tournament and clear its saved players and scores?'))return;localStorage.removeItem(STORAGE_KEY);location.reload();});
$('#fullscreenBtn').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notify('Use your browser menu to enter fullscreen.');}});
$('#viewModeBtn').addEventListener('click',()=>{document.body.classList.toggle('scoreboard');$('#viewModeBtn').innerHTML=document.body.classList.contains('scoreboard')?'⊞ <span>BRACKET VIEW</span>':'⛶ <span>TV SCOREBOARD</span>';document.querySelector('#bracketSection').scrollIntoView({behavior:'smooth'});});
$('#confettiBtn').addEventListener('click',celebrate);
function notify(text){const t=$('#toast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2300);}
function celebrate(){const layer=$('#confettiLayer');const colors=['#e6c779','#74a7ff','#6fddb8','#f4f6ff'];for(let i=0;i<72;i++){const p=document.createElement('i');p.className='confetti';p.style.left=`${Math.random()*100}%`;p.style.background=colors[i%colors.length];p.style.animationDelay=`${Math.random()*.7}s`;p.style.transform=`rotate(${Math.random()*160}deg)`;layer.appendChild(p);setTimeout(()=>p.remove(),3300);}}

render();
