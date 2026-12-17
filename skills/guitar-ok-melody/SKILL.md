---
name: guitar-ok-melody
description: 将简谱或六线谱转换为准确实音、时值与吉他弦品，仅按明确要求原创。
---

# 吉他很 OK · 旋律转谱

使用用户提供的材料或原创内容。先按需查阅[逐音格式与命令](../guitar-ok-song/references/v2.md)。以下脚本以同级 guitar-ok-song 目录为基准，通过 Node.js 20+ 运行。实际输入和输出使用绝对路径，保留源文件。

读出 1=调名、临时升降号、附点、上下八度点、下划线、延长横线、连音与休止。以 1 的实际音高为基准，用 [0,2,4,5,7,9,11] 半音偏移换算 1–7。小调简谱按谱面给出的 1 定位，不能默认主音就是 1。每小节核对时值再进行下一小节。

六线谱最高一线通常为第 1 弦，先核对作者标注。标准空弦从第 6 到第 1 弦为 40、45、50、55、59、64，实音等于空弦加夹位和相对品。不同调弦先换算成实音。优先安排同把位的可达弦品，和音不能占用同一根弦两次。特殊奏法无法准确还原时记录简化方式。不要把吉他独奏重复写到旋律轨造成双响。

将适用的单声部简谱整理为[数字文本](../guitar-ok-song/references/river.jianpu)，按网格写出的吉他谱整理为[六行文本](../guitar-ok-song/references/river.tab)。可以直接运行 `node scripts/ok.cjs import-jianpu input.txt song.txt` 或 `node scripts/ok.cjs import-tab tab.txt song.txt`。输入没有明确时值时先标出假设。拍号、柱长或音高有冲突，回到具体小节对照原件。混合谱面优先合并到同一份 v2 JSON，每一轨保持时间刻度一致。

未给出旋律时列出缺失位置；只有用户要求创作才增加原创旋律，并标明创作段落。执行 `node scripts/ok.cjs check score.json` 检查跨小节时值与弦品，再生成需要的文本或 MIDI。

交付文件前执行 `node scripts/check_song.cjs <新曲谱>`。需要完整五件套时使用[整曲工作流](../guitar-ok-song/SKILL.md)。
