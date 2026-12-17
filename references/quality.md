# 公式排版与字幕校正

## 转录

单节和批量默认 --model auto。CUDA 可用时选 large-v3-turbo，CPU 选多语言 small INT8。首次使用可能下载模型。显式模型路径优先，离线环境请先准备模型。批处理仅提取素材时用 --model none。请使用支持 large-v3-turbo 的 faster-whisper。模型给出的文字需要复核。

## 生成步骤

1. 对照展开完整的课件，检查图中小字、公式、边界条件和推导。转录前若已有术语，在 lesson.json 的 vocabulary 中写入本课短词表，供 Whisper 提示。批处理已转录时直接校正，不必重新转录。
2. 逐段读逐字稿，用课件确认被识别成同音词的名词、英文缩写和符号。结合前后语境回听低置信度、重复、长停顿前后、数字和公式讲解。只在确认的老师路时段内添加 caption_terms。没有课件的用 audio_note 代替 slide，写明回听依据。不可将不确定的句子替换成编造的讲解。整句严重误识别时请回听，在 transcript-reviewed.json 按原始时间逐句修订，听不清的标注听不清。禁止更改原始 transcript.json。
3. 构建时以 transcript-reviewed.json 优先，否则以机器稿为底稿。按 start ≤ 句首时间 < end 替换同一时段中的指定文本，长词优先，不递归替换。冲突时报错。桌面字幕和逐字稿读取 transcript-corrected.json，平板导出应用同一组规则。修改后重建页面和导出。
4. 所有重点公式用课件中的数学结构重新排版，保留字母大小写、上下标、条件、分子分母、对齐位置和推导换行。用分式命令，不用斜杠表达堆叠分数。不要把截图、裁图、原始 LaTeX 代码块作为纪要公式。原始图只放课件页。没有课件时仅写能从原声确认的公式。核对实际排版与原图，特别检查负号、指数范围、上下限和换行。长公式按等号分行，避免超出平板宽度。

将以下字段合并到 lesson.json，示例编号和时间按本节材料替换。

~~~json
{
  "vocabulary": ["零阶保持器", "脉冲传递函数"],
  "caption_terms": [
    {"start":2600,"end":2610,"from":"雲阶保持器","to":"零阶保持器","slide":"s9"}
  ],
  "formulas": {
    "hold": {
      "slide":"s9",
      "tex":"G_h(s)=\\frac{1-e^{-Ts}}{s}",
      "conditions":"零阶保持，每个周期内输出不变",
      "symbols":"T 为采样周期",
      "derivation":[
        {"text":"将矩形冲激响应写成两个阶跃之差。","tex":"g_h(t)=u(t)-u(t-T)"},
        {"text":"对两项分别作拉普拉斯变换。","tex":"G_h(s)=\\frac{1}{s}-\\frac{e^{-Ts}}{s}"}
      ]
    },
    "shift": {"tex":"\\begin{aligned}Y(z)&=\\frac{z}{(z-1)(z-2)}\\\\&=-\\frac{z}{z-1}+\\frac{z}{z-2}\\end{aligned}"}
  }
}
~~~

默认展示结论、条件和符号说明。有课堂依据的推导按步骤填入 derivation，点击「查看推导」展开，打印重点省略推导。无推导时省略该字段。

在 notes.html 中独立插入 {{formula:hold}} 和 {{formula:shift}}。行文中可用 <span data-tex="x_k"></span>。生成器内置 KaTeX 0.16.25 并使用浏览器的 MathML 排版，桌面、离线平板及打印页无须访问 CDN。旧纯文本公式需先对照课件重写再构建，不能由斜杠自动猜测分母范围。

