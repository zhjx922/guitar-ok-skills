# guitar-ok-skills

「吉他很 OK」微信小程序配套的 [Claude Code](https://claude.com/claude-code) skill。每个 skill 放在 `skills/<名称>/` 下。

## 小程序

微信扫码打开「吉他很 OK」：在手机上弹吉他，配上鼓机和贝斯，导入曲谱自弹自唱。

<img src="assets/miniprogram-qrcode.jpg" width="200" alt="吉他很 OK 小程序码">

## Skill

| Skill | 用途 |
|---|---|
| [`guitar-ok-song`](skills/guitar-ok-song/SKILL.md) | 把你提供的带和弦歌词（文本、截图、PDF、.txt）或原创歌曲，转换成小程序「歌曲弹唱」可以直接导入的 `#吉他很OK曲谱 v1` 文本，并用小程序自己的解析器校验 |

## 接到小程序项目

把仓库克隆到本地，再把小程序项目的 `.claude/skills` 软链到仓库的 `skills/`：

```bash
git clone https://github.com/zhjx922/guitar-ok-skills.git ~/WeChatProjects/guitar-ok-skills
cd <小程序项目根目录>
ln -s ~/WeChatProjects/guitar-ok-skills/skills .claude/skills
```

两边改的是同一份文件，在仓库里提交、推送即可。

校验脚本会用到小程序的源码和 TypeScript，所以要在小程序项目根目录运行，并先执行过 `npm ci`：

```bash
node .claude/skills/guitar-ok-song/scripts/check_song.cjs songs/<歌名>.txt
```

在其他目录运行时，用环境变量 `GUITAR_OK_ROOT` 指定小程序项目根目录。

## 版权边界

仓库只包含转换规则、格式说明、校验脚本和一首原创示例歌，不包含任何受版权保护的歌词或和弦谱。skill 只转换用户自己提供的曲谱，不会凭记忆补全歌词。

## License

[MIT](LICENSE)
