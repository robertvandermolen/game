// The approved overhead venues. Seat positions and fill order stay fixed while
// pricing changes. Repaint only the seats crossing the current attendance mark.
import { contrastRatio, DEFAULT_COLORS } from "./branding.js?v=20261221-week2";
import { sportFamily } from "./catalog.js?v=20261221-week2";

const empty = "#344c64", white = "#fffdf0", tau = Math.PI * 2;
function shade(color, target, amount) {
  const channel = i => parseInt(color.slice(i, i+2), 16);
  return "#" + [1,3,5].map(i => Math.round(channel(i)*(1-amount) + target*amount).toString(16).padStart(2,"0")).join("");
}
function contrast(color, background, target, threshold) {
  for (let i=0; i<=20; i++) {
    const next = shade(color,target,i/20);
    if (contrastRatio(next,background) >= threshold) return next;
  }
  return shade(color,target,1);
}
export function venuePalette({primaryColor:primary,secondaryColor:secondary}) {
  const main = primary || DEFAULT_COLORS.primaryColor;
  const trim = secondary || DEFAULT_COLORS.secondaryColor;
  const light = contrast(trim,empty,255,4.3);
  return {empty, seats:[shade(light,255,.45),light,contrast(main,empty,255,3.05)],
    paint:contrast(main,white,0,4.5), accent:contrast(trim,white,0,3)};
}

// Concentric decks with radial aisles. Staggering the stable seat order gives
// the lower rows a head start without filling every section at the same rate.
export function seating(sport) {
  const kind = sportFamily(sport);
  const diamond = kind==="baseball" || kind==="softball";
  const indoor = kind==="basketball" || kind==="volleyball";
  const width = diamond?392:indoor?420:482, height = diamond?266:indoor?228:242;
  const radius = diamond?124:indoor?42:31;
  const ax=width/2-radius, ay=height/2-radius, seats=[];
  let seed=73467;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function run(len,n,fn) {
    const count=Math.max(2,Math.floor((len/n-8)/6.15));
    for(let j=0;j<n;j++) for(let i=0;i<count;i++)
      fn((j+(i+.5)/count*(1-8*n/len)+4*n/len)*len/n);
  }
  for(let row=0;row<12;row++){
    const d=11+row*6.35+(row>=6?6:0), r=radius+d, X=width/2+d, Y=height/2+d;
    if(Y>198)continue;
    for(const sign of [1,-1]){
      function put(x,y,t){
        const key=.056*row+.94*rnd(), pick=rnd();
        seats.push({x:375+sign*x,y:210+sign*y,a:2*Math.cos(t),b:2*Math.sin(t),
          key,color:pick<.16?0:pick<.57?1:2});
      }
      run(ax*2,diamond?3:6,u=>put(u-ax,-Y,0));
      run(ay*2,diamond?1:3,u=>put(X,u-ay,Math.PI/2));
      for(const corner of [0,1]){
        run(r*Math.PI/2,diamond?4:2,u=>{
          const a=(corner-1)*Math.PI/2+u/r;
          put(ax+r*Math.cos(a),(corner?ay:-ay)+r*Math.sin(a),a+Math.PI/2);
        });
      }
    }
  }
  seats.sort((a,b)=>a.key-b.key);
  const floorSeed=seed;
  return {width,height,radius,seats,kind,texture:()=>{seed=floorSeed;return rnd;}};
}

function surface(c,{width:w,height:h,radius,kind,texture},nickname,{paint,accent},image) {
  function rect(x,y,w,h,col,r=0,border="",lw=1.4){
    c.beginPath();c.roundRect(x,y,w,h,r);
    if(col){c.fillStyle=col;c.fill();}
    if(border){c.strokeStyle=border;c.lineWidth=lw;c.stroke();}
  }
  function arc(x,y,r,col="",line="",a=0,b=tau,lw=1.5){
    c.beginPath();c.arc(x,y,r,a,b);
    if(col){c.fillStyle=col;c.fill();}
    if(line){c.strokeStyle=line;c.lineWidth=lw;c.stroke();}
  }
  function path(points,col,lw=1.4,fill=""){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.fillStyle=fill;c.fill();}
    if(col){c.strokeStyle=col;c.lineWidth=lw;c.stroke();}
  }
  function label(s,x,y,size,col=white,rot=0){
    c.save();c.translate(x,y);c.rotate(rot);c.font="900 "+size+"px Arial";c.fillStyle=col;
    c.textAlign="center";c.textBaseline="middle";c.fillText(s,0,0,162);c.restore();
  }
  function logo(size){
    if(image)c.drawImage(image,-size/2,-size/2,size,size);
  }
  function side(fn){for(let i=0;i<2;i++){c.save();c.rotate(Math.PI*i);fn();c.restore();}}
  function turf(w,h,n){
    for(let i=0;i<n;i++)rect(-w/2+i*w/n,-h/2,w/n+.3,h,i%2?"#298463":"#247959");
  }
  const club=Array.from(nickname.toUpperCase()).join(nickname.length>12?"":" ");
  c.save();c.setTransform(2,0,0,2,750,420);
  c.shadowColor="#000";c.shadowBlur=22;
  rect(-w/2-14,-h/2-14,w+28,h+28,"#162e43",radius+14,"#58728a",2);
  c.shadowBlur=0;
  c.beginPath();c.roundRect(-w/2,-h/2,w,h,radius);c.clip();
  if(kind==="basketball"){
    const rnd=texture();
    rect(-210,-114,420,228,paint);rect(-185,-98,370,196,"#daaa72");
    for(let i=0;i<39;i++){
      for(let x=-185-rnd()*50;x<185;x+=56){
        const left=Math.max(-185,x);
        rect(left,-98+i*5,Math.min(x+55.5,185)-left,4.65,"rgba(255,242,201,"+rnd()*.38+")");
      }
    }
    rect(-185,-98,370,196,"",0,white,2);path([[0,-98],[0,98]],white);
    arc(0,0,26,"#f4d09c",white);logo(45);
    side(()=>{
      label(club,198,0,12,white,Math.PI/2);
      rect(110,-26,75,52,paint,0,white);arc(110,0,24,"",white);
      arc(164,0,87,"",white,Math.PI*.5+.26,Math.PI*1.5-.26,2);
      for(const s of [-1,1]){
        path([[141,s*84],[185,s*84]],white,2);
        for(const x of [126,140,154])rect(x,26*s-2,2,5,white);
      }
      path([[170,-12],[170,12]],white,3);arc(164,0,5,white,"#d45224",0,tau,2.4);
    });
  }else if(kind==="volleyball"){
    rect(-210,-114,420,228,accent);rect(-164,-82,328,164,"#ef995f",0,white,2);
    side(()=>{
      rect(0,-81,55,162,"#f4b477");path([[55,-82],[55,82]],white,2);
      label(club,186,0,12,white,Math.PI/2);c.translate(109,0);logo(44);
    });
    rect(-3,-93,6,186,"#1c3a54");
    for(let y=-92;y<93;y+=4)rect(-3,y,6,1,"#b8dfe5");
    path([[0,-95],[0,95]],white,1.4);for(const y of [-94,94])arc(0,y,5,paint,white);
  }else if(kind==="football"){
    turf(444,198,24);rect(-222,-99,444,198,"",0,white,2);
    side(()=>{
      rect(185,-98,36,196,paint);label(club,203,0,16,white,Math.PI/2);
      for(let i=1;i<=10;i++){
        const x=i*18.5;path([[x,-99],[x,99]],white,i===10?2:1);
        if(i%2===0&&i<10){label(50-i*5,x,72,12);label(50-i*5,x,-72,12,white,Math.PI);}
      }
      for(let j=1;j<50;j++)if(j%5)for(const y of [-95,-24,24,95])rect(j*3.7,y-2,.86,4,white);
      path([[215,-16],[225,-16],[225,16],[215,16]],"#ffdb66",2);
    });
    path([[0,-99],[0,99]],white);logo(51);
  }else if(kind==="soccer"){
    turf(482,242,14);rect(-201,-109,402,218,"",0,white,2);
    c.save();c.globalAlpha=.6;logo(45);c.restore();
    path([[0,-109],[0,109]],white);arc(0,0,31,"",white);arc(0,0,2.6,white);
    side(()=>{
      rect(143,-66,58,132,"",0,white);rect(182,-32,19,64,"",0,white);arc(162,0,2.4,white);
      arc(162,0,30,"",white,Math.PI-.88,Math.PI+.88);
      rect(201,-15,12,30,"#ffffff4d",0,white);for(let y=-12;y<15;y+=4)rect(201,y,12,.6,white);
      for(const s of [-1,1])arc(201,s*109,7,"",white,s>0?Math.PI:Math.PI/2,s>0?1.5*Math.PI:Math.PI);
    });
  }else{
    rect(-200,-140,400,280,"#163f42");c.translate(0,106);
    const soft=kind==="softball",u=soft?58:51;
    function fan(rad,color){
      c.beginPath();c.moveTo(0,0);c.arc(0,0,rad,-Math.PI*.75,-Math.PI*.25);
      c.closePath();c.fillStyle=color;c.fill();
    }
    c.save();fan(226,"#ba7750");fan(215,"#267d58");c.clip();
    for(let i=0;i<10;i++)arc(0,0,15+i*24,"","rgba(140,218,158,.14)",0,tau,12);
    c.restore();
    fan(u*2.48,"#c98757");arc(0,0,16,"#c98757");
    if(!soft)path([[0,-11],[u-11,-u],[0,-2*u+11],[-u+11,-u],[0,-11]],"",1,"#36865b");
    path([[-160,-160],[0,0],[160,-160]],white,1.7);
    for(const s of [-1,1]){
      arc(160*s,-160,3,"#ffdb49");rect(83*s-22,-53,44,9,paint,3);rect(83*s-20,-53,40,3,accent);
    }
    for(const [x,y] of [[-u,-u],[0,-2*u],[u,-u]]){
      c.save();c.translate(x,y);c.rotate(Math.PI/4);rect(-4,-4,8,8,white);c.restore();
    }
    arc(0,-u,10,"#d79667",soft?white:"");rect(-4,-u-1,8,2,white);
    path([[-4,-4],[4,-4],[4,1],[0,5],[-4,1]],"",1,white);
    label(soft?"220":"400",0,-230,9);label(club,0,-181,12,"#ffffffd4");
  }
  c.restore();
}

export function createVenue(canvas,sport,team,image) {
  const ctx=canvas.getContext("2d"), layout=seating(sport), {seats}=layout;
  const palette=venuePalette(team), nickname=team.nickname || team.name;
  let previous=0;
  function drawSeat(i,filled) {
    const {a,b,x,y,color}=seats[i];
    ctx.setTransform(a,b,-b,a,2*x,2*y);
    // Remove the previous outline too, including subpixel edges, so repeated
    // fills and reversals never build up a bright fringe on an empty seat.
    ctx.clearRect(-2.85,-2.65,5.7,5.3);
    ctx.fillStyle=filled?palette.seats[color]:palette.empty;
    ctx.fillRect(-2.18,-1.94,4.36,3.88);
  }
  function brand(logo) {
    // Reproduce the same hardwood plank texture after asynchronous logo load.
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    surface(ctx,layout,nickname,palette,logo);
    for(let i=0;i<seats.length;i++)drawSeat(i,i<previous);
  }
  brand(image);
  function paint(ratio) {
    const count=Math.round(Math.max(0,Math.min(1,ratio))*seats.length);
    for(let i=Math.min(count,previous);i<Math.max(count,previous);i++)drawSeat(i,i<count);
    previous=count;
    return count;
  }
  return {paint,brand,palette};
}
