// 原创示范《过桥的风》。仅使用 Node 标准库。输出可编辑的曲谱 JSON。
const melody = (notes, unit=480) => notes.map((pitch,j)=>pitch ? {at:j*unit,pitch,dur:unit,velocity:j?83:95} : {at:j*unit,rest:true,dur:unit})
const pick = strings => strings.map(([string,fret],i)=>({at:i*240,string,fret,dur:Math.min(650,1920-i*240),velocity:i%4?74:99}))
const broken = {
  C:[[5,3],[3,0],[2,1],[3,0],[1,0],[3,0],[2,1],[3,0]],
  G:[[6,3],[3,0],[2,0],[3,0],[1,3],[3,0],[2,0],[3,0]],
  Am:[[5,0],[3,2],[2,1],[3,2],[1,0],[3,2],[2,1],[3,2]],
  Fmaj7:[[4,3],[3,2],[2,1],[3,2],[1,0],[3,2],[2,1],[3,2]],
}
const patterns = {
  '木桥扫弦': { guitar: [[0,'D'],[480,'d'],[720,'u'],[1080,'x'],[1200,'u'],[1440,'d'],[1680,'u']].map(([at,stroke])=>({at,stroke,dur:Math.min(420,1920-at)})),
    drums:[[0,0],[0,2],[240,2],[480,1],[480,2],[720,2],[840,0],[960,0],[960,2],[1200,2],[1440,1],[1440,4],[1680,3]].map(([at,hit])=>({at,hit,velocity:at%480?65:98})) },
}
const bars=[]
for(const [chords,guitar] of Object.entries(broken)) patterns[chords+' 分解']={guitar:pick(guitar)}
for (const chords of ['C','G','Am','Fmaj7']) bars.push({section:'前奏',chords,pattern:chords+' 分解',drums:[],bass:[]})
const verse=[
  ['C','我把黄昏',[64,67,69,67]],['G','揣进口袋',[62,64,67,0]],
  ['Am','沿着河岸',[64,69,72,71]],['Fmaj7','慢慢走来',[69,67,65,0]],
  ['C','桥下灯光',[64,67,72,69]],['G','轻轻摇摆',[67,66,67,0]],
  ['Am','你听见吗',[69,72,71,69]],['G','风在等待',[67,69,71,0]],
]
verse.forEach(([chords,lyric,tones],i)=>bars.push({section:i<6?'主歌':'预副歌',chords,lyric,pattern:chords+' 分解',
  melody:melody(tones), drums:[{at:0,hit:0},{at:480,hit:2},{at:960,hit:0},{at:1440,hit:1}]}))
const chorus=[
  ['Fmaj7','风吹过桥',[72,72,69,67]],['G','吹亮街角',[71,69,67,0]],
  ['C','把每一步',[72,71,69,67]],['Am','唱成歌谣',[64,67,69,0]],
  ['Fmaj7','别怕路远',[69,72,74,72]],['G','星星会到',[71,69,67,0]],
]
for(const [chords,lyric,notes] of chorus) bars.push({section:'副歌',chords,lyric,pattern:'木桥扫弦',melody:melody(notes)})
const solo=[
  ['Am',[[2,1],[2,3],[1,0],[1,3],[1,5],[1,3],[1,0],[2,3]]],
  ['Fmaj7',[[1,1],[1,0],[2,3],[2,1],[3,2],[2,1],[2,3],[1,1]]],
  ['C',[[1,0],[1,3],[1,5],[1,8],[1,7],[1,5],[1,3],[1,0]]],
  ['G',[[2,3],[3,0],[2,0],[2,3],[1,3],[1,1],[1,0],[2,3]]],
]
for(const [chords,tab] of solo) bars.push({section:'间奏',chords,guitar:pick(tab).map(n=>({...n,dur:230})),melody:[]})
bars.push({section:'尾奏',bpm:80,chords:[{at:0,name:'Fmaj7'},{at:960,name:'G'}],guitar:[0,160,320,480,960,1440].map((at,i)=>({at,dur:360,stroke:i===0?'r':i===4?'D':'d'})),drums:[]})
bars.push({section:'尾奏',bpm:72,chords:'C',guitar:[{at:0,stroke:'D',dur:1920}],melody:[{at:0,dur:1800,pitch:72,velocity:78}],drums:[],bass:[{at:0,pitch:36,dur:1440}]})
const spec={title:'过桥的风',artist:'吉他很 OK · 原创示范',key:'C',capo:0,ppq:480,bpm:88,meter:'4/4',style:'经典民谣',
  sources:['原创歌词、旋律及指法，主歌分解，副歌切分扫弦，间奏独奏。','未写入的伴奏由经典民谣模板生成。'],
  practice:{level:'进阶入门',bpm:64,focus:[13,19,21,23],loop:[19,22]},patterns,bars}
if(require.main===module) console.log(JSON.stringify(spec,null,2))
module.exports=spec
