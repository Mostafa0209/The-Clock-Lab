(() => {
  'use strict';
  const C=window.ClockChess, $=id=>document.getElementById(id);
  if(!C){$('status').textContent='Chess files are missing. Check the website installation.';return;}
  const icons=['','♟','♞','♝','♜','♛','♚'];
  const levels={
    easy:{label:'Easy',depth:1,time:200,nodes:14000,top:8,note:'Easy: a quick, shallow search with varied moves. Ideal for learning.'},
    normal:{label:'Normal',depth:3,time:700,nodes:65000,top:1,note:'Normal: balances tactics, material and positional play with a short search.'},
    hard:{label:'Hard',depth:5,time:3500,nodes:350000,top:1,note:'Hard: a deeper, time-limited search for stronger tactical play.'}
  };
  let position,history,player,flipped,selected,legalMoves,lastMove,hint,finished,thinking,worker,task=0,localTimer,pendingPromotion;
  function escape(str){return String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);}
  function stopTask(){task++;if(worker){worker.terminate();worker=null;}if(localTimer)clearTimeout(localTimer);localTimer=null;}
  function runSearch(options,callback){
    stopTask();const id=task,snapshot=position;
    const fallback=()=>{localTimer=setTimeout(()=>{if(id===task)callback(C.analyze(snapshot,{...options,timeMs:Math.min(options.timeMs,900)}));},35);};
    if(typeof Worker==='undefined'){fallback();return;}
    try{
      worker=new Worker('chess-worker.js');
      worker.onmessage=({data})=>{if(data.id!==id||id!==task)return;worker?.terminate();worker=null;if(data.error)fallback();else callback(data.result);};
      worker.onerror=()=>{if(id!==task)return;worker?.terminate();worker=null;fallback();};
      worker.postMessage({id,position:snapshot,options});
    }catch{fallback();}
  }
  function reset(){
    stopTask();position=C.initial();history=[];player=$('color').value==='black'?C.B:C.W;flipped=player===C.B;selected=-1;hint=null;lastMove=null;thinking=false;pendingPromotion=null;
    if($('promotion').open)$('promotion').close();refresh();advance();
  }
  function repeatCount(){const k=C.key(position);return 1+history.filter(item=>item.key===k).length;}
  function refresh(){legalMoves=C.legal(position);finished=C.outcome(position,repeatCount());render();}
  function render(){
    renderBoard();renderHistory();renderCaptures();
    const level=levels[$('difficulty').value];$('levelNote').textContent=level.note;$('opponentLevel').textContent='· '+level.label;
    $('playerColor').textContent='· '+(player===C.W?'White':'Black');$('playerIcon').textContent=player===C.W?'♔':'♚';$('opponentIcon').textContent=player===C.W?'♚':'♔';
    $('undo').disabled=!history.some(x=>x.side===player);$('flip').disabled=false;
    if(finished.ended){const result=finished.winner===player?'You win!':finished.winner===-player?'Computer wins.':'Draw.';$('status').innerHTML=`<strong>${escape(result)}</strong><br>${escape(finished.label)}`;}
    else if(thinking)$('status').innerHTML='<span class="turn-light"></span>Computer thinking…';
    else if(position.turn===player)$('status').innerHTML='<span class="turn-light"></span><strong>Your turn</strong>'+(finished.check?' · In check':'');
    else $('status').textContent="Computer's turn";
  }
  function renderBoard(){
    const board=$('board'),targets=new Set(selected<0?[]:legalMoves.filter(m=>m.from===selected).map(m=>m.to));
    const checked=finished.check||finished.ended&&finished.label==='Checkmate'?position.board.indexOf(position.turn*C.K):-1;
    const focus=document.activeElement?.dataset?.square;const fragment=document.createDocumentFragment();
    for(let screen=0;screen<64;screen++){
      const i=flipped?63-screen:screen,p=position.board[i],r=i>>3,c=i&7,displayR=screen>>3,displayC=screen&7;
      const button=document.createElement('button');button.type='button';button.dataset.square=String(i);button.className='sq '+((r+c)%2?'dark':'light');
      if(lastMove&&(i===lastMove.from||i===lastMove.to))button.classList.add('last');if(selected===i)button.classList.add('selected');if(checked===i)button.classList.add('check');if(targets.has(i))button.classList.add('target');if(p)button.classList.add('occupied');if(hint?.from===i)button.classList.add('hint-from');if(hint?.to===i)button.classList.add('hint-to');
      button.setAttribute('aria-label',C.square(i)+(p?' '+(p>0?'white ':'black ')+C.names[Math.abs(p)]:' empty')+(targets.has(i)?', legal target':''));button.setAttribute('aria-pressed',String(selected===i));
      if(p){const piece=document.createElement('span');piece.className='piece '+(p>0?'white':'black');piece.textContent=icons[Math.abs(p)];button.append(piece);}
      if(displayC===0){const rank=document.createElement('span');rank.className='rank';rank.textContent=String(8-r);button.append(rank);}
      if(displayR===7){const file=document.createElement('span');file.className='file';file.textContent='abcdefgh'[c];button.append(file);}
      button.addEventListener('click',()=>selectSquare(i));fragment.append(button);
    }
    board.replaceChildren(fragment);if(focus!=null)board.querySelector(`[data-square="${focus}"]`)?.focus({preventScroll:true});
  }
  function renderHistory(){
    $('moveCount').textContent=history.length+' move'+(history.length===1?'':'s');
    const area=$('history');if(!history.length){area.innerHTML='<div class="history-empty">Your moves will appear here.</div>';return;}
    let rows='';for(let i=0;i<history.length;i+=2)rows+=`<tr><td>${Math.floor(i/2)+1}.</td><td>${escape(history[i].san)}</td><td>${escape(history[i+1]?.san||'')}</td></tr>`;
    area.innerHTML='<table><thead><tr><th>#</th><th>White</th><th>Black</th></tr></thead><tbody>'+rows+'</tbody></table>';area.scrollTop=area.scrollHeight;
  }
  function renderCaptures(){
    for(const [id,side] of [['computerCaptured',-player],['playerCaptured',player]]){
      const captured=history.filter(x=>x.side===side&&x.move.capture).map(x=>Math.abs(x.move.capture)).sort((a,b)=>C.VAL[a]-C.VAL[b]);
      $(id).textContent=captured.length?captured.map(t=>icons[t]).join(' '):'—';
    }
  }
  function selectSquare(i){
    if(thinking||finished.ended||position.turn!==player||pendingPromotion)return;
    if(selected>=0){const choices=legalMoves.filter(m=>m.from===selected&&m.to===i);if(choices.length){if(choices.length===1)commit(choices[0]);else openPromotion(choices);return;}}
    selected=Math.sign(position.board[i])===player&&selected!==i?i:-1;hint=null;renderBoard();
  }
  function openPromotion(choices){
    pendingPromotion=choices;const dialog=$('promotion');$('promotionChoices').replaceChildren();
    for(const m of choices){const button=document.createElement('button');button.type='button';button.textContent=icons[m.promotion];button.setAttribute('aria-label','Promote to '+C.names[m.promotion]);button.onclick=()=>{pendingPromotion=null;dialog.close();commit(m);};$('promotionChoices').append(button);}
    if(typeof dialog.showModal==='function')dialog.showModal();else {pendingPromotion=null;commit(choices.find(m=>m.promotion===C.Q));}
  }
  function commit(move){
    stopTask();history.push({position,key:C.key(position),move,san:C.san(position,move,legalMoves),side:position.turn});position=C.make(position,move);lastMove=move;selected=-1;hint=null;thinking=false;refresh();advance();
  }
  function undo(){
    if(!history.some(x=>x.side===player))return;stopTask();thinking=false;pendingPromotion=null;if($('promotion').open)$('promotion').close();
    while(history.length){const prior=history.pop();position=prior.position;if(prior.side===player)break;}
    selected=-1;hint=null;lastMove=history.at(-1)?.move||null;refresh();advance();
  }
  function advance(){
    if(finished.ended){$('hints').innerHTML='<div class="coach-empty">Game finished. Start a new game to explore more moves.</div>';return;}
    if(position.turn!==player){
      thinking=true;render();$('hints').innerHTML='<div class="coach-empty">The computer is choosing its move. Your next suggestions will appear afterward.</div>';
      const level=levels[$('difficulty').value];runSearch({maxDepth:level.depth,timeMs:level.time,maxNodes:level.nodes,top:level.top},result=>{
        if(!result.moves.length){thinking=false;refresh();return;}
        const options=result.moves;let pick=options[0];if($('difficulty').value==='easy'){const playable=options.filter(e=>e.score>=options[0].score-180);if(Math.random()<.75&&playable.length>1)pick=playable[Math.floor(Math.random()*playable.length)];}
        thinking=false;commit(pick.move);
      });
    }else{
      thinking=false;$('hints').innerHTML='<div class="coach-empty">Analyzing the position and finding promising moves…</div>';
      setEvaluation(C.evaluate(position,C.W));runSearch({maxDepth:4,timeMs:1450,maxNodes:150000,top:3},renderHints);
    }
  }
  function formatScore(score){if(Math.abs(score)>C.MATE-100)return score>0?'Winning mate':'Losing mate';return (score>0?'+':'')+(score/100).toFixed(2);}
  function setEvaluation(score){const percent=Math.abs(score)>C.MATE-100?(score>0?100:0):50+50*Math.tanh(score/550);$('evalShare').style.width=percent+'%';$('evalText').textContent=Math.abs(score)>C.MATE-100?(score>0?'White mating advantage':'Black mating advantage'):Math.abs(score)<15?'Even · '+(score/100).toFixed(2):(score>0?'White · +':'Black · +')+(Math.abs(score)/100).toFixed(2);}
  function renderHints(result){
    if(position.turn!==player||finished.ended)return;const area=$('hints');area.replaceChildren();if(!result.moves.length){area.textContent='No legal moves.';return;}
    setEvaluation(result.moves[0].score*player);
    for(let i=0;i<result.moves.length;i++){
      const {move,score}=result.moves[i],button=document.createElement('button');button.className='hint-card';button.type='button';
      const notation=C.san(position,move,legalMoves);button.innerHTML=`<div class="hint-title"><span><span class="hint-rank">${i===0?'BEST':'OPTION '+(i+1)}</span><span class="move">${escape(notation)}</span></span><span class="score">${escape(formatScore(score))}</span></div><p>${escape(C.describe(position,move,score))}</p>`;
      button.title=C.square(move.from)+' to '+C.square(move.to);button.onclick=()=>{area.querySelectorAll('button').forEach(el=>el.classList.remove('active'));button.classList.add('active');hint=move;selected=move.from;renderBoard();};area.append(button);
    }
    $('coachFoot').textContent=`Position search: ${result.depth||'static'} ${result.depth===1?'ply':'plies'} · ${result.nodes.toLocaleString()} nodes. Scores are in pawn units from your side; explanations summarize the move's strategic features. These are estimates, not guaranteed optimal moves.`;
  }
  $('newGame').onclick=reset;$('color').onchange=reset;$('difficulty').onchange=()=>{ $('levelNote').textContent=levels[$('difficulty').value].note;render();if(thinking)advance();};$('undo').onclick=undo;$('flip').onclick=()=>{flipped=!flipped;renderBoard();};$('cancelPromotion').onclick=()=>{pendingPromotion=null;$('promotion').close();};$('promotion').addEventListener('cancel',()=>{pendingPromotion=null;});
  reset();
})();
