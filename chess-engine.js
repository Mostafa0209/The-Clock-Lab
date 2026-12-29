(function (root) {
  'use strict';

  const W = 1, B = -1, P = 1, N = 2, BI = 3, R = 4, Q = 5, K = 6;
  const VAL = [0, 100, 320, 335, 500, 930, 0];
  const KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const BISHOP = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const ROOK = [[-1,0],[1,0],[0,-1],[0,1]];
  const KING = [...BISHOP, ...ROOK];
  const FILES = 'abcdefgh';
  const names = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const letter = ['', '', 'N', 'B', 'R', 'Q', 'K'];
  const inside = (r,c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const row = i => i >> 3, col = i => i & 7;
  const sign = n => Math.sign(n);
  const square = i => FILES[col(i)] + (8-row(i));
  const parseSquare = s => /^[a-h][1-8]$/.test(s) ? (8-Number(s[1]))*8+FILES.indexOf(s[0]) : -1;

  function initial() { return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); }
  function fromFEN(fen) {
    const [placement, turn, rights, ep, half='0', full='1'] = fen.trim().split(/\s+/);
    const board = [];
    for (const ch of placement) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) { for (let i=0;i<Number(ch);i++) board.push(0); }
      else { const type = ' pnbrqk'.indexOf(ch.toLowerCase()); const mapping = [0,P,N,BI,R,Q,K]; board.push(mapping[type] * (ch === ch.toUpperCase() ? W : B)); }
    }
    if (board.length !== 64 || !board.includes(K) || !board.includes(-K)) throw Error('Invalid chess position');
    return {board, turn:turn==='b'?B:W, castle:(rights.includes('K')?1:0)|(rights.includes('Q')?2:0)|(rights.includes('k')?4:0)|(rights.includes('q')?8:0), ep:ep==='-'?-1:parseSquare(ep), half:Number(half), full:Number(full)};
  }
  function attacked(s, target, by) {
    const b=s.board, r=row(target), c=col(target);
    const pawnRow=r+by;
    for(const dc of [-1,1]) if(inside(pawnRow,c+dc)&&b[pawnRow*8+c+dc]===by*P) return true;
    for(const [dr,dc] of KNIGHT) if(inside(r+dr,c+dc)&&b[(r+dr)*8+c+dc]===by*N) return true;
    for(const [dr,dc] of KING) {
      let rr=r+dr, cc=c+dc, distance=1;
      while(inside(rr,cc)) {
        const p=b[rr*8+cc];
        if(p) {
          if(sign(p)===by && (Math.abs(p)===Q || (distance===1&&Math.abs(p)===K) || (dr&&dc?Math.abs(p)===BI:Math.abs(p)===R))) return true;
          break;
        }
        rr+=dr;cc+=dc;distance++;
      }
    }
    return false;
  }
  function inCheck(s, side=s.turn) { const i=s.board.indexOf(side*K); return i<0 || attacked(s,i,-side); }
  function pseudo(s, capturesOnly=false) {
    const moves=[], {board:b,turn:t}=s;
    const push=(from,to,extra={})=> { if (Math.abs(b[to])===K) return; moves.push({from,to,piece:b[from],capture:b[to]||0,...extra}); };
    const pawnPush=(from,to,extra)=>{ if(row(to)===(t===W?0:7)){for(const promotion of [Q,R,BI,N]) push(from,to,{...extra,promotion});}else push(from,to,extra); };
    for(let i=0;i<64;i++) {
      if(sign(b[i])!==t) continue;
      const type=Math.abs(b[i]), r=row(i), c=col(i);
      if(type===P) {
        const nr=r-t, promotionRank=t===W?0:7;
        if(inside(nr,c)&&!b[nr*8+c]) {
          if(!capturesOnly||nr===promotionRank) pawnPush(i,nr*8+c,{});
          if(!capturesOnly&&r===(t===W?6:1)&&!b[(r-2*t)*8+c]) push(i,(r-2*t)*8+c,{double:true});
        }
        for(const dc of [-1,1]) if(inside(nr,c+dc)) {
          const to=nr*8+c+dc;
          if(b[to]&&sign(b[to])===-t) pawnPush(i,to,{});
          else if(to===s.ep&&b[r*8+c+dc]===-t*P) pawnPush(i,to,{ep:true,capture:-t*P});
        }
      } else if(type===N||type===K) {
        for(const [dr,dc] of type===N?KNIGHT:KING) if(inside(r+dr,c+dc)) {
          const to=(r+dr)*8+c+dc;
          if(sign(b[to])!==t&&(!capturesOnly||b[to])) push(i,to);
        }
        if(type===K&&!capturesOnly&&!inCheck(s,t)) {
          const base=t===W?56:0, mask=t===W?1:4;
          if(i===base+4) {
            if((s.castle&mask)&&b[base+7]===t*R&&!b[base+5]&&!b[base+6]&&!attacked(s,base+5,-t)&&!attacked(s,base+6,-t)) push(i,base+6,{castle:'K'});
            if((s.castle&(mask*2))&&b[base]===t*R&&!b[base+1]&&!b[base+2]&&!b[base+3]&&!attacked(s,base+3,-t)&&!attacked(s,base+2,-t)) push(i,base+2,{castle:'Q'});
          }
        }
      } else {
        const dirs=type===BI?BISHOP:type===R?ROOK:KING;
        for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;while(inside(rr,cc)){
          const to=rr*8+cc;
          if(b[to]) {if(sign(b[to])===-t) push(i,to);break;}
          if(!capturesOnly) push(i,to);
          rr+=dr;cc+=dc;
        }}
      }
    }
    return moves;
  }
  function make(s,m) {
    const board=s.board.slice(), t=s.turn, type=Math.abs(m.piece);
    board[m.from]=0;board[m.to]=m.promotion?t*m.promotion:m.piece;
    if(m.ep) board[m.to+8*t]=0;
    if(m.castle){const base=t===W?56:0;const from=base+(m.castle==='K'?7:0),to=base+(m.castle==='K'?5:3);board[to]=board[from];board[from]=0;}
    let rights=s.castle;
    if(type===K) rights&=t===W?~3:~12;
    if(m.from===63||m.to===63)rights&=~1;
    if(m.from===56||m.to===56)rights&=~2;
    if(m.from===7||m.to===7)rights&=~4;
    if(m.from===0||m.to===0)rights&=~8;
    return {board,turn:-t,castle:rights,ep:m.double?(m.from+m.to)/2:-1,half:type===P||m.capture?0:s.half+1,full:s.full+(t===B?1:0)};
  }
  function legal(s,capturesOnly=false) { return pseudo(s,capturesOnly).filter(m=>!inCheck(make(s,m),s.turn)); }
  function insufficient(s){
    const nonKings=s.board.map((p,i)=>({p,i})).filter(({p})=>p&&Math.abs(p)!==K);
    if(!nonKings.length)return true;
    if(nonKings.length===1)return [N,BI].includes(Math.abs(nonKings[0].p));
    return nonKings.every(({p})=>Math.abs(p)===BI)&&nonKings.every(({i})=>(row(i)+col(i))%2===(row(nonKings[0].i)+col(nonKings[0].i))%2);
  }
  function key(s){return s.board.join(',')+'|'+s.turn+'|'+s.castle+'|'+(s.ep>=0&&legal(s,true).some(m=>m.ep)?s.ep:-1);}
  function outcome(s,repeat=1){ const moves=legal(s); if(!moves.length)return inCheck(s)?{ended:true,winner:-s.turn,label:'Checkmate'}:{ended:true,winner:0,label:'Stalemate'};if(insufficient(s))return {ended:true,winner:0,label:'Draw · insufficient material'};if(s.half>=100)return {ended:true,winner:0,label:'Draw · 50-move rule'};if(repeat>=3)return {ended:true,winner:0,label:'Draw · threefold repetition'};return {ended:false,check:inCheck(s)}; }
  function san(s,m,all=legal(s)){
    let text=m.castle?(m.castle==='K'?'O-O':'O-O-O'):'';
    if(!m.castle){const type=Math.abs(m.piece);text=letter[type];if(type===P&&m.capture)text=FILES[col(m.from)];if(type!==P){const same=all.filter(x=>x.from!==m.from&&x.to===m.to&&x.piece===m.piece);if(same.length){if(!same.some(x=>col(x.from)===col(m.from)))text+=FILES[col(m.from)];else if(!same.some(x=>row(x.from)===row(m.from)))text+=8-row(m.from);else text+=square(m.from);}}if(m.capture)text+='x';text+=square(m.to);if(m.promotion)text+='='+letter[m.promotion];}
    const after=make(s,m);if(inCheck(after))text+=legal(after).length?'+':'#';return text;
  }
  const center=(r,c)=>(3.5-Math.abs(r-3.5))+(3.5-Math.abs(c-3.5));
  function evaluate(s,side=W){
    const b=s.board; let score=0, nonPawn=0;
    for(const p of b)if(p&&Math.abs(p)>P&&Math.abs(p)<K)nonPawn+=VAL[Math.abs(p)];
    const endgame=nonPawn<2200;
    let bishopW=0,bishopB=0;
    for(let i=0;i<64;i++){
      const p=b[i];if(!p)continue;
      const t=sign(p),type=Math.abs(p),r=row(i),c=col(i),advance=t===W?6-r:r-1,central=center(r,c);let bonus=0;
      if(type===P){bonus=advance*8+central*2; if((c===3||c===4)&&advance>0)bonus+=12;}
      if(type===N)bonus=central*14-((r===0||r===7||c===0||c===7)?14:0);
      if(type===BI){bonus=central*7+(advance>0?8:0);if(t===W)bishopW++;else bishopB++;}
      if(type===R){bonus=central*2+((t===W?r===1:r===6)?8:0);let ownPawn=false;for(let rr=0;rr<8;rr++)if(b[rr*8+c]===t*P)ownPawn=true;if(!ownPawn)bonus+=17;}
      if(type===Q)bonus=central*3;
      if(type===K){ if(endgame)bonus=central*11; else {const home=t===W?7:0;bonus=(r===home&&(c===6||c===2)?35:0)-Math.abs(r-home)*18-central*5;for(const dc of [-1,0,1])if(inside(r-t,c+dc)&&b[(r-t)*8+c+dc]===t*P)bonus+=10;} }
      score+=t*(VAL[type]+bonus);
    }
    if(bishopW>=2)score+=25;if(bishopB>=2)score-=25;
    return score*side;
  }
  function moveOrder(m){return (m.capture?10000+10*VAL[Math.abs(m.capture)]-VAL[Math.abs(m.piece)]:0)+(m.promotion?8000+VAL[m.promotion]:0)+(m.castle?300:0)+center(row(m.to),col(m.to))*4;}
  const MATE=100000, INF=1000000;
  function analyze(s,{maxDepth=4,timeMs=850,maxNodes=160000,top=3}={}){
    let nodes=0; const deadline=Date.now()+timeMs; const stop={};
    function checkBudget(){if(++nodes>maxNodes||((nodes&127)===0&&Date.now()>deadline))throw stop;}
    function search(pos,depth,alpha,beta,ply){
      checkBudget();
      const moves=legal(pos);if(!moves.length)return inCheck(pos)?-MATE+ply:0;
      if(pos.half>=100||insufficient(pos))return 0;
      if(depth<=0){
        return quiescence(pos,alpha,beta,ply,2,moves);
      }
      moves.sort((a,b)=>moveOrder(b)-moveOrder(a));let best=-INF;
      for(const m of moves){const score=-search(make(pos,m),depth-1,-beta,-alpha,ply+1);if(score>best)best=score;if(score>alpha)alpha=score;if(alpha>=beta)break;}return best;
    }
    function quiescence(pos,alpha,beta,ply,left,known){
      checkBudget(); const checked=inCheck(pos);const moves=known||legal(pos);if(!moves.length)return checked?-MATE+ply:0;
      if(pos.half>=100||insufficient(pos))return 0;
      const stand=evaluate(pos,pos.turn);if(left<=0)return stand;
      if(!checked){if(stand>=beta)return stand;if(stand>alpha)alpha=stand;}
      const captures=(checked?moves:moves.filter(m=>m.capture||m.promotion)).sort((a,b)=>moveOrder(b)-moveOrder(a));let best=checked?-INF:stand;
      for(const m of captures){const score=-quiescence(make(pos,m),-beta,-alpha,ply+1,left-1);if(score>best)best=score;if(score>alpha)alpha=score;if(alpha>=beta)break;}return best;
    }
    const root=legal(s);if(!root.length)return {moves:[],depth:0,nodes};
    let ranked=root.map(move=>({move,score:evaluate(make(s,move),s.turn)})).sort((a,b)=>b.score-a.score);let done=0;
    for(let depth=1;depth<=maxDepth;depth++){
      try{const current=[];let rootBest=-INF;for(const entry of ranked){if(Date.now()>deadline)throw stop;const score=-search(make(s,entry.move),depth-1,-INF,top===1?-rootBest:INF,1);current.push({move:entry.move,score});if(score>rootBest)rootBest=score;}ranked=current.sort((a,b)=>b.score-a.score);done=depth;if(Math.abs(ranked[0].score)>MATE-100)break;}catch(e){if(e!==stop)throw e;break;}
    }
    return {moves:ranked.slice(0,top),depth:done,nodes};
  }
  function describe(s,m,score){
    const next=make(s,m),type=Math.abs(m.piece),name=names[type],reasons=[];
    if(Number.isFinite(score)&&score>MATE-100)reasons.push('The search finds a forced mating sequence if the opponent plays their best defense.');
    else if(inCheck(next))reasons.push('It gives check, forcing the opponent to respond to the threat against their king.');
    if(m.castle)reasons.push('Castling improves king safety and brings a rook closer to the center.');
    if(m.promotion)reasons.push(`Promotes the pawn to a ${names[m.promotion]}, increasing your material.`);
    if(m.capture)reasons.push(`Captures ${m.ep?'a pawn en passant':'the opposing '+names[Math.abs(m.capture)]}.`);
    if(type===P&&[3,4].includes(col(m.to))&&!m.capture)reasons.push('Advances a central pawn to claim space and open lines for your pieces.');
    if([N,BI].includes(type)&&row(m.from)===(s.turn===W?7:0))reasons.push(`Develops your ${name} off its starting rank and prepares your pieces for the middlegame.`);
    if(type===K&&inCheck(s)&&!m.castle)reasons.push('Moves the king out of check into a legal square.');
    if(center(row(m.to),col(m.to))-center(row(m.from),col(m.from))>1.5&&[N,BI,Q].includes(type))reasons.push(`Improves the ${name}'s central activity.`);
    if(!reasons.length)reasons.push(`Repositions the ${name} from ${square(m.from)} to ${square(m.to)}; the search favors the resulting position against likely replies.`);
    if(reasons.length===1&&!m.castle&&!m.promotion)reasons.push('The evaluation also considers material, piece activity and king safety.');
    return reasons.slice(0,2).join(' ');
  }
  const API={W,B,P,N,BI,R,Q,K,VAL,names,square,parseSquare,initial,fromFEN,attacked,inCheck,legal,make,key,outcome,san,evaluate,analyze,describe,MATE};
  if(typeof module==='object'&&module.exports)module.exports=API;else root.ClockChess=API;
})(typeof self!=='undefined'?self:globalThis);
