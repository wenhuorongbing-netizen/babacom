// 画 BabaCom 的表情、贴纸和徽章。用法：node emoji.mjs <输出目录>，每张图存成一个 SVG。
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const G='#E5A50A',K='#1C1712',R='#D9482B',B='#5AA9D6',W='#FAF7F0';
const body=(c=G)=>`<path fill="${c}" d="M104 24a48 48 0 0 1 48 48V213A168 168 0 1 1 288 488H104a48 48 0 0 1-48-48V72a48 48 0 0 1 48-48Z"/>`;
const dot=(x,y,r=26)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${K}"/>`;
const ln=(d,w=26,c=K)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const flame=(t='',c=G)=>`<path ${t} fill="${c}" d="M302 190C308 248 372 276 372 346A82 82 0 0 1 208 346C208 306 232 288 246 260C252 280 264 288 275 286C292 264 284 226 302 190Z"/>`;
const smileEyes=ln('M186 300q32-44 64 0M326 300q32-44 64 0');
// faces, centred on the bowl of the b at 288,320
const F={
 happy:dot(222,290)+dot(354,290)+ln('M216 362q72 70 144 0'),
 laugh:ln('M184 262l58 34l-58 34M392 262l-58 34l58 34')+`<path fill="${K}" d="M206 358h164a82 82 0 0 1-164 0Z"/><path fill="${R}" d="M240 424a60 60 0 0 1 96 0a82 82 0 0 1-96 0Z"/>`,
 cry:ln('M186 280q32 36 64 0M326 280q32 36 64 0')+ln('M226 408q62-60 124 0')+`<path fill="${B}" d="M196 322h44v96a22 22 0 0 1-44 0ZM336 322h44v96a22 22 0 0 1-44 0Z"/>`,
 sleep:ln('M186 296q32 36 64 0M326 296q32 36 64 0')+`<ellipse cx="288" cy="392" rx="26" ry="32" fill="${K}"/>`+ln('M250 44h84l-84 92h84',28,G)+ln('M392 78h56l-56 62h56',22,G),
 speechless:ln('M186 290h64M326 290h64')+ln('M226 390h124')+`<path fill="${B}" d="M430 96c30 48 46 72 46 98a46 46 0 0 1-92 0c0-26 16-50 46-98Z"/>`,
 rage:ln('M178 254l72 40M398 254l-72 40',28)+dot(228,322,24)+dot(348,322,24)+ln('M224 416q64-60 128 0'),
 love:`<g fill="${R}"><path d="M218 346l-52-54a34 34 0 0 1 52-44a34 34 0 0 1 52 44Z"/><path d="M358 346l-52-54a34 34 0 0 1 52-44a34 34 0 0 1 52 44Z"/></g>`+ln('M224 384q64 56 128 0'),
 cool:`<path fill="${K}" d="M140 258h296v26h-8c0 48-26 74-60 74c-38 0-58-26-66-62h-28c-8 36-28 62-66 62c-34 0-60-26-60-74h-8Z"/>`+ln('M240 410q56 34 108-8'),
 smug:smileEyes+ln('M232 380q80 36 122-26'),
 shock:dot(218,282,34)+dot(358,282,34)+`<ellipse cx="288" cy="406" rx="38" ry="48" fill="${K}"/>`,
};
const wrap=s=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${s}</svg>`;
const steam=ln('M250 40q-28 34 0 68t0 60M340 40q-28 34 0 68t0 60',26,R);
const crown=`<path fill="${G}" d="M56 408L28 150l122 92L256 76l106 166l122-92l-28 258Z"/><path fill="${G}" d="M56 432h400v44a16 16 0 0 1-16 16H72a16 16 0 0 1-16-16Z"/>`;
const emoji={
 bb_happy:body()+F.happy, bb_laugh:body()+F.laugh, bb_cry:body()+F.cry, bb_sleep:body()+F.sleep,
 bb_speechless:body()+F.speechless, bb_rage:body('#EE6B47')+F.rage+steam, bb_love:body()+F.love, bb_cool:body()+F.cool,
 bb_smug:body()+F.smug, bb_shock:body()+F.shock,
 bb_fire:flame('transform="translate(-324 -362) scale(2)"')+`<path transform="translate(-121 2) scale(1.3)" fill="${W}" d="M302 230c4 30 34 50 34 82a46 46 0 0 1-92 0c0-24 14-34 22-50c4 12 10 16 16 15c10-13 12-30 20-47Z"/>`,
 bb_melon:`<g transform="translate(0 8)"><path fill="#3E8E4E" d="M20 150a236 236 0 0 0 472 0Z"/><path fill="${W}" d="M54 150a202 202 0 0 0 404 0Z"/><path fill="${R}" d="M78 150a178 178 0 0 0 356 0Z"/>`+[[170,200],[256,200],[342,200],[213,262],[299,262]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="13" ry="20" fill="${K}"/>`).join('')+'</g>',
};
// stickers: the b character plus two or three big words
const say=(face,words,extra='',c=G)=>`<g transform="translate(96 0) scale(.62)">${body(c)}${face}${extra}</g><text x="256" y="466" text-anchor="middle" font-family="Noto Sans SC" font-weight="900" font-size="${words.length>4?92:120}" fill="${G}" stroke="${K}" stroke-width="22" stroke-linejoin="round" paint-order="stroke">${words}</text>`;
const sticker={
 '开黑吗':say(F.happy,'开黑吗'), '来了来了':say(F.laugh,'来了来了'), '等我五分钟':say(F.speechless,'等我五分钟'),
 '稳了':say(F.cool,'稳了'), '寄了':say(F.cry,'寄了'), '晚安':say(F.sleep,'晚安'),
};
const badge={ '元老':wrap(body()+flame()).replace(`fill="${G}" d="M302`,`fill="${K}" d="M302`), '开黑王':wrap(crown) };
const all={...badge};
for(const [k,v] of Object.entries({...emoji,...sticker})) all[k]=wrap(v);
const out=process.argv[2];
if(!out) throw new Error('用法：node emoji.mjs <输出目录>');
mkdirSync(out,{recursive:true});
for(const [k,v] of Object.entries(all)) writeFileSync(join(out,k+'.svg'),v+'\n');
