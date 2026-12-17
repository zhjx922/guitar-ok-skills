---
name: guitar-ok-transpose
description: 按歌手音域移调，推荐变调夹位置、简化和弦与容易按的吉他指法。
---

# 吉他很 OK · 移调与简化

使用用户提供的材料或原创内容。先按需查阅[逐音格式与命令](../guitar-ok-song/references/v2.md)。以下脚本以同级 guitar-ok-song 目录为基准，通过 Node.js 20+ 运行。实际输入和输出使用绝对路径，保留源文件。

区分降低演唱音高和换指法保持实音。先运行 `node scripts/ok.cjs capo input.txt`。比较夹位 0–7 的候选，按难按和弦出现次数、夹位、换把与原谱保留度说明选择。该统计是启发式，需看旋律与独奏可达性。

运行 `node scripts/ok.cjs transpose input.txt 0 easier.txt 2` 表示实音不变、换成夹二品。第三个参数换成 -2 表示实际降低两个半音，末尾夹位可以省略。实音变化等于指法移调加新旧夹位差。旋律与贝斯均为实音，不能再叠加夹位。复核移调前后的首音、最高音与每段最低音。

保持和声与简化和声是两种交付。简化版可运行 `node scripts/ok.cjs practice input.txt practice.txt`，列出实际替换过的和弦和音色影响。不要把 Fmaj7 替代 F 说成完全等价。

交付文件前执行 `node scripts/check_song.cjs <新曲谱>`。需要完整五件套时使用[整曲工作流](../guitar-ok-song/SKILL.md)。
