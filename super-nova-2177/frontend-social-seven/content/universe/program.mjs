// A starter program, editable in the very same guest API as model output.
export const starter = `// Starcatcher · steer the folded kite through the shards
let score = 0, px, py;
const stars = Array.from({length: 115}, () =>
  [Math.random()*2-1, Math.random()*2-1, Math.random()]);
function frame({w,h,t,dt,x,y,keys}) {
  clear("#08081c");
  photo(0,0,w,h);
  rect(0,0,w,h,"#08081c9c");
  const scale = Math.min(w,h);
  px ??= w/2;
  py ??= h*.6;
  const keyboard = keys.ArrowRight || keys.ArrowLeft || keys.ArrowUp || keys.ArrowDown;
  px += keyboard ? 320*dt*((keys.ArrowRight||0)-(keys.ArrowLeft||0)) : (x-px)*.18;
  py += keyboard ? 320*dt*((keys.ArrowDown||0)-(keys.ArrowUp||0)) : (y-py)*.18;
  px = Math.min(w-18,Math.max(18,px));
  py = Math.min(h-82,Math.max(82,py));
  const cx = w*.5+Math.sin(t*.65)*w*.16, cy = h*.43;
  for(let i=12;i>0;i--) circle(cx,cy,i*scale*.028,"#534afa0d");
  circle(cx,cy,scale*.088,"#ff68aa");
  circle(cx,cy,scale*.078,"#08081c");
  for(let i=0;i<50;i++){
    const a=i*.126+t*.28, u=Math.cos(a), v=Math.sin(a);
    const k=scale*(.16+.03*Math.sin(a*6+t));
    const X=cx+u*k, Y=cy+v*k*.38+u*k*.36;
    const glow = i%4===0?"#ffba76":"#ff409966";
    line(X,Y,X-v*scale*.06,Y+u*scale*.015,1+i%3,glow);
  }
  for(const s of stars) {
    const z = .12+(s[2]+t*.22)%1;
    const a = s[0]*8+t*.18, r = scale*z*z*(.68+Math.abs(s[1]));
    const X = cx+Math.cos(a)*r, Y = cy+Math.sin(a)*r;
    const d = z*z*8;
    const gold = s[1]>.65;
    if(gold && Math.hypot(X-px,Y-py)<27) { score++; s[2] += 1.13-z; }
    tri(X-d,Y,X,Y-d,X+d,Y+d,gold?"#ffea68":"#8edcff");
    tri(X-d,Y,X+d,Y+d,X-d,Y+d,gold?"#ff8060":"#a378ff");
  }
  for(let j=1;j<13;j++){
    const u=j/13, D=Math.sin(t*8-u*5)*6*u;
    tri(px+D-6+u*6,py+j*4,px+D+6-u*6,py+j*4,px+D,py+j*4+6,j<5?"#ffd797":"#fa5d8977");
  }
  tri(px,py-23,px-27,py+9,px,py+4,"#44f7de");
  tri(px,py-23,px+27,py+9,px,py+4,"#ff529a");
  tri(px,py-23,px+5,py+7,px-5,py+7,"#fffcf2");
  text("Gold shards  "+score,w/2,102,17,"#fff8ee");
}`;

const number = (n) => Number.isFinite(n) && Math.abs(n) <= 16000;
const validColor = (c) => typeof c === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c);
// Interpret a small, bounded drawing protocol. Guest values are never DOM or CSS.
export function paint(ctx, commands, width, height, image) {
  if (!Array.isArray(commands) || commands.length > 600) throw new Error("Invalid drawing commands.");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const command of commands) {
    if (!Array.isArray(command) || command.length > 8) continue;
    const [op, ...args] = command;
    if (op === "photo") {
      if ((image?.naturalWidth ?? image?.width) && args.length === 4 && args.every(number)) ctx.drawImage(image, ...args);
      continue;
    }
    const color = args.pop();
    if (!validColor(color)) continue;
    ctx.fillStyle = color;
    if (op === "text") {
      const [message, x, y, size] = args;
      if (typeof message !== "string" || ![x, y, size].every(number)) continue;
      ctx.font = Math.min(96, Math.max(6, size)) + "px system-ui";
      ctx.fillText(message.slice(0, 150), x, y);
      continue;
    }
    if (!args.every(number)) continue;
    const [x, y, a, b, c, d] = args;
    if (op === "clear") ctx.fillRect(0, 0, width, height);
    if (op === "rect" && args.length === 4) ctx.fillRect(x, y, a, b);
    if (op === "circle" && args.length === 3 && a > 0) {
      ctx.beginPath();
      ctx.arc(x, y, a, 0, Math.PI * 2);
      ctx.fill();
    }
    if (op === "line" && args.length === 5) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.min(Math.max(c, 0.5), 80);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    }
    if (op === "tri" && args.length === 6) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.lineTo(c, d);
      ctx.fill();
    }
  }
}
