# 帧检 FrameCheck Studio · 字幕质检工作台

[English](#english) · [演示素材](demo/README.md) · [MIT 许可](LICENSE)

给短剧、漫剧和视频后期团队的本地辅助复核工具：同一时间点对照画质增强前后的视频，找出字幕疑似改字、遗漏或新增的片段。仅提示和记录，不自动改字幕、不改原片。

![工作台截图：合成夜景的双路预览、差异时间线和字幕复核](docs/studio.png)

## 运行

下载仓库并解压（或克隆后进入项目目录）。需要 Python 3.9 或更高；核心 SRT 工作流不需要安装第三方包。演示视频需要浏览器支持 H.264。

```sh
python3 serve.py
```

在现代浏览器打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)。默认载入自制演示素材，可直接操作。若该端口被占用，可用 `python3 serve.py --port 8766`。

- **两份 SRT：** 选择同源、同时间轴、UTF-8 编码的增强前后字幕。可同时导入各自的本地视频，也可只比对字幕文本。单个 SRT 不超过 4 MB。
- **画面字幕 OCR：** 先安装 [Tesseract](https://tesseract-ocr.github.io/tessdoc/Installation.html)，包括 `chi_sim`（简体中文）和/或 `eng`（英语）语言包，并确认能用 `tesseract --list-langs` 看到对应项。再导入两段视频和所需语言，选择底部字幕区域，点「本地 OCR 对比」。这会每隔约 2 秒取样一次，最多比较 60 秒。可从工作台底部停止识别。OCR 不识别移动文字、不保证识别每条字幕，也不能判断字幕字体变化；若素材时间轴不一致，请先对齐或改用 SRT。
- **复核和导出：** 选中时间戳或时间线标记同时跳转两路画面，确认问题或忽略误报，再导出 CSV。复核状态只在当前页面会话中保存；重新导入或刷新前请先导出。

SRT 是按重叠时间贪心匹配，不做复杂的分段合并/重切。正常的中英文换行排版不会被当成差异，但拉丁字母或数字之间有无分隔可能改变文本，会被标记复核。OCR 识别不到文本与字幕确实缺失不是一回事。时间线与 OCR 结果属于初筛，最后仍需人工核看。

视频与 SRT 通过浏览器本地文件接口读取；OCR 裁剪帧只发送到同机回环地址上的本地服务，默认监听 `127.0.0.1`，没有外部服务、账号或分析 SDK。此版本不应作为公开 OCR 服务部署。

## 验证

```sh
node --test tests/*.test.mjs
python3 tests/http.test.py
```

可选 Chromium 界面回归（仅测试需要 Playwright）：

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/browser.test.py
```

测试会启动回环服务并验证双路播放、同步跳转、SRT 导入、复核和 CSV，在桌面及 390 像素宽度检查布局。可设置 `CHROMIUM_PATH` 指定本机浏览器。OCR 的可选用例需要本机 Tesseract 语言包；演示中预埋的字幕差异不代表 OCR 准确率。

## 项目来源

- [TiGeSR](https://github.com/OpenVeraTeam/TiGeSR) 的文字结构恢复研究启发了本工具，但本工具没有引入其代码、权重或数据，也不执行文字修复。
- [Tesseract OCR](https://github.com/tesseract-ocr/tesseract)（Apache-2.0）与语言包由使用者自行安装，未随项目分发。运行本工具的 SRT 模式无需 OCR。
- 界面参考即梦创作工作台的布局思路，样式及图标为独立设计，未使用即梦品牌、素材或内部规范。本项目不是即梦官方工具。
- 自制演示采用合成视频和预埋错字，不是任何画质增强模型的性能演示。详见 [演示素材说明](demo/README.md)。

### 界面版 · Studio

双路预览、独立差异时间线及字幕复核面板，保留原有视频同步、SRT、OCR 与 CSV 流程。视觉参考 [即梦公开创作工作台](https://jimeng.jianying.com/ai-tool/video) 的媒体优先布局，自制界面，不使用其品牌素材。交互参考 [WCAG 2.2](https://www.w3.org/TR/WCAG22/) 和 [WAI 进度控制指引](https://www.w3.org/WAI/ARIA/apg/patterns/slider/)；使用原生按钮、进度滑块、文件选择器与弹窗。图标来自 [Lucide](https://lucide.dev/)，只内置用到的 SVG，许可见 `LICENSE-ICONS.txt`。界面不新增外部网络或打包依赖。


### 许可

项目自制代码、文档及合成演示素材采用 [MIT 许可](LICENSE)；内嵌 Lucide 图标保留其 [ISC / MIT 声明](LICENSE-ICONS.txt)。未随项目分发第三方模型、OCR 语言包或字体。

## English

**FrameCheck Studio** is a local subtitle review workspace for video teams. Put the original and enhanced videos side by side, inspect text differences at matching times, review the flags, then export a CSV. It does not change the subtitles or source videos. The current workspace UI is in Simplified Chinese.

1. Download the ZIP or clone the repository. In the project directory, run `python3 serve.py` with Python 3.9+.
2. Open [127.0.0.1:8765](http://127.0.0.1:8765). The app loads an original synthetic two-video demo with two deliberate subtitle differences.
3. Use **导入素材** to compare two UTF-8 SRTs, with or without the matching local videos. Use **确认差异** to confirm a flag or **忽略** to dismiss it. Click **CSV** before refreshing the page; review status is not persisted.
4. For burned-in subtitles only, install Tesseract and the appropriate language pack, open the import dialog, select **英语** for English or **简体中文** for Simplified Chinese, and choose **本地 OCR 对比**. It samples about every two seconds for at most 60 seconds, so a missed reading is not evidence that a subtitle is missing.

The SRT comparison uses time overlap and expects a shared timeline. Ordinary Chinese wrapping and English word reflow are ignored, but adding or removing a separator between Latin letters or decimal digits can flag a text change. It is not a frame-by-frame guarantee or a detector of typography or picture quality. Video and SRT inputs stay in the browser; optional OCR sends cropped frames only to the same-machine loopback server. Do not expose the OCR server on the internet.

No runtime Python packages, third-party models, fonts, or analytics are bundled. See [demo provenance](demo/README.md), [MIT](LICENSE) for original project material, and [icon notices](LICENSE-ICONS.txt) for the bundled SVGs.
