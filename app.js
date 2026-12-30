const STORAGE_KEY = 'peg-cup-state-v1';
const stageNames = ['ROUND OF 16', 'QUARTER-FINALS', 'SEMI-FINALS', 'THE FINAL'];
const $ = (s) => document.querySelector(s);
const state = loadState();
let activeDraw = null;
let drawAnimating = false;
let wheelRotation = 0;
let toastTimer;

function loadState(){
  try {
    const saved=Object.assign({players:[],drawn:false,rounds:null,losersRedrawn:false,champion:null},JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}'));
    // Convert older draws so a lone player waits for a loser draw instead of receiving a bye.
    if(saved.drawn&&saved.rounds&&!saved.reentryV3){
      const first=saved.rounds[0]||[],primary=first.filter(m=>m.a&&m.b&&!m.reentry);
      const primaryNames=new Set(primary.flatMap(m=>[m.a,m.b]));
      const redrawn=[];
      for(const m of first.filter(x=>x.reentry))for(const name of [m.a,m.b])if(name&&primaryNames.has(name))redrawn.push(name);
      const bye=first.find(m=>m.reentry||(m.a&&!m.b)||(!m.a&&m.b)),byeName=bye?[bye.a,bye.b].find(n=>n&&!primaryNames.has(n))||null:null;
      const n=saved.players.length,totalLoserPlaces=Math.min(16-n,Math.floor(n/2)),filled=first.filter(m=>m.a&&m.b&&!m.reentry);
      first.splice(0,first.length,...Array.from({length:8},(_,i)=>filled[i]||{a:null,b:null,winner:null,sa:null,sb:null}));
      const byeIndex=Math.floor(n/2);
      if(n%2&&byeName&&totalLoserPlaces)first[byeIndex]={a:byeName,b:null,winner:null,sa:null,sb:null,reentry:true,loserPlaceholders:[1]};
      let slot=n%2?2:1;for(let i=0;i<totalLoserPlaces-(n%2);i++){
        const matchIndex=n%2?byeIndex+1+Math.floor(i/2):Math.floor(n/2)+Math.floor(i/2);
        const m=first[matchIndex];m.reentry=true;m.loserPlaceholders=m.loserPlaceholders||[];m.loserPlaceholders.push(slot++);
      }
      if(saved.rounds.length>1)for(let r=1;r<saved.rounds.length;r++)for(const x of saved.rounds[r]){x.a=null;x.b=null;x.winner=null;x.sa=null;x.sb=null;}
      saved.drawnLosers=[...new Set(redrawn)];saved.losersRedrawn=false;saved.reentryV3=true;
    }
    // If an older redraw recorded a chosen loser but migration left their slot empty, restore them.
    if(saved.drawn&&saved.rounds){
      const first=saved.rounds[0]||[];
      for(const name of saved.drawnLosers||[]){
        if(first.some(m=>m.reentry&&(m.a===name||m.b===name)))continue;
        const target=first.find(m=>m.loserPlaceholders?.length||m.loserPlaceholder);if(!target)break;
        const slots=target.loserPlaceholders||[target.loserPlaceholder];slots.shift();target.loserPlaceholders=slots;delete target.loserPlaceholder;
        if(target.a&&!target.b)target.b=name;else if(!target.a)target.a=name;else if(!target.b)target.b=name;
      }
      syncRounds(saved.rounds);
    }
    if(saved.drawn&&saved.rounds&&!saved.drawSession)saved.drawSession={remaining:[],pairNo:Math.floor(saved.players.length/2),waitingScore:null,done:true,oddPending:false};
    return saved;
  } catch { return {players:[],drawn:false,rounds:null,losersRedrawn:false,champion:null}; }
}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));render();}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function shuffle(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function firstRoundLosers(){return (state.rounds?.[0]||[]).filter(m=>!m.reentry&&m.a&&m.b&&m.winner).map(m=>m.winner===m.a?m.b:m.a);}
function render(){
  $('#playerCount').textContent=state.players.length;
  $('#headerStatus').textContent=state.drawn?'TOURNAMENT IN PLAY':'REGISTRATION OPEN';
  const ds=state.drawSession;
  $('#drawBtn').disabled=state.players.length<2||(state.drawn&&(!ds||ds.done||ds.waitingScore!==null));
  if(!state.drawn)$('#drawBtn').innerHTML='<span>✦</span> DRAW THE FIRST MATCH <span class="btn-arrow">↗</span>';
  else if(ds&&!ds.done)$('#drawBtn').innerHTML='<span>◉</span> '+(ds.oddPending?'DRAW THE WAITING PLAYER':'DRAW MATCH '+String(ds.pairNo+1).padStart(2,'0'))+' <span class="btn-arrow">↗</span>';
  else $('#drawBtn').innerHTML='<span>✦</span> FIRST ROUND DRAWN <span class="btn-arrow">✓</span>';
  $('#playerName').disabled=state.drawn||state.players.length>=16;
  $('#playerForm button').disabled=state.drawn||state.players.length>=16;
  $('#registrationHint').textContent=state.drawn?'DRAW LOCKED':state.players.length<2?'ADD AT LEAST 2 TO DRAW':`${16-state.players.length} PLACES REMAINING`;
  $('#playerList').innerHTML=state.players.length?state.players.map((name,i)=>`<div class="player-row"><span class="player-num">${String(i+1).padStart(2,'0')}</span><span class="player-name">${escapeHtml(name)}</span>${state.drawn?'':`<button class="remove-player" data-remove="${i}" aria-label="Remove ${escapeHtml(name)}">×</button>`}</div>`).join(''):'<div class="empty-roster">No names on the team sheet yet.</div>';
  const mainPot=state.drawSession?(state.drawSession.done?[]:state.drawSession.remaining):state.players;
  const losersReady=state.drawn&&state.drawSession?.done?firstRoundLosers().filter(name=>!(state.drawnLosers||[]).includes(name)):[];
  const potNames=activeDraw&&!activeDraw.complete?activeDraw.available:(mainPot.length?mainPot:losersReady);
  renderWheel(potNames);
  $('#emptyState').classList.toggle('hidden',state.drawn);$('#bracketWrap').classList.toggle('hidden',!state.drawn);
  if(state.drawn)renderBracket($('#bracketWrap'),state.rounds,'main');
  const pending=state.rounds?.[0]?.some(m=>m.loserPlaceholder||m.loserPlaceholders?.length);
  const candidates=firstRoundLosers().filter(name=>!(state.drawnLosers||[]).includes(name));
  const show=state.drawn&&(pending||(!state.drawSession?.done&&candidates.length>0));
  const activeReentry=(state.rounds?.[0]||[]).some(m=>m.reentry&&m.a&&m.b&&!m.winner);
  const nextLoserMatch=(state.rounds?.[0]||[]).find(m=>m.loserPlaceholders?.length||m.loserPlaceholder);
  const loserPicksNeeded=nextLoserMatch?(nextLoserMatch.a||nextLoserMatch.b?1:(nextLoserMatch.loserPlaceholders||[nextLoserMatch.loserPlaceholder]).length):0;
  const chanceReady=!!(state.drawSession?.done&&!activeReentry&&candidates.length>=loserPicksNeeded&&loserPicksNeeded);
  $('#secondChanceSection').classList.toggle('hidden',!show);
  $('#redrawBtn').classList.toggle('hidden',!pending);
  $('#redrawBtn').disabled=!chanceReady;
  $('#redrawBtn').innerHTML='◉ &nbsp; '+(loserPicksNeeded>1?'DRAW NEXT TWO LOSERS':'DRAW NEXT LOSER')+' FROM THE POT'+(candidates.length?' ('+candidates.length+' READY)':'')+' <span>↗</span>';
  $('#loserBracket').classList.toggle('hidden',!show);
  if(show)$('#loserBracket').innerHTML='<div class="loser-pool"><div class="pool-heading"><span>LOSERS IN THE POT</span><small>'+candidates.length+' READY TO DRAW</small></div><div class="pool-balls">'+(candidates.length?candidates.map((name,i)=>'<div class="pool-ball"><span class="ball-number">'+String(i+1).padStart(2,'0')+'</span><b>'+escapeHtml(name)+'</b><span>READY</span></div>').join(''):'<div class="pool-empty">Losers appear here as first-round scores are saved.</div>')+'</div><p class="pool-help">'+(activeReentry?'Finish the current loser match before drawing the next pairing.':loserPicksNeeded>1?'Draw two loser balls to make this matchup.':'Draw the next loser to make this matchup.')+'</p></div>';
  $('#finalBanner').classList.toggle('hidden',!state.champion);if(state.champion)$('#championName').textContent=state.champion.toUpperCase();
  $('#viewModeBtn').innerHTML=document.body.classList.contains('scoreboard')?'⊞ <span>BRACKET VIEW</span>':'⛶ <span>TV SCOREBOARD</span>';
}
function addPlayer(name){name=name.trim().replace(/\s+/g,' ');if(!name)return;if(state.players.length>=16)return notify('The line-up is full at 16 players.');if(state.players.some(n=>n.toLowerCase()===name.toLowerCase()))return notify('That name is already on the team sheet.');state.players.push(name);$('#playerName').value='';save();}
$('#playerForm').addEventListener('submit',e=>{e.preventDefault();addPlayer($('#playerName').value);});
$('#playerList').addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(b&&!state.drawn){state.players.splice(Number(b.dataset.remove),1);save();}});

function makeInitialDraw(order){
  const matches=Array.from({length:8},()=>({a:null,b:null,winner:null,sa:null,sb:null}));
  let i=0;
  for(;i+1<order.length;i+=2)matches[i/2]={a:order[i],b:order[i+1],winner:null,sa:null,sb:null};
  let nextLoserNumber=1;
  if(i<order.length){const index=Math.min(7,Math.floor(i/2));matches[index]={a:order[i],b:null,winner:null,sa:null,sb:null,reentry:true,loserPlaceholders:[nextLoserNumber++]};}
  for(let n=order.length+(order.length%2);n<16;n++){
    const vacancyIndex=nextLoserNumber-1;
    const index=order.length%2?Math.floor(order.length/2)+Math.ceil(vacancyIndex/2):Math.floor(order.length/2)+Math.floor(vacancyIndex/2);
    const match=matches[index];match.reentry=true;match.loserPlaceholders=match.loserPlaceholders||[];match.loserPlaceholders.push(nextLoserNumber++);
  }
  const rounds=[matches,...[4,2,1].map(n=>Array.from({length:n},()=>({a:null,b:null,winner:null,sa:null,sb:null})))];
  syncRounds(rounds);return rounds;
}
$('#drawBtn').addEventListener('click',()=>{if(!state.drawn){state.drawn=true;state.reentryV3=true;state.rounds=blankRounds();state.drawnLosers=[];state.champion=null;state.drawSession={remaining:shuffle(state.players),pairNo:0,waitingScore:null,done:false,oddPending:false};save();}openBallDraw('main');});
function blankRounds(){return [Array.from({length:8},()=>({a:null,b:null,winner:null,sa:null,sb:null,pendingA:true})),...[4,2,1].map(n=>Array.from({length:n},()=>({a:null,b:null,winner:null,sa:null,sb:null})))];}
function finishPrimaryDraw(byeName){
  const n=state.players.length,matches=state.rounds[0],pairCount=Math.floor(n/2),totalLoserPlaces=Math.min(16-n,pairCount);let slot=1;
  if(n%2&&byeName)matches[pairCount]={a:byeName,b:null,winner:null,sa:null,sb:null,reentry:true,loserPlaceholders:[slot++]};
  for(let i=0;i<totalLoserPlaces-(n%2);i++){const index=n%2?pairCount+1+Math.floor(i/2):pairCount+Math.floor(i/2),m=matches[index];m.pendingA=false;m.pendingB=false;m.reentry=true;m.loserPlaceholders=m.loserPlaceholders||[];m.loserPlaceholders.push(slot++);}
  state.drawSession.done=true;state.drawSession.oddPending=false;state.drawSession.remaining=[];syncRounds(state.rounds);
}
function wheelPoint(radius,angle){const radians=angle*Math.PI/180;return [210+Math.cos(radians)*radius,210+Math.sin(radians)*radius];}
function wheelStar(x,y,r){const points=[];for(let i=0;i<10;i++){const angle=(-90+i*36)*Math.PI/180,rad=i%2?r*.43:r;points.push((x+Math.cos(angle)*rad).toFixed(1)+','+(y+Math.sin(angle)*rad).toFixed(1));}return points.join(' ');}
function renderWheel(names){
  const root=$('#potPreview');if(!root)return;
  if(!names.length){root.innerHTML='<div class="wheel-empty"><div class="wheel-empty-mark">&#10022;</div><span>'+(state.players.length?'THE WHEEL IS CLEAR':'ADD PLAYERS TO FILL THE WHEEL')+'</span></div>';return;}
  const colors=['#133765','#172c59','#26366b','#193d68','#29234e','#1d4a73','#10264b','#334064'];const slice=360/names.length;let sectors='';
  names.forEach((name,i)=>{const start=-90+i*slice,end=start+slice,mid=(start+end)/2,[x1,y1]=wheelPoint(184,start),[x2,y2]=wheelPoint(184,end),large=slice>180?1:0,[tx,ty]=wheelPoint(names.length>10?133:123,mid),path=names.length===1?'M210 210 L210 26 A184 184 0 1 1 210 394 A184 184 0 1 1 210 26 Z':'M210 210 L'+x1.toFixed(2)+' '+y1.toFixed(2)+' A184 184 0 '+large+' 1 '+x2.toFixed(2)+' '+y2.toFixed(2)+' Z';let tangent=names.length<=4?0:mid+90;while(tangent<0)tangent+=360;while(tangent>=360)tangent-=360;if(names.length>4&&tangent>90&&tangent<270)tangent+=180;const font=names.length>12?7:names.length>8?8:names.length>4?9:11,arc=Math.max(30,Math.min(88,(slice*Math.PI/180)*(names.length>10?133:123)-8)),short=escapeHtml(name.length>16?name.slice(0,15)+'...':name);const [sx,sy]=wheelPoint(163,mid);
    sectors+='<path d="'+path+'" fill="'+colors[i%colors.length]+'" stroke="#9cb8ed" stroke-opacity=".45" stroke-width="1.2"/><polygon points="'+wheelStar(sx,sy,4)+'" fill="'+(i%4===0?'#f1d58b':'#d9e6ff')+'" fill-opacity=".8"/><text class="wheel-name" x="'+tx.toFixed(2)+'" y="'+ty.toFixed(2)+'" text-anchor="middle" dominant-baseline="middle" transform="rotate('+tangent.toFixed(1)+' '+tx.toFixed(2)+' '+ty.toFixed(2)+')" font-size="'+font+'" '+(names.length>8?'textLength="'+arc.toFixed(1)+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+short+'</text>';});
  root.innerHTML='<div class="wheel-wrap"><div class="wheel-pointer" aria-hidden="true"></div><svg id="nameWheel" viewBox="0 0 420 420" role="img" aria-label="Name draw wheel with '+names.length+' names"><circle cx="210" cy="210" r="202" fill="#08142c" stroke="#d9bd78" stroke-width="5"/><g id="wheelDisk" style="transform:rotate('+wheelRotation+'deg);transform-origin:210px 210px">'+sectors+'<circle cx="210" cy="210" r="31" fill="#08162e" stroke="#e1c87e" stroke-width="3"/><circle cx="210" cy="210" r="23" fill="#18345d" stroke="#88acdf" stroke-opacity=".55"/><text x="210" y="214" text-anchor="middle" font-size="15" fill="#f1d58b">&#10022;</text></g><circle cx="210" cy="210" r="195" fill="none" stroke="#f4df9e" stroke-opacity=".7" stroke-width="1"/></svg></div><small class="wheel-count">'+names.length+' NAME'+(names.length===1?'':'S')+' ON THE WHEEL</small>';
}
function renderDrawControls(){
  const root=$('#drawCeremony'),d=activeDraw;if(!root||!d)return;
  const picked=d.selected.map((name,i)=>'<span class="picked-name"><b>'+String(i+1).padStart(2,'0')+'</b>'+escapeHtml(name)+'</span>').join('');
  root.innerHTML='<div class="wheel-selections">'+(picked||'<span class="draw-prompt">Spin to select the first player.</span>')+'</div><p class="draw-hint">'+(d.complete?'Matchup is on the bracket. Enter the score to continue.':d.selected.length?'Spin again for the opponent.':'The pointer selects the winner.')+'</p><button id="spinWheelBtn" class="primary-btn" '+(d.complete||!d.available.length?'disabled':'')+'>'+(d.complete?'MATCHUP ON BRACKET':d.selected.length?'SPIN FOR OPPONENT':'SPIN THE WHEEL')+' <span class="btn-arrow">&#8635;</span></button>';
}
function openBallDraw(kind){
  if(kind==='main'){const ds=state.drawSession;activeDraw={kind:'main',required:ds.oddPending?1:2,selected:[],available:[...ds.remaining],matchIndex:ds.pairNo};}
  else{
    const match=state.rounds[0].find(m=>m.loserPlaceholders?.length||m.loserPlaceholder);if(!match)return notify('There are no open loser places.');
    const slots=match.loserPlaceholders||[match.loserPlaceholder],required=(match.a||match.b)?1:slots.length;
    activeDraw={kind:'chance',required,selected:[],available:shuffle(firstRoundLosers().filter(name=>!(state.drawnLosers||[]).includes(name))),matchIndex:state.rounds[0].indexOf(match)};
  }
  $('#drawCeremony').classList.remove('hidden');renderWheel(activeDraw.available);renderDrawControls();$('#drawCeremony').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function commitDrawPick(){
  const d=activeDraw,names=d.selected;
  if(d.kind==='main'){
    const ds=state.drawSession,m=state.rounds[0][d.matchIndex];
    if(ds.oddPending)finishPrimaryDraw(names[0]);else{m.a=names[0];m.b=names[1];m.pendingA=false;m.pendingB=false;ds.waitingScore=d.matchIndex;ds.remaining=ds.remaining.filter(name=>!names.includes(name));syncRounds(state.rounds);}
  }else{
    const m=state.rounds[0][d.matchIndex],slots=m.loserPlaceholders||[m.loserPlaceholder],hadPlayer=!!(m.a||m.b);slots.splice(0,d.required);m.loserPlaceholders=slots;delete m.loserPlaceholder;
    if(m.a&&!m.b)m.b=names[0];else if(!m.a&&d.required===1)m.a=names[0];else{m.a=names[0];m.b=names[1];}
    m.reentry=true;m.winner=null;m.sa=null;m.sb=null;if(!hadPlayer&&d.required===1&&!slots.length)m.winner=names[0];state.drawnLosers=[...(state.drawnLosers||[]),...names];syncRounds(state.rounds);
  }
  d.complete=true;state.champion=null;save();renderDrawControls();
}
$('#drawCeremony').addEventListener('click',async e=>{
  if(!e.target.closest('#spinWheelBtn')||!activeDraw||drawAnimating||activeDraw.complete)return;
  const names=activeDraw.available;if(!names.length)return notify('There are no names left on this wheel.');
  const index=Math.floor(Math.random()*names.length),slice=360/names.length,offset=(index+.5)*slice,current=((wheelRotation%360)+360)%360,delta=((360-(offset+current)%360)%360),target=wheelRotation+360*5+delta;
  const disk=$('#wheelDisk');if(!disk)return;drawAnimating=true;$('#spinWheelBtn').disabled=true;disk.style.transition='transform 4.4s cubic-bezier(.08,.72,.12,1)';disk.style.transform='rotate('+target+'deg)';
  await new Promise(resolve=>setTimeout(resolve,4500));wheelRotation=target%360;const winner=names[index];activeDraw.available.splice(index,1);activeDraw.selected.push(winner);drawAnimating=false;
  renderWheel(activeDraw.available);renderDrawControls();
  if(activeDraw.selected.length>=activeDraw.required){await new Promise(resolve=>setTimeout(resolve,550));commitDrawPick();}
});

function syncRounds(rounds){
  for(let r=1;r<rounds.length;r++)for(let i=0;i<rounds[r].length;i++){
    const sourceA=rounds[r-1][i*2],sourceB=rounds[r-1][i*2+1],m=rounds[r][i];
    const a=sourceA?.winner||null,b=sourceB?.winner||null;
    const pendingA=!!(sourceA&&(sourceA.loserPlaceholder||sourceA.loserPlaceholders?.length||(sourceA.a&&sourceA.b&&!sourceA.winner)||sourceA.pendingA||sourceA.pendingB));
    const pendingB=!!(sourceB&&(sourceB.loserPlaceholder||sourceB.loserPlaceholders?.length||(sourceB.a&&sourceB.b&&!sourceB.winner)||sourceB.pendingA||sourceB.pendingB));
    if(m.a!==a||m.b!==b){m.a=a;m.b=b;m.sa=null;m.sb=null;m.winner=null;}
    m.pendingA=pendingA;m.pendingB=pendingB;
    if(a&&!b&&!pendingB)m.winner=a;else if(b&&!a&&!pendingA)m.winner=b;else if(!a&&!b)m.winner=null;
  }
}
function renderBracket(root,rounds,kind){
  if(!rounds)return;const labels=kind==='main'?stageNames:['SECOND CHANCE'];
  if(kind==='main'){
    const columns=[{r:0,ids:[0,1,2,3],side:'outer left'},{r:1,ids:[0,1],side:'left'},{r:2,ids:[0],side:'inner left'},{r:3,ids:[0],side:'center'},{r:2,ids:[1],side:'inner right'},{r:1,ids:[3,2],side:'right'},{r:0,ids:[7,6,5,4],side:'outer right'}];
    root.innerHTML=`<div class="cup-bracket">${columns.map(c=>`<div class="cup-column ${c.side} ${c.r===3?'cup-final':''}"><div class="round-label">${labels[c.r]}${c.r===3?'<small>ONE TO GO</small>':''}</div><div class="cup-matches">${c.ids.map(i=>matchCard(rounds[c.r][i],kind,c.r,i)).join('')}</div></div>`).join('')}</div>`;return;
  }
  root.innerHTML=`<div class="bracket-grid">${rounds.map((matches,r)=>`<div class="bracket-round"><div class="round-label">${labels[r]||`ROUND ${r+1}`}</div>${matches.map((m,i)=>matchCard(m,kind,r,i)).join('')}</div>`).join('')}</div>`;
}
function matchCard(m,kind,r,i){
  const placeholders=m.loserPlaceholders||(m.loserPlaceholder?[m.loserPlaceholder]:[]),pending=!!m.pendingA||!!m.pendingB;
  const placeholder=placeholders.length;
  const openingWait=kind==='main'&&r===0&&state.drawSession&&!state.drawSession.done&&!m.a&&!m.b;
  const status=m.winner?'FINAL':placeholder?'DRAW PENDING':openingWait?'NEXT DRAW':pending?'AWAITING DRAW':m.a&&m.b?'UP NEXT':m.a||m.b?'WAITING':'VACANT';
  const placeholderSlots=placeholders.map(n=>`<div class="match-player empty"><span class="name">LOSER ${n}</span><span class="score">?</span></div>`).join('');
  const players=`${m.a?playerSlot(m.a,m,0):placeholder?placeholderSlots:playerSlot(null,m,0)}${m.a&&m.b?playerSlot(m.b,m,1):m.a?placeholderSlots:placeholder?'':playerSlot(m.b,m,1)}`;
  const scoreFields=m.a&&m.b?`<form class="inline-score" data-match="${kind},${r},${i}"><label class="sr-only">${escapeHtml(m.a)} score</label><input type="number" min="0" max="999" inputmode="numeric" placeholder="0" value="${m.sa??''}" data-side="a"><span>:</span><label class="sr-only">${escapeHtml(m.b)} score</label><input type="number" min="0" max="999" inputmode="numeric" placeholder="0" value="${m.sb??''}" data-side="b"><button type="submit">SAVE</button></form>`:'';
  return `<div class="match-card ${placeholder||pending||(!m.a&&!m.b)?'pending':''}"><div class="match-meta"><span>MATCH ${String(i+1).padStart(2,'0')}</span><span>${status}</span></div><div class="match-players">${players}</div>${scoreFields}${m.winner?`<div class="match-note">${escapeHtml(m.winner)} ADVANCES</div>`:placeholder?'<div class="match-note">LOSER POT DRAW WILL FILL THESE PLACES</div>':openingWait?'<div class="match-note">WAITING FOR BALLS FROM THE POT</div>':pending?'<div class="match-note">WAITING FOR LOSER POT DRAW</div>':!m.a&&!m.b?'<div class="match-note">NO PLAYER DRAWN</div>':''}</div>`;
}
function playerSlot(name,m,index){if(!name)return '<div class="match-player empty"><span class="name">TBD</span><span class="score">–</span></div>';const winner=m.winner===name;return `<div class="match-player ${winner?'winner':''}"><span class="name">${escapeHtml(name)}</span><span class="score">${m.sa===null?'':index===0?m.sa:m.sb}</span>${winner?'<span>✦</span>':''}</div>`;}

document.body.addEventListener('submit',e=>{
  const form=e.target.closest('.inline-score');if(!form)return;e.preventDefault();
  const [kind,rs,is]=form.dataset.match.split(','),r=Number(rs),i=Number(is),rounds=kind==='main'?state.rounds:null,m=rounds?.[r]?.[i];if(!m?.a||!m?.b)return;
  const a=Number(form.querySelector('[data-side="a"]').value),b=Number(form.querySelector('[data-side="b"]').value);
  if(!form.querySelector('[data-side="a"]').value||!form.querySelector('[data-side="b"]').value||a<0||b<0)return notify('Enter both scores as zero or more.');if(a===b)return notify('A match needs a winner. Enter the deciding score.');
  m.sa=a;m.sb=b;m.winner=a>b?m.a:m.b;
  const ds=state.drawSession;if(r===0&&ds&&!ds.done&&ds.waitingScore===i){ds.waitingScore=null;ds.pairNo++;if(ds.pairNo>=Math.floor(state.players.length/2)){if(state.players.length%2)ds.oddPending=true;else finishPrimaryDraw();}}
  syncRounds(rounds);const final=rounds.at(-1)?.[0];state.champion=final?.a&&final?.b&&final.winner?final.winner:null;save();if(state.champion)celebrate();
});
$('#redrawBtn').addEventListener('click',()=>{openBallDraw('chance');return;
  const losers=shuffle(firstRoundLosers().filter(name=>!(state.drawnLosers||[]).includes(name)));if(!losers.length)return notify('Score a first-round match to put a loser in the pot.');
  const next=state.rounds[0].find(m=>m.loserPlaceholders?.length||m.loserPlaceholder);if(!next)return notify('There are no open loser places.');
  const winner=losers[0],slots=next.loserPlaceholders||[next.loserPlaceholder];slots.shift();next.loserPlaceholders=slots;delete next.loserPlaceholder;
  if(next.a&&!next.b)next.b=winner;else if(!next.a)next.a=winner;else if(!next.b)next.b=winner;else return notify('That match is already full.');
  next.reentry=true;next.winner=null;next.sa=null;next.sb=null;state.drawnLosers=[...(state.drawnLosers||[]),winner];
  syncRounds(state.rounds);state.champion=null;save();notify(`${winner} drawn into the next open loser place.`);
});
$('#resetBtn').addEventListener('click',()=>{if(!confirm('Reset this tournament and clear its saved players and scores?'))return;localStorage.removeItem(STORAGE_KEY);location.reload();});
$('#fullscreenBtn').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notify('Use your browser menu to enter fullscreen.');}});
$('#viewModeBtn').addEventListener('click',()=>{document.body.classList.toggle('scoreboard');$('#viewModeBtn').innerHTML=document.body.classList.contains('scoreboard')?'⊞ <span>BRACKET VIEW</span>':'⛶ <span>TV SCOREBOARD</span>';document.querySelector('#bracketSection').scrollIntoView({behavior:'smooth'});});
$('#confettiBtn').addEventListener('click',celebrate);
function notify(text){const t=$('#toast');t.textContent=text;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2300);}
function celebrate(){const layer=$('#confettiLayer');const colors=['#e6c779','#74a7ff','#6fddb8','#f4f6ff'];for(let i=0;i<72;i++){const p=document.createElement('i');p.className='confetti';p.style.left=`${Math.random()*100}%`;p.style.background=colors[i%colors.length];p.style.animationDelay=`${Math.random()*.7}s`;layer.appendChild(p);setTimeout(()=>p.remove(),3300);}}
render();
