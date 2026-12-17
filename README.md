# 吉他很 OK · AI 制谱工具箱

把你的谱面或 MIDI 整理成可演奏曲谱、多轨 MIDI 与练习包。手机是可选的离线播放器。制作端只需 Node.js 20 及以上，无需克隆小程序项目或安装运行时依赖。

<img src="assets/miniprogram-qrcode.jpg" width="160" alt="吉他很 OK 小程序码">

v2 逐音曲谱需要新版播放器，使用前请确认手机端版本。v1 弹唱谱仍可使用。

## 先试一首原创作品

从本仓库根目录执行。脚本只在指定目录创建新文件，已有成果保留。

```sh
node skills/guitar-ok-song/references/demo.cjs > 风.json
node skills/guitar-ok-song/scripts/ok.cjs pack 风.json 练习包
node skills/guitar-ok-song/scripts/ok.cjs pack skills/guitar-ok-song/references/river.jianpu 简谱示例
node skills/guitar-ok-song/scripts/ok.cjs rhythm skills/guitar-ok-song/references/river.tab
node skills/guitar-ok-song/scripts/ok.cjs arrange skills/guitar-ok-song/references/example.txt 轻柔版.txt quiet
node skills/guitar-ok-song/scripts/check_song.cjs 练习包/*.txt 练习包/*.mid
node --test tests/*.test.cjs
```

把完整谱 .txt 发到文件传输助手或复制全文，在小程序「歌曲」导入。MIDI 可以独立交给音乐软件。练习版、七天计划、制谱报告单独使用。

## 接入助手

保持八个文件夹相邻，公共命令与规范在 guitar-ok-song 里。将本仓库的 skills 目录链接为目标项目的 .claude/skills 和 .agents/skills。如果目标已有目录，逐个链接下方八个文件夹，保留其它技能。重新打开项目会话后即可通过名称或自然语言使用。

| 技能 | 用途 |
|---|---|
| [guitar-ok-song](skills/guitar-ok-song/SKILL.md) | 图片、PDF、和弦歌词、简谱、六线谱或 MIDI 转整曲 |
| [guitar-ok-rhythm](skills/guitar-ok-rhythm/SKILL.md) | 逐拍节奏、扫弦方向、重音与分解 |
| [guitar-ok-arrange](skills/guitar-ok-arrange/SKILL.md) | 和弦、吉他、鼓、贝斯与段落编配 |
| [guitar-ok-melody](skills/guitar-ok-melody/SKILL.md) | 旋律录入、弦品转换与按需原创 |
| [guitar-ok-transpose](skills/guitar-ok-transpose/SKILL.md) | 移调、夹位和简化指法 |
| [guitar-ok-practice](skills/guitar-ok-practice/SKILL.md) | 难点定位、慢练版和每天的练习任务 |
| [guitar-ok-midi](skills/guitar-ok-midi/SKILL.md) | 标准 MIDI 0/1 导入和 1 型导出 |
| [guitar-ok-check](skills/guitar-ok-check/SKILL.md) | 格式、节拍和可演奏性复核 |

视觉识谱由支持图片或 PDF 的 AI 助手完成。命令行处理已录入的 JSON、文本谱和 MIDI。可直接处理[数字简谱](skills/guitar-ok-song/references/river.jianpu)和[六线谱](skills/guitar-ok-song/references/river.tab)示例中的写法。遇到无法确定的曲谱记号或 MIDI 乐器分配，注明小节并人工复核。处理用户提供的材料和原创内容。无旋律谱时只配伴奏，原创旋律需要单独提出。

## 开发

[逐音协议和 CLI](skills/guitar-ok-song/references/v2.md) · [v1 格式](skills/guitar-ok-song/references/format.md)。修改公共核心时在本仓库运行 npm install 和 npm run build，提交 core 与 dist 的对应版本。发布前在小程序目录运行 node tools/sync_score.cjs --write，复查锁文件和测试结果。普通使用直接运行仓库内 dist。

MIT License
