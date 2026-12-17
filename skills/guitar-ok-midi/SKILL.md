---
name: guitar-ok-midi
description: 把标准 MIDI 分轨导入吉他很 OK，或将逐音曲谱导出成通用多轨 MIDI。
---

# 吉他很 OK · MIDI 转换

使用用户提供的材料或原创内容。先按需查阅[逐音格式与命令](../guitar-ok-song/references/v2.md)。以下脚本以同级 guitar-ok-song 目录为基准，通过 Node.js 20+ 运行。实际输入和输出使用绝对路径，保留源文件。

运行 `node scripts/ok.cjs import-midi input.mid imported.txt`。支持标准 MIDI 0/1、PPQ 计时，按通道 10、乐器号与轨道名推断鼓、吉他、贝斯和旋律。检查 sources 中的映射与推断。必要时传第四个文件参数 map.json，例如 {"0":"ignore","1":"melody","2":"guitar","3":"drums","4":"bass"}，键为从 0 开始的文件轨号。也可以精确指定同一物理轨中的通道。映射 {"0:1":"melody","0:2":"guitar","0:10":"drums"} 使用从 1 开始的通道号，优先于整轨映射。未指定时自动判断。

保留音符起止、力度、拍号、段落与小节速度。6/8 的附点拍 BPM 为 MIDI 四分音符 BPM 的 2/3。弯音、踏板、非支持鼓件和小节内变速需要在报告中核对。MIDI 通常没有扫弦方向、原始弦品或和弦，推断时标注，无法确认和声则保留 N.C.。不要把未映射的音轨当作原谱休止。

导出执行 `node scripts/ok.cjs export-midi score.txt result.mid`。输出标准 1 型、480 PPQ 的指挥轨与四条音乐轨，节拍器不写入。再执行 check 检查 MIDI 和源文件的时长、段落、音符数量，重点核对反复与换拍。

交付文件前执行 `node scripts/check_song.cjs <新曲谱>`。需要完整五件套时使用[整曲工作流](../guitar-ok-song/SKILL.md)。
