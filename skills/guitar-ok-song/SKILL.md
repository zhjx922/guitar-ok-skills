---
name: guitar-ok-song
description: 把用户给的曲谱图片、PDF、文本、和弦歌词、简谱、六线谱或 MIDI 制成吉他很 OK 可播放的整首曲谱，交付 v2 文本、多轨 MIDI 和练习包。适用于完整制歌、改编与导入，支持旧版弹唱谱。
---

# 吉他很 OK · 制作整首歌

这是整合交付入口。音乐判断由你完成，结构、时值、文件和校验交给本目录的 Node.js 工具。使用 Node.js 20+。命令在本技能目录演示，实际运行时使用脚本绝对路径和用户项目内的新输出目录。无须微信开发者工具、登录或小程序源码。

## 先确认材料能支持什么

- 处理用户提供的曲谱、录入内容和原创歌。只有歌名时请索取谱面，不凭记忆补齐受保护歌词或和弦。只有歌词和和弦时可以编配吉他、鼓、贝斯，主旋律保持空缺。用户明确要创作才写新旋律，标为原创。
- 图片与 PDF 使用当前助手的视觉能力逐页读谱。先建立页码、谱行、小节、重复路径对照，再录入拍号、节拍单位、速度、调、变调夹、和弦落字和音符。遇到跨页连线核对前后页。无法读取时索取可辨认的局部截图。CLI 只处理结构化文件，不会读图。
- 展开反复、一房二房、D.C.、D.S.、Fine 和 Coda。保留弱起，首小节补前置休止，末小节留白。区分预副歌和副歌。无法确定反复路径或关键音高时列出位置供用户确认。非关键估计可先出草稿，逐小节写入 sources，不能把推测写成原谱事实。
- 文本歌词对齐时保留全角列宽，锚点按 Unicode 字符计。只有歌词与和弦时可先写[旧版文本](references/format.md)。纯器乐可不填歌词，没有和声依据时写 N.C.。

## 完成音乐判断

先读[逐音格式与命令](references/v2.md)。按需参考同级目录中的专项技能。识别右手和拍号用 [rhythm](../guitar-ok-rhythm/SKILL.md)，简谱与弦品用 [melody](../guitar-ok-melody/SKILL.md)，配器用 [arrange](../guitar-ok-arrange/SKILL.md)，移调用 [transpose](../guitar-ok-transpose/SKILL.md)，导入乐器文件用 [midi](../guitar-ok-midi/SKILL.md)。不需要依次加载全部技能。

把结果写成可编辑 JSON，按实际演奏顺序逐小节记录。把谱面给出的、估计的和 AI 编配的内容分组写入 sources。逐段核对右手、乐器休止、节拍长度、段落小节数和演奏时长。保留既有明确声部。练习安排见 [practice](../guitar-ok-practice/SKILL.md)。

## 生成并检查

```sh
node scripts/ok.cjs check /path/score.json
node scripts/ok.cjs rhythm /path/score.json
node scripts/ok.cjs pack /path/score.json /path/new-song-folder
node scripts/check_song.cjs /path/new-song-folder/*.txt /path/new-song-folder/*.mid
```

检查失败时按[校验指南](../guitar-ok-check/SKILL.md)修正源文件并复验。核对输出的旋律、音轨、小节与段落；不要只看退出码。只要单项成果时按需运行子命令。用户明确指定 v1 时直接交付通过检查的 v1 文本。

默认给出完整谱、标准 MIDI、练习版、七天计划和制谱报告的路径，简述变调夹、估计项和新增声部。提示在小程序「歌曲」中从聊天文件或剪贴板导入完整的 .txt。无需代发文件或上传素材。
