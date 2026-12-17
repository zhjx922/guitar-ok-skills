---
name: guitar-ok-practice
description: 根据歌曲难点制作慢速简化曲谱、重点小节、分段循环和七天练习计划。
---

# 吉他很 OK · 分段练习

使用用户提供的材料或原创内容。先按需查阅[逐音格式与命令](../guitar-ok-song/references/v2.md)。以下脚本以同级 guitar-ok-song 目录为基准，通过 Node.js 20+ 运行。实际输入和输出使用绝对路径，保留源文件。

根据用户水平与可用时长，找出非强拍换弦、连续切分、同拨、横按和换把。用 `node scripts/ok.cjs rhythm input.txt` 辅助定位原谱小节。把练习速度、重点小节和首个 A–B 循环范围写入 practice。小节从 1 开始，循环包含首尾。需要时给难句两侧各留一小节。

运行 `node scripts/ok.cjs pack input.txt new-folder`，对照原谱复核练习版，依据实际难点完善练习计划。从听节奏、左手无声换弦、右手慢练、短句配合，逐步到原速整曲。每次列出小节范围、速度、打开的轨道和过关条件；连续三遍稳定后再提升速度。不推断未提供的实际演奏表现。

练习版的改编、变调夹和被简化声部要告知用户。保留原曲独奏与明确的空白小节。只需要练习建议时可以直接给出计划。

交付文件前执行 `node scripts/check_song.cjs <新曲谱>`。需要完整五件套时使用[整曲工作流](../guitar-ok-song/SKILL.md)。
